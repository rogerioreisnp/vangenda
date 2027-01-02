'use client'
import { lerNumero } from '@/lib/valor'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ehVanCargo } from '@/lib/tipo-veiculo'
import { responsavelParaMotorista, ROTULO_RESPONSAVEL } from '@/lib/responsavel'
import { supabase } from '@/lib/supabase'
import { repasseDoSegundo, type CamposSegundo } from '@/lib/segundo-motorista'
import { cabecalhoComLogin } from '@/lib/cabecalho-login'
import { formatarTelefoneWhatsApp } from '@/lib/telefone'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { dataHoraParaMostrar } from '@/lib/data-hora'
import { type Excedentes, temCondicoes, formatarMinutos } from '@/lib/excedentes'
import { listarAnexosMotorista } from '@/lib/anexos-motorista'
import { listarAnexosObservacoes } from '@/lib/anexos-observacoes'
import {
  type ParadaAtendimento,
  normalizarParadas, enderecoDaParada, tituloParada,
  minutosDeEspera, somaMinutosParadasEncerradas,
} from '@/lib/paradas-atendimento'
import { aceitaParadasPlanejadas, ehPorTempo, ehServicoDispose } from '@/lib/tipo-servico'

type PassageiroExtra = {
  nome: string; telefone: string; numero_voo?: string | null
  rua?: string | null; numero?: string | null; bairro?: string | null
  municipio?: string | null; cep?: string | null; referencia?: string | null
  rua_desembarque?: string | null; numero_desembarque?: string | null; bairro_desembarque?: string | null
  municipio_desembarque?: string | null; cep_desembarque?: string | null; referencia_desembarque?: string | null
}

type Corrida = {
  id: string
  origem: string | null
  destino: string | null
  data_hora: string
  data_hora_termino: string | null
  cliente_nome: string | null
  cliente_telefone: string | null
  passageiro1_nome: string | null
  nome_servico: string | null
  carga_descricao: string | null
  passageiro1_telefone: string | null
  numero_voo: string | null
  observacoes: string | null
  anexo_observacoes_url: string | null
  anexos_observacoes_urls: string[] | null
  status: string
  tipo_servico: string | null
  motorista_id: string | null
  motorista2_id: string | null
  km_inicial: number | null
  km_final: number | null
  iniciado_em: string | null
  finalizado_em: string | null
  // Toque em "Passageiro embarcou" — opcional, só transfer.
  embarcado_em: string | null
  observacao_motorista: string | null
  anexo_motorista_url: string | null
  // Varios anexos (estacionamento + pedagio + ...). JSONB no banco; a tela
  // une a essa lista o `anexo_motorista_url` legacy (pedido Julimar 2026-11-23).
  anexos_motorista_urls: string[] | null
  veiculo_atribuido: string | null
  // Prova de que a corrida chegou até o motorista. visto = ele abriu a
  // ficha; confirmado = ele tocou no botão assumindo. O gestor não fica
  // mais dependendo de "será que o push chegou?".
  motorista_visto_em: string | null
  motorista_confirmado_em: string | null
  trajetos: string[] | null
  rua: string | null; numero: string | null; bairro: string | null
  municipio: string | null; cep: string | null; referencia: string | null; complemento: string | null
  rua_desembarque: string | null; numero_desembarque: string | null; bairro_desembarque: string | null
  municipio_desembarque: string | null; cep_desembarque: string | null; referencia_desembarque: string | null; complemento_desembarque: string | null
  passageiros_adicionais: PassageiroExtra[] | null
  retorno_data: string | null
  retorno_horario: string | null
  retorno_origem: string | null
  retorno_destino: string | null
  forma_pagamento: string | null
  // Data em que o gestor espera receber o cliente — serve pra o motorista
  // saber a previsao do proprio repasse (Julimar 2026-12-08: "a data de
  // recebimento pro motorista ja ficar ciente que vai receber naquela data").
  data_prevista_pagamento: string | null
  valor_repasse_motorista: number | null
  // Status do repasse (2026-09-24) — motorista só visualiza, quem
  // marca é o gestor. Padrão 'a_pagar' até o gestor dar baixa.
  repasse_status: 'a_pagar' | 'pago' | null
  repasse_data_pago: string | null
  repasse_forma_pagamento: string | null
  // Quem paga o repasse: 'empresa' (default) ou 'cliente' (direto no fim
  // do servico, geralmente em dinheiro). Alexandre 2026-12-08.
  pagador_repasse: 'empresa' | 'cliente' | null
  // Nome da empresa contratante — resolvido pelo join `empresas(nome)`.
  // Alexandre 2026-12-08: no lugar de "Pago pela empresa" mostrar o nome
  // (AAJP Transportes, Alternativa Move, etc.) pra nao confundir o cliente.
  empresas?: { nome: string | null; tipo_operacao: string | null; mostrar_responsavel_motorista?: boolean | null } | null
  // Excedentes da contratacao (hora parada / hora extra). O motorista informa
  // os tempos; o gestor confere e lanca. Ver lib/excedentes.ts.
  excedentes: Excedentes | null
  minutos_parada: number | null
  // Paradas intermediarias com cronometro (Alexandre/Antonio 2026-12-08).
  paradas_atendimento: unknown | null
  minutos_hora_extra: number | null
}

// Minutos -> [horas, minutos] em texto pros dois campos do motorista.
function separarMinutos(total: number | null | undefined): [string, string] {
  if (total == null) return ['', '']
  return [String(Math.floor(total / 60)), String(total % 60)]
}

// Só o rótulo em texto puro — a tela do motorista não mostra o valor
// TOTAL cobrado do cliente (informação comercial da empresa), só a forma
// de pagamento (pra saber se precisa cobrar em dinheiro) e o próprio
// repasse dele. Pedido do Alexandre (ASF, Curitiba), 2026-08-14.
const FORMA_PAGAMENTO_LABEL: Record<string, string> = {
  a_definir: 'A definir', pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', faturado: 'Faturado',
}

const STATUS_META: Record<string, { bg: string; text: string; label: string }> = {
  pendente:      { bg: '#FEF3C7', text: '#92400E', label: 'Pendente' },
  confirmada:    { bg: '#EFF6FF', text: '#1D4ED8', label: 'Confirmada' },
  em_andamento:  { bg: '#E1F5EE', text: '#0F6E56', label: 'Em andamento' },
  concluida:     { bg: '#F3F4F6', text: '#6B7280', label: 'Concluída' },
  cancelada:     { bg: '#FCEBEB', text: '#A32D2D', label: 'Cancelada' },
}

export default function CorridaFicha({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [c, setC] = useState<Corrida | null>(null)
  const [loading, setLoading] = useState(true)
  const [motEmpresaId, setMotEmpresaId] = useState<string | null>(null)
  const [kmInicial, setKmInicial] = useState('')
  const [kmFinal, setKmFinal] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [novoTrajeto, setNovoTrajeto] = useState('')
  const [salvandoTrajeto, setSalvandoTrajeto] = useState(false)
  // Mensagem de erro visível quando UPDATE falha (RLS, sem permissão etc).
  // Antes falhas silenciosas faziam a UI mentir sucesso e o gestor precisava
  // ajustar tudo manualmente.
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  // Observacao do motorista (separada da observacoes do gestor) + anexo —
  // pedido do Julimar 2026-08-05: motorista quer poder avisar de algo (ex:
  // pagou estacionamento, precisa de reembolso) e anexar a nota.
  const [observacaoMotorista, setObservacaoMotorista] = useState('')
  // Anexos ja salvos no banco (legacy + array) e anexos NOVOS que o motorista
  // selecionou agora e que ainda nao subiram. Salvar une os dois.
  const [anexosExistentes, setAnexosExistentes] = useState<string[]>([])
  const [anexosNovos, setAnexosNovos] = useState<File[]>([])
  const [salvandoObs, setSalvandoObs] = useState(false)
  const [erroObs, setErroObs] = useState<string | null>(null)
  const [obsSalva, setObsSalva] = useState(false)
  const [confirmando, setConfirmando] = useState(false)

  // Tempo de espera (transfer) e horas extras (diaria) informados pelo
  // motorista — so aparece quando o gestor configurou excedentes nesta
  // contratacao (Julimar 2026-11-19).
  const [paradaH, setParadaH] = useState('')
  const [paradaM, setParadaM] = useState('')
  const [extraH, setExtraH] = useState('')
  const [extraM, setExtraM] = useState('')
  const [salvandoTempos, setSalvandoTempos] = useState(false)
  const [temposSalvos, setTemposSalvos] = useState(false)
  const [erroTempos, setErroTempos] = useState<string | null>(null)

  useEffect(() => { carregar() }, [params.id])

  async function carregar() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: motEmp } = await supabase
      .from('motoristas_empresa').select('id').eq('user_id', user.id).maybeSingle()
    if (motEmp) setMotEmpresaId(motEmp.id)

    const { data } = await supabase
      .from('corridas_empresa')
      .select('*, empresas(nome, tipo_operacao, mostrar_responsavel_motorista)')
      .eq('id', params.id)
      .maybeSingle()
    if (data) {
      // O 2º motorista vê o repasse dele no lugar do repasse do principal.
      const corrida = (motEmp && data.motorista_id !== motEmp.id && data.motorista2_id === motEmp.id
        ? { ...data, ...repasseDoSegundo(data as CamposSegundo) } : data) as Corrida
      setC(corrida)
      setObservacaoMotorista(corrida.observacao_motorista || '')
      setAnexosExistentes(listarAnexosMotorista(corrida))
      setAnexosNovos([])
      const [ph, pm] = separarMinutos(corrida.minutos_parada)
      const [eh, em] = separarMinutos(corrida.minutos_hora_extra)
      setParadaH(ph); setParadaM(pm); setExtraH(eh); setExtraM(em)

      // Carimba a primeira abertura da ficha — só na corrida dele e só uma
      // vez. É o "abriu mas não confirmou" que o gestor precisa enxergar.
      // Falha aqui não atrapalha nada: é sinal, não regra de negócio.
      if (motEmp && corrida.motorista_id === motEmp.id && !corrida.motorista_visto_em) {
        const agora = new Date().toISOString()
        supabase.from('corridas_empresa')
          .update({ motorista_visto_em: agora })
          .eq('id', corrida.id)
          .then(({ error }) => {
            if (error) console.error('[visto] falha ao registrar:', error.message)
            else setC(prev => prev ? { ...prev, motorista_visto_em: agora } : prev)
          })
      }
    }
    setLoading(false)
  }

  async function confirmarRecebimento() {
    if (!c) return
    setConfirmando(true)
    setErroAcao(null)
    const agora = new Date().toISOString()
    const { data, error } = await supabase.from('corridas_empresa')
      .update({ motorista_confirmado_em: agora })
      .eq('id', c.id)
      .select('id')
    setConfirmando(false)
    if (error) { setErroAcao(`Erro ao confirmar: ${error.message}`); return }
    if (!data || data.length === 0) {
      setErroAcao('Sem permissão pra confirmar este atendimento.')
      return
    }
    setC({ ...c, motorista_confirmado_em: agora })
  }

  // Avisa o gestor no celular. Se falhar, o atendimento segue normal.
  async function avisarGestor(etapa: 'iniciou' | 'embarcou' | 'finalizou') {
    if (!c || c.empresas?.tipo_operacao === 'rota_fixa') return
    try {
      await fetch('/api/notificar-gestor', {
        method: 'POST',
        headers: await cabecalhoComLogin(),
        body: JSON.stringify({ corrida_id: c.id, etapa }),
        keepalive: true,
      })
    } catch (e) { console.error('[avisar gestor]', e) }
  }

  async function marcarEmbarque(embarcou: boolean) {
    if (!c) return
    setSalvando(true)
    setErroAcao(null)
    const quando = embarcou ? new Date().toISOString() : null
    const { data, error } = await supabase.from('corridas_empresa')
      .update({ embarcado_em: quando })
      .eq('id', c.id)
      .select('id')
    setSalvando(false)
    if (error) { setErroAcao(`Erro ao registrar o embarque: ${error.message}`); return }
    if (!data || data.length === 0) { setErroAcao('Sem permissão pra registrar o embarque neste atendimento.'); return }
    setC(prev => prev ? { ...prev, embarcado_em: quando } : prev)
    if (embarcou) avisarGestor('embarcou')
  }

  // Tratamento de erro sempre — sem isso, RLS bloqueando (motorista sem
  // policy pra UPDATE em corridas_empresa) fazia a UI fingir sucesso e o
  // banco não atualizava. Motorista via "Concluída" mas gestor via
  // "Confirmada". Julimar reportou esse cenário 2026-07-17.
  async function iniciarCorrida() {
    if (!c) return
    const km = lerNumero(kmInicial)
    if (isNaN(km) || km < 0) return
    setSalvando(true)
    setErroAcao(null)
    const agora = new Date().toISOString()
    const { data, error } = await supabase.from('corridas_empresa')
      .update({ status: 'em_andamento', km_inicial: km, iniciado_em: agora })
      .eq('id', c.id)
      .select('id')
    setSalvando(false)
    if (error) { setErroAcao(`Erro ao iniciar: ${error.message}`); return }
    if (!data || data.length === 0) {
      setErroAcao('Sem permissão pra iniciar este atendimento. Confirme com o gestor que ele está atribuído a você e que a migration RLS foi rodada.')
      return
    }
    setC({ ...c, status: 'em_andamento', km_inicial: km, iniciado_em: agora })
    avisarGestor('iniciou')
  }

  async function finalizarCorrida() {
    if (!c) return
    const km = lerNumero(kmFinal)
    if (isNaN(km) || km < 0) return
    if (c.km_inicial != null && km < c.km_inicial) return
    setSalvando(true)
    setErroAcao(null)
    const agora = new Date().toISOString()
    const { data, error } = await supabase.from('corridas_empresa')
      .update({ status: 'concluida', km_final: km, finalizado_em: agora })
      .eq('id', c.id)
      .select('id')
    setSalvando(false)
    if (error) { setErroAcao(`Erro ao finalizar: ${error.message}`); return }
    if (!data || data.length === 0) {
      setErroAcao('Sem permissão pra finalizar este atendimento. Confirme com o gestor que ele está atribuído a você.')
      return
    }
    setC({ ...c, status: 'concluida', km_final: km, finalizado_em: agora })
    avisarGestor('finalizou')
  }

  async function adicionarTrajeto() {
    if (!c || !novoTrajeto.trim()) return
    setSalvandoTrajeto(true)
    setErroAcao(null)
    const atuais = Array.isArray(c.trajetos) ? c.trajetos : []
    const novos = [...atuais, novoTrajeto.trim()]
    const { data, error } = await supabase.from('corridas_empresa')
      .update({ trajetos: novos }).eq('id', c.id).select('id')
    setSalvandoTrajeto(false)
    if (error) { setErroAcao(`Erro ao adicionar trajeto: ${error.message}`); return }
    if (!data || data.length === 0) {
      setErroAcao('Sem permissão pra adicionar trajeto neste atendimento.')
      return
    }
    setC({ ...c, trajetos: novos })
    setNovoTrajeto('')
  }

  async function salvarTempos() {
    if (!c) return
    const cond = c.excedentes?.condicoes
    const minutos = (h: string, m: string) => (parseInt(h) || 0) * 60 + (parseInt(m) || 0)
    const patch: { minutos_parada?: number; minutos_hora_extra?: number } = {}
    if (Number(cond?.valor_hora_parada) > 0) patch.minutos_parada = minutos(paradaH, paradaM)
    if (Number(cond?.valor_hora_extra) > 0) patch.minutos_hora_extra = minutos(extraH, extraM)
    setSalvandoTempos(true)
    setErroTempos(null)
    setTemposSalvos(false)
    const { data, error } = await supabase.from('corridas_empresa')
      .update(patch).eq('id', c.id).select('id')
    setSalvandoTempos(false)
    if (error) { setErroTempos(`Erro ao salvar: ${error.message}`); return }
    if (!data || data.length === 0) { setErroTempos('Sem permissão pra salvar neste atendimento.'); return }
    setC({ ...c, ...patch })
    setTemposSalvos(true)
    setTimeout(() => setTemposSalvos(false), 3000)
  }

  async function salvarObservacaoMotorista() {
    if (!c) return
    setSalvandoObs(true)
    setErroObs(null)
    setObsSalva(false)

    // Sobe os anexos NOVOS em paralelo. Cada arquivo vira uma url nova; a
    // lista final e a juncao dos que ja estavam + os novos. Uploads novos
    // nao sobrescrevem os antigos (Julimar 2026-11-23).
    const uploads = await Promise.all(anexosNovos.map(async (file, i) => {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      // Date.now() + i pra garantir nome unico mesmo em cliques rapidos.
      const path = `${c.id}/${Date.now()}-${i}.${ext}`
      const { error: errUp } = await supabase.storage
        .from('anexos-motorista')
        .upload(path, file, { contentType: file.type, upsert: false })
      if (errUp) return { ok: false as const, err: errUp.message, nome: file.name }
      const { data: pub } = supabase.storage.from('anexos-motorista').getPublicUrl(path)
      return { ok: true as const, url: pub.publicUrl }
    }))
    const falha = uploads.find(u => !u.ok)
    if (falha && !falha.ok) {
      setSalvandoObs(false)
      setErroObs(`Erro ao enviar o anexo "${falha.nome}": ${falha.err}`)
      return
    }
    const urlsNovas = uploads.filter((u): u is { ok: true; url: string } => u.ok).map(u => u.url)
    const anexosFinais = [...anexosExistentes, ...urlsNovas]

    // Sempre grava na coluna nova e zera a legacy. Se a coluna antiga tinha
    // valor, ele ja esta dentro de `anexosExistentes` (via listarAnexos).
    const patch = {
      observacao_motorista: observacaoMotorista.trim() || null,
      anexos_motorista_urls: anexosFinais.length > 0 ? anexosFinais : null,
      anexo_motorista_url: null,
    }
    const { data, error } = await supabase.from('corridas_empresa')
      .update(patch).eq('id', c.id).select('id')
    setSalvandoObs(false)
    if (error) { setErroObs(`Erro ao salvar: ${error.message}`); return }
    if (!data || data.length === 0) {
      setErroObs('Sem permissão pra salvar neste atendimento.')
      return
    }
    setC({ ...c, ...patch })
    setAnexosExistentes(anexosFinais)
    setAnexosNovos([])
    setObsSalva(true)
    setTimeout(() => setObsSalva(false), 3000)
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <p className="text-xs text-gray-400">Carregando ficha...</p>
      </div>
    )
  }

  if (!c) {
    return (
      <div className="min-h-dvh px-4 py-8 flex flex-col items-center gap-3">
        <p className="text-3xl">😕</p>
        <p className="text-sm font-bold text-gray-800">Atendimento não encontrado</p>
        <Link href="/motorista/agenda" className="text-xs font-semibold" style={{ color: '#0F6E56' }}>
          Voltar para agenda
        </Link>
      </div>
    )
  }

  // Verifica se essa corrida está atribuída a este motorista.
  // Segurança: RLS já impede acesso a corridas de outra empresa, mas dentro
  // da mesma empresa o motorista pode ver corridas atribuídas a outros.
  // Aqui só bloqueia o botão de ação (nada de finalizar corrida de colega).
  const eDele = motEmpresaId != null && c.motorista_id === motEmpresaId
  const eSegundo = !eDele && motEmpresaId != null && c.motorista2_id === motEmpresaId

  const st = STATUS_META[c.status] ?? { bg: '#F3F4F6', text: '#6B7280', label: c.status }
  const ehDispose = ehServicoDispose(c.tipo_servico)
  // Passageiro 1 (quem viaja) e o Solicitante (quem contratou/pediu) sao
  // pessoas diferentes quando o form tem os dois preenchidos. So cai no
  // cliente_nome/cliente_telefone (dados do solicitante) quando NAO existe
  // passageiro1_nome — reservas antigas, ou caso em que o solicitante e o
  // proprio passageiro. Antes o telefone caia no fallback sozinho: nome do
  // passageiro (Isabela) aparecia com o telefone do solicitante embaixo,
  // como se fosse dela — reportado pelo Julimar, 2026-08-05.
  // ATUALIZACAO 2026-08-12: sem passageiro informado, o motorista nao ve NEM o
  // nome NEM o telefone do solicitante. O solicitante costuma ser o cliente
  // comercial da empresa (agencia de turismo, hotel) — dar esse contato pro
  // motorista permitiria ele fechar direto e passar por cima de quem repassou
  // a corrida. Palavras do Rogerio: "tem coisa que e sigilosa". Quando falta o
  // passageiro, o motorista fala com a empresa, nao com o cliente dela.
  const semPassageiroProprio = !c.passageiro1_nome
  const passageiro1 = c.passageiro1_nome || 'Passageiro a confirmar'
  const soCarga = semPassageiroProprio && (!!c.carga_descricao || ehVanCargo(c.veiculo_atribuido))
  const tel1 = semPassageiroProprio ? null : c.passageiro1_telefone
  // So aparece se a empresa ligou a opcao em Configuracoes.
  const responsavel = c.empresas?.tipo_operacao === 'rota_fixa' ? null
    : responsavelParaMotorista(c, c.empresas?.mostrar_responsavel_motorista)

  return (
    <div className="pb-6">
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={() => router.back()} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
        <div className="flex-1">
          <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">Ficha do atendimento</p>
        </div>
        <span className="text-[10px] font-semibold px-2 py-1 rounded-full"
          style={{ background: st.bg, color: st.text }}>
          {st.label}
        </span>
      </div>

      <div className="px-4 py-4 flex flex-col gap-3">

        {/* Confirmação de recebimento — fica no topo porque é a primeira
            coisa que o gestor espera. Enquanto não confirmar, ele vê
            "aguardando" do lado dele e sabe que precisa ligar. Só aparece
            em corrida ativa: confirmar depois de concluída não serve. */}
        {eDele && c.status !== 'cancelada' && c.status !== 'concluida' && (
          c.motorista_confirmado_em ? (
            <div className="rounded-2xl px-4 py-3 border" style={{ background: '#E1F5EE', borderColor: '#9FE1CB' }}>
              <p className="text-xs font-semibold" style={{ color: '#085041' }}>
                ✓ Você confirmou este atendimento às {format(new Date(c.motorista_confirmado_em), 'HH:mm')}h
              </p>
            </div>
          ) : (
            <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
              <p className="text-xs" style={{ color: '#92400E' }}>
                Avise que você recebeu este atendimento — assim o gestor não precisa
                ligar pra saber se chegou.
              </p>
              <button onClick={confirmarRecebimento} disabled={confirmando}
                className="w-full py-3 rounded-xl text-sm font-bold disabled:opacity-40"
                style={{ background: '#0F6E56', color: '#fff' }}>
                {confirmando ? 'Confirmando…' : '✓ Confirmar que recebi'}
              </button>
            </div>
          )
        )}

        {/* Rota */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          {c.nome_servico && <p className="text-lg font-bold break-words" style={{ color: '#0F6E56' }}>{c.nome_servico}</p>}
          {ehDispose ? (
            <p className="text-base font-bold text-gray-800">
              📍 {c.origem}{c.destino ? ` → ${c.destino}` : ''}
            </p>
          ) : (
            <p className="text-base font-bold text-gray-800">
              {c.origem || '—'} → {c.destino || '—'}
            </p>
          )}
          <p className="text-sm text-gray-600 mt-1">
            {ehDispose ? '▶️ Início: ' : '📅 '}
            {format(dataHoraParaMostrar(c.data_hora), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
          </p>
          {c.data_hora_termino && (
            <p className="text-sm text-gray-600">
              ⏹️ Término previsto: {format(dataHoraParaMostrar(c.data_hora_termino), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
            </p>
          )}
          {c.numero_voo && (
            <p className="text-sm text-gray-600 mt-1">✈️ Voo: {c.numero_voo}</p>
          )}
          {c.veiculo_atribuido && (
            <p className="text-sm text-gray-600 mt-1">🚐 Veículo: <strong>{c.veiculo_atribuido}</strong></p>
          )}
          {c.forma_pagamento && (
            <p className="text-sm text-gray-600 mt-1">
              💳 Pagamento: <strong>{FORMA_PAGAMENTO_LABEL[c.forma_pagamento] ?? c.forma_pagamento}</strong>
              {c.data_prevista_pagamento && c.repasse_status !== 'pago' && (
                <>
                  {' · '}
                  <span style={{ color: '#92400E' }}>
                    🕐 previsão: {c.data_prevista_pagamento.split('-').reverse().join('/')}
                  </span>
                </>
              )}
            </p>
          )}
          {!c.forma_pagamento && c.data_prevista_pagamento && c.repasse_status !== 'pago' && (
            <p className="text-sm mt-1" style={{ color: '#92400E' }}>
              🕐 Previsão de recebimento: <strong>{c.data_prevista_pagamento.split('-').reverse().join('/')}</strong>
            </p>
          )}
          {c.valor_repasse_motorista != null && Number(c.valor_repasse_motorista) > 0 && (
            <>
              <p className="text-sm text-gray-600 mt-1">
                💰 Seu repasse: <strong>R$ {c.valor_repasse_motorista.toFixed(2).replace('.', ',')}</strong>
              </p>
              <p className="text-xs mt-0.5" style={{ color: c.pagador_repasse === 'cliente' ? '#92400E' : '#6B7280' }}>
                {c.pagador_repasse === 'cliente'
                  ? '🤝 Pago direto pelo cliente'
                  : `🏢 Pago por ${c.empresas?.nome || 'a empresa'}`}
              </p>
              {/* Status do repasse — quem marca "pago" é o gestor
                  (2026-09-24). Motorista só visualiza. */}
              {c.repasse_status === 'pago' ? (
                <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: '#F0FDF4', color: '#166534' }}>
                  ✓ Recebido{c.repasse_data_pago ? ` em ${c.repasse_data_pago.split('-').reverse().join('/')}` : ''}
                  {c.repasse_forma_pagamento && ` · ${
                    c.repasse_forma_pagamento === 'pix' ? 'Pix'
                    : c.repasse_forma_pagamento === 'dinheiro' ? 'Dinheiro'
                    : c.repasse_forma_pagamento === 'transferencia' ? 'Transferência'
                    : c.repasse_forma_pagamento === 'cartao' ? 'Cartão'
                    : c.repasse_forma_pagamento
                  }`}
                </span>
              ) : (
                <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: '#FEF3C7', color: '#92400E' }}>
                  🕐 Repasse a receber
                </span>
              )}
            </>
          )}
          {c.retorno_data && (
            <div className="mt-2 rounded-xl px-3 py-2" style={{ background: '#EEEDFE' }}>
              <p className="text-xs font-semibold" style={{ color: '#3C3489' }}>🔁 Volta</p>
              <p className="text-sm text-gray-700">
                {c.retorno_data.slice(8, 10)}/{c.retorno_data.slice(5, 7)}/{c.retorno_data.slice(0, 4)}
                {c.retorno_horario ? ` às ${c.retorno_horario.slice(0, 5)}` : ''}
              </p>
              {c.retorno_origem && c.retorno_destino && (
                <p className="text-xs text-gray-500 mt-1">{c.retorno_origem} → {c.retorno_destino}</p>
              )}
            </div>
          )}
        </div>

        {/* Endereço de embarque estruturado */}
        <BlocoEndereco titulo="📍 Endereço de embarque"
          rua={c.rua} numero={c.numero} bairro={c.bairro}
          municipio={c.municipio} cep={c.cep} referencia={c.referencia} complemento={c.complemento}
          fallback={c.origem} semMapa={ehPorTempo(c.tipo_servico) && /di[áa]ria|disposi|\d+ ?h/i.test(c.origem || '')} />

        {/* Paradas intermediarias — planejadas pelo gestor OU adicionadas
            pelo motorista. Cronometro por parada: motorista aperta "Iniciar"
            ao chegar e "Encerrar" ao sair; o sistema soma todo o tempo e
            grava em minutos_parada (vai pra hora parada dos excedentes).
            Alexandre 2026-12-08 (planejar) + Antonio via Julimar (cronometro). */}
        {eDele && aceitaParadasPlanejadas(c.tipo_servico) && (
          <BlocoParadasMotorista c={c} onPatch={patch => setC(prev => prev ? { ...prev, ...patch } : prev)} />
        )}
        {!eDele && (() => {
          const paradas = normalizarParadas((c as any).paradas_atendimento)
          if (paradas.length === 0) return null
          return (
            <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                🔸 Paradas pelo caminho ({paradas.length})
              </p>
              {paradas.map((p, i) => {
                const end = enderecoDaParada(p)
                const min = minutosDeEspera(p)
                return (
                  <div key={i} className="rounded-xl p-3 flex flex-col gap-1.5" style={{ background: '#F5F9FF', border: '1px solid #BFDBFE' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-800">
                        {i + 1}. {tituloParada(p, i)}
                      </span>
                      {p.horario && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{ background: '#DBEAFE', color: '#1D4ED8' }}>
                          🕐 {p.horario}
                        </span>
                      )}
                    </div>
                    {end && end !== tituloParada(p, i) && (
                      <p className="text-xs text-gray-600">{end}</p>
                    )}
                    {p.inicio_espera && p.fim_espera && (
                      <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>
                        ✓ Esperou {formatarMinutos(min)}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })()}

        {/* Endereço de desembarque estruturado */}
        <BlocoEndereco titulo="🏁 Endereço de desembarque"
          rua={c.rua_desembarque} numero={c.numero_desembarque} bairro={c.bairro_desembarque}
          municipio={c.municipio_desembarque} cep={c.cep_desembarque} referencia={c.referencia_desembarque} complemento={c.complemento_desembarque}
          fallback={c.destino} />

        {/* Trajetos (diária / city tour) */}
        {ehDispose && (() => {
          const trajetos = Array.isArray(c.trajetos) ? c.trajetos : []
          return (
            <div className="rounded-2xl p-4 flex flex-col gap-2" style={{ background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
              <p className="text-xs font-semibold" style={{ color: '#166534' }}>
                🗺️ Trajetos{trajetos.length > 0 ? ` (${trajetos.length})` : ''}
              </p>
              {trajetos.length === 0 && (
                <p className="text-xs text-gray-500 italic">Adicione conforme os locais forem sendo visitados.</p>
              )}
              {trajetos.length > 0 && (
                <ol className="text-sm text-gray-700 flex flex-col gap-1" style={{ paddingLeft: '18px', listStyleType: 'decimal' }}>
                  {trajetos.map((t, i) => <li key={i}>{t}</li>)}
                </ol>
              )}
              {eDele && c.status === 'em_andamento' && (
                <div className="flex gap-2 mt-1">
                  <input value={novoTrajeto}
                    onChange={e => setNovoTrajeto(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && novoTrajeto.trim()) { e.preventDefault(); adicionarTrajeto() } }}
                    placeholder="Ex: Restaurante Fasano, Shopping..."
                    className="campo-input flex-1"
                    style={{ fontSize: '13px' }} />
                  <button type="button"
                    onClick={adicionarTrajeto}
                    disabled={salvandoTrajeto || !novoTrajeto.trim()}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40"
                    style={{ background: '#166534' }}>
                    {salvandoTrajeto ? 'Salvando…' : '+ Adicionar'}
                  </button>
                </div>
              )}
            </div>
          )
        })()}

        {/* Passageiro 1 */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{soCarga ? '📦 Carga' : '🧍 Passageiro 1'}</p>
          {(soCarga || c.carga_descricao) && (
            <p className="text-sm font-semibold text-gray-800 whitespace-pre-wrap break-words">
              {soCarga ? '' : '📦 '}{c.carga_descricao || 'A confirmar com a empresa'}
            </p>
          )}
          {soCarga ? null : semPassageiroProprio ? (
            <div className="rounded-xl px-3 py-2" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
              <p className="text-sm font-semibold" style={{ color: '#92400E' }}>⏳ Passageiro a confirmar</p>
              <p className="text-[11px] mt-0.5" style={{ color: '#B45309' }}>
                O nome ainda não foi informado. Confirme com a empresa antes de sair.
              </p>
            </div>
          ) : (
            <p className="text-sm font-semibold text-gray-800">{passageiro1}</p>
          )}
          {tel1 && (
            <a href={`tel:${tel1}`} className="text-sm" style={{ color: '#0F6E56' }}>
              📞 {tel1}
            </a>
          )}
          {tel1 && (
            <a href={waLink(tel1, passageiro1, c)}
              target="_blank" rel="noopener noreferrer"
              className="mt-1 py-2 rounded-xl text-white text-xs font-semibold text-center"
              style={{ background: '#25D366' }}>
              💬 Chamar no WhatsApp
            </a>
          )}
        </div>

        {responsavel && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">🙋 {ROTULO_RESPONSAVEL}</p>
            <p className="text-sm font-semibold text-gray-800">{responsavel.nome}</p>
            {responsavel.telefone && (
              <a href={`tel:${responsavel.telefone}`} className="text-sm" style={{ color: '#0F6E56' }}>
                📞 {responsavel.telefone}
              </a>
            )}
            {responsavel.telefone && (
              <a href={waLink(responsavel.telefone, responsavel.nome, c)}
                target="_blank" rel="noopener noreferrer"
                className="mt-1 py-2 rounded-xl text-white text-xs font-semibold text-center"
                style={{ background: '#25D366' }}>
                💬 Chamar no WhatsApp
              </a>
            )}
          </div>
        )}

        {/* Passageiros adicionais */}
        {c.passageiros_adicionais && c.passageiros_adicionais.length > 0 && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">👥 Mais passageiros</p>
            {c.passageiros_adicionais.map((p, i) => (
              <div key={i} className="rounded-xl border border-gray-100 p-3" style={{ background: '#f9f9f7' }}>
                <p className="text-sm font-semibold text-gray-800">Passageiro {i + 2}: {p.nome || 'Sem nome'}</p>
                {p.telefone && (
                  <a href={`tel:${p.telefone}`} className="text-sm block mt-1" style={{ color: '#0F6E56' }}>
                    📞 {p.telefone}
                  </a>
                )}
                {p.numero_voo && <p className="text-xs text-gray-500 mt-1">✈️ Voo: {p.numero_voo}</p>}
                {(p.rua || p.bairro) && (
                  <p className="text-xs text-gray-600 mt-1">
                    📍 {formatEnd({ rua: p.rua, numero: p.numero, bairro: p.bairro, municipio: p.municipio, referencia: p.referencia })}
                  </p>
                )}
                {(p.rua_desembarque || p.bairro_desembarque) && (
                  <p className="text-xs text-gray-600">
                    🏁 {formatEnd({ rua: p.rua_desembarque, numero: p.numero_desembarque, bairro: p.bairro_desembarque, municipio: p.municipio_desembarque, referencia: p.referencia_desembarque })}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {(() => {
          const ax = listarAnexosObservacoes(c)
          if (!c.observacoes && ax.length === 0) return null
          return (
            <div className="bg-white rounded-2xl p-4 border border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">📝 Observações</p>
              {c.observacoes && <p className="text-sm text-gray-700 whitespace-pre-wrap">{c.observacoes}</p>}
              {ax.map((url, i) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                  className="text-xs font-semibold mt-1 mr-3 inline-block" style={{ color: '#0F6E56' }}>
                  📎 Anexo{ax.length > 1 ? ` ${i + 1}` : ''}
                </a>
              ))}
            </div>
          )
        })()}

        {/* Observacao do motorista + anexo — separado da observacoes do
            gestor acima. Uso tipico: "paguei estacionamento, preciso de
            reembolso" + foto da notinha (pedido Julimar 2026-08-05). Só
            quem está atribuído pode editar; outros veem em modo leitura. */}
        {eDele ? (
          <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">🧾 Sua observação pro gestor</p>
            <p className="text-xs text-gray-400 -mt-1">
              Ex: "Paguei R$ 15 de estacionamento, preciso de reembolso" — anexe a nota se tiver.
            </p>
            <textarea value={observacaoMotorista} onChange={e => setObservacaoMotorista(e.target.value)}
              placeholder="Escreva aqui sua observação..."
              className="campo-input" rows={3} style={{ resize: 'vertical' }} />

            {/* Anexos ja enviados — cada um com "Ver" e "Remover". O remover
                nao apaga do bucket, so tira da lista; se precisar voltar, so
                anexar de novo. Antes era UMA url so e cada upload novo
                sobrescrevia (Julimar 2026-11-23: 2 estacionamentos no dia). */}
            {anexosExistentes.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Anexos enviados</p>
                {anexosExistentes.map((url, i) => (
                  <div key={url} className="flex items-center gap-2 rounded-xl px-3 py-2 border border-gray-200">
                    <a href={url} target="_blank" rel="noopener noreferrer"
                      className="flex-1 min-w-0 text-xs font-semibold truncate" style={{ color: '#0F6E56' }}>
                      📎 Anexo {i + 1}
                    </a>
                    <button type="button"
                      onClick={() => setAnexosExistentes(a => a.filter((_, j) => j !== i))}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold"
                      style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                      ✕ Remover
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Fila de anexos NOVOS (selecionados agora, antes de salvar). Dá
                pra remover um da fila sem precisar recomeçar. */}
            {anexosNovos.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Novos (serão enviados ao salvar)</p>
                {anexosNovos.map((file, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-xl px-3 py-2 border border-gray-200" style={{ background: '#F0FDF4' }}>
                    <span className="flex-1 min-w-0 text-xs text-gray-700 truncate">📎 {file.name}</span>
                    <button type="button"
                      onClick={() => setAnexosNovos(a => a.filter((_, j) => j !== i))}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold"
                      style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Botao de adicionar: input multiple pra escolher varios de uma
                vez. Cada clique ACUMULA na fila, nao substitui. */}
            <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer"
              style={{ background: '#f9fafb', color: '#374151', borderColor: '#e5e7eb' }}>
              📎 {anexosExistentes.length + anexosNovos.length > 0 ? 'Adicionar outro anexo' : 'Anexar foto ou PDF'}
              <input type="file" accept="image/*,.pdf" multiple className="hidden"
                onChange={e => {
                  const novos = Array.from(e.target.files || [])
                  if (novos.length > 0) setAnexosNovos(a => [...a, ...novos])
                  e.target.value = ''
                }} />
            </label>
            {erroObs && <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ {erroObs}</p>}
            {obsSalva && <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>✓ Salvo!</p>}
            <button onClick={salvarObservacaoMotorista} disabled={salvandoObs}
              className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-40"
              style={{ background: '#0F6E56', color: '#fff' }}>
              {salvandoObs ? 'Salvando…' : '✓ Salvar observação'}
            </button>
          </div>
        ) : (() => {
          const anexos = listarAnexosMotorista(c)
          if (!c.observacao_motorista && anexos.length === 0) return null
          return (
            <div className="bg-white rounded-2xl p-4 border border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">🧾 Observação do motorista</p>
              {c.observacao_motorista && <p className="text-sm text-gray-700 whitespace-pre-wrap">{c.observacao_motorista}</p>}
              {anexos.map((url, i) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer"
                  className="text-xs font-semibold mt-1 mr-3 inline-block" style={{ color: '#0F6E56' }}>
                  📎 Anexo{anexos.length > 1 ? ` ${i + 1}` : ''}
                </a>
              ))}
            </div>
          )
        })()}

        {/* KM inicial/final — bloco expostivo. Horario junto do KM e o
            horario REAL de quando o motorista apertou Iniciar/Finalizar
            (iniciado_em/finalizado_em), diferente do horario agendado do
            atendimento — reportado pelo Julimar, 2026-08-05: KM final
            aparecia sem nenhum horario junto. */}
        {(c.km_inicial != null || c.km_final != null) && (
          <div className="rounded-2xl p-3" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
            <p className="text-xs font-semibold mb-1" style={{ color: '#1D4ED8' }}>🛞 Quilometragem</p>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">
                Inicial: <strong>{c.km_inicial != null ? String(c.km_inicial).replace('.', ',') : '—'}</strong>
                {c.iniciado_em && <span className="text-xs text-gray-400"> ({format(new Date(c.iniciado_em), 'HH:mm')}h)</span>}
              </span>
              <span className="text-gray-600">
                Final: <strong>{c.km_final != null ? String(c.km_final).replace('.', ',') : '—'}</strong>
                {c.finalizado_em && <span className="text-xs text-gray-400"> ({format(new Date(c.finalizado_em), 'HH:mm')}h)</span>}
              </span>
            </div>
            {c.km_inicial != null && c.km_final != null && c.km_final >= c.km_inicial && (
              <p className="text-sm font-bold mt-1" style={{ color: '#1D4ED8' }}>
                Total: {(c.km_final - c.km_inicial).toFixed(1).replace('.', ',')} km
              </p>
            )}
          </div>
        )}

        {/* Tempo de espera / horas extras — so quando o gestor configurou
            excedentes nesta contratacao. O motorista NAO ve valores em R$
            (informacao comercial da empresa), so a tolerancia/franquia. */}
        {eDele && (c.status === 'em_andamento' || c.status === 'concluida') && temCondicoes(c.excedentes?.condicoes) && (() => {
          const cond = c.excedentes!.condicoes!
          const usaParada = Number(cond.valor_hora_parada) > 0
          const usaExtra = Number(cond.valor_hora_extra) > 0
          if (!usaParada && !usaExtra) return null
          const duracao = c.iniciado_em && c.finalizado_em
            ? Math.round((new Date(c.finalizado_em).getTime() - new Date(c.iniciado_em).getTime()) / 60000)
            : null
          const campos = (h: string, setH: (v: string) => void, m: string, setM: (v: string) => void) => (
            <div className="flex items-center gap-2">
              <input type="number" min={0} inputMode="numeric" value={h} onChange={e => setH(e.target.value)}
                placeholder="0" className="campo-input" style={{ width: 72 }} />
              <span className="text-sm text-gray-500">h</span>
              <input type="number" min={0} max={59} inputMode="numeric" value={m} onChange={e => setM(e.target.value)}
                placeholder="0" className="campo-input" style={{ width: 72 }} />
              <span className="text-sm text-gray-500">min</span>
            </div>
          )
          return (
            <div className="rounded-2xl p-4 flex flex-col gap-3" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#92400E' }}>⏱ Tempo extra deste atendimento</p>
              {usaParada && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-sm font-medium text-gray-700">Tempo total de espera (hora parada)</p>
                  <p className="text-xs text-gray-500">
                    Informe quanto tempo você esperou no total.
                    {Number(cond.tolerancia_min) > 0 ? ` A tolerância desta contratação é de ${formatarMinutos(Number(cond.tolerancia_min))}.` : ''}
                  </p>
                  {campos(paradaH, setParadaH, paradaM, setParadaM)}
                </div>
              )}
              {usaExtra && (
                <div className="flex flex-col gap-1.5">
                  <p className="text-sm font-medium text-gray-700">Horas extras</p>
                  <p className="text-xs text-gray-500">
                    Informe só o tempo que passou da franquia.
                    {cond.franquia_horas != null ? ` Franquia contratada: ${cond.franquia_horas}h.` : ''}
                    {duracao != null ? ` Duração registrada (início → fim): ${formatarMinutos(duracao)}.` : ''}
                  </p>
                  {campos(extraH, setExtraH, extraM, setExtraM)}
                </div>
              )}
              {erroTempos && <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ {erroTempos}</p>}
              {temposSalvos && <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>✓ Salvo! O gestor confere e lança no atendimento.</p>}
              <button onClick={salvarTempos} disabled={salvandoTempos}
                className="w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-40"
                style={{ background: '#B45309', color: '#fff' }}>
                {salvandoTempos ? 'Salvando…' : '✓ Salvar tempo'}
              </button>
            </div>
          )
        })()}

        {/* Botões de ação — só pra motorista atribuído */}
        {eDele && c.status === 'confirmada' && (() => {
          const kmI = lerNumero(kmInicial)
          const kmValido = !isNaN(kmI) && kmI >= 0
          return (
            <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
              <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>🛞 KM inicial <span className="font-normal text-gray-500">— obrigatório para iniciar</span></p>
              <input type="number" step="0.1" min={0}
                value={kmInicial}
                onChange={e => setKmInicial(e.target.value)}
                placeholder="Ex: 45230.5"
                className="campo-input" />
              <button
                onClick={iniciarCorrida}
                disabled={salvando || !kmValido}
                className="w-full py-3.5 rounded-xl text-sm font-bold border disabled:opacity-40"
                style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                {salvando ? 'Salvando…' : !kmValido ? 'Informe o KM inicial' : '▶️ Iniciar atendimento'}
              </button>
            </div>
          )
        })()}

        {/* Erro visível — se o UPDATE falhou por RLS/permissão/rede, o
            motorista precisa saber. Antes falhava silenciosamente e a UI
            fingia sucesso. */}
        {erroAcao && (
          <div className="rounded-2xl px-4 py-3 border" style={{ background: '#FEF2F2', borderColor: '#FECACA' }}>
            <p className="text-xs" style={{ color: '#B91C1C' }}>⚠️ {erroAcao}</p>
          </div>
        )}

        {eDele && c.status === 'em_andamento' && c.empresas?.tipo_operacao !== 'rota_fixa' && (
          c.embarcado_em ? (
            <div className="rounded-2xl px-4 py-3 border flex items-center justify-between gap-3" style={{ background: '#E1F5EE', borderColor: '#9FE1CB' }}>
              <p className="text-sm font-semibold" style={{ color: '#085041' }}>
                ✓ Passageiro embarcou às {format(new Date(c.embarcado_em), 'HH:mm')}h
              </p>
              <button onClick={() => marcarEmbarque(false)} disabled={salvando}
                className="text-xs underline py-2 px-1 disabled:opacity-40" style={{ color: '#085041' }}>
                Desfazer
              </button>
            </div>
          ) : (
            <button onClick={() => marcarEmbarque(true)} disabled={salvando}
              className="w-full py-3.5 rounded-2xl text-sm font-bold text-white disabled:opacity-40"
              style={{ background: '#0F6E56' }}>
              {salvando ? 'Salvando…' : '🧍 Passageiro embarcou'}
            </button>
          )
        )}

        {eDele && c.status === 'em_andamento' && (() => {
          const kmF = lerNumero(kmFinal)
          const kmValido = !isNaN(kmF) && kmF >= 0
          const kmMenor = kmValido && c.km_inicial != null && kmF < c.km_inicial
          return (
            <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
              {c.km_inicial != null && (
                <p className="text-xs text-gray-500">KM inicial: <strong>{String(c.km_inicial).replace('.', ',')}</strong></p>
              )}
              <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>🛞 KM final <span className="font-normal text-gray-500">— obrigatório para finalizar</span></p>
              <input type="number" step="0.1" min={0}
                value={kmFinal}
                onChange={e => setKmFinal(e.target.value)}
                placeholder="Ex: 45312.8"
                className="campo-input" />
              {kmMenor && (
                <p className="text-xs" style={{ color: '#DC2626' }}>⚠️ KM final não pode ser menor que o inicial.</p>
              )}
              {kmValido && !kmMenor && c.km_inicial != null && (
                <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>
                  Total: {(kmF - c.km_inicial).toFixed(1).replace('.', ',')} km
                </p>
              )}
              <button
                onClick={finalizarCorrida}
                disabled={salvando || !kmValido || kmMenor}
                className="w-full py-3.5 rounded-xl text-sm font-bold border disabled:opacity-40"
                style={{ background: '#E1F5EE', color: '#085041', borderColor: '#9FE1CB' }}>
                {salvando ? 'Salvando…' : !kmValido ? 'Informe o KM final' : kmMenor ? 'KM inválido' : '⏹️ Finalizar atendimento'}
              </button>
            </div>
          )
        })()}

        {/* Ação — pendente/concluida/cancelada mostra info */}
        {c.status === 'pendente' && (
          <div className="rounded-xl px-4 py-3 border" style={{ background: '#FEF3C7', borderColor: '#FDE68A' }}>
            <p className="text-xs" style={{ color: '#92400E' }}>
              ⏳ Este atendimento ainda está pendente de confirmação do gestor. Aguarde a confirmação para iniciar.
            </p>
          </div>
        )}

        {c.status === 'concluida' && (
          <div className="rounded-xl px-4 py-3 border" style={{ background: '#F3F4F6', borderColor: '#E5E7EB' }}>
            <p className="text-xs text-gray-500">✅ Atendimento concluído.</p>
          </div>
        )}

        {eSegundo && (
          <div className="rounded-xl px-4 py-3 border" style={{ background: '#E1F5EE', borderColor: '#9FE1CB' }}>
            <p className="text-xs" style={{ color: '#085041' }}>
              🚗 Você é o <strong>2º motorista</strong> deste atendimento. Quem inicia e finaliza é o motorista principal.
            </p>
          </div>
        )}
        {!eDele && !eSegundo && (
          <div className="rounded-xl px-4 py-3 border" style={{ background: '#FFF7ED', borderColor: '#FED7AA' }}>
            <p className="text-xs" style={{ color: '#9A3412' }}>
              ℹ️ Este atendimento não está atribuído a você. Você pode ver os dados, mas só o motorista atribuído pode iniciar/finalizar.
            </p>
          </div>
        )}
      </div>

      <style jsx>{`
        .campo-input {
          width: 100%; padding: 10px 12px; border-radius: 12px;
          border: 1px solid #e5e7eb; font-size: 16px; color: #222;
          background: #fff; outline: none;
        }
        .campo-input:focus { border-color: #0F6E56; }
      `}</style>
    </div>
  )
}

// Paradas da corrida na visao do motorista — lista + cronometro + adicionar.
// Soma dos minutos encerrados grava em minutos_parada da corrida; gestor
// usa esse valor pra calcular o excedente de hora parada.
function BlocoParadasMotorista({ c, onPatch }: {
  c: Corrida
  onPatch: (patch: Partial<Corrida>) => void
}) {
  const paradasIniciais = normalizarParadas((c as any).paradas_atendimento)
  const [paradas, setParadas] = useState<ParadaAtendimento[]>(paradasIniciais)
  const [tick, setTick] = useState(0)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  // Faz o cronometro da parada em andamento redesenhar a cada segundo
  // sem bater no banco (so quando iniciar/encerrar).
  useEffect(() => {
    const emEspera = paradas.some(p => p.inicio_espera && !p.fim_espera)
    if (!emEspera) return
    const id = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(id)
  }, [paradas])

  // Troca da corrida (ou primeira carga) — resincroniza o estado local.
  useEffect(() => {
    setParadas(normalizarParadas((c as any).paradas_atendimento))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(c as any).paradas_atendimento])

  async function salvarParadas(novas: ParadaAtendimento[]) {
    setSalvando(true)
    setErro('')
    const minTotal = somaMinutosParadasEncerradas(novas)
    const { data, error } = await supabase.from('corridas_empresa')
      .update({
        paradas_atendimento: novas.length > 0 ? novas : null,
        minutos_parada: minTotal > 0 ? minTotal : null,
      })
      .eq('id', c.id)
      .select('id')
    setSalvando(false)
    if (error) { setErro('Erro ao salvar: ' + error.message); return false }
    if (!data || data.length === 0) { setErro('Sem permissão.'); return false }
    setParadas(novas)
    onPatch({
      paradas_atendimento: novas.length > 0 ? novas : null,
      minutos_parada: minTotal > 0 ? minTotal : null,
    } as Partial<Corrida>)
    return true
  }

  const iniciar = (i: number) => salvarParadas(paradas.map((p, idx) =>
    idx === i ? { ...p, inicio_espera: new Date().toISOString(), fim_espera: null } : p))
  const encerrar = (i: number) => salvarParadas(paradas.map((p, idx) =>
    idx === i ? { ...p, fim_espera: new Date().toISOString() } : p))
  const desfazer = (i: number) => {
    if (!confirm('Apagar os horarios desta parada pra começar de novo?')) return
    salvarParadas(paradas.map((p, idx) =>
      idx === i ? { ...p, inicio_espera: null, fim_espera: null } : p))
  }
  const adicionar = () => {
    const nome = prompt('Nome ou local da parada (ex: "Aeroporto GRU", "Casa Sr. João"):') || ''
    if (!nome.trim()) return
    salvarParadas([...paradas, { descricao: nome.trim() }])
  }
  const remover = (i: number) => {
    if (!confirm('Remover esta parada?')) return
    salvarParadas(paradas.filter((_, idx) => idx !== i))
  }

  const total = somaMinutosParadasEncerradas(paradas)
  const paradaAberta = paradas.findIndex(p => p.inicio_espera && !p.fim_espera)
  void tick // forca re-render do cronometro

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
          🔸 Paradas pelo caminho ({paradas.length})
        </p>
        {total > 0 && (
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
            style={{ background: '#FEF3C7', color: '#854F0B' }}>
            Total parado: {formatarMinutos(total)}
          </span>
        )}
      </div>

      {paradas.length === 0 && (
        <p className="text-xs text-gray-500 italic">
          Nenhuma parada registrada. Toque em "+ Adicionar parada" quando parar
          em algum local pra marcar o tempo.
        </p>
      )}

      {paradas.map((p, i) => {
        const end = enderecoDaParada(p)
        const emAndamento = !!p.inicio_espera && !p.fim_espera
        const encerrada = !!p.inicio_espera && !!p.fim_espera
        const min = minutosDeEspera(p)
        return (
          <div key={i} className="rounded-xl p-3 flex flex-col gap-2"
            style={{
              background: emAndamento ? '#FEF9E7' : encerrada ? '#F0FDF4' : '#F5F9FF',
              border: `1px solid ${emAndamento ? '#FAC775' : encerrada ? '#BBF7D0' : '#BFDBFE'}`,
            }}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-800">
                  {i + 1}. {tituloParada(p, i)}
                </p>
                {end && end !== tituloParada(p, i) && (
                  <p className="text-xs text-gray-600 mt-0.5">{end}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {p.horario && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: '#DBEAFE', color: '#1D4ED8' }}>
                    🕐 {p.horario}
                  </span>
                )}
                <button onClick={() => remover(i)} disabled={salvando}
                  className="text-xs px-1.5 py-0.5 rounded disabled:opacity-40"
                  style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                  ✕
                </button>
              </div>
            </div>

            {encerrada && (
              <p className="text-sm font-semibold" style={{ color: '#166534' }}>
                ✓ Esperou {formatarMinutos(min)}
              </p>
            )}
            {emAndamento && (
              <p className="text-sm font-bold" style={{ color: '#854F0B' }}>
                ⏱ Esperando agora · {formatarMinutos(min)}
              </p>
            )}

            {end && (
              <div className="grid grid-cols-2 gap-2">
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(end)}`}
                  target="_blank" rel="noopener noreferrer"
                  className="py-1.5 rounded-xl text-white text-xs font-semibold text-center flex items-center justify-center gap-1.5"
                  style={{ background: '#4285F4' }}>
                  🗺️ Google Maps
                </a>
                <a href={`https://waze.com/ul?q=${encodeURIComponent(end)}&navigate=yes`}
                  target="_blank" rel="noopener noreferrer"
                  className="py-1.5 rounded-xl text-xs font-semibold text-center flex items-center justify-center gap-1.5"
                  style={{ background: '#33CCFF', color: '#04342C' }}>
                  🚙 Waze
                </a>
              </div>
            )}

            {!p.inicio_espera && (
              <button onClick={() => iniciar(i)}
                disabled={salvando || (paradaAberta !== -1 && paradaAberta !== i)}
                className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40"
                style={{ background: '#0F6E56' }}>
                ▶ Iniciar espera
              </button>
            )}
            {emAndamento && (
              <button onClick={() => encerrar(i)} disabled={salvando}
                className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40"
                style={{ background: '#A32D2D' }}>
                ⏹ Encerrar espera
              </button>
            )}
            {encerrada && (
              <button onClick={() => desfazer(i)} disabled={salvando}
                className="w-full py-1.5 rounded-xl text-xs font-semibold border disabled:opacity-40"
                style={{ background: '#fff', color: '#6B7280', borderColor: '#D1D5DB' }}>
                ↩ Refazer esta espera
              </button>
            )}
          </div>
        )
      })}

      <button onClick={adicionar} disabled={salvando}
        className="w-full py-2.5 rounded-xl text-xs font-semibold border disabled:opacity-40"
        style={{ background: '#F5F9FF', color: '#1D4ED8', borderColor: '#BFDBFE' }}>
        + Adicionar parada
      </button>

      {erro && <p className="text-xs" style={{ color: '#A32D2D' }}>⚠️ {erro}</p>}
    </div>
  )
}

function BlocoEndereco({ titulo, rua, numero, bairro, municipio, cep, referencia, complemento, fallback, semMapa = false }: {
  titulo: string
  rua: string | null; numero: string | null; bairro: string | null
  municipio: string | null; cep: string | null; referencia: string | null; complemento?: string | null
  fallback: string | null
  semMapa?: boolean // o texto é o nome do serviço ("Diária de 12 horas"), não um lugar
}) {
  const linhas: string[] = []
  const ruaNum = [rua, numero].filter(Boolean).join(', ')
  if (ruaNum) linhas.push(ruaNum)
  if (complemento) linhas.push(complemento)
  const bairroMun = [bairro, municipio].filter(Boolean).join(' — ')
  if (bairroMun) linhas.push(bairroMun)
  if (cep) linhas.push(`CEP: ${cep}`)
  if (referencia) linhas.push(`Ref: ${referencia}`)

  const enderecoStr = linhas.length > 0 ? linhas.join('\n') : (!semMapa && fallback || 'Não informado')
  // Complemento (ex: "Bloco B, apto 302") ajuda o motorista a achar a
  // entrada certa, mas não faz sentido mandar pro Google Maps — poluiria
  // a busca do endereço. Mesmo tratamento de CEP/Ref, exclui pelo valor.
  const enderecoParaMaps = linhas.length > 0
    ? linhas.filter(l => !l.startsWith('CEP:') && !l.startsWith('Ref:') && l !== complemento).join(', ')
    : semMapa ? null : fallback

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{titulo}</p>
      <p className="text-sm text-gray-700 whitespace-pre-wrap">{enderecoStr}</p>
      {/* Google Maps ou Waze, o motorista escolhe o app que usa (pedido
          Julimar 2026-11-05). Mesmo endereco nos dois. */}
      {enderecoParaMaps && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoParaMaps)}`}
            target="_blank" rel="noopener noreferrer"
            className="py-2 rounded-xl text-white text-xs font-semibold text-center flex items-center justify-center gap-1.5"
            style={{ background: '#4285F4' }}>
            🗺️ Google Maps
          </a>
          <a href={`https://waze.com/ul?q=${encodeURIComponent(enderecoParaMaps)}&navigate=yes`}
            target="_blank" rel="noopener noreferrer"
            className="py-2 rounded-xl text-xs font-semibold text-center flex items-center justify-center gap-1.5"
            style={{ background: '#33CCFF', color: '#04342C' }}>
            🚙 Waze
          </a>
        </div>
      )}
    </div>
  )
}

function formatEnd(e: { rua?: string | null; numero?: string | null; bairro?: string | null; municipio?: string | null; referencia?: string | null }): string {
  const ruaNum = [e.rua, e.numero].filter(Boolean).join(', ')
  const bairroMun = [e.bairro, e.municipio].filter(Boolean).join(' — ')
  const partes = [ruaNum, bairroMun].filter(Boolean).join(' · ')
  return e.referencia ? `${partes} (${e.referencia})` : partes
}

function waLink(tel: string, nome: string, c: Corrida): string {
  const t = formatarTelefoneWhatsApp(tel)
  const dataFmt = c.data_hora.slice(8, 10) + '/' + c.data_hora.slice(5, 7)
  const horaFmt = c.data_hora.slice(11, 16)
  const msg = encodeURIComponent(
    `Olá ${nome.split(' ')[0]}, sou o motorista do seu atendimento de ${dataFmt} às ${horaFmt}. Estou a caminho!`
  )
  return `https://wa.me/${t}?text=${msg}`
}
