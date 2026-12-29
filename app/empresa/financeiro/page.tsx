'use client'
import { lerNumero, lerValor, paraCampo } from '@/lib/valor'
import CampoValor from '@/components/CampoValor'
import { CampoComprovantes, VerComprovantes } from '@/components/ComprovantesDespesa'
import { apagarComprovantes, enviarComprovantes } from '@/lib/comprovantes'
import { emAberto, entrouNoPeriodo, filtroEntradas, jaPago, reais } from '@/lib/pagamento-corrida'
import { trajeto } from '@/lib/tipo-servico'
import { CATEGORIAS_DESPESA } from '@/lib/custos-corrida'
import MarcaRotagenda from '@/components/MarcaRotagenda'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { repasseTotal, visaoDoSegundo } from '@/lib/segundo-motorista'
import { buscarReceitasRotaFixa, type ReceitaAgendamento, type ReceitaEncomenda, type ReceitaCorridaRF } from '@/lib/receitas-rota-fixa'
import { format, startOfMonth, endOfMonth, subDays, addDays, startOfDay, endOfDay, addMonths, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Link from 'next/link'
import type { LinhaRepasse, LinhaReembolsoMotorista } from '@/components/RelatorioRepasseMotoristaPDF'

type Periodo = 'mes_atual' | 'ultimos_7' | 'ultimos_30' | 'personalizado'
type Aba = 'resumo' | 'receitas' | 'despesas' | 'veiculo' | 'repasse'

type CorridaFin = {
  id: string
  origem: string
  destino: string
  data_hora: string
  valor: number
  status: string
  cliente_nome: string
  // Cliente cadastrado (quem paga). `cliente_nome` guarda o solicitante, entao
  // o filtro por cliente precisa olhar tambem o nome do cadastro.
  cliente_id: string | null
  motorista_id: string | null
  valor_recebido: number | null
  status_pagamento: string | null
  data_pagamento: string | null
  data_prevista_pagamento: string | null
  numero_reserva: string | null
  motoristas_empresa: { nome: string; veiculo: string | null; placa: string | null } | null
  valor_repasse_motorista: number | null
}

// Atendimento com dinheiro que entrou no período. `entrou` pode ser só o sinal
// ou só o restante; `quitado` = terminou de ser pago dentro do período.
type CorridaRecebida = CorridaFin & { entrou: number; quitado: boolean }

type Despesa = {
  id: string
  motorista_id: string | null
  veiculo: string | null
  categoria: string
  descricao: string
  valor: number
  km_odometro: number | null
  data: string
  tipo: 'receita' | 'despesa'
  forma_pagamento: string | null
  cartao_banco?: string | null
  cartao_final?: string | null
  pix_banco?: string | null
  corrida_id?: string | null
  reembolsavel?: boolean | null
  reembolsado_em?: string | null
  // Julimar 2026-11-24: quando o MOTORISTA pagou do bolso, o valor vai pro
  // repasse dele (empresa reembolsa o motorista). `motorista_reembolsado_em`
  // fica NULL ate o Julimar dar baixa no repasse incluindo esta despesa.
  pago_por?: 'empresa' | 'motorista' | null
  motorista_reembolsado_em?: string | null
  // Caminhos na pasta privada; ver lib/comprovantes.ts.
  comprovantes?: string[] | null
}

type Motorista = {
  id: string
  nome: string
  veiculo: string | null
  placa: string | null
  status: string | null
}

// Motorista desativado continua aparecendo no historico (nomes, filtros,
// repasse) marcado assim — so nao e oferecido pra lancamento novo.
const nomeMotorista = (m: Motorista) => m.status === 'ativo' ? m.nome : `${m.nome} (desativado)`

// Numero do atendimento nas listas de receita, no mesmo formato do card da
// tela de atendimentos (Julimar 2026-11-08: "nao aparece o numero").
function SeloNumero({ c }: { c: { id: string; numero_reserva: string | null } }) {
  return (
    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full mr-1.5" style={{ background: '#F3F4F6', color: '#4B5563' }}>
      {c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`}
    </span>
  )
}

type FormDespesa = {
  tipo: 'receita' | 'despesa'
  categoria: string
  descricao: string
  valor: string
  veiculo: string
  km_odometro: string
  data: string
  motorista_id: string
  forma_pagamento: string
  cartao_banco: string
  cartao_final: string
  pix_banco: string
  corrida_id: string
  reembolsavel: boolean
  // 'empresa' (default) ou 'motorista' — define se a despesa vai pro repasse.
  pago_por: 'empresa' | 'motorista'
}

const FORM_VAZIO: FormDespesa = {
  tipo: 'despesa',
  categoria: 'combustivel',
  descricao: '',
  valor: '',
  veiculo: '',
  km_odometro: '',
  data: '',
  motorista_id: '',
  forma_pagamento: 'pix',
  cartao_banco: '',
  cartao_final: '',
  pix_banco: '',
  corrida_id: '',
  reembolsavel: false,
  pago_por: 'empresa',
}

const CATEGORIAS = CATEGORIAS_DESPESA

type CatValor = typeof CATEGORIAS[number]['valor']
const catMap = Object.fromEntries(CATEGORIAS.map(c => [c.valor, c])) as Record<string, { valor: string; label: string; emoji: string }>

const FORMA_PAGAMENTO_LABEL: Record<string, string> = { pix: '📱 Pix', cartao: '💳 Cartão', dinheiro: '💵 Dinheiro' }

const CATEGORIAS_RECEITA = [
  { valor: 'corrida_extra', label: 'Atendimento extra (fora do app)', emoji: '🚗' },
  { valor: 'gorjeta',       label: 'Gorjeta',                     emoji: '💵' },
  { valor: 'diaria',        label: 'Diária/pacote fechado',       emoji: '📦' },
  { valor: 'outros',        label: 'Outros',                      emoji: '➕' },
] as const
const catReceitaMap = Object.fromEntries(CATEGORIAS_RECEITA.map(c => [c.valor, c])) as Record<string, { valor: string; label: string; emoji: string }>

// ─── Tipos e constantes para financeiro rota_fixa ────────────────────────────

type LancamentoEmpresa = {
  id: string
  tipo: 'receita' | 'despesa'
  categoria: string
  observacao: string | null
  valor: number
  data: string | null
  created_at: string
  quilometragem: number | null
  forma_pagamento: string | null
}

type FiltroRF = 'hoje' | '7dias' | '30dias' | 'mes' | 'personalizado'

const categoriasReceitaRF = [
  { value: 'rota_diaria',       label: 'Rota diária',      emoji: '🚗' },
  { value: 'passagens_avulsas', label: 'Passagens avulsas', emoji: '💵' },
  { value: 'fretamento',        label: 'Fretamento',        emoji: '🏢' },
  { value: 'excursao',          label: 'Excursão',          emoji: '🎉' },
  { value: 'entrega',           label: 'Entrega',           emoji: '📦' },
  { value: 'outros',            label: 'Outros',            emoji: '➕' },
]

const categoriasDespesaRF = [
  // Mao de obra — sem essas categorias o gestor nao tinha onde lancar o que
  // paga a motorista/cobrador, e o lucro saia inflado (caso Elson/CE,
  // 2026-08-04: paga a equipe por DIARIA e precisava saber o lucro real).
  { value: 'repasse_motorista', label: 'Repasse / diária motorista', emoji: '🚐' },
  { value: 'equipe',            label: 'Equipe (cobrador, auxiliar)', emoji: '👥' },
  { value: 'combustivel',   label: 'Combustível',      emoji: '⛽' },
  { value: 'manutencao',    label: 'Manutenção',       emoji: '🔧' },
  { value: 'pedagio',       label: 'Pedágio',          emoji: '🛣️' },
  { value: 'estacionamento',label: 'Estacionamento',   emoji: '🅿️' },
  { value: 'alimentacao',   label: 'Alimentação',      emoji: '🍽️' },
  { value: 'hospedagem',    label: 'Hospedagem/Hotel', emoji: '🏨' },
  { value: 'financiamento', label: 'Financiamento/Parcela', emoji: '🚙' },
  { value: 'pneu',          label: 'Pneu',             emoji: '🔄' },
  { value: 'contas',        label: 'Contas',           emoji: '🧾' },
  { value: 'outros',        label: 'Outros',           emoji: '📦' },
]

// Categorias que representam mao de obra — separadas no breakdown do lucro
// liquido pro gestor enxergar quanto foi pra equipe vs custo de veiculo.
const CATEGORIAS_MAO_DE_OBRA_RF = ['repasse_motorista', 'equipe']

const ABAS_VALIDAS: Aba[] = ['resumo', 'receitas', 'despesas', 'veiculo']

export default function FinanceiroPage() {
  const searchParams = useSearchParams()
  const abaInicial = ABAS_VALIDAS.includes(searchParams.get('aba') as Aba)
    ? (searchParams.get('aba') as Aba)
    : 'resumo'

  const [empresaId, setEmpresaId]   = useState<string | null>(null)
  const [tipoOperacao, setTipoOperacao] = useState<string | null>(null)
  const [periodo, setPeriodo]       = useState<Periodo>('mes_atual')
  const [dataInicioPersonalizada, setDataInicioPersonalizada] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [dataFimPersonalizada, setDataFimPersonalizada]       = useState(format(new Date(), 'yyyy-MM-dd'))
  const [aba, setAba]               = useState<Aba>(abaInicial)
  const [corridas, setCorridas]     = useState<CorridaFin[]>([])
  const [corridasRecebidasPeriodo, setCorridasRecebidasPeriodo] = useState<CorridaRecebida[]>([])
  const [nomeClientePorId, setNomeClientePorId] = useState<Record<string, string>>({})
  const [corridasAReceberTotal, setCorridasAReceberTotal] = useState<CorridaFin[]>([])
  const [corridasProximas, setCorridasProximas] = useState<CorridaFin[]>([])
  // Atendimentos que podem ser vinculados a uma despesa: o periodo + 7 dias
  // de cada lado. Julimar 2026-11-01: abasteceu dia 1 as 00:30 pra servicos
  // do dia 31 e o seletor so listava novembro (o periodo do filtro).
  const [corridasVinculo, setCorridasVinculo] = useState<CorridaFin[]>([])
  const [despesas, setDespesas]     = useState<Despesa[]>([])
  const [receitasManuais, setReceitasManuais] = useState<Despesa[]>([])
  const [veiculoExpandido, setVeiculoExpandido] = useState<string | null>(null)
  const [motoristas, setMotoristas] = useState<Motorista[]>([])
  const [loading, setLoading]       = useState(true)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando]     = useState<Despesa | null>(null)
  const [form, setForm]             = useState<FormDespesa>(FORM_VAZIO)
  const [salvando, setSalvando]     = useState(false)
  const [erro, setErro]             = useState('')

  /* ── Filtros das listagens (client-side sobre dados ja carregados) ──
     Nao alteram nenhuma query: filtram em memoria o que ja veio do banco.
     Isso garante zero risco de quebrar o carregamento e resposta instantanea.
     Os totais do RESUMO continuam sempre do periodo inteiro (visao geral);
     so os cabecalhos das listagens refletem o filtro aplicado. */
  const [filtroRecMotorista, setFiltroRecMotorista] = useState('')
  const [filtroRecCliente, setFiltroRecCliente]     = useState('')
  const [filtroDespCategoria, setFiltroDespCategoria] = useState('')
  const [filtroDespMotorista, setFiltroDespMotorista] = useState('')
  const [filtroDespVeiculo, setFiltroDespVeiculo]     = useState('')
  const [filtroDespForma, setFiltroDespForma]         = useState('')
  const [filtroDespReembolso, setFiltroDespReembolso] = useState<'todas' | 'a_cobrar' | 'reembolsadas'>('todas')

  const [compSalvos, setCompSalvos] = useState<string[]>([])
  const [compNovos, setCompNovos]   = useState<File[]>([])
  const [vendoComp, setVendoComp]   = useState<Despesa | null>(null)

  useEffect(() => { inicializar() }, [])
  useEffect(() => {
    if (empresaId && tipoOperacao && tipoOperacao !== 'rota_fixa') carregar(empresaId)
  }, [empresaId, periodo, tipoOperacao, dataInicioPersonalizada, dataFimPersonalizada])

  async function inicializar() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return

    const { data: gestor } = await supabase
      .from('gestores').select('empresa_id').eq('user_id', session.user.id).single()
    if (!gestor) return

    setEmpresaId(gestor.empresa_id)

    const [{ data: mots }, { data: emp }] = await Promise.all([
      supabase
        // Todos, inclusive desativados: o financeiro e historico, e so com os
        // ativos os lancamentos antigos de um motorista desativado viravam
        // "Sem motorista" (Julimar 2026-11-02).
        .from('motoristas_empresa')
        .select('id, nome, veiculo, placa, status')
        .eq('empresa_id', gestor.empresa_id)
        .order('nome'),
      supabase
        .from('empresas')
        .select('tipo_operacao')
        .eq('id', gestor.empresa_id)
        .single(),
    ])

    if (mots) setMotoristas(mots)
    if (emp) setTipoOperacao(emp.tipo_operacao || 'transfer')
  }

  function intervalo(): { inicio: string; fim: string } {
    const hoje = new Date()
    if (periodo === 'personalizado') {
      return { inicio: dataInicioPersonalizada, fim: dataFimPersonalizada }
    }
    if (periodo === 'mes_atual') {
      return {
        inicio: format(startOfMonth(hoje), 'yyyy-MM-dd'),
        fim:    format(endOfMonth(hoje),   'yyyy-MM-dd'),
      }
    }
    const dias = periodo === 'ultimos_7' ? 6 : 29
    return {
      inicio: format(subDays(hoje, dias), 'yyyy-MM-dd'),
      fim:    format(hoje,                'yyyy-MM-dd'),
    }
  }

  async function carregar(eid: string) {
    setLoading(true)

    // MODELO 100% MANUAL — não muda status ao carregar. Corrida fica em
    // 'confirmada' até alguém clicar ▶️ Iniciar. Padrão consistente com
    // /empresa/page.tsx e /empresa/agendamentos/fretamentos após a
    // decisão de 2026-07-16 (Smart Car style).

    const { inicio, fim } = intervalo()
    const selectCorrida = 'id, origem, destino, data_hora, valor, status, cliente_nome, cliente_id, motorista_id, valor_recebido, status_pagamento, data_pagamento, data_prevista_pagamento, numero_reserva, valor_repasse_motorista, valor_repasse_motorista2, motoristas_empresa(nome, veiculo, placa)'

    const vinculoInicio = format(subDays(new Date(`${inicio}T12:00:00`), 7), 'yyyy-MM-dd')
    const vinculoFim    = format(addDays(new Date(`${fim}T12:00:00`), 7), 'yyyy-MM-dd')

    const [{ data: corr }, { data: desp }, { data: recebidas }, { data: aReceber }, { data: vinculo }, { data: proximas }] = await Promise.all([
      // Corridas concluídas no período (atividade/operação, não é a conta de receita)
      supabase
        .from('corridas_empresa')
        .select(selectCorrida)
        .eq('empresa_id', eid)
        .gte('data_hora', `${inicio}T00:00:00`)
        .lte('data_hora', `${fim}T23:59:59`)
        .order('data_hora', { ascending: false }),
      supabase
        .from('despesas_empresa')
        .select('id, motorista_id, veiculo, categoria, descricao, valor, km_odometro, data, tipo, forma_pagamento, cartao_banco, cartao_final, pix_banco, corrida_id, reembolsavel, reembolsado_em, pago_por, motorista_reembolsado_em, comprovantes')
        .eq('empresa_id', eid)
        .gte('data', inicio)
        .lte('data', fim)
        .order('data', { ascending: false }),
      // Receita do período: só o que foi de fato recebido nesse período (data do
      // recebimento, não da viagem) — faturado só entra aqui quando confirmado pago.
      // O sinal conta na data em que entrou e o restante, na da quitação.
      supabase
        .from('corridas_empresa')
        .select(`${selectCorrida}, sinal_valor, sinal_data, created_at`)
        .eq('empresa_id', eid)
        .or(filtroEntradas(inicio, fim))
        // Data do atendimento crescente, igual ao "A receber". Sem ordem o
        // banco devolvia na ordem de cadastro (Julimar 2026-11-08).
        .order('data_hora', { ascending: true }),
      // A receber: saldo corrente, toda corrida já concluída e ainda não recebida.
      // Mais antigas primeiro — prioriza cobrar quem está devendo há mais tempo.
      supabase
        .from('corridas_empresa')
        .select(selectCorrida)
        .eq('empresa_id', eid)
        .eq('status', 'concluida')
        .neq('status_pagamento', 'recebido')
        .order('data_hora', { ascending: true }),
      // Opcoes do "Vincular a atendimento" (periodo +/- 7 dias). Nao entra
      // em nenhum total — so alimenta o seletor e o link da despesa.
      supabase
        .from('corridas_empresa')
        .select(selectCorrida)
        .eq('empresa_id', eid)
        .gte('data_hora', `${vinculoInicio}T00:00:00`)
        .lte('data_hora', `${vinculoFim}T23:59:59`)
        .order('data_hora', { ascending: false }),
      // Viagens que ainda não aconteceram e têm valor a receber. Lista à parte:
      // não entra no total "A receber", que é só do serviço já feito
      // (Júnior, 2026-12-24: recebeu o sinal e não via o restante).
      supabase
        .from('corridas_empresa')
        .select(selectCorrida)
        .eq('empresa_id', eid)
        .in('status', ['confirmada', 'em_andamento'])
        .order('data_hora', { ascending: true }),
    ])

    // Nomes dos clientes cadastrados, so pra o filtro "Buscar por cliente".
    // Consulta separada (nao embed) pra uma falha aqui nunca derrubar a carga.
    const { data: clientesCad } = await supabase
      .from('clientes_empresa')
      .select('id, tipo, nome, nome_fantasia, razao_social')
      .eq('empresa_id', eid)
    const nomes: Record<string, string> = {}
    ;((clientesCad as any[]) ?? []).forEach(cl => {
      const n = cl.tipo === 'pj' ? (cl.nome_fantasia || cl.razao_social) : cl.nome
      if (n) nomes[cl.id] = n
    })
    setNomeClientePorId(nomes)

    setCorridas((corr as any) ?? [])
    setCorridasVinculo((vinculo as any) ?? [])
    setCorridasRecebidasPeriodo(((recebidas as any[]) ?? [])
      .map(c => ({
        ...c,
        entrou: entrouNoPeriodo(c, inicio, fim),
        quitado: c.status_pagamento === 'recebido' && !!c.data_pagamento && c.data_pagamento >= inicio && c.data_pagamento <= fim,
      }))
      // Volta de Viagem tem valor 0, mas fica: o repasse dela sai do lucro.
      .filter(c => c.entrou > 0 || c.quitado))
    setCorridasAReceberTotal(((aReceber as any[]) ?? []).filter(c => Number(c.valor) > 0))
    setCorridasProximas(emAberto((proximas as any) ?? []) as CorridaFin[])
    const todosLancamentos = (desp as Despesa[]) ?? []
    setDespesas(todosLancamentos.filter(d => d.tipo !== 'receita'))
    setReceitasManuais(todosLancamentos.filter(d => d.tipo === 'receita'))
    setLoading(false)
  }

  function abrirNova(tipo: 'receita' | 'despesa' = 'despesa') {
    setEditando(null)
    setForm({
      ...FORM_VAZIO,
      tipo,
      categoria: tipo === 'receita' ? CATEGORIAS_RECEITA[0].valor : 'combustivel',
      data: format(new Date(), 'yyyy-MM-dd'),
    })
    setCompSalvos([]); setCompNovos([])
    setErro('')
    setModalAberto(true)
  }

  function abrirEditar(d: Despesa) {
    setEditando(d)
    setForm({
      tipo:         d.tipo,
      categoria:    d.categoria,
      descricao:    d.descricao,
      valor:        paraCampo(d.valor),
      veiculo:      d.veiculo ?? '',
      km_odometro:  d.km_odometro != null ? String(d.km_odometro) : '',
      data:         d.data,
      motorista_id: d.motorista_id ?? '',
      forma_pagamento: d.forma_pagamento ?? 'pix',
      cartao_banco: (d as any).cartao_banco ?? '',
      cartao_final: (d as any).cartao_final ?? '',
      pix_banco:    (d as any).pix_banco    ?? '',
      corrida_id:   (d as any).corrida_id   ?? '',
      reembolsavel: !!(d as any).reembolsavel,
      pago_por:     (d as any).pago_por === 'motorista' ? 'motorista' : 'empresa',
    })
    setCompSalvos(d.comprovantes ?? []); setCompNovos([])
    setErro('')
    setModalAberto(true)
  }

  async function salvar() {
    if (!form.descricao.trim()) { setErro('Descrição é obrigatória'); return }
    const valor = lerValor(form.valor)
    if (isNaN(valor) || valor <= 0) { setErro('Valor inválido'); return }
    if (!form.data) { setErro('Data é obrigatória'); return }
    if (!empresaId) return

    setSalvando(true)
    setErro('')

    let enviados: string[] = []
    if (form.tipo === 'despesa' && compNovos.length) {
      try {
        enviados = await enviarComprovantes(empresaId, compNovos)
      } catch (e) {
        setSalvando(false)
        setErro(`Não foi possível enviar o comprovante (${e instanceof Error ? e.message : 'falha na internet'}). A despesa ainda não foi salva: tente de novo ou remova o arquivo.`)
        return
      }
    }
    const comprovantes = [...compSalvos, ...enviados]

    const payload = {
      ...(form.tipo === 'despesa' ? { comprovantes: comprovantes.length ? comprovantes : null } : {}),
      empresa_id:   empresaId,
      tipo:         form.tipo,
      categoria:    form.categoria,
      descricao:    form.descricao.trim(),
      valor,
      veiculo:      form.veiculo.trim() || null,
      km_odometro:  form.km_odometro ? Math.round(lerNumero(form.km_odometro)) || null : null,
      data:         form.data,
      motorista_id: form.motorista_id || null,
      forma_pagamento: form.tipo === 'despesa' ? form.forma_pagamento : null,
      cartao_banco: (form.tipo === 'despesa' && form.forma_pagamento === 'cartao') ? (form.cartao_banco.trim() || null) : null,
      cartao_final: (form.tipo === 'despesa' && form.forma_pagamento === 'cartao') ? (form.cartao_final.trim() || null) : null,
      pix_banco:    (form.tipo === 'despesa' && form.forma_pagamento === 'pix')    ? (form.pix_banco.trim()    || null) : null,
      corrida_id:   (form.tipo === 'despesa' && form.corrida_id) ? form.corrida_id : null,
      // Reembolsavel so faz sentido pra despesa vinculada a atendimento.
      // Sem corrida vinculada, nao tem cliente pra reembolsar.
      reembolsavel: (form.tipo === 'despesa' && form.corrida_id) ? !!form.reembolsavel : false,
      // "Pago por motorista" so faz sentido quando e reembolsavel (= vinculada
      // a corrida). Nos outros casos fica 'empresa'. Isso evita bagunca se
      // a pessoa alternou os campos.
      pago_por: (form.tipo === 'despesa' && form.corrida_id && form.reembolsavel) ? form.pago_por : 'empresa',
    }

    const { error } = editando
      ? await supabase.from('despesas_empresa').update(payload).eq('id', editando.id)
      : await supabase.from('despesas_empresa').insert(payload)

    setSalvando(false)
    if (error) { apagarComprovantes(enviados); setErro('Erro ao salvar: ' + error.message); return }
    // Só depois de salvo é que os removidos saem de vez.
    apagarComprovantes((editando?.comprovantes ?? []).filter(c => !comprovantes.includes(c)))
    setModalAberto(false)
    carregar(empresaId)
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este lançamento?')) return
    const { error } = await supabase.from('despesas_empresa').delete().eq('id', id)
    if (!error) apagarComprovantes(despesas.find(d => d.id === id)?.comprovantes)
    if (empresaId) carregar(empresaId)
  }

  // Marca despesa reembolsavel como paga (cliente reembolsou). Depois disso
  // ela nao aparece mais no relatorio consolidado. Toggle: se ja estiver
  // marcada como paga, desmarca pra voltar pro relatorio (caso Julimar
  // clique errado).
  async function toggleReembolsada(d: Despesa) {
    const jaPago = !!d.reembolsado_em
    await supabase.from('despesas_empresa')
      .update({ reembolsado_em: jaPago ? null : new Date().toISOString() })
      .eq('id', d.id)
    if (empresaId) carregar(empresaId)
  }

  /* ── Cálculos ── */
  // Corridas concluídas no período: só pra mostrar atividade (quantas rodaram),
  // não é usada pra receita — a receita depende de quando foi RECEBIDA, não da viagem.
  const corridasConcluidas = corridas.filter(c => c.status === 'concluida')
  const corridasAReceber   = corridasAReceberTotal
  const totalRecCorridas = corridasRecebidasPeriodo.reduce((s, c) => s + c.entrou, 0)
  const totalRecManual   = receitasManuais.reduce((s, r) => s + Number(r.valor), 0)
  const totalRec      = totalRecCorridas + totalRecManual
  const totalValorConcluidas = corridasConcluidas.reduce((s, c) => s + Number(c.valor), 0)
  const totalAReceber = corridasAReceber.reduce((s, c) => s + (Number(c.valor) - Number(c.valor_recebido || 0)), 0)
  const totalDesp     = despesas.reduce((s, d) => s + Number(d.valor), 0)
  // Repasses pagos a motoristas parceiros das corridas RECEBIDAS no periodo —
  // reduzem o lucro real do gestor. Sem isso, o "lucro" fica inflado porque
  // ignora o que o gestor efetivamente repassou pros motoristas agregados.
  const totalRepasseMotoristas = corridasRecebidasPeriodo.filter(c => c.quitado).reduce(
    (s, c) => s + repasseTotal(c as any), 0
  )
  const lucro         = totalRec - totalDesp - totalRepasseMotoristas
  const motMap        = Object.fromEntries(motoristas.map(m => [m.id, m]))

  /* ── Listas filtradas (so pras ABAS de listagem; resumo usa os totais
        cheios do periodo acima). Filtro vazio ('') = sem restricao. ── */
  // Busca por cliente casa com o solicitante (cliente_nome) OU com o cliente
  // cadastrado (ex: "Concierge car"). Julimar 2026-12-10: digitava o nome da
  // empresa e nada aparecia, porque cliente_nome tinha o solicitante.
  const passaFiltroRec = (motoristaId: string | null, clienteNome: string | null, clienteId?: string | null) => {
    if (filtroRecMotorista && motoristaId !== filtroRecMotorista) return false
    if (filtroRecCliente) {
      const busca = filtroRecCliente.toLowerCase()
      const alvo = `${clienteNome || ''} ${clienteId ? (nomeClientePorId[clienteId] || '') : ''}`.toLowerCase()
      if (!alvo.includes(busca)) return false
    }
    return true
  }
  // Volta de Viagem não tem preço próprio: fica fora da lista, mas o repasse
  // dela continua no lucro (totalRepasseMotoristas usa a lista inteira).
  const corridasRecebidasFiltradas = corridasRecebidasPeriodo.filter(c => c.entrou > 0 && passaFiltroRec(c.motorista_id, c.cliente_nome, c.cliente_id))
  // "A receber" na ordem em que cada um deve ser pago: a previsao de
  // recebimento (faturado) ou, sem previsao, a data do proprio atendimento
  // (Pix/dinheiro vence no dia do servico). Vencidas ficam no topo. Pedido
  // Julimar 2026-11-08 — antes seguia a data do servico.
  const vencimentoDe = (c: CorridaFin) => c.data_prevista_pagamento || c.data_hora.slice(0, 10)
  const corridasAReceberFiltradas  = corridasAReceber
    .filter(c => passaFiltroRec(c.motorista_id, c.cliente_nome, c.cliente_id))
    .sort((a, b) => vencimentoDe(a).localeCompare(vencimentoDe(b)) || a.data_hora.localeCompare(b.data_hora))
  const saldoDe = (c: CorridaFin) => Math.max(0, Number(c.valor) - jaPago(c))
  const proximasFiltradas = corridasProximas.filter(c => saldoDe(c) > 0 && passaFiltroRec(c.motorista_id, c.cliente_nome, c.cliente_id))
  const totalProximas     = proximasFiltradas.reduce((s, c) => s + saldoDe(c), 0)
  const linhaAReceber = (c: CorridaFin) => {
    const mot = c.motoristas_empresa as any
    return (
      <div key={c.id} className="rounded-2xl p-3 border" style={{ background: '#EFF6FF', borderColor: '#BFDBFE' }}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-800 truncate">{trajeto(c.origem, c.destino)}</p>
            <p className="text-xs text-gray-400 mt-0.5">
              <SeloNumero c={c} />{c.data_hora.slice(8, 10)}/{c.data_hora.slice(5, 7)} às {c.data_hora.slice(11, 16)} · {c.cliente_nome}
            </p>
            {mot?.nome && <p className="text-xs text-gray-400">🚗 {mot.nome}</p>}
            {/* Previsao de recebimento (faturado). Pedido Julimar
                2026-11-05: ver aqui quando cada um deve pagar. */}
            {c.data_prevista_pagamento && (() => {
              const d = c.data_prevista_pagamento
              const vencida = d < format(new Date(), 'yyyy-MM-dd')
              return (
                <p className="text-xs font-semibold mt-0.5" style={{ color: vencida ? '#A32D2D' : '#1D4ED8' }}>
                  {vencida ? '⚠️ Venceu em' : '📅 Receber até'} {d.slice(8, 10)}/{d.slice(5, 7)}/{d.slice(0, 4)}
                </p>
              )
            })()}
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-sm font-bold" style={{ color: '#1D4ED8' }}>{reais(saldoDe(c))}</p>
            {jaPago(c) > 0 && <p className="text-xs font-semibold" style={{ color: '#92400E' }}>já pagou {reais(jaPago(c))}</p>}
          </div>
        </div>
      </div>
    )
  }
  const receitasManuaisFiltradas   = receitasManuais.filter(r => passaFiltroRec(r.motorista_id, r.descricao))
  const totalRecCorridasFiltrado = corridasRecebidasFiltradas.reduce((s, c) => s + c.entrou, 0)
  const totalAReceberFiltrado    = corridasAReceberFiltradas.reduce((s, c) => s + (Number(c.valor) - Number(c.valor_recebido || 0)), 0)
  const totalRecManualFiltrado   = receitasManuaisFiltradas.reduce((s, r) => s + Number(r.valor), 0)

  const despesasFiltradas = despesas.filter(d => {
    if (filtroDespCategoria && d.categoria !== filtroDespCategoria) return false
    if (filtroDespMotorista && d.motorista_id !== filtroDespMotorista) return false
    if (filtroDespVeiculo && (d.veiculo || '') !== filtroDespVeiculo) return false
    if (filtroDespForma && d.forma_pagamento !== filtroDespForma) return false
    if (filtroDespReembolso === 'a_cobrar'     && !(d.reembolsavel && !d.reembolsado_em)) return false
    if (filtroDespReembolso === 'reembolsadas' && !(d.reembolsavel && d.reembolsado_em))  return false
    return true
  })
  const totalDespFiltrado = despesasFiltradas.reduce((s, d) => s + Number(d.valor), 0)

  // Opcoes dos dropdowns — derivadas dos dados reais do periodo, entao so
  // aparece o que de fato existe (nao polui com opcao que retorna vazio).
  const categoriasComDespesa = Array.from(new Set(despesas.map(d => d.categoria).filter(Boolean)))
  const veiculosComDespesa   = Array.from(new Set(despesas.map(d => d.veiculo).filter(Boolean))) as string[]
  const formasComDespesa     = Array.from(new Set(despesas.map(d => d.forma_pagamento).filter(Boolean))) as string[]
  const temFiltroDesp = !!(filtroDespCategoria || filtroDespMotorista || filtroDespVeiculo || filtroDespForma || filtroDespReembolso !== 'todas')
  const temFiltroRec  = !!(filtroRecMotorista || filtroRecCliente)

  /* ── Agrupar por veículo ── */
  type VItem = { key: string; nome: string; veiculo: string; receita: number; despesa: number; qtd: number }
  const vMap = new Map<string, VItem>()

  corridasRecebidasPeriodo.forEach(c => {
    const key  = c.motorista_id ?? '__sem__'
    const mot  = c.motoristas_empresa as any
    const nome = mot?.nome ?? 'Sem motorista'
    const veic = [mot?.veiculo, mot?.placa].filter(Boolean).join(' · ') || 'Sem veículo'
    if (!vMap.has(key)) vMap.set(key, { key, nome, veiculo: veic, receita: 0, despesa: 0, qtd: 0 })
    const item = vMap.get(key)!
    item.receita += c.entrou
    item.qtd++
  })

  receitasManuais.forEach(r => {
    const key = r.motorista_id ?? '__sem__'
    if (!vMap.has(key)) {
      const m   = r.motorista_id ? motMap[r.motorista_id] : undefined
      const veic = [m?.veiculo, m?.placa].filter(Boolean).join(' · ') || r.veiculo || 'Sem veículo'
      vMap.set(key, { key, nome: m?.nome ?? 'Sem motorista', veiculo: veic, receita: 0, despesa: 0, qtd: 0 })
    }
    vMap.get(key)!.receita += Number(r.valor)
  })

  despesas.forEach(d => {
    const key = d.motorista_id ?? '__sem__'
    if (!vMap.has(key)) {
      const m   = d.motorista_id ? motMap[d.motorista_id] : undefined
      const veic = [m?.veiculo, m?.placa].filter(Boolean).join(' · ') || d.veiculo || 'Sem veículo'
      vMap.set(key, { key, nome: m?.nome ?? 'Sem motorista', veiculo: veic, receita: 0, despesa: 0, qtd: 0 })
    }
    vMap.get(key)!.despesa += Number(d.valor)
  })

  const veiculos = Array.from(vMap.values())
    .sort((a, b) => (b.receita - b.despesa) - (a.receita - a.despesa))

  const periodoLabel = periodo === 'mes_atual'
    ? format(new Date(), 'MMMM yyyy', { locale: ptBR })
    : periodo === 'ultimos_7' ? 'Últimos 7 dias'
    : periodo === 'ultimos_30' ? 'Últimos 30 dias'
    : dataInicioPersonalizada === dataFimPersonalizada
      ? dataInicioPersonalizada.split('-').reverse().join('/')
      : `${dataInicioPersonalizada.split('-').reverse().join('/')} até ${dataFimPersonalizada.split('-').reverse().join('/')}`

  const fmt = (v: number) =>
    `R$ ${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`

  if (!tipoOperacao) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-4xl animate-pulse">💰</div>
      </div>
    )
  }

  if (tipoOperacao === 'rota_fixa' && empresaId) {
    return <FinanceiroRotaFixa empresaId={empresaId} />
  }

  return (
    <div>
      {/* Header */}
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-0">
        <div className="flex items-center gap-3 mb-3">
          <Link href="/empresa" style={{ color: '#9FE1CB' }} className="text-2xl leading-none flex-shrink-0">‹</Link>
          <div className="flex-1 min-w-0">
            <p style={{ color: '#E1F5EE' }} className="text-base font-semibold">Financeiro</p>
            <p style={{ color: '#5DCAA5' }} className="text-xs capitalize">{periodoLabel}</p>
          </div>
        </div>

        {/* Filtro de período */}
        <div className="flex gap-2 mb-3 flex-wrap">
          {(['mes_atual', 'ultimos_7', 'ultimos_30', 'personalizado'] as Periodo[]).map(p => (
            <button key={p} onClick={() => setPeriodo(p)}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold"
              style={periodo === p
                ? { background: '#E1F5EE', color: '#085041' }
                : { background: '#085041', color: '#9FE1CB' }}>
              {p === 'mes_atual' ? 'Este mês' : p === 'ultimos_7' ? '7 dias' : p === 'ultimos_30' ? '30 dias' : '📅 Personalizado'}
            </button>
          ))}
        </div>

        {/* Período personalizado — De / Até, tipo Google/Facebook Ads */}
        {periodo === 'personalizado' && (
          <div className="bg-white rounded-xl flex flex-wrap items-center gap-2 px-3 py-2 mb-3">
            <span className="text-xs font-semibold text-gray-500">De</span>
            <input type="date" value={dataInicioPersonalizada}
              onChange={e => {
                setDataInicioPersonalizada(e.target.value)
                if (e.target.value > dataFimPersonalizada) setDataFimPersonalizada(e.target.value)
              }}
              className="px-2 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-700 outline-none" />
            <span className="text-gray-400 text-sm">até</span>
            <input type="date" value={dataFimPersonalizada} min={dataInicioPersonalizada}
              onChange={e => setDataFimPersonalizada(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-700 outline-none" />
            <button onClick={() => { const h = format(new Date(), 'yyyy-MM-dd'); setDataInicioPersonalizada(h); setDataFimPersonalizada(h) }}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 text-gray-500">
              Hoje
            </button>
          </div>
        )}

        {/* Abas */}
        <div className="flex">
          {(['resumo', 'receitas', 'despesas', 'veiculo', 'repasse'] as Aba[]).map(a => (
            <button key={a} onClick={() => setAba(a)}
              className="flex-1 py-2.5 text-[11px] font-semibold border-b-2"
              style={aba === a
                ? { borderColor: '#9FE1CB', color: '#E1F5EE', background: 'transparent' }
                : { borderColor: 'transparent', color: '#5DCAA5', background: 'transparent' }}>
              {a === 'resumo' ? 'Resumo' : a === 'receitas' ? 'Receitas' : a === 'despesas' ? 'Despesas' : a === 'veiculo' ? 'Veículos' : 'Repasse'}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-4">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="text-4xl animate-pulse">💰</div>
          </div>

        ) : aba === 'resumo' ? (
          /* ── Resumo ── */
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl p-4 border border-gray-100">
                <p className="text-xs text-gray-400 mb-2">💰 Receita realizada</p>
                <p className="text-xl font-bold" style={{ color: '#0F6E56' }}>{fmt(totalRec)}</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-gray-100">
                <p className="text-xs text-gray-400 mb-2">🕐 A receber</p>
                <p className="text-xl font-bold" style={{ color: '#1D4ED8' }}>{fmt(totalAReceber)}</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-gray-100">
                <p className="text-xs text-gray-400 mb-2">📤 Despesas</p>
                <p className="text-xl font-bold" style={{ color: '#A32D2D' }}>{fmt(totalDesp)}</p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-gray-100">
                <p className="text-xs text-gray-400 mb-2">📊 Ticket médio</p>
                <p className="text-xl font-bold" style={{ color: '#185FA5' }}>
                  {corridasConcluidas.length > 0 ? fmt(totalValorConcluidas / corridasConcluidas.length) : 'R$ 0'}
                </p>
              </div>

              {/* Lucro liquido — destaque com breakdown transparente. Cliente do
                  Parana pediu 2026-07-28: mostrar que o lucro real ja desconta
                  o repasse aos motoristas parceiros (senao ficava inflado). */}
              <div className="col-span-2 rounded-2xl p-4 border"
                style={{
                  background:   lucro >= 0 ? '#E1F5EE' : '#FCEBEB',
                  borderColor:  lucro >= 0 ? '#9FE1CB' : '#FECACA',
                }}>
                <p className="text-xs mb-2" style={{ color: lucro >= 0 ? '#085041' : '#A32D2D' }}>
                  {lucro >= 0 ? '📈' : '📉'} Lucro líquido
                </p>
                {/* Breakdown so aparece quando ha repasses ou despesas pra
                    somar (evita ruido em empresas simples que so tem receita) */}
                {(totalRepasseMotoristas > 0 || totalDesp > 0) && (
                  <div className="text-[11px] mb-2" style={{ color: lucro >= 0 ? '#085041' : '#A32D2D' }}>
                    <div className="flex justify-between">
                      <span>Receita</span>
                      <span>{fmt(totalRec)}</span>
                    </div>
                    {totalRepasseMotoristas > 0 && (
                      <div className="flex justify-between">
                        <span>(-) Repasse motoristas</span>
                        <span>{fmt(totalRepasseMotoristas)}</span>
                      </div>
                    )}
                    {totalDesp > 0 && (
                      <div className="flex justify-between">
                        <span>(-) Despesas</span>
                        <span>{fmt(totalDesp)}</span>
                      </div>
                    )}
                  </div>
                )}
                <p className="text-2xl font-bold" style={{ color: lucro >= 0 ? '#0F6E56' : '#A32D2D' }}>
                  {lucro < 0 ? '-' : ''}{fmt(lucro)}
                </p>
              </div>

              <div className="col-span-2 bg-white rounded-2xl p-4 border border-gray-100">
                <p className="text-xs text-gray-400 mb-2">🚗 Atendimentos concluídos</p>
                <p className="text-xl font-bold" style={{ color: '#6B7280' }}>{corridasConcluidas.length}</p>
              </div>
            </div>
          </div>

        ) : aba === 'receitas' ? (
          /* ── Receitas ── */
          <div className="flex flex-col gap-4">
            <button onClick={() => abrirNova('receita')}
              className="w-full py-3 rounded-xl text-sm font-semibold"
              style={{ background: '#1D9E75', color: '#fff' }}>
              + Adicionar receita
            </button>

            {/* Filtros da listagem — client-side, nao refazem query */}
            <div className="bg-white rounded-2xl p-3 border border-gray-100 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">🔍 Filtrar</p>
                {temFiltroRec && (
                  <button onClick={() => { setFiltroRecMotorista(''); setFiltroRecCliente('') }}
                    className="text-[11px] font-medium underline" style={{ color: '#A32D2D' }}>
                    limpar filtros
                  </button>
                )}
              </div>
              <input value={filtroRecCliente} onChange={e => setFiltroRecCliente(e.target.value)}
                placeholder="Buscar por cliente..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600" />
              {motoristas.length > 0 && (
                <select value={filtroRecMotorista} onChange={e => setFiltroRecMotorista(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600">
                  <option value="">Todos os motoristas</option>
                  {motoristas.map(m => (
                    <option key={m.id} value={m.id}>🚗 {nomeMotorista(m)}{m.veiculo ? ` · ${m.veiculo}` : ''}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Recebidas no período (o que efetivamente virou dinheiro) */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#0F6E56' }}>
                  ✅ Recebidas no período · {corridasRecebidasFiltradas.length}
                </p>
                {corridasRecebidasFiltradas.length > 0 && (
                  <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>{fmt(totalRecCorridasFiltrado)}</p>
                )}
              </div>
              {corridasRecebidasFiltradas.length === 0 ? (
                <div className="text-center py-6">
                  <p className="text-sm text-gray-400">
                    {temFiltroRec ? 'Nenhum atendimento recebido com esse filtro' : 'Nenhum atendimento recebido no período'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {corridasRecebidasFiltradas.map(c => {
                    const mot = c.motoristas_empresa as any
                    return (
                      <div key={c.id} className="bg-white rounded-2xl p-3 border border-gray-100">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800 truncate">{trajeto(c.origem, c.destino)}</p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              <SeloNumero c={c} />{c.data_hora.slice(8, 10)}/{c.data_hora.slice(5, 7)} · {c.cliente_nome}
                            </p>
                            {mot?.nome && <p className="text-xs text-gray-400">🚗 {mot.nome}</p>}
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>{reais(c.entrou)}</p>
                            {c.entrou < Number(c.valor) - 0.001 && (
                              <p className="text-xs" style={{ color: '#6B7280' }}>{c.quitado ? 'restante' : 'sinal'} de {reais(Number(c.valor))}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* A receber (saldo corrente — corridas já concluídas, ainda não recebidas) */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#1D4ED8' }}>
                  🕐 A receber · {corridasAReceberFiltradas.length}
                </p>
                {corridasAReceberFiltradas.length > 0 && (
                  <p className="text-sm font-bold" style={{ color: '#1D4ED8' }}>{fmt(totalAReceberFiltrado)}</p>
                )}
              </div>
              {corridasAReceberFiltradas.length === 0 ? (
                <div className="text-center py-6">
                  <p className="text-sm text-gray-400">
                    {temFiltroRec ? 'Nenhum pendente com esse filtro' : 'Nenhum atendimento concluído pendente de recebimento'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {corridasAReceberFiltradas.map(linhaAReceber)}
                </div>
              )}
            </div>

            {/* Viagens ainda não concluídas com valor a receber (sinal ou nada pago) */}
            {proximasFiltradas.length > 0 && (
              <div>
                <div className="flex justify-between items-center mb-2">
                  <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#1D4ED8' }}>
                    📅 A receber de viagens ainda não concluídas · {proximasFiltradas.length}
                  </p>
                  <p className="text-sm font-bold flex-shrink-0 ml-2" style={{ color: '#1D4ED8' }}>{reais(totalProximas)}</p>
                </div>
                <div className="flex flex-col gap-2">
                  {proximasFiltradas.map(linhaAReceber)}
                </div>
              </div>
            )}

            {/* Receitas manuais (fora do fluxo automático de corridas) */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#0F6E56' }}>
                  ➕ Lançadas manualmente · {receitasManuaisFiltradas.length}
                </p>
                {receitasManuaisFiltradas.length > 0 && (
                  <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>{fmt(totalRecManualFiltrado)}</p>
                )}
              </div>
              {receitasManuaisFiltradas.length === 0 ? (
                <div className="text-center py-6">
                  <p className="text-sm text-gray-400">
                    {temFiltroRec ? 'Nenhuma receita manual com esse filtro' : 'Nenhuma receita lançada manualmente no período'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {receitasManuaisFiltradas.map(r => {
                    const cat = catReceitaMap[r.categoria] ?? { label: r.categoria, emoji: '➕' }
                    const m = r.motorista_id ? motMap[r.motorista_id] : undefined
                    return (
                      <div key={r.id} className="bg-white rounded-2xl p-3 border border-gray-100">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0"
                            style={{ background: '#E1F5EE' }}>
                            {cat.emoji}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800 truncate">{r.descricao}</p>
                            <p className="text-xs text-gray-400">
                              {cat.label} · {r.data.slice(8, 10)}/{r.data.slice(5, 7)}
                            </p>
                            {(m || r.veiculo) && (
                              <p className="text-xs text-gray-400">
                                🚗 {[m?.nome, r.veiculo].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                            <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>
                              {fmt(Number(r.valor))}
                            </p>
                            <div className="flex gap-1">
                              <button onClick={() => abrirEditar(r)}
                                className="px-2 py-1 rounded-lg text-[10px] font-medium"
                                style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                                ✏️
                              </button>
                              <button onClick={() => excluir(r.id)}
                                className="px-2 py-1 rounded-lg text-[10px] font-medium"
                                style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                                🗑️
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

        ) : aba === 'despesas' ? (
          /* ── Despesas ── */
          <div>
            <div className="flex justify-between items-center mb-3">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                {despesasFiltradas.length} despesa{despesasFiltradas.length !== 1 ? 's' : ''}
                {temFiltroDesp && despesas.length !== despesasFiltradas.length && (
                  <span className="normal-case font-normal"> de {despesas.length}</span>
                )}
              </p>
              {despesasFiltradas.length > 0 && (
                <p className="text-sm font-bold" style={{ color: '#A32D2D' }}>{fmt(totalDespFiltrado)}</p>
              )}
            </div>
            <button onClick={() => abrirNova('despesa')}
              className="w-full py-3 rounded-xl text-sm font-semibold mb-3"
              style={{ background: '#1D9E75', color: '#fff' }}>
              + Adicionar despesa
            </button>

            {/* Filtros da listagem — client-side, nao refazem query.
                Dropdowns so listam valores que existem no periodo. */}
            {despesas.length > 0 && (
              <div className="bg-white rounded-2xl p-3 border border-gray-100 flex flex-col gap-2 mb-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">🔍 Filtrar</p>
                  {temFiltroDesp && (
                    <button onClick={() => {
                      setFiltroDespCategoria(''); setFiltroDespMotorista('')
                      setFiltroDespVeiculo(''); setFiltroDespForma(''); setFiltroDespReembolso('todas')
                    }}
                      className="text-[11px] font-medium underline" style={{ color: '#A32D2D' }}>
                      limpar filtros
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {categoriasComDespesa.length > 1 && (
                    <select value={filtroDespCategoria} onChange={e => setFiltroDespCategoria(e.target.value)}
                      className="px-2 py-2 rounded-xl border border-gray-200 text-xs outline-none bg-white focus:border-green-600">
                      <option value="">Todas categorias</option>
                      {categoriasComDespesa.map(cv => {
                        const c = catMap[cv]
                        return <option key={cv} value={cv}>{c ? `${c.emoji} ${c.label}` : cv}</option>
                      })}
                    </select>
                  )}
                  {motoristas.length > 0 && (
                    <select value={filtroDespMotorista} onChange={e => setFiltroDespMotorista(e.target.value)}
                      className="px-2 py-2 rounded-xl border border-gray-200 text-xs outline-none bg-white focus:border-green-600">
                      <option value="">Todos motoristas</option>
                      {motoristas.map(m => <option key={m.id} value={m.id}>🚗 {nomeMotorista(m)}</option>)}
                    </select>
                  )}
                  {veiculosComDespesa.length > 1 && (
                    <select value={filtroDespVeiculo} onChange={e => setFiltroDespVeiculo(e.target.value)}
                      className="px-2 py-2 rounded-xl border border-gray-200 text-xs outline-none bg-white focus:border-green-600">
                      <option value="">Todos veículos</option>
                      {veiculosComDespesa.map(v => <option key={v} value={v}>🚙 {v}</option>)}
                    </select>
                  )}
                  {formasComDespesa.length > 1 && (
                    <select value={filtroDespForma} onChange={e => setFiltroDespForma(e.target.value)}
                      className="px-2 py-2 rounded-xl border border-gray-200 text-xs outline-none bg-white focus:border-green-600">
                      <option value="">Todas formas pgto</option>
                      {formasComDespesa.map(f => (
                        <option key={f} value={f}>{FORMA_PAGAMENTO_LABEL[f] ?? f}</option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Toggle de reembolso — so aparece se a empresa usa reembolsaveis */}
                {despesas.some(d => d.reembolsavel) && (
                  <div className="flex gap-1.5">
                    {([
                      { id: 'todas' as const,        label: 'Todas' },
                      { id: 'a_cobrar' as const,     label: '🟡 A cobrar' },
                      { id: 'reembolsadas' as const, label: '🟢 Reembolsadas' },
                    ]).map(f => (
                      <button key={f.id} onClick={() => setFiltroDespReembolso(f.id)}
                        className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold transition-all"
                        style={filtroDespReembolso === f.id
                          ? { background: '#0F6E56', color: '#fff' }
                          : { background: '#f3f4f6', color: '#6b7280' }}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Totalizador por categoria — so quando ha mais de uma categoria
                no resultado filtrado. Ajuda o gestor a ver onde o dinheiro foi. */}
            {despesasFiltradas.length > 1 && (() => {
              const porCat = new Map<string, number>()
              despesasFiltradas.forEach(d => {
                porCat.set(d.categoria, (porCat.get(d.categoria) || 0) + Number(d.valor))
              })
              if (porCat.size < 2) return null
              const linhas = Array.from(porCat.entries()).sort((a, b) => b[1] - a[1])
              return (
                <div className="rounded-2xl p-3 mb-3" style={{ background: '#FCEBEB', border: '1px solid #F5BCBC' }}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: '#A32D2D' }}>
                    Total por categoria
                  </p>
                  {linhas.map(([cv, total]) => {
                    const c = catMap[cv]
                    const pct = totalDespFiltrado > 0 ? (total / totalDespFiltrado) * 100 : 0
                    return (
                      <div key={cv} className="flex items-center justify-between text-xs py-0.5" style={{ color: '#A32D2D' }}>
                        <span>{c ? `${c.emoji} ${c.label}` : cv}</span>
                        <span className="font-semibold">{fmt(total)} <span className="font-normal opacity-60">({pct.toFixed(0)}%)</span></span>
                      </div>
                    )
                  })}
                </div>
              )
            })()}

            {despesasFiltradas.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-3xl mb-2">📭</p>
                <p className="text-sm text-gray-400">
                  {temFiltroDesp ? 'Nenhuma despesa com esse filtro' : 'Nenhuma despesa no período'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {despesasFiltradas.map(d => {
                  const cat = catMap[d.categoria] ?? { label: d.categoria, emoji: '📦' }
                  const m = d.motorista_id ? motMap[d.motorista_id] : undefined
                  return (
                    <div key={d.id} className="bg-white rounded-2xl p-3 border border-gray-100">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0"
                          style={{ background: '#FCEBEB' }}>
                          {cat.emoji}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-800 truncate">{d.descricao}</p>
                          <p className="text-xs text-gray-400">
                            {cat.label} · {d.data.slice(8, 10)}/{d.data.slice(5, 7)}
                          </p>
                          {(m || d.veiculo) && (
                            <p className="text-xs text-gray-400">
                              🚗 {[m?.nome, d.veiculo].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {d.km_odometro != null && (
                            <p className="text-xs text-gray-400">
                              📏 {d.km_odometro.toLocaleString('pt-BR')} km
                            </p>
                          )}
                          {d.forma_pagamento && (
                            <p className="text-xs text-gray-400">
                              {FORMA_PAGAMENTO_LABEL[d.forma_pagamento] ?? d.forma_pagamento}
                              {d.forma_pagamento === 'cartao' && (d.cartao_banco || d.cartao_final)
                                ? ` (${[d.cartao_banco, d.cartao_final ? `final ${d.cartao_final}` : null].filter(Boolean).join(' · ')})`
                                : d.forma_pagamento === 'pix' && d.pix_banco
                                ? ` (${d.pix_banco})`
                                : ''}
                            </p>
                          )}
                          {d.corrida_id && (() => {
                            const c = corridasVinculo.find(x => x.id === d.corrida_id) ?? corridas.find(x => x.id === d.corrida_id)
                            if (!c) return null
                            const num = c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`
                            return (
                              <Link href={`/empresa/agendamentos/fretamentos?ficha=${c.id}`}
                                className="text-xs underline block"
                                style={{ color: '#0F6E56' }}>
                                🔗 Atendimento {num} · {c.cliente_nome} · {trajeto(c.origem, c.destino)}
                              </Link>
                            )
                          })()}
                          {!!d.comprovantes?.length && (
                            <button onClick={() => setVendoComp(d)} className="text-xs font-semibold underline block mt-0.5"
                              style={{ color: '#0F6E56' }}>
                              📎 Ver {d.comprovantes.length === 1 ? 'comprovante' : `${d.comprovantes.length} comprovantes`}
                            </button>
                          )}
                          {/* Badge de reembolso: amarelo = a cobrar, verde = paga */}
                          {d.reembolsavel && (
                            <div className="mt-1 flex items-center gap-1.5">
                              {d.reembolsado_em ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                                  style={{ background: '#E1F5EE', color: '#085041' }}>
                                  🟢 Reembolsada em {d.reembolsado_em.slice(8,10)}/{d.reembolsado_em.slice(5,7)}
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                                  style={{ background: '#FEF9E7', color: '#854F0B' }}>
                                  🟡 Reembolso a cobrar
                                </span>
                              )}
                              <button onClick={() => toggleReembolsada(d)}
                                className="text-[10px] font-medium underline"
                                style={{ color: '#0F6E56' }}
                                title={d.reembolsado_em ? 'Desmarcar (voltar pro relatório)' : 'Marcar como paga pelo cliente'}>
                                {d.reembolsado_em ? 'desmarcar' : 'marcar paga'}
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                          <p className="text-sm font-bold" style={{ color: '#A32D2D' }}>
                            {fmt(Number(d.valor))}
                          </p>
                          <div className="flex gap-1">
                            <button onClick={() => abrirEditar(d)}
                              className="px-2 py-1 rounded-lg text-[10px] font-medium"
                              style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                              ✏️
                            </button>
                            <button onClick={() => excluir(d.id)}
                              className="px-2 py-1 rounded-lg text-[10px] font-medium"
                              style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                              🗑️
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

        ) : aba === 'veiculo' ? (
          /* ── Veículos ── */
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
              Resultado por veículo
            </p>
            {veiculos.length === 0 ? (
              <div className="text-center py-12">
                <MarcaRotagenda tamanho={48} className="mb-2 mx-auto" />
                <p className="text-sm text-gray-400">Nenhum dado no período</p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {veiculos.map(v => {
                  const lv = v.receita - v.despesa
                  const expandido = veiculoExpandido === v.key
                  // Lançamentos deste veículo especificamente, pro drill-down
                  const corridasDoVeiculo = corridasRecebidasPeriodo.filter(c => (c.motorista_id ?? '__sem__') === v.key)
                  const receitasManuaisDoVeiculo = receitasManuais.filter(r => (r.motorista_id ?? '__sem__') === v.key)
                  const despesasDoVeiculo = despesas.filter(d => (d.motorista_id ?? '__sem__') === v.key)
                  return (
                    <div key={v.key} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                      <button type="button" onClick={() => setVeiculoExpandido(expandido ? null : v.key)}
                        className="w-full text-left p-4">
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-800">{v.nome}</p>
                            <p className="text-xs text-gray-400">{v.veiculo}</p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="text-[11px] font-bold px-2 py-1 rounded-lg"
                              style={lv >= 0
                                ? { background: '#E1F5EE', color: '#0F6E56' }
                                : { background: '#FCEBEB', color: '#A32D2D' }}>
                              {lv >= 0 ? '+' : '-'}{fmt(lv)}
                            </span>
                            <span className="text-gray-300 text-sm">{expandido ? '▲' : '▼'}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-50">
                          <div className="text-center">
                            <p className="text-[10px] text-gray-400 mb-0.5">Receita</p>
                            <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>{fmt(v.receita)}</p>
                          </div>
                          <div className="text-center">
                            <p className="text-[10px] text-gray-400 mb-0.5">Despesas</p>
                            <p className="text-sm font-bold" style={{ color: '#A32D2D' }}>{fmt(v.despesa)}</p>
                          </div>
                          <div className="text-center">
                            <p className="text-[10px] text-gray-400 mb-0.5">Atendimentos</p>
                            <p className="text-sm font-bold text-gray-700">{v.qtd}</p>
                          </div>
                        </div>
                      </button>

                      {expandido && (
                        <div className="px-4 pb-4 flex flex-col gap-3" style={{ borderTop: '1px solid #f5f5f5' }}>
                          {/* Receitas do veículo */}
                          <div className="pt-3">
                            <p className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: '#0F6E56' }}>
                              💰 Receitas
                            </p>
                            {corridasDoVeiculo.length === 0 && receitasManuaisDoVeiculo.length === 0 ? (
                              <p className="text-xs text-gray-400">Nenhuma receita no período</p>
                            ) : (
                              <div className="flex flex-col gap-1.5">
                                {corridasDoVeiculo.filter(c => c.entrou > 0).map(c => (
                                  <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-gray-600 truncate">{trajeto(c.origem, c.destino)} · {c.data_hora.slice(8,10)}/{c.data_hora.slice(5,7)}</span>
                                    <span className="font-semibold flex-shrink-0" style={{ color: '#0F6E56' }}>{fmt(c.entrou)}</span>
                                  </div>
                                ))}
                                {receitasManuaisDoVeiculo.map(r => (
                                  <div key={r.id} className="flex items-center justify-between gap-2 text-xs">
                                    <span className="text-gray-600 truncate">➕ {r.descricao} · {r.data.slice(8,10)}/{r.data.slice(5,7)}</span>
                                    <span className="font-semibold flex-shrink-0" style={{ color: '#0F6E56' }}>{fmt(Number(r.valor))}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Despesas do veículo */}
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: '#A32D2D' }}>
                              🧾 Despesas
                            </p>
                            {despesasDoVeiculo.length === 0 ? (
                              <p className="text-xs text-gray-400">Nenhuma despesa no período</p>
                            ) : (
                              <div className="flex flex-col gap-1.5">
                                {despesasDoVeiculo.map(d => {
                                  const cat = catMap[d.categoria] ?? { label: d.categoria, emoji: '📦' }
                                  return (
                                    <div key={d.id} className="flex items-center justify-between gap-2 text-xs">
                                      <span className="text-gray-600 truncate">{cat.emoji} {d.descricao} · {d.data.slice(8,10)}/{d.data.slice(5,7)}</span>
                                      <span className="font-semibold flex-shrink-0" style={{ color: '#A32D2D' }}>{fmt(Number(d.valor))}</span>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          /* ── Repasse ao motorista (Fase 4, 2026-09-22) ────────────────
              Julimar queria "quanto devo pra cada motorista este mes" com
              baixa em lote. Reusa periodo global do topo do financeiro. */
          <AbaRepasseMotoristas
            empresaId={empresaId!}
            motoristasList={motoristas.map(m => ({ id: m.id, nome: nomeMotorista(m) }))}
            intervaloInicio={intervalo().inicio}
            intervaloFim={intervalo().fim}
          />
        )}
        <div className="h-20" />
      </div>

      {vendoComp && (
        <VerComprovantes titulo={vendoComp.descricao} caminhos={vendoComp.comprovantes ?? []} onFechar={() => setVendoComp(null)} />
      )}

      {/* Modal nova/editar despesa */}
      {/* z-[60]: acima do menu de baixo (z-50), senão o rodapé com o botão
          de salvar fica coberto e não dá pra clicar. */}
      {modalAberto && (
        <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#f0f0ec' }}>
          <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3 flex-shrink-0">
            <button onClick={() => setModalAberto(false)} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
            <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">
              {editando
                ? (form.tipo === 'receita' ? 'Editar receita' : 'Editar despesa')
                : (form.tipo === 'receita' ? 'Nova receita' : 'Nova despesa')}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24 flex flex-col gap-3">
            <Campo label="Categoria">
              <select value={form.categoria}
                onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))}
                className="campo-input">
                {(form.tipo === 'receita' ? CATEGORIAS_RECEITA : CATEGORIAS).map(c => (
                  <option key={c.valor} value={c.valor}>{c.emoji} {c.label}</option>
                ))}
              </select>
            </Campo>

            <Campo label="Descrição *">
              <input value={form.descricao}
                onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                placeholder={form.tipo === 'receita' ? 'Ex: Atendimento combinado direto com o cliente' : 'Ex: Abastecimento — posto BR km 45'}
                className="campo-input" />
            </Campo>

            <Campo label="Valor (R$) *">
              <CampoValor value={form.valor} onChange={v => setForm(f => ({ ...f, valor: v }))} />
            </Campo>

            <Campo label="Data *">
              <input type="date" value={form.data}
                onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
                className="campo-input" />
            </Campo>

            {form.tipo === 'despesa' && (
              <Campo label="Como foi pago">
                <select value={form.forma_pagamento}
                  onChange={e => setForm(f => ({ ...f, forma_pagamento: e.target.value }))}
                  className="campo-input">
                  <option value="pix">Pix</option>
                  <option value="cartao">Cartão</option>
                  <option value="dinheiro">Dinheiro</option>
                </select>
              </Campo>
            )}

            {/* Detalhes do cartão — só quando despesa paga no cartão. Banco
                + últimos 4 dígitos, nunca o número completo. */}
            {form.tipo === 'despesa' && form.forma_pagamento === 'cartao' && (
              <div className="rounded-xl p-3 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>💳 Detalhes do cartão <span className="font-normal text-gray-500">— opcional</span></p>
                <div className="grid grid-cols-2 gap-2">
                  <Campo label="Banco / cartão">
                    <input value={form.cartao_banco}
                      onChange={e => setForm(f => ({ ...f, cartao_banco: e.target.value }))}
                      placeholder="Ex: Nubank" className="campo-input" />
                  </Campo>
                  <Campo label="Final (4 dígitos)">
                    <input value={form.cartao_final}
                      onChange={e => setForm(f => ({ ...f, cartao_final: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                      placeholder="1234" inputMode="numeric" maxLength={4} className="campo-input" />
                  </Campo>
                </div>
              </div>
            )}

            {/* Banco do Pix — pedido do Julimar pra bater com extrato bancario
                no fim do mes ("qual banco recebeu esses R$ do Pix?"). */}
            {form.tipo === 'despesa' && form.forma_pagamento === 'pix' && (
              <div className="rounded-xl p-3 flex flex-col gap-2" style={{ background: '#F0FDF4', border: '1px solid #86EFAC' }}>
                <p className="text-xs font-semibold" style={{ color: '#166534' }}>📱 Banco do Pix <span className="font-normal text-gray-500">— opcional</span></p>
                <input value={form.pix_banco}
                  onChange={e => setForm(f => ({ ...f, pix_banco: e.target.value }))}
                  placeholder="Ex: Nubank, Itaú, Sicoob" className="campo-input" />
              </div>
            )}

            <Campo label="Motorista (opcional)">
              <select value={form.motorista_id}
                onChange={e => {
                  const id = e.target.value
                  const m = motoristas.find(m => m.id === id)
                  setForm(f => ({
                    ...f,
                    motorista_id: id,
                    veiculo: id && m ? [m.veiculo, m.placa].filter(Boolean).join(' ') : f.veiculo,
                  }))
                }}
                className="campo-input">
                <option value="">Selecionar...</option>
                {/* Lancamento novo: so ativos. O desativado so aparece se ja
                    for o motorista deste lancamento (edicao de um antigo). */}
                {motoristas.filter(m => m.status === 'ativo' || m.id === form.motorista_id).map(m => (
                  <option key={m.id} value={m.id}>
                    {nomeMotorista(m)}{m.veiculo ? ` · ${m.veiculo}` : ''}
                  </option>
                ))}
              </select>
            </Campo>

            {/* Vincular despesa a um atendimento — pedido do Julimar pra saber
                quanto uma corrida especifica custou (combustivel + pedagio etc).
                So aparece pra despesa. Corridas ordenadas por data desc — mais
                recente primeiro. */}
            {form.tipo === 'despesa' && (
              <Campo label="Vincular a atendimento (opcional)">
                <select value={form.corrida_id}
                  onChange={e => setForm(f => ({ ...f, corrida_id: e.target.value, reembolsavel: e.target.value ? f.reembolsavel : false }))}
                  className="campo-input">
                  <option value="">Nenhum</option>
                  {[...corridasVinculo].sort((a, b) => b.data_hora.localeCompare(a.data_hora)).map(c => {
                    const num = c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`
                    const dt = `${c.data_hora.slice(8,10)}/${c.data_hora.slice(5,7)}`
                    return (
                      <option key={c.id} value={c.id}>
                        {num} · {dt} · {trajeto(c.origem, c.destino)}
                      </option>
                    )
                  })}
                </select>
              </Campo>
            )}

            {/* Checkbox de reembolso — so aparece quando ha atendimento
                vinculado (sem corrida, nao tem cliente pra reembolsar).
                Padrao QuickBooks/Bling: despesa marcada entra no relatorio
                consolidado do cliente ate ser marcada como reembolsada. */}
            {form.tipo === 'despesa' && form.corrida_id && (
              <div className="rounded-xl p-3 flex flex-col gap-2" style={{ background: '#FEF9E7', border: '1px solid #FAC775' }}>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.reembolsavel}
                    onChange={e => setForm(f => ({ ...f, reembolsavel: e.target.checked }))} />
                  <span className="text-sm font-semibold" style={{ color: '#854F0B' }}>
                    🔄 Reembolsável pelo cliente
                  </span>
                </label>
                <p className="text-[10px]" style={{ color: '#854F0B' }}>
                  Marque quando a despesa foi combinada como reembolsável (estacionamento,
                  pedágio extra, etc). Ela vai aparecer no relatório consolidado do cliente
                  até você marcar como paga.
                </p>

                {/* Quem pagou (Julimar 2026-11-24): quando o motorista paga do
                    bolso, o valor entra tambem no repasse pra devolver pra ele.
                    Se "empresa" paga, segue o fluxo antigo (cliente reembolsa,
                    dinheiro fica no caixa da empresa). */}
                {form.reembolsavel && (
                  <div className="flex flex-col gap-1 mt-1 pt-2" style={{ borderTop: '1px dashed #FAC775' }}>
                    <p className="text-[11px] font-semibold" style={{ color: '#854F0B' }}>Quem pagou?</p>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { v: 'empresa',   label: '🏢 Empresa' },
                        { v: 'motorista', label: '🚗 Motorista' },
                      ] as const).map(op => (
                        <button type="button" key={op.v}
                          onClick={() => setForm(f => ({ ...f, pago_por: op.v }))}
                          className="py-2 rounded-lg text-xs font-semibold border"
                          style={form.pago_por === op.v
                            ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                            : { background: '#fff', color: '#374151', borderColor: '#e5e7eb' }}>
                          {op.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px]" style={{ color: '#854F0B' }}>
                      {form.pago_por === 'motorista'
                        ? 'O valor também vai somar no repasse do motorista — ele é reembolsado quando você marcar o repasse como pago.'
                        : 'A empresa pagou a despesa. O cliente devolve e o dinheiro fica no caixa.'}
                    </p>
                  </div>
                )}
              </div>
            )}

            <Campo label="Veículo">
              <input value={form.veiculo}
                onChange={e => setForm(f => ({ ...f, veiculo: e.target.value }))}
                placeholder="Ex: Sprinter · ABC-1234"
                className="campo-input" />
            </Campo>

            <Campo label="KM odômetro (opcional)">
              <input type="number" min={0}
                value={form.km_odometro}
                onChange={e => setForm(f => ({ ...f, km_odometro: e.target.value }))}
                placeholder="Ex: 125000"
                className="campo-input" />
            </Campo>

            {form.tipo === 'despesa' && (
              <CampoComprovantes salvos={compSalvos} novos={compNovos} onSalvos={setCompSalvos} onNovos={setCompNovos} />
            )}

            {erro && (
              <div className="rounded-xl px-4 py-3 text-sm border"
                style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C' }}>
                ⚠️ {erro}
              </div>
            )}
          </div>

          <div style={{ padding: '12px 16px 80px', background: 'white', borderTop: '1px solid #e5e7eb' }}>
            <button onClick={salvar} disabled={salvando}
              className="w-full py-3.5 rounded-xl text-white text-sm font-semibold disabled:opacity-40"
              style={{ background: '#1D9E75' }}>
              {salvando
                ? (compNovos.length ? 'Enviando...' : 'Salvando...')
                : editando
                  ? 'Salvar alterações'
                  : (form.tipo === 'receita' ? '✓ Registrar receita' : '✓ Registrar despesa')}
            </button>
          </div>

          <style jsx>{`
            .campo-input {
              width: 100%; padding: 10px 12px; border-radius: 12px;
              border: 1px solid #e5e7eb; font-size: 16px; color: #222;
              background: #fff; outline: none;
            }
            .campo-input:focus { border-color: #1D9E75; }
          `}</style>
        </div>
      )}
    </div>
  )
}

// ─── FINANCEIRO ROTA FIXA ────────────────────────────────────────────────────

function FinanceiroRotaFixa({ empresaId }: { empresaId: string }) {
  const [filtro, setFiltro] = useState<FiltroRF>('mes')
  const [mes, setMes] = useState(new Date())
  const [dataInicioCustom, setDataInicioCustom] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [dataFimCustom, setDataFimCustom] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [lancamentos, setLancamentos] = useState<LancamentoEmpresa[]>([])
  const [receitasAgendamentos, setReceitasAgendamentos] = useState<ReceitaAgendamento[]>([])
  const [receitasEncomendas, setReceitasEncomendas] = useState<ReceitaEncomenda[]>([])
  const [receitasCorridas, setReceitasCorridas] = useState<ReceitaCorridaRF[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState<null | 'receita' | 'despesa'>(null)
  const [editando, setEditando] = useState<LancamentoEmpresa | null>(null)
  /* Filtros das listagens (client-side, nao refazem query) */
  const [filtroCategoriaRF, setFiltroCategoriaRF] = useState('')
  const [filtroFormaRF, setFiltroFormaRF]         = useState('')
  const [buscaEncomendaRF, setBuscaEncomendaRF]   = useState('')

  useEffect(() => { carregar() }, [filtro, mes, dataInicioCustom, dataFimCustom])

  function getPeriodo() {
    const hoje = new Date()
    if (filtro === 'hoje')  return { inicio: format(startOfDay(hoje), 'yyyy-MM-dd'),  fim: format(endOfDay(hoje), 'yyyy-MM-dd') }
    if (filtro === '7dias') return { inicio: format(subDays(hoje, 6), 'yyyy-MM-dd'),   fim: format(hoje, 'yyyy-MM-dd') }
    if (filtro === '30dias') return { inicio: format(subDays(hoje, 29), 'yyyy-MM-dd'), fim: format(hoje, 'yyyy-MM-dd') }
    if (filtro === 'personalizado') return { inicio: dataInicioCustom, fim: dataFimCustom }
    return { inicio: format(startOfMonth(mes), 'yyyy-MM-dd'), fim: format(endOfMonth(mes), 'yyyy-MM-dd') }
  }

  async function carregar() {
    setLoading(true)
    const { inicio, fim } = getPeriodo()

    const [{ data: cobrancas, error: errCobr }, receitas] = await Promise.all([
      supabase
        .from('cobrancas_empresa')
        .select('id, tipo, categoria, observacao, valor, data, created_at, quilometragem, forma_pagamento, cartao_banco, cartao_final')
        .eq('empresa_id', empresaId)
        .in('tipo', ['receita', 'despesa'])
        .order('created_at', { ascending: false }),
      // Passageiros, encomendas pagas e reservas do link: mesma conta do Painel.
      buscarReceitasRotaFixa(empresaId, inicio, fim),
    ])

    if (errCobr) console.error('[RF] Erro na query cobrancas:', errCobr.message)

    const todos = (cobrancas as LancamentoEmpresa[]) ?? []
    const filtrados = todos
      .filter(r => {
        const dataEfetiva = r.data ?? r.created_at.slice(0, 10)
        return dataEfetiva >= inicio && dataEfetiva <= fim
      })
      .sort((a, b) => {
        const da = a.data ?? a.created_at.slice(0, 10)
        const db = b.data ?? b.created_at.slice(0, 10)
        return db.localeCompare(da)
      })
    setLancamentos(filtrados)
    setReceitasAgendamentos(receitas.agendamentos)
    setReceitasEncomendas(receitas.encomendas)
    setReceitasCorridas(receitas.corridas)
    setLoading(false)
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este lançamento?')) return
    await supabase.from('cobrancas_empresa').delete().eq('id', id)
    carregar()
  }

  const receitasManuais = lancamentos.filter(l => l.tipo === 'receita')
  const despesas = lancamentos.filter(l => l.tipo === 'despesa')
  const totalReceitasManuais = receitasManuais.reduce((s, r) => s + Number(r.valor), 0)
  const totalReceitasAgendamentos = receitasAgendamentos.reduce((s, r) => s + Number(r.valor), 0)
  const totalReceitasEncomendas = receitasEncomendas.reduce((s, e) => s + Number(e.valor), 0)
  const totalReceitasCorridas = receitasCorridas.reduce((s, c) => s + Number(c.valor || 0), 0)
  const totalReceitas = totalReceitasManuais + totalReceitasAgendamentos + totalReceitasEncomendas + totalReceitasCorridas
  const totalDespesas = despesas.reduce((s, d) => s + Number(d.valor), 0)
  // Repasse gravado no proprio atendimento (fretamento/excursao com motorista
  // parceiro) — mesmo desconto que o transfer ja faz. Diaria de motorista/
  // cobrador o gestor lanca como despesa nas categorias de mao de obra.
  const totalRepasseCorridas = receitasCorridas.reduce(
    (s, c) => s + Number(c.valor_repasse_motorista || 0), 0
  )
  // Quebra das despesas entre mao de obra e custo operacional — o gestor
  // precisa enxergar quanto foi pra equipe (pedido Elson/CE, dizimista:
  // "preciso saber o que sobrou pra mim").
  const totalMaoDeObra = despesas
    .filter(d => CATEGORIAS_MAO_DE_OBRA_RF.includes(d.categoria))
    .reduce((s, d) => s + Number(d.valor), 0) + totalRepasseCorridas
  const totalOperacional = totalDespesas - (totalMaoDeObra - totalRepasseCorridas)
  const lucro = totalReceitas - totalDespesas - totalRepasseCorridas

  /* ── Listas filtradas (so pras listagens; os cards de topo continuam
        mostrando os totais cheios do periodo). ── */
  const despesasFiltradasRF = despesas.filter(d => {
    if (filtroCategoriaRF && d.categoria !== filtroCategoriaRF) return false
    if (filtroFormaRF && d.forma_pagamento !== filtroFormaRF) return false
    return true
  })
  const totalDespesasFiltradasRF = despesasFiltradasRF.reduce((s, d) => s + Number(d.valor), 0)
  const encomendasFiltradasRF = receitasEncomendas.filter(e =>
    !buscaEncomendaRF || (e.nome || '').toLowerCase().includes(buscaEncomendaRF.toLowerCase())
  )
  const totalEncomendasFiltradasRF = encomendasFiltradasRF.reduce((s, e) => s + Number(e.valor), 0)
  // Opcoes derivadas do que existe no periodo
  const categoriasComDespesaRF = Array.from(new Set(despesas.map(d => d.categoria).filter(Boolean)))
  const formasComDespesaRF     = Array.from(new Set(despesas.map(d => d.forma_pagamento).filter(Boolean))) as string[]
  const temFiltroRF = !!(filtroCategoriaRF || filtroFormaRF)

  const filtros: { key: FiltroRF; label: string }[] = [
    { key: 'hoje',   label: 'Hoje'    },
    { key: '7dias',  label: '7 dias'  },
    { key: '30dias', label: '30 dias' },
    { key: 'mes',    label: 'Mês'     },
    { key: 'personalizado', label: '📅' },
  ]

  return (
    <div>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4">
        <p style={{ color: '#E1F5EE' }} className="text-base font-semibold mb-3">Financeiro</p>

        <div className="flex gap-2 mb-4">
          {filtros.map(f => (
            <button key={f.key} onClick={() => setFiltro(f.key)}
              className="flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={filtro === f.key
                ? { background: '#E1F5EE', color: '#0F6E56' }
                : { background: '#085041', color: '#9FE1CB' }}>
              {f.label}
            </button>
          ))}
        </div>

        {filtro === 'mes' && (
          <div className="flex items-center justify-between mb-4">
            <button onClick={() => setMes(m => subMonths(m, 1))}
              style={{ background: '#085041', color: '#9FE1CB' }}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-lg font-bold">‹</button>
            <span style={{ color: '#E1F5EE' }} className="text-sm font-semibold capitalize">
              {format(mes, 'MMMM yyyy', { locale: ptBR })}
            </span>
            <button onClick={() => setMes(m => addMonths(m, 1))}
              style={{ background: '#085041', color: '#9FE1CB' }}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-lg font-bold">›</button>
          </div>
        )}

        {filtro === 'personalizado' && (
          <div className="rounded-xl mb-4 p-2.5 flex items-center gap-2" style={{ background: '#085041' }}>
            <span className="text-[11px] flex-shrink-0" style={{ color: '#9FE1CB' }}>De:</span>
            <input type="date" value={dataInicioCustom}
              onChange={e => setDataInicioCustom(e.target.value)}
              max={dataFimCustom}
              className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs outline-none"
              style={{ background: '#E1F5EE', color: '#0F6E56' }} />
            <span className="text-[11px] flex-shrink-0" style={{ color: '#9FE1CB' }}>até</span>
            <input type="date" value={dataFimCustom}
              onChange={e => setDataFimCustom(e.target.value)}
              min={dataInicioCustom}
              className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs outline-none"
              style={{ background: '#E1F5EE', color: '#0F6E56' }} />
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div style={{ background: '#085041' }} className="rounded-xl p-3">
            <p style={{ color: '#5DCAA5' }} className="text-[10px]">Receitas</p>
            <p style={{ color: '#E1F5EE' }} className="text-base font-bold mt-0.5">R$ {totalReceitas.toFixed(0)}</p>
          </div>
          <div style={{ background: '#085041' }} className="rounded-xl p-3">
            <p style={{ color: '#5DCAA5' }} className="text-[10px]">Despesas</p>
            <p style={{ color: '#FAC775' }} className="text-base font-bold mt-0.5">R$ {totalDespesas.toFixed(0)}</p>
          </div>
          <div style={{ background: lucro >= 0 ? '#085041' : '#6B1A1A' }} className="rounded-xl p-3">
            <p style={{ color: '#5DCAA5' }} className="text-[10px]">Lucro líquido</p>
            <p style={{ color: lucro >= 0 ? '#E1F5EE' : '#FAC775' }} className="text-base font-bold mt-0.5">R$ {lucro.toFixed(0)}</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="grid grid-cols-2 gap-3 mb-5">
          <button onClick={() => setModal('receita')}
            className="py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
            style={{ background: '#0F6E56', color: '#fff' }}>
            <span className="text-lg">💰</span> + Receita
          </button>
          <button onClick={() => setModal('despesa')}
            className="py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2"
            style={{ background: '#A32D2D', color: '#fff' }}>
            <span className="text-lg">🧾</span> + Despesa
          </button>
          <Link href="/dashboard/financeiro?aba=fiado"
            className="py-3 rounded-2xl text-sm font-semibold text-center border bg-white"
            style={{ color: '#854F0B', borderColor: '#FAC775' }}>
            🕐 Cobrar fiado
          </Link>
          <Link href="/dashboard/financeiro?aba=encomendas"
            className="py-3 rounded-2xl text-sm font-semibold text-center border bg-white"
            style={{ color: '#0F6E56', borderColor: '#9FE1CB' }}>
            📦 Encomendas
          </Link>
        </div>

        {loading ? (
          <p className="text-center text-gray-400 text-sm py-10">Carregando...</p>
        ) : (
          <>
            {/* Conta aberta do lucro liquido — o gestor precisa VER a conta,
                nao confiar num numero seco (pedido Elson/CE 2026-08-04:
                dizimista, precisa saber exatamente o que sobrou pra ele). */}
            {(totalReceitas > 0 || totalDespesas > 0) && (
              <div className="rounded-2xl p-4 border mb-5"
                style={{
                  background:  lucro >= 0 ? '#E1F5EE' : '#FCEBEB',
                  borderColor: lucro >= 0 ? '#9FE1CB' : '#FECACA',
                }}>
                <p className="text-xs mb-2" style={{ color: lucro >= 0 ? '#085041' : '#A32D2D' }}>
                  {lucro >= 0 ? '📈' : '📉'} Como chegamos no seu lucro
                </p>
                <div className="text-[11px] mb-2 flex flex-col gap-0.5"
                  style={{ color: lucro >= 0 ? '#085041' : '#A32D2D' }}>
                  <div className="flex justify-between">
                    <span>Tudo que entrou</span>
                    <span>R$ {totalReceitas.toFixed(2).replace('.', ',')}</span>
                  </div>
                  {totalMaoDeObra > 0 && (
                    <div className="flex justify-between">
                      <span>(-) Motorista e equipe</span>
                      <span>R$ {totalMaoDeObra.toFixed(2).replace('.', ',')}</span>
                    </div>
                  )}
                  {totalOperacional > 0 && (
                    <div className="flex justify-between">
                      <span>(-) Custos de operação</span>
                      <span>R$ {totalOperacional.toFixed(2).replace('.', ',')}</span>
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t" style={{ borderColor: lucro >= 0 ? '#9FE1CB' : '#FECACA' }}>
                  <p className="text-[11px]" style={{ color: lucro >= 0 ? '#085041' : '#A32D2D' }}>
                    Sobrou pra você
                  </p>
                  <p className="text-2xl font-bold" style={{ color: lucro >= 0 ? '#0F6E56' : '#A32D2D' }}>
                    {lucro < 0 ? '-' : ''}R$ {Math.abs(lucro).toFixed(2).replace('.', ',')}
                  </p>
                </div>
                {totalMaoDeObra === 0 && (
                  <p className="text-[10px] mt-2 leading-snug" style={{ color: lucro >= 0 ? '#0F6E56' : '#A32D2D' }}>
                    💡 Paga motorista ou cobrador? Lance em <strong>+ Despesa</strong> nas categorias
                    “Repasse / diária motorista” ou “Equipe” — aí esse valor entra na conta.
                  </p>
                )}
              </div>
            )}

            {/* Fretamentos, excursões e reservas do link público */}
            {receitasCorridas.length > 0 && (
              <div className="mb-5">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">🚌 Fretamentos e reservas</p>
                  <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>+ R$ {totalReceitasCorridas.toFixed(2).replace('.', ',')}</p>
                </div>
                <div className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                  {receitasCorridas.slice(0, 20).map(c => (
                    <Link key={c.id} href={`/empresa/agendamentos/fretamentos?ficha=${c.id}`}
                      className="flex items-center px-4 py-3 border-b border-gray-50 last:border-0 gap-2 active:opacity-75">
                      <span className="text-xl mr-1">
                        {c.tipo_servico === 'excursao' ? '🗺️' : c.tipo_servico === 'fretamento' ? '🚌' : c.tipo_servico === 'carro_fechado' ? '🚘' : '🛣️'}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{c.cliente_nome || 'Sem nome'}</p>
                        <p className="text-xs text-gray-400 truncate">
                          {c.data_hora.slice(8, 10)}/{c.data_hora.slice(5, 7)} · {trajeto(c.origem, c.destino)}
                        </p>
                      </div>
                      <p className="text-sm font-bold flex-shrink-0" style={{ color: '#0F6E56' }}>
                        R$ {Number(c.valor).toFixed(2).replace('.', ',')}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Viagens realizadas (agendamentos dos motoristas da empresa) */}
            {receitasAgendamentos.length > 0 && (
              <div className="mb-5">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">🚗 Viagens realizadas</p>
                  <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>+ R$ {totalReceitasAgendamentos.toFixed(2).replace('.', ',')}</p>
                </div>
                <div className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                  {receitasAgendamentos.slice(0, 20).map(a => (
                    <div key={a.id} className="flex items-center px-4 py-3 border-b border-gray-50 last:border-0 gap-2">
                      <span className="text-xl mr-1">🚗</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{a.nome_passageiro || 'Passageiro'}</p>
                        {(a.parada_origem || a.parada_destino) && (
                          <p className="text-xs text-gray-400 truncate">{a.parada_origem} → {a.parada_destino}</p>
                        )}
                        <p className="text-xs text-gray-400">{format(new Date(a.data_viagem + 'T00:00:00'), 'dd/MM/yyyy')}</p>
                      </div>
                      <span className="text-sm font-semibold shrink-0" style={{ color: '#0F6E56' }}>
                        + R$ {Number(a.valor).toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  ))}
                  {receitasAgendamentos.length > 20 && (
                    <p className="text-center text-xs text-gray-400 py-2">+ {receitasAgendamentos.length - 20} viagens</p>
                  )}
                </div>
              </div>
            )}

            {/* Encomendas pagas dos motoristas da empresa */}
            {receitasEncomendas.length > 0 && (
              <div className="mb-5">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    📦 Encomendas pagas · {encomendasFiltradasRF.length}
                  </p>
                  <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>+ R$ {totalEncomendasFiltradasRF.toFixed(2).replace('.', ',')}</p>
                </div>
                {/* Busca por nome — util quando o motorista fez muitas entregas */}
                {receitasEncomendas.length > 5 && (
                  <input value={buscaEncomendaRF} onChange={e => setBuscaEncomendaRF(e.target.value)}
                    placeholder="🔍 Buscar encomenda por nome..."
                    className="w-full px-3 py-2 mb-2 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
                )}
                <div className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                  {encomendasFiltradasRF.length === 0 ? (
                    <p className="text-center text-sm text-gray-400 py-4">Nenhuma encomenda com esse nome</p>
                  ) : encomendasFiltradasRF.slice(0, 20).map(e => {
                    const data = e.data_pago ?? e.criado_em.slice(0, 10)
                    return (
                      <div key={e.id} className="flex items-center px-4 py-3 border-b border-gray-50 last:border-0 gap-2">
                        <span className="text-xl mr-1">📦</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{e.nome || 'Encomenda'}</p>
                          <p className="text-xs text-gray-400">{format(new Date(data + 'T00:00:00'), 'dd/MM/yyyy')}</p>
                        </div>
                        <span className="text-sm font-semibold shrink-0" style={{ color: '#0F6E56' }}>
                          + R$ {Number(e.valor).toFixed(2).replace('.', ',')}
                        </span>
                      </div>
                    )
                  })}
                  {encomendasFiltradasRF.length > 20 && (
                    <p className="text-center text-xs text-gray-400 py-2">+ {encomendasFiltradasRF.length - 20} encomendas</p>
                  )}
                </div>
              </div>
            )}

            {/* Receitas lançadas manualmente */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">➕ Lançadas manualmente</p>
                {receitasManuais.length > 0 && (
                  <p className="text-xs font-semibold" style={{ color: '#0F6E56' }}>+ R$ {totalReceitasManuais.toFixed(2).replace('.', ',')}</p>
                )}
              </div>
              {receitasManuais.length === 0 ? (
                <div className="text-center py-4 text-gray-400 text-sm bg-white rounded-2xl border border-gray-100">Nenhuma receita lançada manualmente</div>
              ) : (
                <div className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                  {receitasManuais.map(r => {
                    const cat = categoriasReceitaRF.find(c => c.value === r.categoria)
                    return (
                      <div key={r.id} className="flex items-center px-4 py-3 border-b border-gray-50 last:border-0 gap-2">
                        <span className="text-xl mr-1">{cat?.emoji || '💵'}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{cat?.label || r.categoria}</p>
                          {r.observacao && <p className="text-xs text-gray-400 truncate">{r.observacao}</p>}
                          <p className="text-xs text-gray-400">{format(new Date((r.data ?? r.created_at.slice(0, 10)) + 'T00:00:00'), 'dd/MM/yyyy')}</p>
                        </div>
                        <span className="text-sm font-semibold shrink-0" style={{ color: '#0F6E56' }}>
                          + R$ {Number(r.valor).toFixed(2).replace('.', ',')}
                        </span>
                        <button onClick={() => setEditando(r)}
                          className="p-1.5 rounded-lg shrink-0"
                          style={{ background: '#E1F5EE', color: '#0F6E56' }}>✏️</button>
                        <button onClick={() => excluir(r.id)}
                          className="p-1.5 rounded-lg shrink-0"
                          style={{ background: '#FDE8E8', color: '#A32D2D' }}>🗑️</button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  Despesas · {despesasFiltradasRF.length}
                  {temFiltroRF && despesas.length !== despesasFiltradasRF.length && (
                    <span className="normal-case font-normal"> de {despesas.length}</span>
                  )}
                </p>
                {despesasFiltradasRF.length > 0 && (
                  <p className="text-xs font-semibold" style={{ color: '#A32D2D' }}>
                    - R$ {totalDespesasFiltradasRF.toFixed(2).replace('.', ',')}
                  </p>
                )}
              </div>

              {/* Filtros — client-side, dropdowns so listam o que existe */}
              {despesas.length > 0 && (categoriasComDespesaRF.length > 1 || formasComDespesaRF.length > 1) && (
                <div className="bg-white rounded-2xl p-3 border border-gray-100 flex flex-col gap-2 mb-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">🔍 Filtrar</p>
                    {temFiltroRF && (
                      <button onClick={() => { setFiltroCategoriaRF(''); setFiltroFormaRF('') }}
                        className="text-[11px] font-medium underline" style={{ color: '#A32D2D' }}>
                        limpar filtros
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {categoriasComDespesaRF.length > 1 && (
                      <select value={filtroCategoriaRF} onChange={e => setFiltroCategoriaRF(e.target.value)}
                        className="px-2 py-2 rounded-xl border border-gray-200 text-xs outline-none bg-white focus:border-green-600">
                        <option value="">Todas categorias</option>
                        {categoriasComDespesaRF.map(cv => {
                          const c = categoriasDespesaRF.find(x => x.value === cv)
                          return <option key={cv} value={cv}>{c ? `${c.emoji} ${c.label}` : cv}</option>
                        })}
                      </select>
                    )}
                    {formasComDespesaRF.length > 1 && (
                      <select value={filtroFormaRF} onChange={e => setFiltroFormaRF(e.target.value)}
                        className="px-2 py-2 rounded-xl border border-gray-200 text-xs outline-none bg-white focus:border-green-600">
                        <option value="">Todas formas pgto</option>
                        {formasComDespesaRF.map(f => (
                          <option key={f} value={f}>{FORMA_PAGAMENTO_LABEL[f] ?? f}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              {/* Total por categoria — visao rapida de onde o dinheiro foi */}
              {despesasFiltradasRF.length > 1 && (() => {
                const porCat = new Map<string, number>()
                despesasFiltradasRF.forEach(d => {
                  porCat.set(d.categoria, (porCat.get(d.categoria) || 0) + Number(d.valor))
                })
                if (porCat.size < 2) return null
                const linhas = Array.from(porCat.entries()).sort((a, b) => b[1] - a[1])
                return (
                  <div className="rounded-2xl p-3 mb-2" style={{ background: '#FCEBEB', border: '1px solid #F5BCBC' }}>
                    <p className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: '#A32D2D' }}>
                      Total por categoria
                    </p>
                    {linhas.map(([cv, total]) => {
                      const c = categoriasDespesaRF.find(x => x.value === cv)
                      const pct = totalDespesasFiltradasRF > 0 ? (total / totalDespesasFiltradasRF) * 100 : 0
                      return (
                        <div key={cv} className="flex items-center justify-between text-xs py-0.5" style={{ color: '#A32D2D' }}>
                          <span>{c ? `${c.emoji} ${c.label}` : cv}</span>
                          <span className="font-semibold">
                            R$ {total.toFixed(2).replace('.', ',')} <span className="font-normal opacity-60">({pct.toFixed(0)}%)</span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )
              })()}

              {despesasFiltradasRF.length === 0 ? (
                <div className="text-center py-4 text-gray-400 text-sm bg-white rounded-2xl border border-gray-100">
                  {temFiltroRF ? 'Nenhuma despesa com esse filtro' : 'Nenhuma despesa registrada'}
                </div>
              ) : (
                <div className="bg-white rounded-2xl overflow-hidden border border-gray-100">
                  {despesasFiltradasRF.map(d => {
                    const cat = categoriasDespesaRF.find(c => c.value === d.categoria)
                    return (
                      <div key={d.id} className="flex items-center px-4 py-3 border-b border-gray-50 last:border-0 gap-2">
                        <span className="text-xl mr-1">{cat?.emoji || '📦'}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{d.observacao || cat?.label || d.categoria}</p>
                          <p className="text-xs text-gray-400">
                            {format(new Date((d.data ?? d.created_at.slice(0, 10)) + 'T00:00:00'), 'dd/MM/yyyy')}
                            {d.quilometragem != null ? ` · ${d.quilometragem.toLocaleString('pt-BR')} km` : ''}
                            {d.forma_pagamento ? ` · ${FORMA_PAGAMENTO_LABEL[d.forma_pagamento] ?? d.forma_pagamento}` : ''}
                          </p>
                        </div>
                        <span className="text-sm font-semibold shrink-0" style={{ color: '#A32D2D' }}>
                          - R$ {Number(d.valor).toFixed(2).replace('.', ',')}
                        </span>
                        <button onClick={() => setEditando(d)}
                          className="p-1.5 rounded-lg shrink-0"
                          style={{ background: '#E1F5EE', color: '#0F6E56' }}>✏️</button>
                        <button onClick={() => excluir(d.id)}
                          className="p-1.5 rounded-lg shrink-0"
                          style={{ background: '#FDE8E8', color: '#A32D2D' }}>🗑️</button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="h-24" />
          </>
        )}
      </div>

      {modal === 'receita' && (
        <FormLancamentoEmpresa tipo="receita" empresaId={empresaId}
          onFechar={() => setModal(null)} onSalvo={() => { setModal(null); carregar() }} />
      )}
      {modal === 'despesa' && (
        <FormLancamentoEmpresa tipo="despesa" empresaId={empresaId}
          onFechar={() => setModal(null)} onSalvo={() => { setModal(null); carregar() }} />
      )}
      {editando && (
        <FormLancamentoEmpresa tipo={editando.tipo} empresaId={empresaId} lancamento={editando}
          onFechar={() => setEditando(null)} onSalvo={() => { setEditando(null); carregar() }} />
      )}
    </div>
  )
}

// ─── FORM LANÇAMENTO EMPRESA (RECEITA OU DESPESA) ────────────────────────────

function FormLancamentoEmpresa({
  tipo,
  empresaId,
  lancamento,
  onFechar,
  onSalvo,
}: {
  tipo: 'receita' | 'despesa'
  empresaId: string
  lancamento?: LancamentoEmpresa
  onFechar: () => void
  onSalvo: () => void
}) {
  const categorias = tipo === 'receita' ? categoriasReceitaRF : categoriasDespesaRF
  const CATS_COM_KM = ['combustivel', 'manutencao', 'pneu', 'outros']
  const [form, setForm] = useState({
    categoria:     lancamento?.categoria  ?? categorias[0].value,
    observacao:    lancamento?.observacao ?? '',
    valor:         paraCampo(lancamento?.valor),
    data:          lancamento?.data ?? format(new Date(), 'yyyy-MM-dd'),
    quilometragem: lancamento?.quilometragem != null ? String(lancamento.quilometragem) : '',
    forma_pagamento: lancamento?.forma_pagamento ?? 'pix',
    cartao_banco: (lancamento as any)?.cartao_banco ?? '',
    cartao_final: (lancamento as any)?.cartao_final ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [erro, setErro]     = useState('')

  async function salvar() {
    if (!form.valor) { setErro('Informe o valor'); return }
    const valor = lerValor(form.valor)
    if (isNaN(valor) || valor <= 0) { setErro('Valor inválido. Exemplo: 1.200,00'); return }
    const km = tipo === 'despesa' && CATS_COM_KM.includes(form.categoria) && form.quilometragem.trim()
      ? Math.round(lerNumero(form.quilometragem)) : null
    if (km !== null && isNaN(km)) { setErro('Quilometragem inválida. Exemplo: 125.000'); return }
    setSaving(true); setErro('')

    const catLabel = categorias.find(c => c.value === form.categoria)?.label ?? form.categoria
    const payload = {
      empresa_id:    empresaId,
      tipo,
      categoria:     form.categoria,
      observacao:    form.observacao.trim() || null,
      valor,
      data:          form.data,
      cliente_nome:  tipo === 'receita' ? 'Receita' : 'Despesa',
      descricao:     catLabel,
      quilometragem: km,
      forma_pagamento: tipo === 'despesa' ? form.forma_pagamento : null,
      cartao_banco: (tipo === 'despesa' && form.forma_pagamento === 'cartao') ? (form.cartao_banco.trim() || null) : null,
      cartao_final: (tipo === 'despesa' && form.forma_pagamento === 'cartao') ? (form.cartao_final.trim() || null) : null,
    }

    let error
    if (lancamento) {
      ;({ error } = await supabase.from('cobrancas_empresa').update(payload).eq('id', lancamento.id))
    } else {
      ;({ error } = await supabase.from('cobrancas_empresa').insert(payload))
    }

    setSaving(false)
    if (error) { setErro('Erro: ' + error.message); return }
    onSalvo()
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#f0f0ec' }}>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={onFechar} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
        <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">
          {lancamento
            ? tipo === 'receita' ? 'Editar receita' : 'Editar despesa'
            : tipo === 'receita' ? 'Lançar receita' : 'Nova despesa'}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium text-gray-500 mb-2">
            {tipo === 'receita' ? 'Tipo de receita' : 'Categoria'}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {categorias.map(c => (
              <button key={c.value} onClick={() => setForm(f => ({ ...f, categoria: c.value }))}
                className="py-2.5 rounded-xl text-xs font-medium border flex flex-col items-center gap-1 transition-all"
                style={form.categoria === c.value
                  ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                  : { background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                <span className="text-lg">{c.emoji}</span>
                <span className="text-center leading-tight">{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Observação (opcional)</p>
          <input value={form.observacao}
            onChange={e => setForm(f => ({ ...f, observacao: e.target.value }))}
            type="text" placeholder="Ex: empresa tal, grupo de amigos..."
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
        </div>

        {tipo === 'despesa' && CATS_COM_KM.includes(form.categoria) && (
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Quilometragem (km) — opcional</p>
            <input value={form.quilometragem}
              onChange={e => setForm(f => ({ ...f, quilometragem: e.target.value }))}
              type="text" inputMode="decimal" placeholder="Ex: 125.000"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
          </div>
        )}

        {tipo === 'despesa' && (
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Como foi pago</p>
            <select value={form.forma_pagamento}
              onChange={e => setForm(f => ({ ...f, forma_pagamento: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600">
              <option value="pix">Pix</option>
              <option value="cartao">Cartão</option>
              <option value="dinheiro">Dinheiro</option>
            </select>
          </div>
        )}

        {/* Detalhes do cartão — só quando despesa paga no cartão. */}
        {tipo === 'despesa' && form.forma_pagamento === 'cartao' && (
          <div className="rounded-xl p-3 flex flex-col gap-2" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
            <p className="text-xs font-semibold" style={{ color: '#1D4ED8' }}>💳 Detalhes do cartão <span className="font-normal text-gray-500">— opcional</span></p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[11px] text-gray-500 mb-1">Banco / cartão</p>
                <input value={form.cartao_banco}
                  onChange={e => setForm(f => ({ ...f, cartao_banco: e.target.value }))}
                  placeholder="Ex: Nubank"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
              </div>
              <div>
                <p className="text-[11px] text-gray-500 mb-1">Final (4 dígitos)</p>
                <input value={form.cartao_final}
                  onChange={e => setForm(f => ({ ...f, cartao_final: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                  placeholder="1234" inputMode="numeric" maxLength={4}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
              </div>
            </div>
          </div>
        )}

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Valor (R$)</p>
          <CampoValor value={form.valor} onChange={v => setForm(f => ({ ...f, valor: v }))} />
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Data</p>
          <input value={form.data}
            onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
            type="date"
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none bg-white focus:border-green-600" />
        </div>

        {erro && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-xl">{erro}</p>}
      </div>

      <div className="px-4 pb-16 pt-4 bg-white border-t border-gray-100">
        <button onClick={salvar} disabled={saving || !form.valor}
          className="w-full py-3.5 rounded-xl text-white text-sm font-semibold disabled:opacity-40"
          style={{ background: tipo === 'receita' ? '#1D9E75' : '#A32D2D' }}>
          {saving
            ? 'Salvando...'
            : lancamento
            ? '✓ Salvar alterações'
            : tipo === 'receita' ? '💰 Salvar receita' : '✓ Salvar despesa'}
        </button>
      </div>
    </div>
  )
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
      {children}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────
// Aba Repasse — Fase 4 (Julimar, 2026-09-22)
//
// Agrupa os atendimentos com repasse por motorista no periodo filtrado,
// mostra total a pagar / total pago, e permite dar baixa em LOTE (varios
// atendimentos de uma vez com data + forma) — que e como o gestor
// realmente paga: acerta com o motorista uma vez por semana, quita um
// monte de corridas de uma vez. Baixa individual continua na ficha.
// ────────────────────────────────────────────────────────────────────────
type CorridaRepasse = {
  id: string
  data_hora: string
  origem: string
  destino: string
  valor: number | null
  valor_repasse_motorista: number | null
  motorista_id: string | null
  repasse_status: 'a_pagar' | 'pago' | null
  repasse_data_pago: string | null
  repasse_forma_pagamento: string | null
  numero_reserva: string | null
  // Linha do 2º motorista: `id` vira "<id>:2" para a seleção, a baixa e o
  // reembolso não se misturarem com os do principal. `corridaId` é o do banco.
  corridaId: string
  segundo?: true
}

// Despesa reembolsavel que o MOTORISTA pagou do bolso: a empresa devolve junto
// do repasse. Antes so a ficha somava; a aba e o relatorio ignoravam e a baixa
// em lote deixava o reembolso pendente pra sempre (Antonio 2026-12-15).
type ReembolsoRepasse = {
  id: string
  corrida_id: string
  data: string
  categoria: string | null
  descricao: string | null
  valor: number
  motorista_reembolsado_em: string | null
}

function AbaRepasseMotoristas({
  empresaId, motoristasList, intervaloInicio, intervaloFim,
}: {
  empresaId: string
  motoristasList: { id: string; nome: string }[]
  intervaloInicio: string
  intervaloFim: string
}) {
  const [loading, setLoading] = useState(true)
  const [corridas, setCorridas] = useState<CorridaRepasse[]>([])
  const [reembolsos, setReembolsos] = useState<ReembolsoRepasse[]>([])
  const [expandido, setExpandido] = useState<Record<string, boolean>>({})
  const [selecionadas, setSelecionadas] = useState<Record<string, boolean>>({})
  // Relatorio por motorista — Antonio 2026-12-10 via Julimar. Download PDF ou
  // Excel com os atendimentos de repasse do motorista no periodo filtrado.
  const [gerandoRel, setGerandoRel] = useState<string | null>(null)  // "motoristaId:pdf" ou "motoristaId:excel"
  // Modal de baixa em lote — mesma UX da baixa individual, mas atualiza N
  // corridas de uma vez. Aberto tanto pelo botao "Marcar N como pagas"
  // quanto pelo atalho "Marcar TODAS deste motorista" (que so pre-marca
  // as pendentes desse motorista antes de abrir).
  const [modalLoteAberto, setModalLoteAberto] = useState(false)
  const [loteData, setLoteData] = useState(() => {
    const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  })
  const [loteForma, setLoteForma] = useState<'pix' | 'dinheiro' | 'transferencia' | 'cartao'>('pix')
  const [loteSalvando, setLoteSalvando] = useState(false)

  useEffect(() => { if (empresaId) carregar() }, [empresaId, intervaloInicio, intervaloFim])

  async function carregar() {
    setLoading(true)
    setSelecionadas({})
    // Puxa atendimentos com repasse configurado (>0) no periodo. Cancelados
    // ficam de fora — repasse de servico cancelado nao vira divida.
    const { data, error } = await supabase
      .from('corridas_empresa')
      .select('id, data_hora, origem, destino, valor, valor_repasse_motorista, motorista_id, repasse_status, repasse_data_pago, repasse_forma_pagamento, numero_reserva, motorista2_id, valor_repasse_motorista2, repasse2_status, repasse2_data_pago, repasse2_forma_pagamento')
      .eq('empresa_id', empresaId)
      .neq('status', 'cancelada')
      .or('valor_repasse_motorista.gt.0,valor_repasse_motorista2.gt.0')
      .gte('data_hora', `${intervaloInicio}T00:00:00`)
      .lte('data_hora', `${intervaloFim}T23:59:59`)
      .order('data_hora', { ascending: false })
    if (error) console.error('[repasse]', error.message)
    const lista = (data || []).flatMap((c): CorridaRepasse[] => {
      const numero_reserva = c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`
      return [
        ...(Number(c.valor_repasse_motorista) > 0 ? [{ ...c, corridaId: c.id }] : []),
        ...(Number(c.valor_repasse_motorista2) > 0 && c.motorista2_id
          ? [{ ...visaoDoSegundo(c), id: `${c.id}:2`, corridaId: c.id, numero_reserva }] : []),
      ]
    })

    // Em blocos de 100 ids pra nao estourar o tamanho da URL da consulta.
    const ids = lista.filter(c => !c.segundo).map(c => c.id)
    const blocos: string[][] = []
    for (let i = 0; i < ids.length; i += 100) blocos.push(ids.slice(i, i + 100))
    const respostas = await Promise.all(blocos.map(b => supabase
      .from('despesas_empresa')
      .select('id, corrida_id, data, categoria, descricao, valor, motorista_reembolsado_em')
      .eq('empresa_id', empresaId)
      .eq('reembolsavel', true)
      .eq('pago_por', 'motorista')
      .in('corrida_id', b)
      .order('data', { ascending: true })))
    const erroReemb = respostas.find(r => r.error)?.error
    if (erroReemb) {
      // Sem aviso o gestor pagaria a menos achando que o total esta completo.
      console.error('[repasse] reembolsos:', erroReemb.message)
      alert('Não foi possível carregar os reembolsos dos motoristas. Os totais abaixo estão sem eles — recarregue a página.')
    }
    setCorridas(lista)
    setReembolsos(respostas.reduce((acc, r) => acc.concat((r.data || []) as ReembolsoRepasse[]), [] as ReembolsoRepasse[]))
    setLoading(false)
  }

  const reembolsosPorCorrida: Record<string, ReembolsoRepasse[]> = {}
  reembolsos.forEach(r => {
    if (!reembolsosPorCorrida[r.corrida_id]) reembolsosPorCorrida[r.corrida_id] = []
    reembolsosPorCorrida[r.corrida_id].push(r)
  })
  const somaReembolsos = (corridaId: string, pago: boolean) =>
    (reembolsosPorCorrida[corridaId] || [])
      .filter(r => !!r.motorista_reembolsado_em === pago)
      .reduce((s, r) => s + (Number(r.valor) || 0), 0)
  // Repasse e reembolso tem baixa separada: um atendimento com o repasse ja
  // pago ainda pode ter reembolso a devolver (e vice-versa).
  const valorPendente = (c: CorridaRepasse) =>
    (c.repasse_status !== 'pago' ? Number(c.valor_repasse_motorista) || 0 : 0) + somaReembolsos(c.id, false)
  const valorPago = (c: CorridaRepasse) =>
    (c.repasse_status === 'pago' ? Number(c.valor_repasse_motorista) || 0 : 0) + somaReembolsos(c.id, true)

  const nomePorMotorista: Record<string, string> = {}
  motoristasList.forEach(m => { nomePorMotorista[m.id] = m.nome })

  // Agrupa por motorista_id — inclui 'sem_motorista' pra atendimentos que
  // tem repasse configurado mas ficaram sem motorista atribuido (edge case
  // — mostra pra o gestor perceber).
  const grupos = corridas.reduce((acc, c) => {
    const key = c.motorista_id || '__sem__'
    if (!acc[key]) acc[key] = { motoristaId: c.motorista_id, nome: nomePorMotorista[c.motorista_id || ''] || '⚠️ Sem motorista', corridas: [], totalAPagar: 0, totalPago: 0 }
    acc[key].corridas.push(c)
    acc[key].totalPago += valorPago(c)
    acc[key].totalAPagar += valorPendente(c)
    return acc
  }, {} as Record<string, { motoristaId: string | null; nome: string; corridas: CorridaRepasse[]; totalAPagar: number; totalPago: number }>)

  const listaGrupos = Object.values(grupos).sort((a, b) => b.totalAPagar - a.totalAPagar)
  const totalGeralAPagar = listaGrupos.reduce((s, g) => s + g.totalAPagar, 0)
  const totalGeralPago = listaGrupos.reduce((s, g) => s + g.totalPago, 0)

  const idsSelecionados = Object.entries(selecionadas).filter(([, v]) => v).map(([id]) => id)
  const corridasSelecionadas = corridas.filter(c => selecionadas[c.id])
  const valorSelecionado = corridasSelecionadas.reduce((s, c) => s + valorPendente(c), 0)
  const reembolsosSelecionados = corridasSelecionadas.reduce((s, c) => s + somaReembolsos(c.id, false), 0)

  function toggleTodasDoMotorista(motoristaId: string | null, marcar: boolean) {
    const key = motoristaId || '__sem__'
    const idsPendentes = grupos[key]?.corridas.filter(c => valorPendente(c) > 0).map(c => c.id) || []
    setSelecionadas(prev => {
      const n = { ...prev }
      idsPendentes.forEach(id => { if (marcar) n[id] = true; else delete n[id] })
      return n
    })
  }

  function abrirBaixaTodasDoMotorista(motoristaId: string | null) {
    setSelecionadas({})
    toggleTodasDoMotorista(motoristaId, true)
    // useState atualiza em batch — abre no proximo tick pra o modal ja abrir
    // com o total certo.
    setTimeout(() => setModalLoteAberto(true), 0)
  }

  async function confirmarBaixaLote() {
    if (idsSelecionados.length === 0) return
    setLoteSalvando(true)
    const patch = {
      repasse_status: 'pago' as const,
      repasse_data_pago: loteData || null,
      repasse_forma_pagamento: loteForma,
    }
    // So as que ainda devem o repasse: quem ja estava pago e entrou aqui pelo
    // reembolso pendente mantem a data e a forma originais.
    const devendo = corridasSelecionadas.filter(c => c.repasse_status !== 'pago')
    const patch2 = { repasse2_status: patch.repasse_status, repasse2_data_pago: patch.repasse_data_pago, repasse2_forma_pagamento: patch.repasse_forma_pagamento }
    for (const [lista, campos] of [[devendo.filter(c => !c.segundo), patch], [devendo.filter(c => c.segundo), patch2]] as const) {
      const idsRepasse = lista.map(c => c.id)
      if (idsRepasse.length === 0) continue
      const { error } = await supabase.from('corridas_empresa').update(campos).in('id', lista.map(c => c.corridaId))
      if (error) { setLoteSalvando(false); alert('Erro ao marcar em lote: ' + error.message); return }
      setCorridas(prev => prev.map(c => idsRepasse.includes(c.id) ? { ...c, ...patch } : c))
    }
    // Reembolsos pendentes desses atendimentos saem junto — mesma regra da
    // baixa pela ficha (confirmarBaixaRepasse).
    const idsReemb = reembolsos
      .filter(r => !r.motorista_reembolsado_em && idsSelecionados.includes(r.corrida_id))
      .map(r => r.id)
    if (idsReemb.length > 0) {
      const quando = new Date(`${loteData}T12:00:00`).toISOString()
      const { error: erroReemb } = await supabase.from('despesas_empresa')
        .update({ motorista_reembolsado_em: quando }).in('id', idsReemb)
      if (erroReemb) alert('Os repasses foram marcados, mas deu erro ao marcar os reembolsos do motorista como pagos: ' + erroReemb.message)
      else setReembolsos(prev => prev.map(r => idsReemb.includes(r.id) ? { ...r, motorista_reembolsado_em: quando } : r))
    }
    setLoteSalvando(false)
    setSelecionadas({})
    setModalLoteAberto(false)
  }

  const FORMA_LABEL: Record<string, string> = { pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', cartao: 'Cartão' }
  const fmtValor = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const fmtDataBR = (iso: string) => iso.split('-').reverse().join('/')

  // Baixa PDF ou Excel com todos os atendimentos de repasse desse motorista
  // no periodo. Carrega empresa + motorista on-demand pra nao pesar o render
  // da aba quando o gestor so quer dar baixa (fluxo mais comum).
  async function baixarRelatorioRepasse(motoristaId: string | null, nomeExibicao: string, formato: 'pdf' | 'excel') {
    if (!motoristaId) { alert('Motorista sem cadastro — nao e possivel gerar o relatorio.'); return }
    const key = `${motoristaId}:${formato}`
    setGerandoRel(key)
    try {
      const [{ data: emp }, { data: mot }] = await Promise.all([
        supabase.from('empresas')
          .select('nome, cnpj, inscricao_estadual, logo_url, telefone, email_comercial, whatsapp_comercial, instagram, site, endereco_rua, endereco_numero, endereco_bairro, endereco_cep, cidade, estado')
          .eq('id', empresaId).single(),
        supabase.from('motoristas_empresa')
          .select('nome, cpf, telefone, veiculo, placa')
          .eq('id', motoristaId).single(),
      ])
      if (!emp) { alert('Empresa nao carregada.'); return }
      const key2 = motoristaId || '__sem__'
      const grupo = grupos[key2]
      if (!grupo) { alert('Sem atendimentos pra esse motorista no periodo.'); return }
      const linhasRel: LinhaRepasse[] = grupo.corridas.map(c => ({
        numero: c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`,
        data_hora: c.data_hora,
        origem: c.origem,
        destino: c.destino,
        valor_repasse: Number(c.valor_repasse_motorista) || 0,
        status: c.repasse_status === 'pago' ? 'pago' : 'a_pagar',
        data_pagamento: c.repasse_data_pago,
        forma_pagamento: c.repasse_forma_pagamento,
      }))
      const reembolsosRel: LinhaReembolsoMotorista[] = grupo.corridas.reduce((acc, c) =>
        acc.concat((reembolsosPorCorrida[c.id] || []).map(r => ({
          data: r.data,
          descricao: r.descricao || '(sem descrição)',
          categoria: r.categoria,
          atendimento_numero: c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`,
          valor: Number(r.valor) || 0,
          status: r.motorista_reembolsado_em ? 'pago' as const : 'a_pagar' as const,
          data_pagamento: r.motorista_reembolsado_em,
        }))), [] as LinhaReembolsoMotorista[])
      const props = {
        empresa: emp as any,
        motorista: {
          nome: (mot as any)?.nome || nomeExibicao,
          documento: (mot as any)?.cpf || null,
          telefone: (mot as any)?.telefone || null,
          veiculo: (mot as any)?.veiculo || null,
          placa: (mot as any)?.placa || null,
        },
        periodo: { inicio: intervaloInicio, fim: intervaloFim },
        linhas: linhasRel,
        reembolsos: reembolsosRel,
      }
      if (formato === 'excel') {
        // Dynamic import — exceljs e ~500 KB, so carrega quando o botao e usado
        const { baixarRelatorioRepasseExcel } = await import('@/lib/gerar-relatorio-repasse-excel')
        await baixarRelatorioRepasseExcel(props)
      } else {
        // Dynamic imports — @react-pdf/renderer e ~400 KB, so carrega quando precisa
        const [{ pdf }, { RelatorioRepasseMotoristaPDF }, { compartilharOuBaixarPdf }] = await Promise.all([
          import('@react-pdf/renderer'),
          import('@/components/RelatorioRepasseMotoristaPDF'),
          import('@/lib/baixar-pdf'),
        ])
        const blob = await pdf(<RelatorioRepasseMotoristaPDF {...props} />).toBlob()
        const nomeMot = ((mot as any)?.nome || nomeExibicao).replace(/[^a-zA-Z0-9]/g, '_')
        await compartilharOuBaixarPdf({
          blob,
          nomeArquivo: `repasse-${nomeMot}-${intervaloInicio}-a-${intervaloFim}.pdf`,
          titulo: `Repasse — ${(mot as any)?.nome || nomeExibicao}`,
        })
      }
    } catch (e: any) {
      alert('Erro ao gerar relatorio: ' + (e?.message || e))
    } finally {
      setGerandoRel(null)
    }
  }

  if (loading) return <p className="text-center text-gray-400 text-sm py-10">Carregando repasses...</p>

  return (
    <div className="flex flex-col gap-3 pb-32">
      {/* Topo — totalizador do periodo */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          <p className="text-xs text-gray-400 mb-2">🤝 A pagar (motoristas)</p>
          <p className="text-xl font-bold" style={{ color: '#1D4ED8' }}>{fmtValor(totalGeralAPagar)}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          <p className="text-xs text-gray-400 mb-2">✓ Já pago no período</p>
          <p className="text-xl font-bold" style={{ color: '#0F6E56' }}>{fmtValor(totalGeralPago)}</p>
        </div>
      </div>

      {listaGrupos.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-gray-100">
          <p className="text-3xl mb-2">🤝</p>
          <p className="text-sm text-gray-500">Nenhum atendimento com repasse no período.</p>
          <p className="text-[11px] text-gray-400 mt-1">
            Só aparece aqui quando o motorista tem repasse configurado (parceiro/agregado) e existe atendimento no período.
          </p>
        </div>
      ) : listaGrupos.map(g => {
        const key = g.motoristaId || '__sem__'
        const aberto = expandido[key] || false
        const pendentes = g.corridas.filter(c => valorPendente(c) > 0)
        const todasSelecionadas = pendentes.length > 0 && pendentes.every(c => selecionadas[c.id])
        return (
          <div key={key} className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <button type="button" onClick={() => setExpandido(prev => ({ ...prev, [key]: !aberto }))}
              className="w-full text-left p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-800 truncate">{g.nome}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {g.corridas.length} atendimento{g.corridas.length !== 1 ? 's' : ''} · {pendentes.length} pendente{pendentes.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  {g.totalAPagar > 0 && (
                    <p className="text-sm font-bold" style={{ color: '#1D4ED8' }}>{fmtValor(g.totalAPagar)}</p>
                  )}
                  {g.totalPago > 0 && (
                    <p className="text-[11px]" style={{ color: '#0F6E56' }}>pago: {fmtValor(g.totalPago)}</p>
                  )}
                </div>
                <span className="text-gray-300 text-sm">{aberto ? '▲' : '▼'}</span>
              </div>
            </button>

            {aberto && (
              <div className="px-4 pb-4 flex flex-col gap-2" style={{ borderTop: '1px solid #f5f5f5' }}>
                {/* Relatorio de repasse — PDF e Excel do periodo pra esse
                    motorista. Antonio 2026-12-10 via Julimar. */}
                <div className="flex items-center gap-2 pt-3">
                  <button type="button"
                    onClick={() => baixarRelatorioRepasse(g.motoristaId, g.nome, 'pdf')}
                    disabled={gerandoRel !== null || g.motoristaId == null}
                    className="flex-1 text-[11px] font-semibold px-2.5 py-2 rounded-full disabled:opacity-40"
                    style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                    {gerandoRel === `${g.motoristaId}:pdf` ? 'Gerando...' : '📄 Baixar PDF'}
                  </button>
                  <button type="button"
                    onClick={() => baixarRelatorioRepasse(g.motoristaId, g.nome, 'excel')}
                    disabled={gerandoRel !== null || g.motoristaId == null}
                    className="flex-1 text-[11px] font-semibold px-2.5 py-2 rounded-full disabled:opacity-40"
                    style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                    {gerandoRel === `${g.motoristaId}:excel` ? 'Gerando...' : '📊 Baixar Excel'}
                  </button>
                </div>
                {pendentes.length > 0 && (
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 text-xs text-gray-600">
                      <input type="checkbox" checked={todasSelecionadas}
                        onChange={e => toggleTodasDoMotorista(g.motoristaId, e.target.checked)} />
                      selecionar todas pendentes
                    </label>
                    <button type="button" onClick={() => abrirBaixaTodasDoMotorista(g.motoristaId)}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                      style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                      💵 Quitar todas · {fmtValor(g.totalAPagar)}
                    </button>
                  </div>
                )}

                {g.corridas.map(c => {
                  const pago = c.repasse_status === 'pago'
                  const numero = c.numero_reserva || `#${c.id.slice(-5).toUpperCase()}`
                  const dataFmt = fmtDataBR(c.data_hora.slice(0, 10))
                  const horaFmt = c.data_hora.slice(11, 16)
                  return (
                    <div key={c.id} className="flex items-start gap-2 py-2 border-t border-gray-50">
                      <input type="checkbox" className="mt-1"
                        disabled={valorPendente(c) <= 0}
                        checked={!!selecionadas[c.id]}
                        onChange={e => setSelecionadas(prev => ({ ...prev, [c.id]: e.target.checked }))} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-gray-700 truncate">
                          <span className="font-mono text-gray-400">{numero}</span>{' '}
                          {trajeto(c.origem, c.destino)}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {dataFmt} às {horaFmt}h
                          {pago && c.repasse_data_pago && (
                            <span className="ml-2" style={{ color: '#0F6E56' }}>
                              · ✓ pago em {fmtDataBR(c.repasse_data_pago)}
                              {c.repasse_forma_pagamento && ` (${FORMA_LABEL[c.repasse_forma_pagamento] || c.repasse_forma_pagamento})`}
                            </span>
                          )}
                        </p>
                        {(reembolsosPorCorrida[c.id] || []).map(r => (
                          <p key={r.id} className="text-[11px]" style={{ color: '#854F0B' }}>
                            💰 Reembolso: {r.descricao || r.categoria || 'despesa'} · + {fmtValor(Number(r.valor) || 0)}
                            {r.motorista_reembolsado_em
                              ? <span style={{ color: '#0F6E56' }}> · ✓ pago em {fmtDataBR(r.motorista_reembolsado_em.slice(0, 10))}</span>
                              : ' · a pagar'}
                          </p>
                        ))}
                      </div>
                      <p className="text-xs font-bold shrink-0"
                        style={{ color: pago ? '#0F6E56' : '#1D4ED8' }}>
                        {fmtValor(Number(c.valor_repasse_motorista) || 0)}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}

      {/* Barra fixa de acao — so aparece quando ha selecao. Fica acima da
          bottom nav do empresarial (que e z-50 e pb ~64px). */}
      {idsSelecionados.length > 0 && (
        <div className="fixed left-0 right-0 z-40 px-4"
          style={{ bottom: 76 }}>
          <div className="max-w-lg mx-auto bg-white rounded-2xl shadow-lg border border-gray-200 p-3 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-gray-500">{idsSelecionados.length} selecionado{idsSelecionados.length !== 1 ? 's' : ''}</p>
              <p className="text-sm font-bold" style={{ color: '#1D4ED8' }}>{fmtValor(valorSelecionado)}</p>
            </div>
            <button onClick={() => setSelecionadas({})}
              className="text-xs font-semibold text-gray-500 px-2 py-2">
              limpar
            </button>
            <button onClick={() => setModalLoteAberto(true)}
              className="px-4 py-3 rounded-xl text-sm font-bold text-white"
              style={{ background: '#0F6E56' }}>
              ✓ Marcar como pagas
            </button>
          </div>
        </div>
      )}

      {/* Modal de baixa em lote — data + forma pra N corridas. */}
      {modalLoteAberto && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={() => setModalLoteAberto(false)}>
          <div className="w-full max-w-md bg-white rounded-t-2xl p-5 pb-10 flex flex-col gap-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-base font-bold text-gray-800">
                ✓ Marcar {idsSelecionados.length} repasse{idsSelecionados.length !== 1 ? 's' : ''} como pago{idsSelecionados.length !== 1 ? 's' : ''}
              </p>
              <button onClick={() => setModalLoteAberto(false)} className="text-gray-400 text-xl leading-none">✕</button>
            </div>
            <div className="rounded-xl p-3" style={{ background: '#F5F6F8' }}>
              <p className="text-xs text-gray-500">Total a marcar como pago</p>
              <p className="text-lg font-bold" style={{ color: '#0F6E56' }}>{fmtValor(valorSelecionado)}</p>
              {reembolsosSelecionados > 0 && (
                <p className="text-[11px] mt-0.5" style={{ color: '#854F0B' }}>
                  Repasse {fmtValor(valorSelecionado - reembolsosSelecionados)} + reembolso {fmtValor(reembolsosSelecionados)}
                </p>
              )}
            </div>
            <Campo label="Data do pagamento">
              <input type="date" value={loteData}
                onChange={e => setLoteData(e.target.value)}
                className="campo-input" />
            </Campo>
            <Campo label="Forma de pagamento">
              <select value={loteForma}
                onChange={e => setLoteForma(e.target.value as any)}
                className="campo-input">
                <option value="pix">Pix</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="transferencia">Transferência bancária</option>
                <option value="cartao">Cartão</option>
              </select>
            </Campo>
            <button onClick={confirmarBaixaLote} disabled={loteSalvando || !loteData}
              className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40"
              style={{ background: '#0F6E56' }}>
              {loteSalvando ? 'Salvando…' : `✓ Confirmar (${idsSelecionados.length})`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
