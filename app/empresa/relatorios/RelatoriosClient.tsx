'use client'
/**
 * Relatorio consolidado por cliente + periodo. Fase 4.3 do projeto
 * vouchers/recibos/relatorios do Julimar.
 *
 * Fluxo:
 * 1. Gestor seleciona cliente cadastrado (dropdown)
 * 2. Escolhe periodo (data inicial + final)
 * 3. Ve preview: lista dos atendimentos + total
 * 4. Baixa PDF ou Excel — dois formatos porque contador quer Excel e
 *    dono/gestor do cliente PJ prefere PDF pra visao rapida.
 */
import { trajeto } from '@/lib/tipo-servico'
import { voltaSemPreco } from '@/lib/pagamento-corrida'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { pdf } from '@react-pdf/renderer'
import { supabase } from '@/lib/supabase'
import { ReciboConsolidadoPDF, type LinhaConsolidado, type LinhaReembolso } from '@/components/ReciboConsolidadoPDF'
import { baixarRelatorioExcel } from '@/lib/gerar-relatorio-excel'
import { agruparFavoritos } from '@/lib/favoritos'
import { compartilharOuBaixarPdf } from '@/lib/baixar-pdf'
import type { VoucherEmpresa } from '@/components/VoucherPDF'

type Cliente = {
  id: string
  favorito?: boolean
  tipo: 'pj' | 'pf'
  razao_social: string | null
  nome_fantasia: string | null
  nome: string | null
  cnpj: string | null
  cpf: string | null
  telefone: string | null
  email: string | null
  endereco_rua: string | null
  endereco_numero: string | null
  endereco_bairro: string | null
  endereco_cidade: string | null
  endereco_estado: string | null
  endereco_cep: string | null
}

type Corrida = {
  id: string
  numero_reserva: number | null
  origem: string
  destino: string
  tipo_servico: string | null
  data_hora: string
  cliente_id: string | null
  cliente_nome: string
  passageiro1_nome: string | null
  motorista_id: string | null
  // Join com motoristas_empresa: nome do motorista que executou. Julimar
  // 2026-12-10: cliente final gosta de saber quem atendeu em cada data.
  motoristas_empresa?: { nome: string | null } | null
  valor: number
  status: string
  // Excedentes aplicados (hora extra, km excedente, hora parada). JSONB
  // com `aplicado.itens`. Usado pra detalhar a nota consolidada igual
  // aparece na individual (Julimar 2026-11-29).
  excedentes: { aplicado?: { itens?: { descricao: string; total: number }[] } | null } | null
}

// Reembolso guarda a corrida de origem pra sumir junto quando o gestor
// desmarca aquele atendimento. O PDF/Excel so leem os campos de LinhaReembolso.
type ReembolsoCru = LinhaReembolso & { corrida_id: string | null }

function fmt(iso: string): string {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''
}
function nomeExibicao(c: Cliente): string {
  if (c.tipo === 'pj') return c.nome_fantasia || c.razao_social || 'Sem nome'
  return c.nome || 'Sem nome'
}
function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function RelatoriosPage() {
  const [empresa, setEmpresa] = useState<VoucherEmpresa | null>(null)
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [corridas, setCorridas] = useState<Corrida[]>([])
  const [reembolsos, setReembolsos] = useState<ReembolsoCru[]>([])
  // Quais atendimentos entram no relatorio. Pedido Julimar 2026-11-18: tirar um
  // atendimento (ex: o de R$ 850) pra cobrar separado. Começa com todos
  // marcados; recarregar o filtro remarca todos.
  const [selecionados, setSelecionados] = useState<Record<string, boolean>>({})
  const [clienteId, setClienteId] = useState<string>('')
  const [dataInicio, setDataInicio] = useState<string>(() => {
    const d = new Date(); d.setDate(1)
    return toIso(d)
  })
  const [dataFim, setDataFim] = useState<string>(() => toIso(new Date()))
  const [loading, setLoading] = useState(true)
  const [gerando, setGerando] = useState<null | 'pdf' | 'excel' | 'nota' | 'recibo'>(null)
  const [erro, setErro] = useState('')

  // Recibo consolidado — Julimar 2026-12-08: depois de receber a nota com
  // varios atendimentos, precisa emitir UM recibo de quitacao. Abre um
  // card inline com forma de pagamento + data e gera PDF modo 'recibo_pago'.
  const [mostrarRecibo, setMostrarRecibo] = useState(false)
  const [reciboForma, setReciboForma] = useState('pix')
  const [reciboData, setReciboData] = useState<string>(() => toIso(new Date()))

  useEffect(() => { carregar() }, [])
  useEffect(() => { if (empresaId) carregarCorridas() }, [empresaId, clienteId, dataInicio, dataFim])

  async function carregar() {
    setLoading(true)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const { data: gestor } = await supabase.from('gestores').select('empresa_id').eq('user_id', session.user.id).single()
    if (!gestor) { setLoading(false); return }
    setEmpresaId(gestor.empresa_id)

    const [{ data: emp }, { data: cls }] = await Promise.all([
      supabase.from('empresas')
        .select('nome, descricao, cnpj, inscricao_estadual, logo_url, telefone, email_comercial, whatsapp_comercial, instagram, site, endereco_rua, endereco_numero, endereco_bairro, endereco_cep, cidade, estado, chave_pix, tipo_chave_pix, banco_nome, banco_agencia, banco_conta, banco_tipo_conta, banco_titular_nome, banco_titular_documento, formas_pagamento')
        .eq('id', gestor.empresa_id).single(),
      supabase.from('clientes_empresa').select('*').eq('empresa_id', gestor.empresa_id).eq('ativo', true).order('atualizado_em', { ascending: false }),
    ])
    if (emp) setEmpresa(emp as any)
    if (cls) setClientes(cls as Cliente[])
    setLoading(false)
  }

  async function carregarCorridas() {
    if (!empresaId) return
    let q = supabase.from('corridas_empresa')
      .select('id, numero_reserva, origem, destino, data_hora, cliente_id, cliente_nome, passageiro1_nome, motorista_id, motoristas_empresa(nome), valor, status, tipo_servico, excedentes')
      .eq('empresa_id', empresaId)
      .not('status', 'in', '(cancelada,recusada)')
      .gte('data_hora', `${dataInicio}T00:00:00`)
      .lte('data_hora', `${dataFim}T23:59:59`)
      .order('data_hora', { ascending: true })
      .limit(500)
    if (clienteId) q = q.eq('cliente_id', clienteId)
    const { data: cds } = await q
    // Supabase tipa o join como array mesmo em FK to-one — normalizamos pra
    // objeto unico aqui pro resto da tela usar `c.motoristas_empresa?.nome`.
    const listaCorridas: Corrida[] = ((cds || []) as any[]).map((c: any) => ({
      ...c,
      motoristas_empresa: Array.isArray(c.motoristas_empresa) ? c.motoristas_empresa[0] : c.motoristas_empresa,
    }))
    setCorridas(listaCorridas)
    setSelecionados(Object.fromEntries(listaCorridas.map(c => [c.id, true])))

    // Reembolsos: despesas reembolsaveis A COBRAR (reembolsado_em IS NULL)
    // vinculadas as corridas do filtro. Filtro por cliente vem via corrida_id
    // das corridas ja carregadas.
    const corridaIds = listaCorridas.map(c => c.id)
    if (corridaIds.length === 0) {
      setReembolsos([])
      return
    }
    const { data: reemb } = await supabase
      .from('despesas_empresa')
      .select('id, corrida_id, data, categoria, descricao, valor')
      .eq('empresa_id', empresaId)
      .eq('reembolsavel', true)
      .is('reembolsado_em', null)
      .in('corrida_id', corridaIds)
      .order('data', { ascending: true })
    const mapaCorridas: Record<string, Corrida> = {}
    listaCorridas.forEach(c => { mapaCorridas[c.id] = c })
    setReembolsos(((reemb as any[]) ?? []).map(r => {
      const c = r.corrida_id ? mapaCorridas[r.corrida_id] : null
      const num = c ? (c.numero_reserva ? String(c.numero_reserva) : c.id.slice(-5).toUpperCase()) : null
      return {
        corrida_id: r.corrida_id ?? null,
        data: r.data,
        descricao: r.descricao || '(sem descrição)',
        categoria: r.categoria,
        atendimento_numero: num,
        valor: Number(r.valor) || 0,
      }
    }))
  }

  const cliente = clientes.find(c => c.id === clienteId) || null
  // Só os atendimentos marcados entram no relatório (totais, PDF, Excel e nota).
  const corridasSelecionadas = corridas.filter(c => selecionados[c.id])
  const idsSelecionados = new Set(corridasSelecionadas.map(c => c.id))
  const linhas: LinhaConsolidado[] = corridasSelecionadas.map(c => ({
    numero: c.numero_reserva ? String(c.numero_reserva) : c.id.slice(-5).toUpperCase(),
    data_hora: c.data_hora,
    origem: c.origem,
    destino: c.destino,
    passageiro: c.passageiro1_nome || null,
    motorista: c.motoristas_empresa?.nome || null,
    valor: Number(c.valor) || 0,
    incluso: voltaSemPreco(c),
    excedentes: (c.excedentes?.aplicado?.itens || []).map(i => ({ descricao: i.descricao, total: Number(i.total) || 0 })),
  }))
  // Reembolso só entra se o atendimento dele estiver marcado.
  const reembolsosSelecionados = reembolsos.filter(r => r.corrida_id && idsSelecionados.has(r.corrida_id))
  const totalAtendimentos = linhas.reduce((s, l) => s + l.valor, 0)
  const totalReembolsos = reembolsosSelecionados.reduce((s, r) => s + r.valor, 0)
  const total = totalAtendimentos + totalReembolsos

  const qtdSelecionados = corridasSelecionadas.length
  const todosMarcados = corridas.length > 0 && qtdSelecionados === corridas.length
  function alternarAtendimento(id: string) {
    setSelecionados(p => ({ ...p, [id]: !p[id] }))
  }
  function marcarTodos(valor: boolean) {
    setSelecionados(Object.fromEntries(corridas.map(c => [c.id, valor])))
  }

  function montarClientePayload() {
    if (!cliente) {
      // Se filtro vazio (todos clientes), monta cliente generico "Diversos"
      return { nome: 'Diversos', telefone: null, email: null, endereco_linha: null }
    }
    const endereco = [
      [cliente.endereco_rua, cliente.endereco_numero].filter(Boolean).join(', '),
      cliente.endereco_bairro,
      [cliente.endereco_cidade, cliente.endereco_estado].filter(Boolean).join('-'),
    ].filter(Boolean).join(', ')
    const documento = cliente.tipo === 'pj' ? cliente.cnpj : cliente.cpf
    return {
      nome: nomeExibicao(cliente) + (documento ? ` (${cliente.tipo === 'pj' ? 'CNPJ' : 'CPF'} ${documento})` : ''),
      telefone: cliente.telefone,
      email: cliente.email,
      endereco_linha: endereco || null,
    }
  }

  async function baixarPDF(modo: 'relatorio' | 'nota_servico' | 'recibo_pago' = 'relatorio') {
    if (!empresa) return
    setErro('')
    setGerando(modo === 'nota_servico' ? 'nota' : modo === 'recibo_pago' ? 'recibo' : 'pdf')
    try {
      const blob = await pdf(
        <ReciboConsolidadoPDF
          empresa={empresa}
          cliente={montarClientePayload()}
          periodo={{ inicio: dataInicio, fim: dataFim }}
          linhas={linhas}
          reembolsos={reembolsosSelecionados}
          modo={modo}
          forma_pagamento={modo === 'recibo_pago' ? reciboForma : undefined}
          data_pagamento={modo === 'recibo_pago' ? reciboData : undefined}
        />
      ).toBlob()
      const nomeCli = (cliente ? nomeExibicao(cliente) : 'diversos').replace(/[^a-zA-Z0-9]/g, '_')
      const prefixo = modo === 'nota_servico' ? 'nota-servico'
        : modo === 'recibo_pago' ? 'recibo'
        : 'relatorio'
      const tituloBase = modo === 'nota_servico' ? 'Nota de serviço'
        : modo === 'recibo_pago' ? 'Recibo'
        : 'Relatório'
      // Compartilhar (Web Share API) em vez de download tradicional pra
      // evitar o link blob virar texto no WhatsApp (Julimar 2026-12-03).
      await compartilharOuBaixarPdf({
        blob,
        nomeArquivo: `${prefixo}-${nomeCli}-${dataInicio}-a-${dataFim}.pdf`,
        titulo: `${tituloBase} — ${cliente ? nomeExibicao(cliente) : 'Diversos'}`,
      })
      if (modo === 'recibo_pago') setMostrarRecibo(false)
    } catch (e: any) {
      setErro(e?.message || 'Erro ao gerar PDF')
    } finally { setGerando(null) }
  }

  async function baixarExcel() {
    if (!empresa) return
    setErro(''); setGerando('excel')
    try {
      await baixarRelatorioExcel({
        empresa,
        cliente: montarClientePayload(),
        periodo: { inicio: dataInicio, fim: dataFim },
        linhas,
        reembolsos: reembolsosSelecionados,
      })
    } catch (e: any) {
      setErro(e?.message || 'Erro ao gerar Excel')
    } finally { setGerando(null) }
  }

  return (
    <div>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <Link href="/empresa" style={{ color: '#9FE1CB' }} className="text-2xl leading-none flex-shrink-0">‹</Link>
        <div className="flex-1 min-w-0">
          <p style={{ color: '#E1F5EE' }} className="text-base font-semibold">Relatórios / Fechamento</p>
          <p style={{ color: '#5DCAA5' }} className="text-xs mt-0.5">Fechamento de atendimentos por cliente + período</p>
        </div>
      </div>

      <div className="px-4 py-4 flex flex-col gap-3">
        <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Cliente</p>
            <select value={clienteId} onChange={e => setClienteId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600">
              <option value="">Todos os clientes</option>
              {(() => {
                const renderOpt = (c: Cliente) => (
                  <option key={c.id} value={c.id}>
                    {c.tipo === 'pj' ? '🏢' : '👤'} {nomeExibicao(c)}
                  </option>
                )
                const { favoritos, demais, temFavorito } = agruparFavoritos(clientes, nomeExibicao)
                return temFavorito ? (
                  <>
                    <optgroup label="⭐ Favoritos">{favoritos.map(renderOpt)}</optgroup>
                    <optgroup label="Todos">{demais.map(renderOpt)}</optgroup>
                  </>
                ) : demais.map(renderOpt)
              })()}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">De</p>
              <input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Até</p>
              <input type="date" value={dataFim} onChange={e => setDataFim(e.target.value)}
                min={dataInicio}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-800">
                {todosMarcados || corridas.length === 0
                  ? `${qtdSelecionados} atendimento${qtdSelecionados !== 1 ? 's' : ''}`
                  : `${qtdSelecionados} de ${corridas.length} selecionado${qtdSelecionados !== 1 ? 's' : ''}`}
              </p>
              <p className="text-sm text-gray-700">
                R$ {totalAtendimentos.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            {reembolsosSelecionados.length > 0 && (
              <div className="flex items-center justify-between">
                <p className="text-xs" style={{ color: '#854F0B' }}>
                  🔄 + {reembolsosSelecionados.length} reembolso{reembolsosSelecionados.length !== 1 ? 's' : ''} a cobrar
                </p>
                <p className="text-xs" style={{ color: '#854F0B' }}>
                  R$ {totalReembolsos.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            )}
            <div className="flex items-center justify-between pt-1.5 mt-0.5" style={{ borderTop: '1px solid #f0f0f0' }}>
              <p className="text-sm font-semibold text-gray-800">Total a cobrar</p>
              <p className="text-lg font-bold" style={{ color: '#0F6E56' }}>
                R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
          {loading ? (
            <p className="text-xs text-gray-400 text-center py-6">Carregando...</p>
          ) : corridas.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-6">
              Nenhum atendimento no filtro selecionado.
            </p>
          ) : (
            <div>
              {/* Marque quais atendimentos entram. Desmarcar um tira ele (e o
                  reembolso dele) do total e dos 3 downloads. Pedido Julimar. */}
              <label className="flex items-center gap-2 pb-2 mb-1 cursor-pointer" style={{ borderBottom: '1px solid #f0f0f0' }}>
                <input type="checkbox" checked={todosMarcados}
                  onChange={e => marcarTodos(e.target.checked)}
                  style={{ accentColor: '#0F6E56', width: 16, height: 16 }} />
                <span className="text-xs font-semibold text-gray-600">
                  {todosMarcados ? 'Desmarcar todos' : 'Selecionar todos'}
                </span>
              </label>
              <div className="flex flex-col divide-y divide-gray-50 max-h-72 overflow-y-auto">
                {corridas.map(c => {
                  const numero = c.numero_reserva ? String(c.numero_reserva) : c.id.slice(-5).toUpperCase()
                  const marcado = !!selecionados[c.id]
                  return (
                    <label key={c.id} className="flex items-center gap-2 py-2 text-xs cursor-pointer">
                      <input type="checkbox" checked={marcado}
                        onChange={() => alternarAtendimento(c.id)}
                        style={{ accentColor: '#0F6E56', width: 16, height: 16, flexShrink: 0 }} />
                      <div className="flex-1 min-w-0" style={{ opacity: marcado ? 1 : 0.4 }}>
                        <p className="text-gray-700 truncate">
                          <span className="font-mono text-gray-400">{numero}</span>
                          {' · '}{trajeto(c.origem, c.destino)}
                        </p>
                        <p className="text-[10px] text-gray-400">{fmt(c.data_hora)}{c.passageiro1_nome ? ` · ${c.passageiro1_nome}` : ''}</p>
                      </div>
                      <p className="font-semibold text-gray-700 flex-shrink-0 ml-1" style={{ opacity: marcado ? 1 : 0.4 }}>
                        {voltaSemPreco(c) ? 'Incluso na ida' : `R$ ${(Number(c.valor) || 0).toFixed(2).replace('.', ',')}`}
                      </p>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => baixarPDF('relatorio')} disabled={gerando !== null || linhas.length === 0}
            className="py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            style={{ background: '#0F6E56', color: '#fff' }}>
            {gerando === 'pdf' ? 'Gerando...' : '📄 Baixar PDF'}
          </button>
          <button onClick={baixarExcel} disabled={gerando !== null || linhas.length === 0}
            className="py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            style={{ background: '#1D9E75', color: '#fff' }}>
            {gerando === 'excel' ? 'Gerando...' : '📊 Baixar Excel'}
          </button>
        </div>

        {/* Nota de serviço consolidada — mesmo espelho do PDF acima,
            só troca o título pra "NOTA DE SERVIÇO". Pedido de cliente
            2026-09-23: clientes finais dele pedem esse documento com
            vários atendimentos numa nota só, do mesmo jeito do
            relatório. */}
        <button onClick={() => baixarPDF('nota_servico')} disabled={gerando !== null || linhas.length === 0}
          className="py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 border"
          style={{ background: '#fff', color: '#0F6E56', borderColor: '#9FE1CB' }}>
          {gerando === 'nota' ? 'Gerando...' : '📃 Baixar Nota de Serviço PDF (consolidada)'}
        </button>

        {/* Recibo consolidado — Julimar 2026-12-08: depois que recebe o
            pagamento da nota com varios atendimentos, gera um recibo so.
            Pede forma + data antes de emitir pra sair como declaracao
            de quitacao. */}
        <button onClick={() => setMostrarRecibo(v => !v)} disabled={gerando !== null || linhas.length === 0}
          className="py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 border"
          style={{ background: '#fff', color: '#0F6E56', borderColor: '#9FE1CB' }}>
          🧾 {mostrarRecibo ? 'Fechar' : 'Gerar recibo (quitação)'}
        </button>

        {mostrarRecibo && (
          <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">
            <p className="text-xs text-gray-500">Emite um recibo único (quitação) com todos os atendimentos filtrados acima.</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Forma de pagamento</p>
                <select value={reciboForma} onChange={e => setReciboForma(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600">
                  <option value="pix">Pix</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao">Cartão</option>
                  <option value="transferencia">Transferência bancária</option>
                  <option value="boleto">Boleto</option>
                  <option value="faturado">Faturado</option>
                </select>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Data do recebimento</p>
                <input type="date" value={reciboData} onChange={e => setReciboData(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
              </div>
            </div>
            <button onClick={() => baixarPDF('recibo_pago')} disabled={gerando !== null || linhas.length === 0}
              className="py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
              style={{ background: '#0F6E56', color: '#fff' }}>
              {gerando === 'recibo' ? 'Gerando...' : '🧾 Baixar Recibo PDF'}
            </button>
          </div>
        )}

        {erro && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-xl">{erro}</p>}

        <p className="text-[10px] text-gray-400 text-center mt-2">
          Cadastre clientes em <Link href="/empresa/clientes" className="underline" style={{ color: '#0F6E56' }}>Clientes</Link> pra filtrar aqui.
        </p>
      </div>
    </div>
  )
}
