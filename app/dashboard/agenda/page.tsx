'use client'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { lerValor, paraCampo } from '@/lib/valor'
import CampoValor from '@/components/CampoValor'
import { agendarLembrete, apagarCorridaDoBanco } from '@/lib/lembrete-tela'
import { carregarRotaESaidas, conferirMudanca, saidaAtual, seguraAGrade, type SaidaRota, type VinculoCorrida } from '@/lib/mudar-saida'
import { format, startOfMonth, endOfMonth, eachDayOfInterval, startOfWeek, endOfWeek, isSameDay, isSameMonth, addMonths, subMonths, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ModalNovaEncomenda from '@/components/ModalNovaEncomenda'
import ModalNovoFretamento from '@/components/ModalNovoFretamento'
import ListaPassageirosFretamento from '@/components/ListaPassageirosFretamento'
import { MODALIDADES_PORTA } from '@/app/empresa/components/AgendamentoPublico'

type Agendamento = {
  id: string
  nome_passageiro: string
  parada_origem: string
  parada_destino: string
  turno: 'ida' | 'volta'
  valor: number
  status: 'agendado' | 'confirmado' | 'cancelado'
  data_viagem: string
  telefone_passageiro?: string
  forma_pagamento?: string
  rua?: string
  numero?: string
  bairro?: string
  municipio?: string
  cep?: string
  referencia?: string
  rua_desembarque?: string
  numero_desembarque?: string
  bairro_desembarque?: string
  municipio_desembarque?: string
  cep_desembarque?: string
  referencia_desembarque?: string
  quantidade_bagagem?: number | null
  ordem?: number | null
  modalidade_embarque?: string | null
  // Pedido de horário fora da grade. NÃO é passageiro confirmado nem ocupa
  // lugar — o gestor precisa ligar e fechar. Marcado na tela pra ninguém
  // contar com ele como reserva.
  pre_reserva?: boolean
  vinculo?: VinculoCorrida
  _source?: 'corrida_empresa'
}

// Reservas feitas pelo link público (corridas_empresa). O endereço precisa vir
// junto: quem pede para ser buscado em casa informa a rua no link.
const COLS_CORRIDA = 'id, rota_id, origem, destino, data_hora, cliente_nome, cliente_telefone, valor, status, forma_pagamento, modalidade_embarque, tipo_servico, horario_rota_id, rua, numero, bairro, municipio, cep, referencia, rua_desembarque, numero_desembarque, bairro_desembarque, municipio_desembarque, cep_desembarque, referencia_desembarque, quantidade_bagagem, ordem'

function detalhesDaCorrida(c: any) {
  return {
    ordem: c.ordem ?? null,
    vinculo: { rota_id: c.rota_id ?? null, horario_rota_id: c.horario_rota_id ?? null, tipo_servico: c.tipo_servico ?? null, hora: c.data_hora.slice(11, 16) } as VinculoCorrida,
    rua: c.rua ?? undefined,
    numero: c.numero ?? undefined,
    bairro: c.bairro ?? undefined,
    municipio: c.municipio ?? undefined,
    cep: c.cep ?? undefined,
    referencia: c.referencia ?? undefined,
    rua_desembarque: c.rua_desembarque ?? undefined,
    numero_desembarque: c.numero_desembarque ?? undefined,
    bairro_desembarque: c.bairro_desembarque ?? undefined,
    municipio_desembarque: c.municipio_desembarque ?? undefined,
    cep_desembarque: c.cep_desembarque ?? undefined,
    referencia_desembarque: c.referencia_desembarque ?? undefined,
    quantidade_bagagem: c.quantidade_bagagem ?? null,
  }
}

// Etiqueta curta do serviço contratado — o motorista precisa saber, olhando
// o card, se busca/deixa o passageiro em casa (Alexandre/Recife 2026-08-04).
const MODALIDADE_LABEL: Record<string, string> = {
  buscar:      '🏠 Buscar em casa',
  deixar:      '🏁 Deixar em casa',
  porta_porta: '🏠🏁 Porta a porta',
}

type Encomenda = {
  id: string
  nome: string
  telefone?: string
  valor: number
  observacao?: string
  pago: boolean
  valor_pago: number
  forma_pagamento?: string
  data_entrega?: string
  horario_entrega?: string
}

type Fretamento = {
  id: string
  cliente_nome: string
  telefone?: string | null
  origem: string
  destino: string
  data_saida: string
  horario_saida?: string | null
  horario_retorno_estimado?: string | null
  quantidade_pessoas?: number | null
  valor: number
  observacao?: string | null
  status_pagamento: string
  forma_pagamento?: string | null
  status: string
}

export default function AgendaPage() {
  console.log('AGENDA CARREGADA v2')
  const router = useRouter()
  const hoje = new Date()
  const [mesAtual, setMesAtual] = useState(new Date())
  const [diaSelecionado, setDiaSelecionado] = useState(new Date())
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([])
  const [loading, setLoading] = useState(true)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [modalEncomenda, setModalEncomenda] = useState(false)
  const [modalFretamento, setModalFretamento] = useState(false)
  const [fretamentosDoDia, setFretamentosDoDia] = useState<Fretamento[]>([])
  const [modalPDF, setModalPDF] = useState(false)
  const [rotas, setRotas] = useState<any[]>([])
  const [agendamentoDetalhe, setAgendamentoDetalhe] = useState<Agendamento | null>(null)
  const [diasTrabalho, setDiasTrabalho] = useState<number[]>([])
  const [nomeMotorista, setNomeMotorista] = useState('')
  const [encomendasDoDia, setEncomendasDoDia] = useState<Encomenda[]>([])
  // gestorUserId = user.id do dono da empresa. Populado quando eh motorista
  // funcionario, pra redirecionar SELECTs e INSERTs. Individual/gestor nao usa.
  const [empresaCtx, setEmpresaCtx] = useState<{ empresaId: string; motEmpresaId?: string; gestorUserId?: string } | null | undefined>(undefined)
  const [rotasEmpresa, setRotasEmpresa] = useState<{ id: string; nome: string | null; origem: string | null; destino: string | null; horario_ida: string | null; horario_volta: string | null; modo_endereco: 'paradas' | 'livre' | null; preco: number | null; capacidade?: number | null; motorista_id?: string | null; oferece_porta?: boolean | null; acrescimo_buscar?: number | null; acrescimo_deixar?: number | null }[]>([])
  // Sentido (ida/volta) de cada saída da rota, por id. As reservas do link
  // público guardam em qual saída entraram (horario_rota_id) — é essa a
  // fonte da verdade do turno. Antes o turno era ADIVINHADO comparando o
  // relógio da reserva com o horario_volta da rota, o que quebrava assim
  // que a rota passou a ter mais de uma saída por sentido.
  const [sentidoPorSaida, setSentidoPorSaida] = useState<Record<string, 'ida' | 'volta'>>({})
  const [isGestor, setIsGestor] = useState(false)
  const [gestorUserIds, setGestorUserIds] = useState<string[]>([])
  const [empresaReady, setEmpresaReady] = useState(false)
  const [rotaSelecionada, setRotaSelecionada] = useState('')

  // Busca por período — mesma ideia dos filtros do transfer (presets +
  // periodo personalizado), mas dentro da propria tela de calendario, sem
  // criar pagina nova. Pedido Rogerio 2026-07-31: cliente rota_fixa queria
  // buscar passageiro/periodo (ex: dia 1 ao 30) igual ja existe no transfer.
  const [buscaAberta, setBuscaAberta] = useState(false)
  const [buscaNome, setBuscaNome] = useState('')
  const [buscaPreset, setBuscaPreset] = useState<'mes_atual' | 'ultimos_7' | 'ultimos_30' | 'personalizado'>('mes_atual')
  const [buscaInicio, setBuscaInicio] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'))
  const [buscaFim, setBuscaFim] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [buscaResultados, setBuscaResultados] = useState<Agendamento[] | null>(null)
  const [buscaLoading, setBuscaLoading] = useState(false)

  useEffect(() => { detectarEmpresa().then(() => setEmpresaReady(true)) }, [])
  useEffect(() => { if (empresaReady) carregarMes() }, [empresaReady, mesAtual, rotaSelecionada])
  // empresaReady na dependência: sem isso, no primeiro carregamento as
  // encomendas/fretamentos buscavam ANTES de detectarEmpresa resolver o
  // gestorUserId — motorista funcionário consultava com o próprio user.id
  // e via lista vazia até trocar de dia manualmente.
  useEffect(() => {
    if (!empresaReady) return
    carregarEncomendasDoDia(diaSelecionado)
    carregarFretamentosDoDia(diaSelecionado)
  }, [empresaReady, diaSelecionado, rotaSelecionada])

  async function carregarMes() {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const inicio = format(startOfMonth(mesAtual), 'yyyy-MM-dd')
    const fim = format(endOfMonth(mesAtual), 'yyyy-MM-dd')

    if (isGestor) {
      const empresaId = empresaCtx?.empresaId

      let agsData: any[] = []
      if (gestorUserIds.length > 0) {
        let q = supabase.from('agendamentos').select('*')
          .in('motorista_id', gestorUserIds)
          .gte('data_viagem', inicio).lte('data_viagem', fim).neq('status', 'cancelado')
        if (rotaSelecionada) q = q.eq('rota_id', rotaSelecionada)
        const { data } = await q
        agsData = data || []
      }

      let corrData: any[] = []
      if (empresaId) {
        let cq = supabase.from('corridas_empresa')
          .select(COLS_CORRIDA)
          .eq('empresa_id', empresaId)
          .gte('data_hora', `${inicio}T00:00:00`)
          .lte('data_hora', `${fim}T23:59:59`)
          .neq('status', 'cancelada')
        if (rotaSelecionada) cq = cq.eq('rota_id', rotaSelecionada)
        const { data: cd } = await cq
        corrData = cd || []
      }

      const agsNormais: Agendamento[] = agsData
      const corrMapped: Agendamento[] = corrData.reduce((acc: Agendamento[], c: any) => {
        if (!c.data_hora || !c.cliente_nome) return acc
        const horaStr = c.data_hora.slice(11, 16)
        const rota = rotasEmpresa.find(r => r.id === c.rota_id)
        // Turno vem da SAÍDA em que a reserva entrou. Só cai no palpite pelo
        // relógio quando a reserva é antiga e não tem saída vinculada.
        const turno: 'ida' | 'volta' =
          (c.horario_rota_id ? sentidoPorSaida[c.horario_rota_id] : undefined)
          ?? (rota?.horario_volta?.slice(0, 5) === horaStr ? 'volta' : 'ida')
        acc.push({
          id: c.id,
          nome_passageiro: c.cliente_nome,
          parada_origem: c.origem || rota?.origem || '',
          parada_destino: c.destino || rota?.destino || '',
          turno,
          valor: Number(c.valor) || 0,
          status: (c.status === 'confirmada' ? 'confirmado' : 'agendado') as 'agendado' | 'confirmado' | 'cancelado',
          data_viagem: c.data_hora.slice(0, 10),
          telefone_passageiro: c.cliente_telefone ?? undefined,
          forma_pagamento: c.forma_pagamento ?? undefined,
        modalidade_embarque: c.modalidade_embarque ?? null,
          pre_reserva: c.tipo_servico === 'pre_reserva',
          ...detalhesDaCorrida(c),
          _source: 'corrida_empresa' as const,
        })
        return acc
      }, [])

      const todos = [...agsNormais, ...corrMapped].sort((a, b) => {
        if ((a.ordem ?? null) != null && (b.ordem ?? null) != null) return (a.ordem ?? 0) - (b.ordem ?? 0)
        if ((a.ordem ?? null) != null) return -1
        if ((b.ordem ?? null) != null) return 1
        return 0
      })
      setAgendamentos(todos)
      setLoading(false)
      return
    }

    // Motorista funcionario: agendamentos que ele salvou vao com motorista_id
    // = gestor (Etapa A). Precisa buscar pelo gestor pra ver o que anotou.
    // Filtrar por rota selecionada tambem (senao ve de todas as rotas juntas).
    const idParaBuscar = empresaCtx?.gestorUserId ?? user.id
    let ags = supabase.from('agendamentos').select('*')
      .eq('motorista_id', idParaBuscar)
      .gte('data_viagem', inicio).lte('data_viagem', fim).neq('status', 'cancelado')
    if (empresaCtx?.motEmpresaId && rotaSelecionada) {
      ags = ags.eq('rota_id', rotaSelecionada)
    }
    const [{ data }, { data: rts }, { data: mot }] = await Promise.all([
      ags,
      supabase.from('rotas').select('*').eq('motorista_id', user.id),
      supabase.from('motoristas').select('dias_trabalho, nome').eq('id', user.id).single(),
    ])

    // Motorista funcionario tambem ve os agendamentos do LINK PUBLICO da
    // empresa (gravados em corridas_empresa, nao em agendamentos). Antes so
    // o gestor mesclava essa tabela — o motorista da rota nao via os
    // passageiros que agendaram sozinhos pelo link. RLS ja liberada em
    // funcionario_corridas_empresa_select. Mesmo mapeamento usado no bloco
    // do gestor acima.
    let corrDataMot: any[] = []
    if (empresaCtx?.motEmpresaId && empresaCtx.empresaId) {
      let cq = supabase.from('corridas_empresa')
        .select(COLS_CORRIDA)
        .eq('empresa_id', empresaCtx.empresaId)
        .gte('data_hora', `${inicio}T00:00:00`)
        .lte('data_hora', `${fim}T23:59:59`)
        .neq('status', 'cancelada')
      if (rotaSelecionada) cq = cq.eq('rota_id', rotaSelecionada)
      const { data: cd } = await cq
      corrDataMot = cd || []
    }
    const corrMappedMot: Agendamento[] = corrDataMot.reduce((acc: Agendamento[], c: any) => {
      if (!c.data_hora || !c.cliente_nome) return acc
      const horaStr = c.data_hora.slice(11, 16)
      const rotaEmp = rotasEmpresa.find(r => r.id === c.rota_id)
      // Turno vem da SAÍDA em que a reserva entrou (ver comentário em
      // carregarMes). Palpite pelo relógio só pra reserva antiga sem vínculo.
      const turno: 'ida' | 'volta' =
        (c.horario_rota_id ? sentidoPorSaida[c.horario_rota_id] : undefined)
        ?? (rotaEmp?.horario_volta?.slice(0, 5) === horaStr ? 'volta' : 'ida')
      acc.push({
        id: c.id,
        nome_passageiro: c.cliente_nome,
        parada_origem: c.origem || rotaEmp?.origem || '',
        parada_destino: c.destino || rotaEmp?.destino || '',
        turno,
        valor: Number(c.valor) || 0,
        status: (c.status === 'confirmada' ? 'confirmado' : 'agendado') as 'agendado' | 'confirmado' | 'cancelado',
        data_viagem: c.data_hora.slice(0, 10),
        telefone_passageiro: c.cliente_telefone ?? undefined,
        forma_pagamento: c.forma_pagamento ?? undefined,
        modalidade_embarque: c.modalidade_embarque ?? null,
          pre_reserva: c.tipo_servico === 'pre_reserva',
        ...detalhesDaCorrida(c),
        _source: 'corrida_empresa' as const,
      })
      return acc
    }, [])

    if (data) setAgendamentos([...data, ...corrMappedMot].sort((a, b) => {
      if (a.ordem != null && b.ordem != null) return a.ordem - b.ordem
      if (a.ordem != null) return -1
      if (b.ordem != null) return 1
      return 0
    }))
    if (rts) setRotas(rts)
    if (mot?.dias_trabalho) setDiasTrabalho(mot.dias_trabalho)
    if (mot?.nome) setNomeMotorista(mot.nome)

    setLoading(false)
  }

  // Busca todos os passageiros (agendamentos + corridas_empresa) num periodo
  // arbitrario, sem ficar preso ao mes do calendario — mesmo mapeamento ja
  // usado em carregarMes, so que com inicio/fim escolhidos pelo gestor.
  async function executarBusca() {
    setBuscaLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setBuscaLoading(false); return }

    const hojeIso = format(new Date(), 'yyyy-MM-dd')
    let inicio = buscaInicio
    let fim = buscaFim
    if (buscaPreset === 'mes_atual') {
      inicio = format(startOfMonth(new Date()), 'yyyy-MM-dd')
      fim = hojeIso
    } else if (buscaPreset === 'ultimos_7') {
      inicio = format(subDays(new Date(), 6), 'yyyy-MM-dd')
      fim = hojeIso
    } else if (buscaPreset === 'ultimos_30') {
      inicio = format(subDays(new Date(), 29), 'yyyy-MM-dd')
      fim = hojeIso
    }

    const idParaBuscar = empresaCtx?.gestorUserId ?? user.id
    const empresaId = empresaCtx?.empresaId

    let agsData: any[] = []
    if (isGestor) {
      if (gestorUserIds.length > 0) {
        let q = supabase.from('agendamentos').select('*')
          .in('motorista_id', gestorUserIds)
          .gte('data_viagem', inicio).lte('data_viagem', fim).neq('status', 'cancelado')
        if (rotaSelecionada) q = q.eq('rota_id', rotaSelecionada)
        const { data } = await q
        agsData = data || []
      }
    } else {
      let q = supabase.from('agendamentos').select('*')
        .eq('motorista_id', idParaBuscar)
        .gte('data_viagem', inicio).lte('data_viagem', fim).neq('status', 'cancelado')
      if (empresaCtx?.motEmpresaId && rotaSelecionada) q = q.eq('rota_id', rotaSelecionada)
      const { data } = await q
      agsData = data || []
    }

    let corrData: any[] = []
    if (empresaId) {
      let cq = supabase.from('corridas_empresa')
        .select(COLS_CORRIDA)
        .eq('empresa_id', empresaId)
        .gte('data_hora', `${inicio}T00:00:00`)
        .lte('data_hora', `${fim}T23:59:59`)
        .neq('status', 'cancelada')
      if (rotaSelecionada) cq = cq.eq('rota_id', rotaSelecionada)
      const { data: cd } = await cq
      corrData = cd || []
    }

    const corrMapped: Agendamento[] = corrData.reduce((acc: Agendamento[], c: any) => {
      if (!c.data_hora || !c.cliente_nome) return acc
      const horaStr = c.data_hora.slice(11, 16)
      const rotaEmp = rotasEmpresa.find(r => r.id === c.rota_id)
      // Turno vem da SAÍDA em que a reserva entrou (ver comentário em
      // carregarMes). Palpite pelo relógio só pra reserva antiga sem vínculo.
      const turno: 'ida' | 'volta' =
        (c.horario_rota_id ? sentidoPorSaida[c.horario_rota_id] : undefined)
        ?? (rotaEmp?.horario_volta?.slice(0, 5) === horaStr ? 'volta' : 'ida')
      acc.push({
        id: c.id,
        nome_passageiro: c.cliente_nome,
        parada_origem: c.origem || rotaEmp?.origem || '',
        parada_destino: c.destino || rotaEmp?.destino || '',
        turno,
        valor: Number(c.valor) || 0,
        status: (c.status === 'confirmada' ? 'confirmado' : 'agendado') as 'agendado' | 'confirmado' | 'cancelado',
        data_viagem: c.data_hora.slice(0, 10),
        telefone_passageiro: c.cliente_telefone ?? undefined,
        forma_pagamento: c.forma_pagamento ?? undefined,
        modalidade_embarque: c.modalidade_embarque ?? null,
          pre_reserva: c.tipo_servico === 'pre_reserva',
        ...detalhesDaCorrida(c),
        _source: 'corrida_empresa' as const,
      })
      return acc
    }, [])

    const termo = buscaNome.trim().toLowerCase()
    const todos = [...agsData, ...corrMapped]
      .filter(a => !termo
        || a.nome_passageiro?.toLowerCase().includes(termo)
        || a.telefone_passageiro?.toLowerCase().includes(termo))
      .sort((a, b) => a.data_viagem === b.data_viagem
        ? 0
        : a.data_viagem < b.data_viagem ? -1 : 1)

    setBuscaResultados(todos)
    setBuscaLoading(false)
  }

  async function carregarEncomendasDoDia(data: Date) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const idParaBuscar = empresaCtx?.gestorUserId ?? user.id
    let q = supabase
      .from('encomendas')
      .select('id, nome, telefone, valor, observacao, pago, valor_pago, forma_pagamento, data_entrega, horario_entrega, rota_id')
      .eq('motorista_id', idParaBuscar)
      .eq('data_entrega', format(data, 'yyyy-MM-dd'))
      .order('criado_em', { ascending: true })
    // Filtro por rota (empresa): mostra as da rota selecionada + as sem rota
    // (encomendas antigas, criadas antes da coluna existir, não podem sumir).
    if (empresaCtx && rotaSelecionada) {
      q = q.or(`rota_id.eq.${rotaSelecionada},rota_id.is.null`)
    }
    const { data: encs } = await q
    setEncomendasDoDia(encs || [])
  }

  async function carregarFretamentosDoDia(data: Date) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const idParaBuscar = empresaCtx?.gestorUserId ?? user.id
    const { data: frets } = await supabase
      .from('fretamentos')
      .select('id, cliente_nome, telefone, origem, destino, data_saida, horario_saida, horario_retorno_estimado, quantidade_pessoas, valor, observacao, status_pagamento, forma_pagamento, status')
      .eq('motorista_id', idParaBuscar)
      .eq('data_saida', format(data, 'yyyy-MM-dd'))
      .order('horario_saida', { ascending: true, nullsFirst: true })
    setFretamentosDoDia((frets as Fretamento[]) || [])
  }

  // Carrega o sentido de cada saída da empresa numa vez só. Se falhar, o
  // mapa fica vazio e o turno cai no palpite antigo pelo relógio — degrada,
  // não quebra a agenda.
  async function carregarSentidoSaidas(empresaId: string) {
    const { data, error } = await supabase
      .from('horarios_rota')
      .select('id, sentido')
      .eq('empresa_id', empresaId)
    if (error) { console.error('[saidas] falha ao carregar sentido:', error.message); return }
    const mapa: Record<string, 'ida' | 'volta'> = {}
    for (const s of data || []) mapa[s.id as string] = s.sentido as 'ida' | 'volta'
    setSentidoPorSaida(mapa)
  }

  async function detectarEmpresa() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    // 1) Verifica se é gestor
    const { data: gestorRow } = await supabase
      .from('gestores').select('nome, empresa_id').eq('user_id', user.id).maybeSingle()
    if (gestorRow) {
      // Esta tela (e o template de WhatsApp que ela usa, com {turno}/{valor})
      // e feita SO pra rota_fixa. Empresa transfer/turismo tem sua propria
      // tela em /empresa/agendamentos/fretamentos, com o template certo
      // ({hora}, sem valor). Sem essa trava, quem chegasse aqui por link/
      // favorito antigo (de antes do hub /empresa/agendamentos existir) via
      // dado de corridas_empresa misturado como se fosse rota_fixa — foi o
      // que aconteceu com um cliente transfer (AAJP), que recebeu confirmacao
      // com "Ida" e valor em vez de horario. Mesmo guard ja usado no hub.
      const { data: empresaRow } = await supabase
        .from('empresas').select('tipo_operacao').eq('id', gestorRow.empresa_id).maybeSingle()
      if (empresaRow?.tipo_operacao === 'transfer' || empresaRow?.tipo_operacao === 'turismo') {
        router.replace('/empresa/agendamentos/fretamentos')
        return
      }
      setIsGestor(true)
      setNomeMotorista(gestorRow.nome || '')
      setEmpresaCtx({ empresaId: gestorRow.empresa_id })
      const { data: rts } = await supabase
        .from('rotas_empresa').select('id, nome, origem, destino, ativa, horario_ida, horario_volta, modo_endereco, preco, capacidade, oferece_porta, acrescimo_buscar, acrescimo_deixar')
        .eq('empresa_id', gestorRow.empresa_id).order('created_at', { ascending: true })
      setRotasEmpresa((rts || []).filter(r => r.ativa !== false))
      await carregarSentidoSaidas(gestorRow.empresa_id)
      const { data: motsEmp } = await supabase
        .from('motoristas_empresa').select('user_id')
        .eq('empresa_id', gestorRow.empresa_id).eq('status', 'ativo')
      const uIds = [
        ...((motsEmp || []).map(m => m.user_id).filter(Boolean) as string[]),
        user.id,
      ]
      setGestorUserIds(uIds)
      return
    }

    // 2) Verifica se é motorista de empresa
    const { data: motEmp } = await supabase
      .from('motoristas_empresa')
      .select('id, empresa_id')
      .eq('user_id', user.id)
      .maybeSingle()
    if (motEmp) {
      // Mesma trava do bloco do gestor acima — motorista funcionario de
      // transfer/turismo ja e mandado pra /motorista no login, mas isso nao
      // impede acesso direto por link/favoritos antigos.
      const { data: empresaRow } = await supabase
        .from('empresas').select('tipo_operacao').eq('id', motEmp.empresa_id).maybeSingle()
      if (empresaRow?.tipo_operacao === 'transfer' || empresaRow?.tipo_operacao === 'turismo') {
        router.replace('/motorista')
        return
      }
      // Busca gestor da empresa - fallback seguro se falhar (continua vendo zero,
      // mas nao trava). Necessario pra redirecionar SELECTs/INSERTs pro dono,
      // ja que a Etapa A padronizou motorista_id = gestor em novos registros.
      const { data: gRow } = await supabase
        .from('gestores')
        .select('user_id')
        .eq('empresa_id', motEmp.empresa_id)
        .limit(1)
        .maybeSingle()
      const gestorUid = gRow?.user_id || undefined
      setEmpresaCtx({ empresaId: motEmp.empresa_id, motEmpresaId: motEmp.id, gestorUserId: gestorUid })
      const { data: rts } = await supabase
        .from('rotas_empresa')
        .select('id, nome, origem, destino, ativa, horario_ida, horario_volta, modo_endereco, preco, capacidade, motorista_id, oferece_porta, acrescimo_buscar, acrescimo_deixar')
        .eq('empresa_id', motEmp.empresa_id)
        .order('created_at', { ascending: true })
      const rotasAtivas = (rts || []).filter(r => r.ativa !== false)
      setRotasEmpresa(rotasAtivas)
      await carregarSentidoSaidas(motEmp.empresa_id)
      // Pré-seleciona a rota atribuída a este motorista (rotas_empresa.motorista_id
      // guarda o id de motoristas_empresa). Ele abre a agenda já vendo só a
      // rota dele; pode trocar pra "Todas as rotas" no seletor se quiser.
      const rotaDoMotorista = rotasAtivas.find((r: any) => r.motorista_id === motEmp.id)
      if (rotaDoMotorista) setRotaSelecionada(rotaDoMotorista.id)
    } else {
      setEmpresaCtx(null)
    }
  }

  async function concluirEncomenda(enc: Encomenda) {
    await supabase.from('encomendas').update({
      pago: true,
      valor_pago: enc.valor,
      data_pago: format(new Date(), 'yyyy-MM-dd'),
    }).eq('id', enc.id)
    carregarEncomendasDoDia(diaSelecionado)
  }

  const inicioSemana = startOfWeek(startOfMonth(mesAtual), { weekStartsOn: 0 })
  const fimSemana = endOfWeek(endOfMonth(mesAtual), { weekStartsOn: 0 })
  const dias = eachDayOfInterval({ start: inicioSemana, end: fimSemana })

  const agsDoDia = agendamentos.filter(a => a.data_viagem === format(diaSelecionado, 'yyyy-MM-dd'))
  const ida = agsDoDia.filter(a => a.turno === 'ida')
  const volta = agsDoDia.filter(a => a.turno === 'volta')

  const diasComAgs = new Set(agendamentos.map(a => a.data_viagem))

  const amanha = new Date(); amanha.setDate(hoje.getDate() + 1)
  const isAmanha = isSameDay(diaSelecionado, amanha)

  const rotaPrimaria = rotas[0]
  const rotaEmpresaAtiva = rotasEmpresa.find(r => r.id === rotaSelecionada) ?? rotasEmpresa[0]
  const horarioIda = (rotaPrimaria?.horario_ida || rotaEmpresaAtiva?.horario_ida)?.slice(0, 5) || ''
  const horarioVolta = (rotaPrimaria?.horario_volta || rotaEmpresaAtiva?.horario_volta)?.slice(0, 5) || ''
  const isDiaTrabalhoSelecionado = diasTrabalho.length === 0 || diasTrabalho.includes(diaSelecionado.getDay())

  return (
    <div>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-0">
        {isGestor && (
          <Link href="/empresa" className="inline-flex items-center gap-1 text-xs font-medium mb-2" style={{ color: '#9FE1CB' }}>
            ‹ Voltar ao painel
          </Link>
        )}
        <p style={{ color: '#E1F5EE' }} className="text-base font-semibold mb-1">Agenda</p>
        <p style={{ color: '#5DCAA5' }} className="text-xs mb-3">Toque em um dia para ver os passageiros</p>

        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setMesAtual(m => subMonths(m, 1))}
            style={{ background: '#085041', color: '#9FE1CB' }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-lg font-bold">‹</button>
          <span style={{ color: '#E1F5EE' }} className="text-sm font-semibold capitalize">
            {format(mesAtual, 'MMMM yyyy', { locale: ptBR })}
          </span>
          <button onClick={() => setMesAtual(m => addMonths(m, 1))}
            style={{ background: '#085041', color: '#9FE1CB' }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-lg font-bold">›</button>
        </div>

        <div className="grid grid-cols-7 mb-1">
          {['D','S','T','Q','Q','S','S'].map((d, i) => (
            <div key={i} style={{ color: '#5DCAA5' }} className="text-[10px] text-center pb-1">{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 pb-3">
          {dias.map((dia, i) => {
            const chave = format(dia, 'yyyy-MM-dd')
            const temAgs = diasComAgs.has(chave)
            const isHoje = isSameDay(dia, hoje)
            const isSel = isSameDay(dia, diaSelecionado)
            const isOutro = !isSameMonth(dia, mesAtual)
            const isDiaTrabalho = diasTrabalho.length === 0 || diasTrabalho.includes(dia.getDay())
            const opacity = isOutro ? 0.3 : !isDiaTrabalho ? 0.3 : 1
            return (
              <button key={i} onClick={() => setDiaSelecionado(dia)}
                className="h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors"
                style={{
                  background: isSel ? '#E1F5EE' : isHoje ? '#085041' : !isDiaTrabalho && !isOutro ? '#062e26' : 'transparent',
                  opacity,
                }}>
                <span className="text-xs leading-none font-medium"
                  style={{ color: isSel ? '#085041' : '#E1F5EE' }}>
                  {dia.getDate()}
                </span>
                {temAgs && (
                  <div className="w-1 h-1 rounded-full"
                    style={{ background: isSel ? '#1D9E75' : '#9FE1CB' }} />
                )}
              </button>
            )
          })}
        </div>

        {/* Seletor de rota: gestor E motorista funcionário. O motorista abre
            pré-selecionado na rota dele (setado em detectarEmpresa) mas pode
            ver "Todas as rotas" se precisar cobrir outra. */}
        {(isGestor || !!empresaCtx?.motEmpresaId) && rotasEmpresa.length > 0 && (
          <div className="pb-3">
            <p className="text-xs font-medium mb-1.5" style={{ color: '#9FE1CB' }}>Rota</p>
            <select
              value={rotaSelecionada}
              onChange={e => setRotaSelecionada(e.target.value)}
              className="w-full rounded-xl text-sm outline-none"
              style={{
                background: 'rgba(255,255,255,0.15)',
                color: '#E1F5EE',
                border: '1px solid rgba(255,255,255,0.25)',
                padding: '10px 12px',
              }}>
              <option value="" style={{ background: '#0F6E56', color: '#9FE1CB' }}>
                Todas as rotas
              </option>
              {rotasEmpresa.map(r => (
                <option key={r.id} value={r.id} style={{ background: '#fff', color: '#222' }}>
                  {r.nome || `${r.origem || ''} → ${r.destino || ''}`}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="px-4 py-4">
        {/* Busca por período — mesma ideia dos filtros do transfer (nome +
            presets de periodo), sem sair da tela de calendario. Fica acima
            da visao do dia e nao mexe em nada dela. */}
        <div className="bg-white rounded-2xl border border-gray-100 p-3 mb-4">
          <button onClick={() => setBuscaAberta(v => !v)}
            className="w-full flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">🔍 Buscar por nome ou período</span>
            <span className="text-xs text-gray-400">{buscaAberta ? 'Fechar ▲' : 'Abrir ▼'}</span>
          </button>

          {buscaAberta && (
            <div className="mt-3 flex flex-col gap-2">
              <input value={buscaNome} onChange={e => setBuscaNome(e.target.value)}
                placeholder="Nome ou telefone do passageiro"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600" />

              <div className="grid grid-cols-2 gap-2">
                {([
                  { key: 'mes_atual', label: 'Este mês' },
                  { key: 'ultimos_7', label: 'Últimos 7 dias' },
                  { key: 'ultimos_30', label: 'Últimos 30 dias' },
                  { key: 'personalizado', label: '📅 Personalizado' },
                ] as const).map(p => (
                  <button key={p.key} onClick={() => setBuscaPreset(p.key)}
                    className="py-2 rounded-xl text-xs font-medium border transition-all"
                    style={buscaPreset === p.key
                      ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                      : { background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                    {p.label}
                  </button>
                ))}
              </div>

              {buscaPreset === 'personalizado' && (
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={buscaInicio} onChange={e => setBuscaInicio(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600" />
                  <input type="date" value={buscaFim} onChange={e => setBuscaFim(e.target.value)}
                    min={buscaInicio}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600" />
                </div>
              )}

              <div className="flex gap-2">
                <button onClick={executarBusca} disabled={buscaLoading}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
                  style={{ background: '#1D9E75', color: '#fff' }}>
                  {buscaLoading ? 'Buscando...' : 'Buscar'}
                </button>
                {buscaResultados !== null && (
                  <button onClick={() => setBuscaResultados(null)}
                    className="py-2.5 px-4 rounded-xl text-sm font-semibold border"
                    style={{ background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                    ✕ Limpar
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {buscaResultados !== null && (
          <div className="mb-4">
            <div className="flex justify-between items-center mb-2">
              <p className="text-sm font-semibold text-gray-700">
                {buscaResultados.length} resultado{buscaResultados.length !== 1 ? 's' : ''}
              </p>
              {buscaResultados.length > 0 && (
                <p className="text-sm font-bold" style={{ color: '#0F6E56' }}>
                  R$ {buscaResultados.reduce((s, a) => s + (Number(a.valor) || 0), 0).toFixed(2).replace('.', ',')}
                </p>
              )}
            </div>
            {buscaResultados.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-3xl mb-2">🔎</p>
                <p className="text-gray-400 text-sm">Nada encontrado nesse período</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {buscaResultados.map(a => (
                  <button key={a.id} onClick={() => setAgendamentoDetalhe(a)}
                    className="w-full text-left bg-white rounded-2xl p-3 border border-gray-100 active:opacity-75">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">{a.nome_passageiro}</p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {a.data_viagem.slice(8, 10)}/{a.data_viagem.slice(5, 7)} · {a.turno === 'ida' ? '↑ Ida' : '↓ Volta'} · {a.parada_origem} → {a.parada_destino}
                        </p>
                      </div>
                      <p className="text-sm font-bold flex-shrink-0" style={{ color: '#0F6E56' }}>
                        R$ {Number(a.valor).toFixed(2).replace('.', ',')}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="border-t border-gray-100 my-4" />
          </div>
        )}

        {isAmanha && (
          <div style={{ background: '#FAEEDA', borderColor: '#FAC775' }}
            className="border rounded-xl p-3 flex gap-3 mb-4">
            <span className="text-lg">🔔</span>
            <p style={{ color: '#633806' }} className="text-xs leading-relaxed">
              <strong>Amanhã:</strong>{' '}
              {ida.length > 0 && volta.length > 0
                ? `${ida.length} na ida e ${volta.length} na volta`
                : `${agsDoDia.length} passageiro${agsDoDia.length !== 1 ? 's' : ''}`}
              . Ligue para confirmar antes de sair!
            </p>
          </div>
        )}

        <div className="flex justify-between items-center mb-3">
          <p className="text-sm font-semibold text-gray-800 capitalize">
            {format(diaSelecionado, "EEEE, dd 'de' MMM", { locale: ptBR })}
          </p>
          {/* Contagem SEPARADA por turno. Somar os dois dava a impressao de
              van cheia quando na verdade eram duas viagens diferentes: 3 na
              ida + 10 na volta apareciam como "13 passageiros", sendo que
              cada sentido tem a sua propria lotacao (relatado por cliente
              do app individual, 2026-08-12). */}
          {agsDoDia.length > 0 && (
            <span className="text-xs text-gray-400">
              {ida.length > 0 && volta.length > 0
                ? `${ida.length} ida · ${volta.length} volta`
                : `${agsDoDia.length} passageiro${agsDoDia.length !== 1 ? 's' : ''}`}
            </span>
          )}
        </div>

        {loading ? (
          <p className="text-center text-gray-400 text-sm py-6">Carregando...</p>
        ) : agsDoDia.length === 0 && encomendasDoDia.length === 0 && fretamentosDoDia.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-3xl mb-2">📭</p>
            <p className="text-gray-400 text-sm">Nenhum passageiro neste dia</p>
          </div>
        ) : (
          <>
            {ida.length > 0 && (
              <BlocoTurno turno="ida" horario={horarioIda + 'h'} passageiros={ida} onAtualizar={carregarMes} onVerDetalhe={setAgendamentoDetalhe} />
            )}
            {volta.length > 0 && (
              <BlocoTurno turno="volta" horario={horarioVolta + 'h'} passageiros={volta} onAtualizar={carregarMes} onVerDetalhe={setAgendamentoDetalhe} />
            )}
            {encomendasDoDia.length > 0 && (
              <BlocoEncomendas encomendas={encomendasDoDia} onConcluir={concluirEncomenda} />
            )}
            {fretamentosDoDia.length > 0 && (
              <BlocoFretamentos fretamentos={fretamentosDoDia} nomeMotorista={nomeMotorista} onAtualizar={() => carregarFretamentosDoDia(diaSelecionado)} />
            )}
          </>
        )}

        {agsDoDia.length > 0 && (
          <button
            onClick={() => setModalPDF(true)}
            className="w-full py-3 rounded-xl text-sm font-semibold mt-3 flex items-center justify-center gap-2"
            style={{ background: '#E6F1FB', color: '#185FA5' }}>
            📋 Gerar lista de passageiros (PDF)
          </button>
        )}

        {!isDiaTrabalhoSelecionado && (
          <div style={{ background: '#FCEBEB', borderColor: '#F5BCBC' }}
            className="border rounded-xl px-4 py-3 mt-3">
            <p className="text-sm font-semibold" style={{ color: '#A32D2D' }}>
              🚫 Você não trabalha neste dia
            </p>
            <p className="text-xs mt-1" style={{ color: '#7f1d1d' }}>
              Altere os dias de trabalho nas Configurações se necessário.
            </p>
          </div>
        )}
        <button
          onClick={() => { if (isDiaTrabalhoSelecionado) setMostrarForm(true) }}
          disabled={!isDiaTrabalhoSelecionado}
          className="w-full py-3 rounded-xl text-white text-sm font-semibold mt-3 flex items-center justify-center gap-2 disabled:opacity-40"
          style={{ background: isDiaTrabalhoSelecionado ? '#1D9E75' : '#9ca3af' }}>
          {isDiaTrabalhoSelecionado ? '+ Agendar passageiro neste dia' : '🚫 Sem rota neste dia'}
        </button>
        <button onClick={() => setModalEncomenda(true)}
          className="w-full py-3 rounded-xl text-sm font-semibold mt-2 flex items-center justify-center gap-2"
          style={{ background: '#FAEEDA', color: '#854F0B' }}>
          📦 Agendar encomenda neste dia
        </button>
        {/* Botao de fretamento so aparece pra motorista individual.
            Empresa/gestor tem hub proprio em /empresa/agendamentos com card
            de fretamento separado (UX limpa - cada tela um proposito). */}
        {empresaReady && !empresaCtx && (
          <button onClick={() => setModalFretamento(true)}
            className="w-full py-3 rounded-xl text-sm font-semibold mt-2 flex items-center justify-center gap-2"
            style={{ background: '#FEF3C7', color: '#92400E' }}>
            🚌 Agendar fretamento neste dia
          </button>
        )}
        <div className="h-20" />
      </div>

      {agendamentoDetalhe && (
        <DetalhePassageiro
          p={agendamentoDetalhe}
          horarioIda={horarioIda}
          horarioVolta={horarioVolta}
          onVoltar={() => setAgendamentoDetalhe(null)}
          onAtualizar={() => { setAgendamentoDetalhe(null); carregarMes() }}
        />
      )}

      {mostrarForm && (
        <FormAgendamento
          data={diaSelecionado}
          rotas={rotas}
          empresaCtx={empresaCtx ?? null}
          rotasEmpresa={rotasEmpresa}
          onFechar={() => setMostrarForm(false)}
          onSalvo={() => { setMostrarForm(false); carregarMes() }}
        />
      )}

      {modalEncomenda && (
        <ModalNovaEncomenda
          dataSelecionada={diaSelecionado}
          rotasEmpresa={empresaCtx ? rotasEmpresa : undefined}
          rotaDefault={empresaCtx ? rotaSelecionada || undefined : undefined}
          onFechar={() => setModalEncomenda(false)}
          onSalvo={() => { setModalEncomenda(false); carregarEncomendasDoDia(diaSelecionado) }}
        />
      )}

      {modalFretamento && (
        <ModalNovoFretamento
          dataSelecionada={diaSelecionado}
          onFechar={() => setModalFretamento(false)}
          onSalvo={() => { setModalFretamento(false); carregarFretamentosDoDia(diaSelecionado) }}
        />
      )}

      {modalPDF && (
        <ModalListaPDF
          diaSelecionado={diaSelecionado}
          agsDoDia={agsDoDia}
          nomeMotorista={nomeMotorista}
          rotaPrimaria={rotaPrimaria ?? rotasEmpresa[0] ?? null}
          onFechar={() => setModalPDF(false)}
        />
      )}
    </div>
  )
}

function BlocoTurno({ turno, horario, passageiros, onAtualizar, onVerDetalhe }: {
  turno: 'ida' | 'volta', horario: string, passageiros: Agendamento[],
  onAtualizar: () => void, onVerDetalhe: (a: Agendamento) => void
}) {
  const [lista, setLista] = useState(passageiros)
  const listaRef = useRef(passageiros)
  const dragIdx = useRef<number | null>(null)
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const propSet = new Set(passageiros.map(p => p.id))
    const curSet = new Set(listaRef.current.map(p => p.id))
    const mudou = propSet.size !== curSet.size || Array.from(propSet).some(id => !curSet.has(id))
    if (mudou) {
      listaRef.current = passageiros
      setLista(passageiros)
    }
  }, [passageiros])

  const sub = lista.reduce((s, a) => s + a.valor, 0)

  async function salvarOrdem(novaLista: Agendamento[]) {
    // Quem veio pelo link fica em outra tabela. Lá o banco pode recusar sem
    // devolver erro (motorista não altera reserva que não é dele): por isso o
    // select, que mostra se alguma linha mudou.
    const falhas = await Promise.all(novaLista.map(async (a, i) => {
      if (a._source !== 'corrida_empresa') {
        const { error } = await supabase.from('agendamentos').update({ ordem: i }).eq('id', a.id)
        return !!error
      }
      const { data, error } = await supabase.from('corridas_empresa').update({ ordem: i }).eq('id', a.id).select('id')
      return !!error || !data?.length
    }))
    const semSalvar = novaLista.filter((_, i) => falhas[i])
    if (semSalvar.length > 0) {
      alert(`A nova ordem não foi salva para: ${semSalvar.map(a => a.nome_passageiro).join(', ')}. Peça ao gestor para arrumar a ordem ou tente de novo.`)
    }
  }

  function reordenar(de: number, para: number) {
    const novas = [...listaRef.current]
    const [item] = novas.splice(de, 1)
    novas.splice(para, 0, item)
    listaRef.current = novas
    setLista(novas)
    return novas
  }

  function onDragStart(idx: number) {
    dragIdx.current = idx
    setDraggingIdx(idx)
  }

  function onDragEnter(idx: number) {
    if (dragIdx.current === null || dragIdx.current === idx) return
    reordenar(dragIdx.current, idx)
    dragIdx.current = idx
    setDraggingIdx(idx)
  }

  function onDragEnd() {
    dragIdx.current = null
    setDraggingIdx(null)
    salvarOrdem(listaRef.current)
  }

  function handleTouchStart(e: React.TouchEvent, idx: number) {
    e.preventDefault()
    dragIdx.current = idx
    setDraggingIdx(idx)
    let currentDragIdx = idx

    function move(ev: TouchEvent) {
      ev.preventDefault()
      const touch = ev.touches[0]
      const el = document.elementFromPoint(touch.clientX, touch.clientY)
      if (!el || !containerRef.current?.contains(el)) return
      const itemEl = el.closest('[data-drag-idx]') as HTMLElement
      if (!itemEl) return
      const newIdx = parseInt(itemEl.dataset.dragIdx ?? '-1')
      if (isNaN(newIdx) || newIdx < 0 || newIdx === currentDragIdx) return
      reordenar(currentDragIdx, newIdx)
      currentDragIdx = newIdx
      dragIdx.current = newIdx
      setDraggingIdx(newIdx)
    }

    function end() {
      dragIdx.current = null
      setDraggingIdx(null)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      salvarOrdem(listaRef.current)
    }

    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', end)
  }

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            {turno === 'ida' ? 'Ida' : 'Volta'}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-md font-medium"
            style={turno === 'ida'
              ? { background: '#E1F5EE', color: '#0F6E56' }
              : { background: '#FAEEDA', color: '#854F0B' }}>
            {horario}
          </span>
        </div>
        <span className="text-xs text-gray-400">R$ {sub.toFixed(0)}</span>
      </div>
      <div ref={containerRef}>
        {lista.map((p, i) => (
          <div key={p.id} draggable
            data-drag-idx={i}
            onDragStart={() => onDragStart(i)}
            onDragEnter={() => onDragEnter(i)}
            onDragEnd={onDragEnd}
            onDragOver={e => e.preventDefault()}
            style={{ marginBottom: 8, borderRadius: 12, background: draggingIdx === i ? '#E1F5EE' : 'transparent' }}>
            <CardPassageiro p={p} onVerDetalhe={() => onVerDetalhe(p)} onGripTouchStart={(e) => handleTouchStart(e, i)} />
          </div>
        ))}
      </div>
    </div>
  )
}

function CardPassageiro({ p, onVerDetalhe, onGripTouchStart }: {
  p: Agendamento, onVerDetalhe: () => void, onGripTouchStart?: (e: React.TouchEvent) => void
}) {
  const nome = p.nome_passageiro || '?'
  const iniciais = nome.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()
  const cores = ['#E1F5EE|#0F6E56', '#FAEEDA|#854F0B', '#E6F1FB|#185FA5', '#EEEDFE|#534AB7']
  const cor = cores[nome.charCodeAt(0) % cores.length].split('|')

  return (
    <button
      onClick={onVerDetalhe}
      className="w-full bg-white border border-gray-100 rounded-xl p-3 flex items-center gap-2 text-left active:opacity-70 transition-opacity"
      style={{ cursor: 'pointer' }}>
      <div
        onTouchStart={onGripTouchStart}
        onClick={e => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '2px 4px', flexShrink: 0, cursor: 'grab', touchAction: 'none' }}>
        <div style={{ width: 14, height: 3, borderRadius: 2, background: '#1D9E75' }} />
        <div style={{ width: 14, height: 3, borderRadius: 2, background: '#1D9E75' }} />
        <div style={{ width: 14, height: 3, borderRadius: 2, background: '#1D9E75' }} />
      </div>
      <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
        style={{ background: cor[0], color: cor[1] }}>{iniciais}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-gray-800 truncate">{p.nome_passageiro}</p>
        <p className="text-xs text-gray-400">{p.parada_origem} → {p.parada_destino}</p>
        {p.telefone_passageiro && (
          <p className="text-xs text-gray-400">{p.telefone_passageiro}{!!p.quantidade_bagagem && ` · 🧳 ${p.quantidade_bagagem}`}</p>
        )}
        {!p.telefone_passageiro && !!p.quantidade_bagagem && (
          <p className="text-xs text-gray-400">🧳 {p.quantidade_bagagem}</p>
        )}
        {p.modalidade_embarque && MODALIDADE_LABEL[p.modalidade_embarque] && (
          <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full mt-1"
            style={{ background: '#F0FDF4', color: '#166534' }}>
            {MODALIDADE_LABEL[p.modalidade_embarque]}
          </span>
        )}
        {/* Pedido de horário fora da grade: não é passageiro confirmado.
            Sem esse aviso o gestor contaria com ele como reserva. */}
        {p.pre_reserva && (
          <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full mt-1"
            style={{ background: '#FEF3C7', color: '#92400E' }}>
            ⏳ Pediu este horário — ligar para fechar
          </span>
        )}
      </div>
      <div className="text-right flex-shrink-0">
        {/* Pré-reserva não tem valor: é cotação, o gestor fecha o preço. */}
        {!p.pre_reserva && (
          <p className="text-sm font-bold" style={{ color: '#1D9E75' }}>R$ {p.valor.toFixed(0)}</p>
        )}
        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium"
          style={p.pre_reserva
            ? { background: '#FEF3C7', color: '#92400E' }
            : p.status === 'confirmado'
            ? { background: '#E1F5EE', color: '#0F6E56' }
            : { background: '#f0f0f0', color: '#888' }}>
          {p.pre_reserva ? 'Pedido' : p.status === 'confirmado' ? 'Confirmado' : 'Agendado'}
        </span>
      </div>
      <span className="text-gray-300 text-sm ml-1">›</span>
    </button>
  )
}

function DetalhePassageiro({ p, onVoltar, onAtualizar, horarioIda, horarioVolta }: {
  p: Agendamento, onVoltar: () => void, onAtualizar: () => void,
  horarioIda: string, horarioVolta: string
}) {
  const dataFmt = format(new Date(p.data_viagem + 'T00:00:00'), "EEEE, dd 'de' MMMM", { locale: ptBR })
  // Quem veio pelo link tem o horário da própria saída, que pode não ser o
  // horário principal da rota.
  const turnoLabel = p.turno === 'ida' ? `Ida (${p.vinculo?.hora || horarioIda}h)` : `Volta (${p.vinculo?.hora || horarioVolta}h)`
  const formaLabel: Record<string, string> = {
    dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão', pendente: 'A cobrar', fiado: 'Fiado', a_definir: 'A definir'
  }
  const temEndereco = p.rua || p.numero || p.bairro || p.municipio || p.cep || p.referencia
  const temEnderecoDesembarque = p.rua_desembarque || p.numero_desembarque || p.bairro_desembarque || p.municipio_desembarque || p.cep_desembarque || p.referencia_desembarque
  const [statusLocal, setStatusLocal] = useState(p.status)
  const [mensagemTemplate, setMensagemTemplate] = useState<string | null>(null)

  // Busca a mensagem personalizada de quem é dono deste agendamento (empresa,
  // se o gestor/funcionário estiver logado; motorista individual caso
  // contrário) assim que a tela abre — pré-carregada pra não atrasar o
  // window.open() no clique (senão o navegador bloqueia como pop-up).
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: gestorRow } = await supabase
        .from('gestores').select('empresa_id').eq('user_id', user.id).maybeSingle()
      let empresaId = gestorRow?.empresa_id
      if (!empresaId) {
        const { data: motEmp } = await supabase
          .from('motoristas_empresa').select('empresa_id').eq('user_id', user.id).maybeSingle()
        empresaId = motEmp?.empresa_id
      }
      if (empresaId) {
        const { data: emp } = await supabase.from('empresas').select('mensagem_confirmacao').eq('id', empresaId).maybeSingle()
        setMensagemTemplate(emp?.mensagem_confirmacao || null)
      } else {
        const { data: mot } = await supabase.from('motoristas').select('mensagem_confirmacao').eq('id', user.id).maybeSingle()
        setMensagemTemplate(mot?.mensagem_confirmacao || null)
      }
    })()
  }, [])

  function abrirWhatsApp() {
    if (!p.telefone_passageiro) return
    const tel = p.telefone_passageiro.replace(/\D/g, '')
    const dataMsg = format(new Date(p.data_viagem + 'T00:00:00'), 'dd/MM', { locale: ptBR })
    const valorFmt = p.valor.toFixed(2).replace('.', ',')
    const template = mensagemTemplate
      || 'Olá {nome}! 👋\n\nConfirmando sua viagem:\n📍 {origem} → {destino}\n📅 {data} - {turno}\n💰 R$ {valor}\n\nTudo certo? ✅'
    const msg = encodeURIComponent(
      template
        .replaceAll('{nome}', p.nome_passageiro)
        .replaceAll('{origem}', p.parada_origem)
        .replaceAll('{destino}', p.parada_destino)
        .replaceAll('{data}', dataMsg)
        .replaceAll('{turno}', turnoLabel)
        .replaceAll('{valor}', valorFmt)
    )
    window.open(`https://wa.me/55${tel}?text=${msg}`, '_blank')
  }

  function abrirMaps() {
    const partes = [p.rua, p.numero, p.bairro, p.municipio, p.cep].filter(Boolean)
    if (!partes.length) return
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.join(', '))}`, '_blank')
  }

  function abrirMapsDesembarque() {
    const partes = [p.rua_desembarque, p.numero_desembarque, p.bairro_desembarque, p.municipio_desembarque, p.cep_desembarque].filter(Boolean)
    if (!partes.length) return
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.join(', '))}`, '_blank')
  }

  async function confirmar() {
    if (p._source === 'corrida_empresa') {
      const { data, error } = await supabase.from('corridas_empresa').update({ status: 'confirmada' }).eq('id', p.id).select('id')
      if (error || !data?.length) { alert('Não foi possível confirmar. Tente de novo ou peça ao gestor da empresa.'); return }
    } else {
      await supabase.from('agendamentos').update({ status: 'confirmado' }).eq('id', p.id)
    }
    onAtualizar()
  }

  async function cancelar() {
    if (!confirm('Cancelar este agendamento?')) return
    if (p._source === 'corrida_empresa') {
      const { data, error } = await supabase.from('corridas_empresa').update({ status: 'cancelada' }).eq('id', p.id).select('id')
      if (error || !data?.length) { alert('Não foi possível cancelar. Tente de novo ou peça ao gestor da empresa.'); return }
      agendarLembrete(p.id)
    } else {
      await supabase.from('agendamentos').update({ status: 'cancelado' }).eq('id', p.id)
    }
    setStatusLocal('cancelado')
  }

  async function apagar() {
    if (!confirm('Tem certeza que deseja apagar este agendamento?')) return
    if (p._source === 'corrida_empresa') {
      const erroApagar = await apagarCorridaDoBanco(p.id)
      if (erroApagar) { alert('Erro ao apagar: ' + erroApagar); return }
    } else {
      await supabase.from('agendamentos').delete().eq('id', p.id)
    }
    onAtualizar()
  }

  const [editando, setEditando] = useState(false)
  const [contactsApiEdit, setContactsApiEdit] = useState(false)
  useEffect(() => { setContactsApiEdit('contacts' in navigator) }, [])
  async function selecionarContatoEdit() {
    try {
      const contacts = await (navigator as any).contacts.select(['name', 'tel'], { multiple: false })
      if (!contacts?.length) return
      const c = contacts[0]
      setFormEdit(f => ({
        ...f,
        nome_passageiro: c.name?.[0] ?? f.nome_passageiro,
        telefone_passageiro: c.tel?.[0] ?? f.telefone_passageiro,
      }))
    } catch {}
  }
  const [formEdit, setFormEdit] = useState({
    nome_passageiro: p.nome_passageiro,
    telefone_passageiro: p.telefone_passageiro || '',
    data_viagem: p.data_viagem,
    parada_origem: p.parada_origem,
    parada_destino: p.parada_destino,
    turno: p.turno as 'ida' | 'volta',
    valor: paraCampo(p.valor),
    forma_pagamento: p.forma_pagamento || 'dinheiro',
    rua: p.rua || '',
    numero: p.numero || '',
    bairro: p.bairro || '',
    municipio: p.municipio || '',
    cep: p.cep || '',
    referencia: p.referencia || '',
    rua_desembarque: p.rua_desembarque || '',
    numero_desembarque: p.numero_desembarque || '',
    bairro_desembarque: p.bairro_desembarque || '',
    municipio_desembarque: p.municipio_desembarque || '',
    cep_desembarque: p.cep_desembarque || '',
    referencia_desembarque: p.referencia_desembarque || '',
    quantidade_bagagem: p.quantidade_bagagem || 0,
  })
  const [salvandoEdit, setSalvandoEdit] = useState(false)
  const [erroEdit, setErroEdit] = useState('')
  const [saidasEdit, setSaidasEdit] = useState<SaidaRota[]>([])
  const [saidaEdit, setSaidaEdit] = useState(p.vinculo?.horario_rota_id || '')
  const saidasDoTurno = saidasEdit.filter(s => s.sentido === formEdit.turno)

  // Trocar ida por volta costuma inverter o trajeto, mas nem sempre (às vezes é
  // só corrigir o turno). Por isso é um botão, e não automático.
  function inverterTrajeto() {
    setFormEdit(f => ({
      ...f,
      parada_origem: f.parada_destino, parada_destino: f.parada_origem,
      rua: f.rua_desembarque, rua_desembarque: f.rua,
      numero: f.numero_desembarque, numero_desembarque: f.numero,
      bairro: f.bairro_desembarque, bairro_desembarque: f.bairro,
      municipio: f.municipio_desembarque, municipio_desembarque: f.municipio,
      cep: f.cep_desembarque, cep_desembarque: f.cep,
      referencia: f.referencia_desembarque, referencia_desembarque: f.referencia,
    }))
  }

  async function abrirEdicao() {
    setErroEdit('')
    setEditando(true)
    if (!p.vinculo?.rota_id || !seguraAGrade(p.vinculo.tipo_servico)) return
    const dados = await carregarRotaESaidas(p.vinculo.rota_id)
    if (!dados) return
    setSaidasEdit(dados.saidas)
    setSaidaEdit(saidaAtual(p.vinculo, p.turno, dados.saidas))
  }

  async function salvarEdicao() {
    const valorEdit = lerValor(formEdit.valor)
    if (isNaN(valorEdit)) { alert('Confira o valor da passagem. Exemplo: 1.200,00'); return }
    setSalvandoEdit(true)
    setErroEdit('')
    const parar = (msg: string) => { setErroEdit(msg); setSalvandoEdit(false) }
    if (p._source === 'corrida_empresa') {
      // Só mexe em data e saída quando o gestor mudou uma delas: corrigir o
      // telefone de alguém numa van cheia não pode esbarrar na lotação.
      const saidaAntes = p.vinculo ? saidaAtual(p.vinculo, p.turno, saidasEdit) : ''
      const mudouSaida = formEdit.data_viagem !== p.data_viagem || formEdit.turno !== p.turno
        || (saidasDoTurno.some(s => s.id === saidaEdit) && saidaEdit !== saidaAntes)
      let quando = {}
      if (mudouSaida && p.vinculo) {
        const res = await conferirMudanca(p.vinculo, formEdit.data_viagem, formEdit.turno, saidaEdit, p.turno)
        if ('erro' in res) { parar(res.erro); return }
        // A posição na fila era do outro dia/horário: entra no fim da nova.
        quando = { ...res, ordem: null }
      }
      const { data: gravou, error } = await supabase.from('corridas_empresa').update({
        ...quando,
        cliente_nome: formEdit.nome_passageiro,
        cliente_telefone: formEdit.telefone_passageiro || null,
        origem: formEdit.parada_origem,
        destino: formEdit.parada_destino,
        valor: valorEdit,
        forma_pagamento: formEdit.forma_pagamento,
        rua: formEdit.rua || null,
        numero: formEdit.numero || null,
        bairro: formEdit.bairro || null,
        municipio: formEdit.municipio || null,
        cep: formEdit.cep || null,
        referencia: formEdit.referencia || null,
        rua_desembarque: formEdit.rua_desembarque || null,
        numero_desembarque: formEdit.numero_desembarque || null,
        bairro_desembarque: formEdit.bairro_desembarque || null,
        municipio_desembarque: formEdit.municipio_desembarque || null,
        cep_desembarque: formEdit.cep_desembarque || null,
        referencia_desembarque: formEdit.referencia_desembarque || null,
        quantidade_bagagem: formEdit.quantidade_bagagem || 0,
      }).eq('id', p.id).select('id')
      if (error) { parar('Não foi possível salvar: ' + error.message); return }
      if (!gravou?.length) { parar('Não foi salvo. Você não tem permissão para alterar este passageiro. Peça ao gestor da empresa.'); return }
      if (mudouSaida) agendarLembrete(p.id)
    } else {
      const { error } = await supabase.from('agendamentos').update({
        nome_passageiro: formEdit.nome_passageiro,
        telefone_passageiro: formEdit.telefone_passageiro || null,
        data_viagem: formEdit.data_viagem,
        parada_origem: formEdit.parada_origem,
        parada_destino: formEdit.parada_destino,
        turno: formEdit.turno,
        valor: valorEdit,
        forma_pagamento: formEdit.forma_pagamento,
        rua: formEdit.rua || null,
        numero: formEdit.numero || null,
        bairro: formEdit.bairro || null,
        municipio: formEdit.municipio || null,
        cep: formEdit.cep || null,
        referencia: formEdit.referencia || null,
        rua_desembarque: formEdit.rua_desembarque || null,
        numero_desembarque: formEdit.numero_desembarque || null,
        bairro_desembarque: formEdit.bairro_desembarque || null,
        municipio_desembarque: formEdit.municipio_desembarque || null,
        cep_desembarque: formEdit.cep_desembarque || null,
        referencia_desembarque: formEdit.referencia_desembarque || null,
        quantidade_bagagem: formEdit.quantidade_bagagem || 0,
      }).eq('id', p.id)
      if (error) { parar('Não foi possível salvar: ' + error.message); return }
    }
    setSalvandoEdit(false)
    setEditando(false)
    onAtualizar()
  }

  return (
    <div className="fixed inset-0 flex flex-col" style={{ background: '#f0f0ec', zIndex: 100 }}>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={onVoltar} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
        <div className="flex-1 min-w-0">
          <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold truncate">{p.nome_passageiro}</p>
          <p style={{ color: '#5DCAA5' }} className="text-xs capitalize">{dataFmt}</p>
        </div>
        <span className="text-[11px] px-2 py-1 rounded-lg font-medium"
          style={statusLocal === 'confirmado'
            ? { background: '#085041', color: '#9FE1CB' }
            : statusLocal === 'cancelado'
            ? { background: '#7a1f1f', color: '#FCEBEB' }
            : { background: '#0a5a48', color: '#9FE1CB' }}>
          {statusLocal === 'confirmado' ? 'Confirmado' : statusLocal === 'cancelado' ? 'Cancelado' : 'Agendado'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        {/* Passageiro */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Passageiro</p>
          <p className="text-base font-bold text-gray-800 mb-2">{p.nome_passageiro}</p>
          {p.telefone_passageiro ? (
            <div className="flex gap-2">
              <a href={`tel:${p.telefone_passageiro}`}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium text-center border border-gray-200"
                style={{ background: '#f0f0ec', color: '#333' }}>
                📞 {p.telefone_passageiro}
              </a>
              <button onClick={abrirWhatsApp}
                className="px-4 py-2.5 rounded-xl text-sm font-medium"
                style={{ background: '#E7F9EE', color: '#128C7E' }}>
                💬
              </button>
            </div>
          ) : (
            <p className="text-sm text-gray-400">Sem telefone cadastrado</p>
          )}
        </div>

        {/* Viagem */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Viagem</p>
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between items-start gap-2">
              <span className="text-xs text-gray-400 mt-0.5 shrink-0">Rota</span>
              <span className="text-sm font-medium text-gray-800 text-right">{p.parada_origem} → {p.parada_destino}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Turno</span>
              <span className="text-sm font-medium text-gray-800">{turnoLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Valor</span>
              <span className="text-sm font-bold" style={{ color: '#1D9E75' }}>
                R$ {p.valor.toFixed(2).replace('.', ',')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-xs text-gray-400">Pagamento</span>
              <span className="text-sm font-medium text-gray-800">
                {formaLabel[p.forma_pagamento || ''] || p.forma_pagamento || '—'}
              </span>
            </div>
            {!!p.quantidade_bagagem && (
              <div className="flex justify-between">
                <span className="text-xs text-gray-400">Bagagem</span>
                <span className="text-sm font-medium text-gray-800">🧳 {p.quantidade_bagagem}</span>
              </div>
            )}
          </div>
        </div>

        {/* Endereço */}
        {temEndereco && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Endereço de embarque</p>
            <div className="flex flex-col gap-1 mb-3">
              {(p.rua || p.numero) && (
                <p className="text-sm text-gray-800">{[p.rua, p.numero].filter(Boolean).join(', ')}</p>
              )}
              {p.bairro && <p className="text-sm text-gray-800">{p.bairro}</p>}
              {p.municipio && <p className="text-sm text-gray-800">{p.municipio}</p>}
              {p.cep && <p className="text-xs text-gray-400">CEP: {p.cep}</p>}
              {p.referencia && (
                <p className="text-xs text-gray-500 mt-1">📌 {p.referencia}</p>
              )}
            </div>
            <button onClick={abrirMaps}
              className="w-full py-2.5 rounded-xl text-sm font-medium border border-gray-200 flex items-center justify-center gap-2"
              style={{ background: '#f0f0ec', color: '#185FA5' }}>
              📍 Abrir no Google Maps
            </button>
          </div>
        )}

        {/* Endereço de desembarque */}
        {temEnderecoDesembarque && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">🏁 Endereço de desembarque</p>
            <div className="flex flex-col gap-1 mb-3">
              {(p.rua_desembarque || p.numero_desembarque) && (
                <p className="text-sm text-gray-800">{[p.rua_desembarque, p.numero_desembarque].filter(Boolean).join(', ')}</p>
              )}
              {p.bairro_desembarque && <p className="text-sm text-gray-800">{p.bairro_desembarque}</p>}
              {p.municipio_desembarque && <p className="text-sm text-gray-800">{p.municipio_desembarque}</p>}
              {p.cep_desembarque && <p className="text-xs text-gray-400">CEP: {p.cep_desembarque}</p>}
              {p.referencia_desembarque && (
                <p className="text-xs text-gray-500 mt-1">📌 {p.referencia_desembarque}</p>
              )}
            </div>
            <button onClick={abrirMapsDesembarque}
              className="w-full py-2.5 rounded-xl text-sm font-medium border border-gray-200 flex items-center justify-center gap-2"
              style={{ background: '#f0f0ec', color: '#185FA5' }}>
              📍 Abrir no Google Maps
            </button>
          </div>
        )}

        {/* Ações */}
        <div className="flex flex-col gap-2">
          {statusLocal === 'agendado' && (
            <button onClick={confirmar}
              className="w-full py-3 rounded-xl text-sm font-semibold"
              style={{ background: '#E1F5EE', color: '#0F6E56' }}>
              ✓ Confirmar presença
            </button>
          )}
          <button onClick={abrirEdicao}
            className="w-full py-3 rounded-xl text-sm font-semibold"
            style={{ background: '#E6F1FB', color: '#185FA5' }}>
            ✏️ Editar agendamento
          </button>
          <button onClick={apagar}
            className="w-full py-3 rounded-xl text-sm font-semibold"
            style={{ background: '#FCEBEB', color: '#A32D2D' }}>
            🗑️ Apagar agendamento
          </button>
        </div>
        <div className="h-8" />
      </div>

      {editando && (
        <div className="fixed inset-0 flex flex-col" style={{ background: '#f0f0ec', zIndex: 60 }}>
          <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
            <button onClick={() => setEditando(false)} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
            <div>
              <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">Editar agendamento</p>
              <p style={{ color: '#5DCAA5' }} className="text-xs truncate">{p.nome_passageiro}</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Nome do passageiro</p>
              <div className="flex items-center gap-2">
                <input value={formEdit.nome_passageiro} onChange={e => setFormEdit(f => ({ ...f, nome_passageiro: e.target.value }))}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
                {contactsApiEdit && (
                  <button type="button" onClick={selecionarContatoEdit}
                    className="flex-shrink-0 flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-gray-500 hover:text-green-700 border border-gray-200 bg-white whitespace-nowrap"
                    title="Importar da agenda do celular">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                      <path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z" />
                    </svg>
                    <span>Buscar contato</span>
                  </button>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Telefone</p>
              <input value={formEdit.telefone_passageiro} onChange={e => setFormEdit(f => ({ ...f, telefone_passageiro: e.target.value }))}
                type="tel" className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Data da viagem</p>
              <input value={formEdit.data_viagem} onChange={e => setFormEdit(f => ({ ...f, data_viagem: e.target.value }))}
                type="date" className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Turno</p>
              <div className="grid grid-cols-2 gap-2">
                {(['ida', 'volta'] as const).map(t => (
                  <button key={t} onClick={() => setFormEdit(f => ({ ...f, turno: t }))}
                    className="py-2.5 rounded-xl text-sm font-medium border transition-all"
                    style={formEdit.turno === t
                      ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                      : { background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                    {t === 'ida' ? '↑ Ida' : '↓ Volta'}
                  </button>
                ))}
              </div>
            </div>
            {saidasDoTurno.length > 1 && (
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Horário da saída</p>
                <select value={saidasDoTurno.some(s => s.id === saidaEdit) ? saidaEdit : ''} onChange={e => setSaidaEdit(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white">
                  <option value="">Escolha o horário...</option>
                  {saidasDoTurno.map(s => <option key={s.id} value={s.id}>{s.horario}h</option>)}
                </select>
              </div>
            )}
            {formEdit.turno !== p.turno && (
              <div>
                <button type="button" onClick={inverterTrajeto}
                  className="w-full py-2.5 rounded-xl text-sm font-medium" style={{ background: '#E6F1FB', color: '#185FA5' }}>
                  ⇄ Inverter embarque e desembarque
                </button>
                <p className="text-xs text-gray-500 mt-1">Depois, confira o valor da passagem.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Embarca em</p>
                <input value={formEdit.parada_origem} onChange={e => setFormEdit(f => ({ ...f, parada_origem: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Desembarca em</p>
                <input value={formEdit.parada_destino} onChange={e => setFormEdit(f => ({ ...f, parada_destino: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Valor (R$)</p>
              <CampoValor value={formEdit.valor} onChange={v => setFormEdit(f => ({ ...f, valor: v }))} />
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Forma de pagamento</p>
              <select value={formEdit.forma_pagamento} onChange={e => setFormEdit(f => ({ ...f, forma_pagamento: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white">
                {p.forma_pagamento === 'a_definir' && <option value="a_definir">A definir</option>}
                <option value="dinheiro">Dinheiro</option>
                <option value="pix">Pix</option>
                <option value="cartao">Cartão</option>
                <option value="fiado">Fiado</option>
                <option value="pendente">A cobrar na viagem</option>
              </select>
            </div>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">Endereço de embarque</p>
            <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Rua / Logradouro</p>
                <input value={formEdit.rua} onChange={e => setFormEdit(f => ({ ...f, rua: e.target.value }))}
                  placeholder="Ex: Rua das Flores"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Número</p>
                <input value={formEdit.numero} onChange={e => setFormEdit(f => ({ ...f, numero: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Bairro</p>
              <input value={formEdit.bairro} onChange={e => setFormEdit(f => ({ ...f, bairro: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Município</p>
                <input value={formEdit.municipio} onChange={e => setFormEdit(f => ({ ...f, municipio: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">CEP</p>
                <input value={formEdit.cep} onChange={e => setFormEdit(f => ({ ...f, cep: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Ponto de referência</p>
              <input value={formEdit.referencia} onChange={e => setFormEdit(f => ({ ...f, referencia: e.target.value }))}
                placeholder="Ex: Próximo ao mercado Boa Ideia"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
            </div>

            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">🏁 Endereço de desembarque</p>
            <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Rua / Logradouro</p>
                <input value={formEdit.rua_desembarque} onChange={e => setFormEdit(f => ({ ...f, rua_desembarque: e.target.value }))}
                  placeholder="Ex: Av. Brasil"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Número</p>
                <input value={formEdit.numero_desembarque} onChange={e => setFormEdit(f => ({ ...f, numero_desembarque: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Bairro</p>
              <input value={formEdit.bairro_desembarque} onChange={e => setFormEdit(f => ({ ...f, bairro_desembarque: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Município</p>
                <input value={formEdit.municipio_desembarque} onChange={e => setFormEdit(f => ({ ...f, municipio_desembarque: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">CEP</p>
                <input value={formEdit.cep_desembarque} onChange={e => setFormEdit(f => ({ ...f, cep_desembarque: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Ponto de referência</p>
              <input value={formEdit.referencia_desembarque} onChange={e => setFormEdit(f => ({ ...f, referencia_desembarque: e.target.value }))}
                placeholder="Ex: Em frente à padaria"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white" />
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500 mb-1">Quantidade de bagagem</p>
              <div className="flex items-center gap-3">
                <button onClick={() => setFormEdit(f => ({ ...f, quantidade_bagagem: Math.max(0, f.quantidade_bagagem - 1) }))}
                  className="w-10 h-10 rounded-xl text-xl font-bold border border-gray-200 flex items-center justify-center"
                  style={{ background: '#f0f0ec', color: '#0F6E56' }}>
                  −
                </button>
                <div className="flex-1 text-center">
                  <span className="text-xl font-bold text-gray-800">🧳 {formEdit.quantidade_bagagem}</span>
                </div>
                <button onClick={() => setFormEdit(f => ({ ...f, quantidade_bagagem: f.quantidade_bagagem + 1 }))}
                  className="w-10 h-10 rounded-xl text-xl font-bold border border-gray-200 flex items-center justify-center"
                  style={{ background: '#0F6E56', color: '#fff' }}>
                  +
                </button>
              </div>
            </div>
            <div className="h-20" />
          </div>

          <div style={{ padding: '8px 16px 80px', background: 'white', borderTop: '1px solid #e5e7eb' }}>
            {erroEdit && (
              <div className="rounded-xl px-4 py-3 mb-2 text-sm border" style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C' }}>
                ⚠️ {erroEdit}
              </div>
            )}
            <button onClick={salvarEdicao} disabled={salvandoEdit}
              className="w-full py-3.5 rounded-xl text-white text-sm font-semibold disabled:opacity-40"
              style={{ background: '#1D9E75' }}>
              {salvandoEdit ? 'Salvando...' : '✓ Salvar alterações'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FormAgendamento({ data, rotas, empresaCtx, rotasEmpresa, onFechar, onSalvo }: {
  data: Date, rotas: any[],
  empresaCtx: { empresaId: string; motEmpresaId?: string; gestorUserId?: string } | null,
  rotasEmpresa: { id: string; nome: string | null; origem: string | null; destino: string | null; horario_ida?: string | null; horario_volta?: string | null; modo_endereco?: 'paradas' | 'livre' | null; preco?: number | null; capacidade?: number | null; motorista_id?: string | null; oferece_porta?: boolean | null; acrescimo_buscar?: number | null; acrescimo_deixar?: number | null }[],
  onFechar: () => void, onSalvo: () => void
}) {
  const [paradas, setParadas] = useState<any[]>([])
  const [precos, setPrecos] = useState<any[]>([])
  const [clientes, setClientes] = useState<any[]>([])
  const [paradasEmpresa, setParadasEmpresa] = useState<{ id: string; nome: string | null; preco: number | null }[]>([])
  const [rotaEmpresaId, setRotaEmpresaId] = useState(rotasEmpresa[0]?.id || '')
  const rotaEmpAtual = rotasEmpresa.find(r => r.id === rotaEmpresaId) ?? rotasEmpresa[0]
  const horarioIda = (empresaCtx ? rotaEmpAtual?.horario_ida : rotas[0]?.horario_ida)?.slice(0, 5) || ''
  const horarioVolta = (empresaCtx ? rotaEmpAtual?.horario_volta : rotas[0]?.horario_volta)?.slice(0, 5) || ''
  const [form, setForm] = useState({
    rota_id: rotas[0]?.id || '',
    nome_passageiro: '',
    telefone_passageiro: '',
    parada_origem: '',
    parada_destino: '',
    turno: 'ida',
    data_viagem: format(data, 'yyyy-MM-dd'),
    valor: '',
    forma_pagamento: 'dinheiro',
    quantidade: 0,
    quantidade_bagagem: 0,
    rua: '',
    numero: '',
    bairro: '',
    municipio: '',
    cep: '',
    referencia: '',
    rua_desembarque: '',
    numero_desembarque: '',
    bairro_desembarque: '',
    municipio_desembarque: '',
    cep_desembarque: '',
    referencia_desembarque: '',
    modalidade_embarque: 'rota' as 'rota' | 'buscar' | 'deixar' | 'porta_porta',
  })
  const [valorAuto, setValorAuto] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [erroSalvar, setErroSalvar] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [vagasOcupadas, setVagasOcupadas] = useState(0)
  // Saidas cadastradas na rota (horarios_rota) — mesma logica do link
  // publico. Antes o gestor so via "Ida/Volta" com um horario fixo por
  // sentido; se a rota tem varias saidas (caso da Emanuela/ASF), ele
  // precisa escolher entre elas igual o passageiro escolhe (2026-08-05).
  const [saidasRota, setSaidasRota] = useState<{ id: string; horario: string; sentido: 'ida' | 'volta'; capacidade: number | null }[]>([])
  const [saidaId, setSaidaId] = useState('')
  const [contactsApi, setContactsApi] = useState(false)
  useEffect(() => { setContactsApi('contacts' in navigator) }, [])
  async function selecionarContato() {
    try {
      const contacts = await (navigator as any).contacts.select(['name', 'tel'], { multiple: false })
      if (!contacts?.length) return
      const c = contacts[0]
      setForm(f => ({
        ...f,
        nome_passageiro: c.name?.[0] ?? f.nome_passageiro,
        telefone_passageiro: c.tel?.[0] ?? f.telefone_passageiro,
      }))
      setFiltroCliente('')
    } catch {}
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem('vangenda_form_agendamento')
      if (raw) {
        const saved = JSON.parse(raw)
        if (saved.form) setForm(f => ({ ...f, ...saved.form, data_viagem: f.data_viagem, quantidade: 0 }))
        if (saved.rotaEmpresaId) setRotaEmpresaId(saved.rotaEmpresaId)
      }
    } catch {}
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('vangenda_form_agendamento', JSON.stringify({ form, rotaEmpresaId }))
    } catch {}
  }, [form, rotaEmpresaId])

  useEffect(() => {
    if (!empresaCtx && form.rota_id) { carregarRota(form.rota_id); carregarVagas() }
    carregarClientes()
  }, [form.rota_id])

  // Recalcula a lotacao sempre que muda turno, dia ou rota — nos DOIS
  // contextos. A empresa depende de rotaEmpresaId/horarios, o individual de
  // form.rota_id.
  useEffect(() => {
    if (empresaCtx) { carregarVagas(); return }
    if (form.rota_id) carregarVagas()
  }, [form.turno, form.data_viagem, rotaEmpresaId, horarioIda, horarioVolta, saidaId, saidasRota])

  useEffect(() => {
    if (empresaCtx && rotaEmpresaId) { carregarParadasEmpresa(rotaEmpresaId); carregarSaidas(rotaEmpresaId) }
  }, [rotaEmpresaId])

  // Mantem form.turno sincronizado com o sentido da saida escolhida — o
  // campo turno continua existindo (coluna antiga), so que agora reflete
  // a saida de verdade em vez de um botao solto.
  useEffect(() => {
    if (!empresaCtx) return
    const saida = saidasRota.find(s => s.id === saidaId)
    if (saida) setForm(f => ({ ...f, turno: saida.sentido }))
  }, [saidaId, saidasRota])

  useEffect(() => {
    if (rotasEmpresa.length > 0 && !rotaEmpresaId) {
      // Motorista funcionário: default na rota atribuída a ele (se houver).
      // Gestor/sem atribuição: primeira rota da lista.
      const rotaDoMotorista = empresaCtx?.motEmpresaId
        ? rotasEmpresa.find(r => r.motorista_id === empresaCtx.motEmpresaId)
        : undefined
      setRotaEmpresaId(rotaDoMotorista?.id || rotasEmpresa[0].id)
    }
  }, [rotasEmpresa])

  useEffect(() => {
    if (form.parada_origem && form.parada_destino) calcularValor()
  }, [form.parada_origem, form.parada_destino])

  useEffect(() => {
    if (empresaCtx && paradasEmpresa.length > 0 && form.parada_origem && form.parada_destino) calcularValor()
  }, [paradasEmpresa])

  useEffect(() => {
    if (empresaCtx && form.parada_origem && form.parada_destino) calcularValor()
  }, [form.modalidade_embarque])

  async function carregarVagas() {
    // Empresa (rota_fixa): usa a RPC, que soma os passageiros das DUAS origens
    // — os que o gestor cadastra aqui (tabela agendamentos) e os que chegam
    // pelo link publico (corridas_empresa). Ate 2026-08-04 esta funcao saia
    // fora quando havia empresaCtx, entao o gestor nao via lotacao nenhuma e
    // conseguia lotar a van sem o sistema avisar (bug relatado pelo Elson/CE:
    // "nao consegue encerrar os agendamentos mesmo depois que preenchem as
    // vagas" — nao encerrava porque a capacidade simplesmente nao existia
    // deste lado).
    if (empresaCtx) {
      // Com saida escolhida, a lotacao e DAQUELA saida (contagem exata pelo
      // vinculo horario_rota_id) — mesma RPC do link publico. Sem saida
      // cadastrada, cai na contagem antiga por horario da rota.
      const saida = saidasRota.find(s => s.id === saidaId)
      if (saida) {
        if (!form.data_viagem) { setVagasOcupadas(0); return }
        const { data: ocupadas, error } = await supabase.rpc('count_vagas_saida', {
          p_horario_id: saida.id,
          p_data: form.data_viagem,
        })
        if (error) console.error('[vagas] falha ao contar:', error.message)
        setVagasOcupadas(Number(ocupadas) || 0)
        return
      }
      const horario = form.turno === 'ida' ? horarioIda : horarioVolta
      if (!rotaEmpresaId || !form.data_viagem || !horario) { setVagasOcupadas(0); return }
      // p_turno explicito: a versao antiga da RPC deduzia o turno pelo
      // horario de relogio e misturava ida com volta quando os horarios da
      // rota coincidiam (13 na ida faziam a volta mostrar "2 vagas"). O
      // fallback pra assinatura antiga cobre a janela entre o deploy e a
      // execucao da migration vagas_por_turno.sql.
      const { data: ocupadas, error } = await supabase.rpc('count_vagas_ocupadas', {
        p_rota_id: rotaEmpresaId,
        p_data: form.data_viagem,
        p_horario: horario,
        p_turno: form.turno,
      })
      if (!error) { setVagasOcupadas(Number(ocupadas) || 0); return }
      console.error('[vagas] RPC com turno falhou, tentando assinatura antiga:', error.message)
      const { data: ocupadasAntigo, error: errAntigo } = await supabase.rpc('count_vagas_ocupadas', {
        p_rota_id: rotaEmpresaId,
        p_data: form.data_viagem,
        p_horario: horario,
      })
      if (errAntigo) console.error('[vagas] falha ao contar:', errAntigo.message)
      setVagasOcupadas(Number(ocupadasAntigo) || 0)
      return
    }
    if (!form.rota_id) return
    const { count } = await supabase
      .from('agendamentos')
      .select('*', { count: 'exact', head: true })
      .eq('rota_id', form.rota_id)
      .eq('data_viagem', form.data_viagem)
      .eq('turno', form.turno)
      .neq('status', 'cancelado')
    setVagasOcupadas(count || 0)
  }

  async function carregarRota(rotaId: string) {
    const { data: pars } = await supabase.from('paradas').select('*').eq('rota_id', rotaId).order('ordem')
    const { data: prs } = await supabase.from('precos').select('*').eq('rota_id', rotaId)
    if (pars) setParadas(pars)
    if (prs) setPrecos(prs)
  }

  async function carregarParadasEmpresa(rotaId: string) {
    const { data, error } = await supabase
      .from('paradas_empresa')
      .select('id, nome, preco')
      .eq('rota_id', rotaId)
    if (data) setParadasEmpresa(data)
  }

  async function carregarSaidas(rotaId: string) {
    setSaidasRota([])
    setSaidaId('')
    const { data, error } = await supabase
      .from('horarios_rota')
      .select('id, horario, sentido, capacidade')
      .eq('rota_id', rotaId)
      .eq('ativo', true)
      .order('horario')
    if (error) { console.error('[saidas] falha ao carregar:', error.message); return }
    const lista = (data || []).map(s => ({
      id: s.id as string,
      horario: (s.horario as string).slice(0, 5),
      sentido: s.sentido as 'ida' | 'volta',
      capacidade: s.capacidade as number | null,
    }))
    setSaidasRota(lista)
    const primeiraIda = lista.find(s => s.sentido === 'ida') ?? lista[0]
    if (primeiraIda) setSaidaId(primeiraIda.id)
  }

  async function carregarClientes() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    if (empresaCtx) {
      const { data: mots } = await supabase
        .from('motoristas_empresa').select('user_id')
        .eq('empresa_id', empresaCtx.empresaId).eq('status', 'ativo')
      const userIds = ((mots || []).map(m => m.user_id).filter(Boolean) as string[])
      if (userIds.length > 0) {
        const { data: ags } = await supabase
          .from('agendamentos').select('nome_passageiro, telefone_passageiro')
          .in('motorista_id', userIds).order('nome_passageiro')
        if (ags) {
          const seen = new Set<string>()
          const deduped = ags.filter(a => {
            if (seen.has(a.nome_passageiro)) return false
            seen.add(a.nome_passageiro)
            return true
          })
          setClientes(deduped.map(a => ({
            id: a.nome_passageiro,
            nome: a.nome_passageiro,
            telefone: a.telefone_passageiro,
            parada_origem_frequente: '',
            parada_destino_frequente: '',
          })))
        }
      }
      return
    }

    const { data } = await supabase.from('clientes').select('*').eq('motorista_id', user.id).order('nome')
    if (data) setClientes(data)
  }

  function calcularValor() {
    if (empresaCtx) {
      const trecho = paradasEmpresa.find(
        p => p.nome === `${form.parada_origem} → ${form.parada_destino}`
      )
      if (trecho?.preco != null) {
        // Soma o acrescimo do servico de porta (buscar/deixar/porta a porta),
        // igual ao link publico — o gestor tambem precisa ver o valor certo
        // quando cadastra o passageiro que ligou (pedido Julimar 2026-08-05).
        const acrescimoBuscar = Number(rotaEmpAtual?.acrescimo_buscar ?? 0)
        const acrescimoDeixar = Number(rotaEmpAtual?.acrescimo_deixar ?? 0)
        const acrescimoPorta = !rotaEmpAtual?.oferece_porta ? 0
          : form.modalidade_embarque === 'buscar' ? acrescimoBuscar
          : form.modalidade_embarque === 'deixar' ? acrescimoDeixar
          : form.modalidade_embarque === 'porta_porta' ? acrescimoBuscar + acrescimoDeixar
          : 0
        const precoComPorta = trecho.preco + acrescimoPorta
        setValorAuto(precoComPorta)
        setForm(f => ({ ...f, valor: paraCampo(precoComPorta) }))
      } else {
        setValorAuto(null)
      }
      return
    }
    const preco = precos.find(p => p.parada_origem === form.parada_origem && p.parada_destino === form.parada_destino)
    if (preco) {
      setValorAuto(preco.valor)
      setForm(f => ({ ...f, valor: paraCampo(preco.valor) }))
    } else {
      setValorAuto(null)
    }
  }

  function selecionarCliente(c: any) {
    setForm(f => ({
      ...f,
      nome_passageiro: c.nome,
      telefone_passageiro: c.telefone || '',
      parada_origem: c.parada_origem_frequente || '',
      parada_destino: c.parada_destino_frequente || '',
    }))
    setFiltroCliente('')
  }

  const paradasUnicas = empresaCtx
    ? Array.from(new Set(
        paradasEmpresa.flatMap(p => {
          const partes = (p.nome || '').split(' → ')
          return partes.map((s: string) => s.trim()).filter(Boolean)
        })
      ))
    : []

  const rotaAtual = rotas.find(r => r.id === form.rota_id)
  const saidaAtual = saidasRota.find(s => s.id === saidaId)
  // Empresa le a capacidade da SAIDA escolhida (com fallback pra da rota,
  // igual o link publico); individual, da rota dele.
  const capacidadeConfigurada = empresaCtx
    ? (saidaAtual?.capacidade ?? rotaEmpAtual?.capacidade ?? null)
    : (rotaAtual?.capacidade ?? null)
  const capacidade = capacidadeConfigurada || 15
  const vagasDisponiveis = Math.max(0, capacidade - vagasOcupadas)

  // Na empresa so bloqueia quando a capacidade FOI cadastrada — rota sem
  // capacidade definida continua sem limite (nao inventamos um teto de 15
  // pra quem tem onibus de 40 e nunca preencheu o campo). No individual,
  // mantem o comportamento antigo com fallback de 15.
  const temControleVagas = empresaCtx
    ? (!!rotaEmpresaId && capacidadeConfigurada != null)
    : !!form.rota_id
  const excedeCapacidade = temControleVagas && form.quantidade > vagasDisponiveis
  const ehModoLivre = rotaEmpAtual?.modo_endereco === 'livre'
  // No modo livre: origem/destino vêm do endereço estruturado (rua/bairro).
  // Valor é preenchido automaticamente com o preço da rota.
  function concatEnderecoLivre(campos: { rua: string; numero: string; bairro: string; municipio: string; referencia: string }): string {
    const partes = [
      [campos.rua, campos.numero].filter(Boolean).join(', '),
      [campos.bairro, campos.municipio].filter(Boolean).join(' — '),
    ].filter(Boolean).join(' · ')
    return campos.referencia ? `${partes} (${campos.referencia})` : partes
  }
  const paradaOrigemFinal = ehModoLivre
    ? concatEnderecoLivre({ rua: form.rua, numero: form.numero, bairro: form.bairro, municipio: form.municipio, referencia: form.referencia })
    : form.parada_origem
  const paradaDestinoFinal = ehModoLivre
    ? concatEnderecoLivre({ rua: form.rua_desembarque, numero: form.numero_desembarque, bairro: form.bairro_desembarque, municipio: form.municipio_desembarque, referencia: form.referencia_desembarque })
    : form.parada_destino
  const valorFinal = ehModoLivre && rotaEmpAtual?.preco != null && !form.valor
    ? paraCampo(rotaEmpAtual.preco)
    : form.valor
  // Servico de porta (buscar/deixar/porta a porta) — mesma logica do link
  // publico, agora tambem disponivel pro gestor cadastrar quem liga em vez
  // de usar o link (pedido Julimar 2026-08-05: "por onde for realizado o
  // agendamento precisa dos campos corretos").
  const usaPorta = !!rotaEmpAtual?.oferece_porta && !ehModoLivre
  const mEmbarque = form.modalidade_embarque
  const embPreenchido = (form.rua + form.bairro + form.municipio + form.referencia).trim()
  const desPreenchido = (form.rua_desembarque + form.bairro_desembarque + form.municipio_desembarque + form.referencia_desembarque).trim()
  const faltaEnderecoPorta = usaPorta && (
    ((mEmbarque === 'buscar' || mEmbarque === 'porta_porta') && !embPreenchido) ||
    ((mEmbarque === 'deixar' || mEmbarque === 'porta_porta') && !desPreenchido)
  )
  const podeSalvar = !saving && !!form.nome_passageiro && !!paradaOrigemFinal && !!paradaDestinoFinal && !isNaN(lerValor(valorFinal)) && form.quantidade > 0 && !excedeCapacidade && !faltaEnderecoPorta

  function fechar() {
    localStorage.removeItem('vangenda_form_agendamento')
    onFechar()
  }

  async function salvar() {
    if (!podeSalvar) return
    setSaving(true)
    setErroSalvar('')
    const { data: { user } } = await supabase.auth.getUser()
    // Motorista funcionario: motorista_id vai pro gestor (dono da empresa)
    // pra tudo aparecer no painel dele + na visao do proprio funcionario
    // (que agora tbm consulta pelo gestorUserId). Gestor/individual: user.id.
    const motoristaIdSalvar = empresaCtx?.gestorUserId ?? user!.id
    const registros = Array.from({ length: form.quantidade }, (_, i) => ({
      rota_id: empresaCtx ? (rotaEmpresaId || null) : (form.rota_id || null),
      motorista_id: motoristaIdSalvar,
      registrado_por: user!.id,
      nome_passageiro: form.quantidade > 1 ? `${form.nome_passageiro} (${i + 1}/${form.quantidade})` : form.nome_passageiro,
      telefone_passageiro: form.telefone_passageiro || null,
      parada_origem: paradaOrigemFinal,
      parada_destino: paradaDestinoFinal,
      turno: form.turno,
      horario_rota_id: empresaCtx ? (saidaId || null) : null,
      valor: lerValor(valorFinal),
      forma_pagamento: form.forma_pagamento,
      fiado_pago: false,
      data_viagem: form.data_viagem,
      rua: form.rua || null,
      numero: form.numero || null,
      bairro: form.bairro || null,
      municipio: form.municipio || null,
      cep: form.cep || null,
      referencia: form.referencia || null,
      rua_desembarque: form.rua_desembarque || null,
      numero_desembarque: form.numero_desembarque || null,
      bairro_desembarque: form.bairro_desembarque || null,
      municipio_desembarque: form.municipio_desembarque || null,
      cep_desembarque: form.cep_desembarque || null,
      referencia_desembarque: form.referencia_desembarque || null,
      quantidade_bagagem: form.quantidade_bagagem || 0,
      modalidade_embarque: usaPorta ? form.modalidade_embarque : null,
    }))
    const { error } = await supabase.from('agendamentos').insert(registros)
    setSaving(false)
    if (error) {
      setErroSalvar('Erro ao salvar: ' + error.message)
      return
    }
    localStorage.removeItem('vangenda_form_agendamento')
    onSalvo()
  }

  const clientesFiltrados = filtroCliente.length >= 2
    ? clientes.filter(c => c.nome.toLowerCase().includes(filtroCliente.toLowerCase()))
    : []

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#f0f0ec' }}>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={fechar} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
        <div>
          <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">Novo passageiro</p>
          <p style={{ color: '#5DCAA5' }} className="text-xs capitalize">
            {format(data, "EEEE, dd 'de' MMM", { locale: ptBR })}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        {/* Seletor de rota SEMPRE visível pra empresa (mesmo com 1 rota) —
            o gestor/motorista precisa ver claramente em qual rota o
            agendamento vai cair. Antes ficava escondido com 1 rota só. */}
        {empresaCtx && rotasEmpresa.length > 0 && (
          <Campo label="Rota do agendamento *">
            <select value={rotaEmpresaId} onChange={e => {
              setRotaEmpresaId(e.target.value)
              setForm(f => ({ ...f, parada_origem: '', parada_destino: '' }))
            }} className="campo-input">
              {rotasEmpresa.map(r => (
                <option key={r.id} value={r.id}>
                  {r.nome || `${r.origem} → ${r.destino}`}
                </option>
              ))}
            </select>
          </Campo>
        )}

        {!empresaCtx && rotas.length > 1 && (
          <Campo label="Rota">
            <select value={form.rota_id} onChange={e => setForm(f => ({ ...f, rota_id: e.target.value }))}
              className="campo-input">
              {rotas.map(r => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          </Campo>
        )}

        <Campo label="Nome do passageiro">
          <div className="flex items-center gap-2">
            <input value={filtroCliente || form.nome_passageiro}
              onChange={e => { setFiltroCliente(e.target.value); setForm(f => ({ ...f, nome_passageiro: e.target.value })) }}
              placeholder="Digite o nome..." className="campo-input flex-1" />
            {contactsApi && (
              <button type="button" onClick={selecionarContato}
                className="flex-shrink-0 flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-gray-500 hover:text-green-700 border border-gray-200 bg-white whitespace-nowrap"
                title="Importar da agenda do celular">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
                  <path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z" />
                </svg>
                <span>Buscar contato</span>
              </button>
            )}
          </div>
          {clientesFiltrados.length > 0 && (
            <div className="bg-white border border-gray-100 rounded-xl overflow-hidden mt-1">
              {clientesFiltrados.slice(0, 4).map(c => (
                <button key={c.id} onClick={() => selecionarCliente(c)}
                  className="w-full text-left px-3 py-2.5 flex gap-2 items-center border-b border-gray-50 last:border-0 hover:bg-gray-50">
                  <span className="text-sm font-medium text-gray-800">{c.nome}</span>
                  <span className="text-xs text-gray-400 ml-auto">{c.parada_origem_frequente} → {c.parada_destino_frequente}</span>
                </button>
              ))}
            </div>
          )}
        </Campo>

        <Campo label="Telefone">
          <input value={form.telefone_passageiro} onChange={e => setForm(f => ({ ...f, telefone_passageiro: e.target.value }))}
            placeholder="(95) 99999-9999" type="tel" className="campo-input" />
        </Campo>

        <Campo label="Data da viagem">
          <input type="date" value={form.data_viagem}
            onChange={e => setForm(f => ({ ...f, data_viagem: e.target.value }))}
            className="campo-input" />
        </Campo>

        {/* Saidas cadastradas na rota (varios horarios por sentido) — mesma
            escolha que o passageiro faz no link publico. Rota sem saidas
            cadastradas cai no Turno antigo, de horario unico. */}
        {empresaCtx && saidasRota.length > 0 ? (
          <Campo label="Horário da saída *">
            <div className="flex flex-col gap-1.5">
              {saidasRota.map(s => {
                const sel = saidaId === s.id
                return (
                  <button key={s.id} type="button" onClick={() => setSaidaId(s.id)}
                    className="w-full px-3 py-2.5 rounded-xl border transition-all flex items-center gap-2 text-left"
                    style={sel
                      ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                      : { background: '#fff', color: '#374151', borderColor: '#e5e7eb' }}>
                    <span className="text-base font-bold flex-shrink-0">{s.horario}h</span>
                    <span className="text-xs flex-1" style={{ color: sel ? 'rgba(255,255,255,0.85)' : '#9ca3af' }}>
                      {s.sentido === 'ida' ? '↑ Ida' : '↓ Volta'}
                    </span>
                    {sel && <span className="text-xs font-semibold flex-shrink-0">✓</span>}
                  </button>
                )
              })}
            </div>
          </Campo>
        ) : (
          <Campo label="Turno">
            <div className="grid grid-cols-2 gap-2">
              {(['ida', 'volta'] as const).map(t => (
                <button key={t} onClick={() => setForm(f => ({ ...f, turno: t }))}
                  className="py-2.5 rounded-xl text-sm font-medium border transition-all"
                  style={form.turno === t
                    ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                    : { background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                  {t === 'ida' ? `↑ Ida (${horarioIda}h)` : `↓ Volta (${horarioVolta}h)`}
                </button>
              ))}
            </div>
          </Campo>
        )}

        <Campo label="Quantidade de passageiros">
          <div className="flex items-center gap-3">
            <button onClick={() => setForm(f => ({ ...f, quantidade: Math.max(0, f.quantidade - 1) }))}
              className="w-10 h-10 rounded-xl text-xl font-bold border border-gray-200 flex items-center justify-center"
              style={{ background: '#f0f0ec', color: '#0F6E56' }}>
              −
            </button>
            <div className="flex-1 text-center">
              <span className="text-2xl font-bold text-gray-800">{form.quantidade}</span>
              <p className="text-xs text-gray-400">{form.quantidade === 1 ? 'passageiro' : 'passageiros'}</p>
            </div>
            <button onClick={() => setForm(f => ({ ...f, quantidade: temControleVagas ? Math.min(vagasDisponiveis, f.quantidade + 1) : f.quantidade + 1 }))}
              disabled={temControleVagas && form.quantidade >= vagasDisponiveis}
              className="w-10 h-10 rounded-xl text-xl font-bold border border-gray-200 flex items-center justify-center disabled:opacity-40"
              style={{ background: '#0F6E56', color: '#fff' }}>
              +
            </button>
          </div>
          {temControleVagas && vagasDisponiveis > 0 && (
            <p className="text-xs text-gray-400 mt-1 text-center">{vagasDisponiveis} vaga{vagasDisponiveis !== 1 ? 's' : ''} {vagasDisponiveis !== 1 ? 'disponíveis' : 'disponível'} ({vagasOcupadas}/{capacidade})</p>
          )}
          {temControleVagas && vagasDisponiveis === 0 && (
            <p className="text-xs text-red-500 mt-1 text-center">Turno completo ({vagasOcupadas}/{capacidade}) — nenhuma vaga disponível</p>
          )}
        </Campo>

        <Campo label="Quantidade de bagagem">
          <div className="flex items-center gap-3">
            <button onClick={() => setForm(f => ({ ...f, quantidade_bagagem: Math.max(0, f.quantidade_bagagem - 1) }))}
              className="w-10 h-10 rounded-xl text-xl font-bold border border-gray-200 flex items-center justify-center"
              style={{ background: '#f0f0ec', color: '#0F6E56' }}>
              −
            </button>
            <div className="flex-1 text-center">
              <span className="text-2xl font-bold text-gray-800">🧳 {form.quantidade_bagagem}</span>
              <p className="text-xs text-gray-400">{form.quantidade_bagagem === 1 ? 'mala/volume' : 'malas/volumes'}</p>
            </div>
            <button onClick={() => setForm(f => ({ ...f, quantidade_bagagem: f.quantidade_bagagem + 1 }))}
              className="w-10 h-10 rounded-xl text-xl font-bold border border-gray-200 flex items-center justify-center"
              style={{ background: '#0F6E56', color: '#fff' }}>
              +
            </button>
          </div>
        </Campo>

        {(rotaEmpAtual?.modo_endereco === 'livre') ? (
          <div className="rounded-xl p-3" style={{ background: '#FFF7ED', border: '1px solid #FED7AA' }}>
            <p className="text-xs" style={{ color: '#9A3412' }}>
              🛣️ Esta rota está em <strong>modo endereço livre</strong>. Preencha o endereço de embarque e desembarque nos campos abaixo — eles substituem "embarca em / desembarca em".
              {rotaEmpAtual?.origem && rotaEmpAtual?.destino && (
                <> Rota: <strong>{rotaEmpAtual.origem} → {rotaEmpAtual.destino}</strong>.</>
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Campo label="Embarca em">
              <select value={form.parada_origem} onChange={e => setForm(f => ({ ...f, parada_origem: e.target.value }))}
                className="campo-input">
                <option value="">Selecione...</option>
                {empresaCtx
                  ? paradasUnicas.map(p => <option key={p} value={p}>{p}</option>)
                  : paradas.map(p => <option key={p.id} value={p.nome}>{p.nome}</option>)
                }
              </select>
            </Campo>
            <Campo label="Desembarca em">
              <select value={form.parada_destino} onChange={e => setForm(f => ({ ...f, parada_destino: e.target.value }))}
                className="campo-input">
                <option value="">Selecione...</option>
                {empresaCtx
                  ? paradasUnicas.map(p => <option key={p} value={p}>{p}</option>)
                  : paradas.map(p => <option key={p.id} value={p.nome}>{p.nome}</option>)
                }
              </select>
            </Campo>
          </div>
        )}

        {/* Servico de porta — mesma escolha que o passageiro faz no link
            publico, agora tambem disponivel aqui pro gestor que atende por
            telefone (pedido Julimar 2026-08-05). */}
        {usaPorta && (
          <Campo label="Como será o embarque e desembarque? *">
            <div className="flex flex-col gap-1.5">
              {MODALIDADES_PORTA.map(m => {
                const sel = form.modalidade_embarque === m.value
                const acrescimoBuscar = Number(rotaEmpAtual?.acrescimo_buscar ?? 0)
                const acrescimoDeixar = Number(rotaEmpAtual?.acrescimo_deixar ?? 0)
                const extra = m.value === 'buscar' ? acrescimoBuscar
                  : m.value === 'deixar' ? acrescimoDeixar
                  : m.value === 'porta_porta' ? acrescimoBuscar + acrescimoDeixar
                  : 0
                return (
                  <button key={m.value} type="button"
                    onClick={() => setForm(f => ({ ...f, modalidade_embarque: m.value }))}
                    className="w-full text-left px-3 py-2.5 rounded-xl border transition-all flex items-center gap-2"
                    style={sel
                      ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                      : { background: '#fff', color: '#374151', borderColor: '#e5e7eb' }}>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{m.label}</p>
                      <p className="text-[11px] mt-0.5" style={{ color: sel ? 'rgba(255,255,255,0.85)' : '#9ca3af' }}>
                        {m.desc}
                      </p>
                    </div>
                    {extra > 0 && (
                      <span className="text-xs font-bold flex-shrink-0" style={{ color: sel ? '#fff' : '#0F6E56' }}>
                        +R$ {extra.toFixed(2).replace('.', ',')}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </Campo>
        )}

        {usaPorta && (mEmbarque === 'buscar' || mEmbarque === 'porta_porta') && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
            <p className="text-sm font-semibold text-gray-700">📍 Endereço de embarque <span className="text-xs font-normal" style={{ color: '#A32D2D' }}>(obrigatório)</span></p>
            <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
              <Campo label="Rua / Logradouro">
                <input value={form.rua} onChange={e => setForm(f => ({ ...f, rua: e.target.value }))}
                  placeholder="Ex: Rua das Flores" className="campo-input" />
              </Campo>
              <Campo label="Número">
                <input value={form.numero} onChange={e => setForm(f => ({ ...f, numero: e.target.value }))}
                  placeholder="123" className="campo-input" />
              </Campo>
            </div>
            <Campo label="Bairro">
              <input value={form.bairro} onChange={e => setForm(f => ({ ...f, bairro: e.target.value }))}
                placeholder="Ex: Centro" className="campo-input" />
            </Campo>
            <div className="grid grid-cols-2 gap-2">
              <Campo label="Município">
                <input value={form.municipio} onChange={e => setForm(f => ({ ...f, municipio: e.target.value }))}
                  placeholder="Ex: São Paulo" className="campo-input" />
              </Campo>
              <Campo label="CEP">
                <input value={form.cep} onChange={e => setForm(f => ({ ...f, cep: e.target.value }))}
                  placeholder="00000-000" className="campo-input" />
              </Campo>
            </div>
            <Campo label="Ponto de referência">
              <input value={form.referencia} onChange={e => setForm(f => ({ ...f, referencia: e.target.value }))}
                placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
            </Campo>
          </div>
        )}

        {usaPorta && (mEmbarque === 'deixar' || mEmbarque === 'porta_porta') && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
            <p className="text-sm font-semibold text-gray-700">🏁 Endereço de desembarque <span className="text-xs font-normal" style={{ color: '#A32D2D' }}>(obrigatório)</span></p>
            <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
              <Campo label="Rua / Logradouro">
                <input value={form.rua_desembarque} onChange={e => setForm(f => ({ ...f, rua_desembarque: e.target.value }))}
                  placeholder="Ex: Rua das Palmeiras" className="campo-input" />
              </Campo>
              <Campo label="Número">
                <input value={form.numero_desembarque} onChange={e => setForm(f => ({ ...f, numero_desembarque: e.target.value }))}
                  placeholder="456" className="campo-input" />
              </Campo>
            </div>
            <Campo label="Bairro">
              <input value={form.bairro_desembarque} onChange={e => setForm(f => ({ ...f, bairro_desembarque: e.target.value }))}
                placeholder="Ex: Vila Nova" className="campo-input" />
            </Campo>
            <div className="grid grid-cols-2 gap-2">
              <Campo label="Município">
                <input value={form.municipio_desembarque} onChange={e => setForm(f => ({ ...f, municipio_desembarque: e.target.value }))}
                  placeholder="Ex: São Paulo" className="campo-input" />
              </Campo>
              <Campo label="CEP">
                <input value={form.cep_desembarque} onChange={e => setForm(f => ({ ...f, cep_desembarque: e.target.value }))}
                  placeholder="00000-000" className="campo-input" />
              </Campo>
            </div>
            <Campo label="Ponto de referência">
              <input value={form.referencia_desembarque} onChange={e => setForm(f => ({ ...f, referencia_desembarque: e.target.value }))}
                placeholder="Ex: Em frente à padaria" className="campo-input" />
            </Campo>
          </div>
        )}

        <Campo label={valorAuto ? '✓ Valor automático da tabela' : 'Valor da passagem'}>
          <CampoValor value={form.valor} onChange={v => setForm(f => ({ ...f, valor: v }))} automatico={!!valorAuto} />
        </Campo>

        <Campo label="Forma de pagamento">
          <select value={form.forma_pagamento} onChange={e => setForm(f => ({ ...f, forma_pagamento: e.target.value }))}
            className="campo-input">
            <option value="dinheiro">Dinheiro</option>
            <option value="pix">Pix</option>
            <option value="cartao">Cartão</option>
            <option value="fiado">Fiado</option>
            <option value="pendente">A cobrar na viagem</option>
          </select>
        </Campo>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">Endereço de embarque</p>

        <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
          <Campo label="Rua / Logradouro">
            <input value={form.rua} onChange={e => setForm(f => ({ ...f, rua: e.target.value }))}
              placeholder="Ex: Rua das Flores" className="campo-input" />
          </Campo>
          <Campo label="Número">
            <input value={form.numero} onChange={e => setForm(f => ({ ...f, numero: e.target.value }))}
              placeholder="123" className="campo-input" />
          </Campo>
        </div>

        <Campo label="Bairro">
          <input value={form.bairro} onChange={e => setForm(f => ({ ...f, bairro: e.target.value }))}
            placeholder="Ex: Centro" className="campo-input" />
        </Campo>

        <div className="grid grid-cols-2 gap-2">
          <Campo label="Município">
            <input value={form.municipio} onChange={e => setForm(f => ({ ...f, municipio: e.target.value }))}
              placeholder="Ex: São Paulo" className="campo-input" />
          </Campo>
          <Campo label="CEP (opcional)">
            <input value={form.cep} onChange={e => setForm(f => ({ ...f, cep: e.target.value }))}
              placeholder="00000-000" className="campo-input" />
          </Campo>
        </div>

        <Campo label="Ponto de referência">
          <input value={form.referencia} onChange={e => setForm(f => ({ ...f, referencia: e.target.value }))}
            placeholder="Ex: Próximo ao mercado Boa Ideia" className="campo-input" />
        </Campo>

        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-4">🏁 Endereço de desembarque</p>

        <div style={{ display: 'grid', gridTemplateColumns: '70% 30%', gap: '8px' }}>
          <Campo label="Rua / Logradouro">
            <input value={form.rua_desembarque} onChange={e => setForm(f => ({ ...f, rua_desembarque: e.target.value }))}
              placeholder="Ex: Av. Brasil" className="campo-input" />
          </Campo>
          <Campo label="Número">
            <input value={form.numero_desembarque} onChange={e => setForm(f => ({ ...f, numero_desembarque: e.target.value }))}
              placeholder="456" className="campo-input" />
          </Campo>
        </div>

        <Campo label="Bairro">
          <input value={form.bairro_desembarque} onChange={e => setForm(f => ({ ...f, bairro_desembarque: e.target.value }))}
            placeholder="Ex: Copacabana" className="campo-input" />
        </Campo>

        <div className="grid grid-cols-2 gap-2">
          <Campo label="Município">
            <input value={form.municipio_desembarque} onChange={e => setForm(f => ({ ...f, municipio_desembarque: e.target.value }))}
              placeholder="Ex: Rio de Janeiro" className="campo-input" />
          </Campo>
          <Campo label="CEP (opcional)">
            <input value={form.cep_desembarque} onChange={e => setForm(f => ({ ...f, cep_desembarque: e.target.value }))}
              placeholder="00000-000" className="campo-input" />
          </Campo>
        </div>

        <Campo label="Ponto de referência">
          <input value={form.referencia_desembarque} onChange={e => setForm(f => ({ ...f, referencia_desembarque: e.target.value }))}
            placeholder="Ex: Em frente à padaria" className="campo-input" />
        </Campo>
      </div>

      <div style={{ padding: '8px 16px 80px', background: 'white', borderTop: '1px solid #e5e7eb' }}>
        {faltaEnderecoPorta && (
          <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2 mb-2">
            Informe o endereço {mEmbarque === 'deixar' ? 'de desembarque' : mEmbarque === 'porta_porta' ? 'de embarque e de desembarque' : 'de embarque'} pra salvar.
          </p>
        )}
        {erroSalvar && (
          <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2 mb-2">{erroSalvar}</p>
        )}
        <button onClick={salvar} disabled={!podeSalvar}
          className="w-full py-3.5 rounded-xl text-white text-sm font-semibold transition-opacity disabled:opacity-40"
          style={{ background: '#1D9E75' }}>
          {saving
            ? 'Salvando...'
            : form.quantidade > 1
            ? `✓ Salvar ${form.quantidade} passageiros`
            : '✓ Salvar passageiro'}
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
  )
}

function BlocoEncomendas({ encomendas, onConcluir }: {
  encomendas: Encomenda[]
  onConcluir: (e: Encomenda) => void
}) {
  const pendentes = encomendas.filter(e => !e.pago)
  const concluidas = encomendas.filter(e => e.pago)
  const formaLabel: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' }

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Encomendas</span>
        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium"
          style={{ background: '#FAEEDA', color: '#854F0B' }}>
          📦 {encomendas.length}
        </span>
      </div>

      {pendentes.map(e => (
        <div key={e.id} className="bg-white border border-gray-100 rounded-xl p-3 mb-2 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-base"
            style={{ background: '#FAEEDA' }}>📦</div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-800 truncate">{e.nome}</p>
            {e.observacao && <p className="text-xs text-gray-400 truncate">{e.observacao}</p>}
            <p className="text-xs text-gray-400">
              {e.horario_entrega ? e.horario_entrega.slice(0, 5) + 'h · ' : ''}
              {e.forma_pagamento ? (formaLabel[e.forma_pagamento] || e.forma_pagamento) : 'A cobrar'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
            <p className="text-sm font-bold" style={{ color: '#854F0B' }}>R$ {e.valor.toFixed(0)}</p>
            <button onClick={() => onConcluir(e)}
              className="text-xs px-2.5 py-1 rounded-lg font-semibold"
              style={{ background: '#E1F5EE', color: '#0F6E56' }}>
              ✓ Concluir
            </button>
          </div>
        </div>
      ))}

      {concluidas.length > 0 && (
        <>
          <p className="text-xs font-medium text-gray-400 mt-3 mb-2 uppercase tracking-wide">Concluídas</p>
          {concluidas.map(e => (
            <div key={e.id} className="border border-gray-100 rounded-xl p-3 mb-2 flex items-center gap-3"
              style={{ background: '#f7f7f7', opacity: 0.7 }}>
              <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-base"
                style={{ background: '#e5e5e5' }}>📦</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-500 truncate">{e.nome}</p>
                {e.observacao && <p className="text-xs text-gray-400 truncate">{e.observacao}</p>}
              </div>
              <div className="flex flex-col items-end gap-1 flex-shrink-0">
                <p className="text-sm text-gray-400">R$ {e.valor.toFixed(0)}</p>
                <span className="text-[10px] px-2 py-0.5 rounded-md font-medium"
                  style={{ background: '#E1F5EE', color: '#0F6E56' }}>✓ Concluída</span>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

function BlocoFretamentos({ fretamentos, nomeMotorista, onAtualizar }: {
  fretamentos: Fretamento[]
  nomeMotorista: string
  onAtualizar: () => void
}) {
  const formaLabel: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão' }
  // Lista nominal do fretamento (igreja, empresa, excursão) — separada dos
  // passageiros da rota do dia.
  const [listaDe, setListaDe] = useState<Fretamento | null>(null)

  const botaoLista = (f: Fretamento) => (
    <button onClick={() => setListaDe(f)}
      className="w-full mt-2 py-2 rounded-lg text-xs font-semibold"
      style={{ background: '#E6F1FB', color: '#185FA5' }}>
      📋 Lista de passageiros
    </button>
  )

  async function marcarPago(f: Fretamento) {
    if (!confirm(`Marcar fretamento "${f.cliente_nome}" como pago?`)) return
    await supabase.from('fretamentos').update({ status_pagamento: 'pago' }).eq('id', f.id)
    await supabase.from('movimentacoes').delete().eq('referencia_id', f.id).eq('categoria', 'fretamento')
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await supabase.from('receitas').insert({
      motorista_id: user.id,
      valor: f.valor,
      descricao: `Fretamento ${f.origem} → ${f.destino}` + (f.observacao ? ': ' + f.observacao : ''),
      categoria: 'fretamento',
      data_receita: f.data_saida,
    })
    onAtualizar()
  }

  async function apagar(f: Fretamento) {
    if (!confirm(`Apagar o fretamento de "${f.cliente_nome}"?`)) return
    await supabase.from('movimentacoes').delete().eq('referencia_id', f.id).eq('categoria', 'fretamento')
    await supabase.from('fretamentos').delete().eq('id', f.id)
    onAtualizar()
  }

  const pendentes = fretamentos.filter(f => f.status_pagamento !== 'pago')
  const pagos = fretamentos.filter(f => f.status_pagamento === 'pago')

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Fretamentos</span>
        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium"
          style={{ background: '#FEF3C7', color: '#92400E' }}>
          🚌 {fretamentos.length}
        </span>
      </div>

      {pendentes.map(f => (
        <div key={f.id} className="bg-white border border-gray-100 rounded-xl p-3 mb-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-base"
              style={{ background: '#FEF3C7' }}>🚌</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-800 truncate">{f.cliente_nome}</p>
              <p className="text-xs text-gray-500 truncate">{f.origem} → {f.destino}</p>
              <p className="text-xs text-gray-400">
                {f.horario_saida ? 'saída ' + f.horario_saida.slice(0, 5) + 'h · ' : ''}
                {f.quantidade_pessoas ? f.quantidade_pessoas + ' pessoas · ' : ''}
                {f.status_pagamento === 'pago' && f.forma_pagamento ? (formaLabel[f.forma_pagamento] || f.forma_pagamento) : 'A receber'}
              </p>
              {f.observacao && <p className="text-xs text-gray-400 mt-0.5 truncate">{f.observacao}</p>}
            </div>
            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
              <p className="text-sm font-bold" style={{ color: '#92400E' }}>R$ {f.valor.toFixed(0)}</p>
              <div className="flex gap-1">
                <button onClick={() => marcarPago(f)}
                  className="text-xs px-2 py-1 rounded-lg font-semibold"
                  style={{ background: '#E1F5EE', color: '#0F6E56' }}>
                  ✓ Pago
                </button>
                <button onClick={() => apagar(f)}
                  className="text-xs px-2 py-1 rounded-lg font-semibold"
                  style={{ background: '#FCEBEB', color: '#A32D2D' }}>
                  ✕
                </button>
              </div>
            </div>
          </div>
          {botaoLista(f)}
        </div>
      ))}

      {pagos.length > 0 && (
        <>
          <p className="text-xs font-medium text-gray-400 mt-3 mb-2 uppercase tracking-wide">Recebidos</p>
          {pagos.map(f => (
            <div key={f.id} className="border border-gray-100 rounded-xl p-3 mb-2"
              style={{ background: '#f7f7f7' }}>
              <div className="flex items-center gap-3" style={{ opacity: 0.7 }}>
                <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-base"
                  style={{ background: '#e5e5e5' }}>🚌</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-500 truncate">{f.cliente_nome}</p>
                  <p className="text-xs text-gray-400 truncate">{f.origem} → {f.destino}</p>
                </div>
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <p className="text-sm text-gray-400">R$ {f.valor.toFixed(0)}</p>
                  <span className="text-[10px] px-2 py-0.5 rounded-md font-medium"
                    style={{ background: '#E1F5EE', color: '#0F6E56' }}>✓ Recebido</span>
                </div>
              </div>
              {botaoLista(f)}
            </div>
          ))}
        </>
      )}

      {listaDe && (
        <ListaPassageirosFretamento
          tabela="fretamentos"
          registroId={listaDe.id}
          titulo={listaDe.cliente_nome}
          subtitulo={`${listaDe.origem} → ${listaDe.destino}`}
          pdf={{
            dia: new Date(listaDe.data_saida + 'T00:00:00'),
            motorista: nomeMotorista,
            origem: listaDe.origem,
            destino: listaDe.destino,
            horarioSaida: listaDe.horario_saida?.slice(0, 5) || '',
            horarioVolta: listaDe.horario_retorno_estimado?.slice(0, 5) || '',
            // Retorno no mesmo dia é o caso comum; o gestor ajusta no PDF se não for.
            dataVolta: listaDe.horario_retorno_estimado ? listaDe.data_saida : '',
            tituloEvento: 'FRETAMENTO',
          }}
          onFechar={() => setListaDe(null)}
        />
      )}
    </div>
  )
}

function ModalListaPDF({
  diaSelecionado,
  agsDoDia,
  nomeMotorista,
  rotaPrimaria,
  onFechar,
}: {
  diaSelecionado: Date
  agsDoDia: Agendamento[]
  nomeMotorista: string
  rotaPrimaria: any
  onFechar: () => void
}) {
  const [form, setForm] = useState({
    turno_filtro: 'ida' as 'ida' | 'volta',
    nome_empresa: '',
    razao_social: '',
    cnpj: '',
    placa: '',
    motorista: nomeMotorista,
    origem: '',
    destino: '',
    horario_saida: rotaPrimaria?.horario_ida?.slice(0, 5) || '',
    horario_volta: rotaPrimaria?.horario_volta?.slice(0, 5) || '',
    data_saida: format(diaSelecionado, 'yyyy-MM-dd'),
    data_volta: '',
  })
  const [gerando, setGerando] = useState(false)
  const [documentos, setDocumentos] = useState<Record<string, string>>({})
  const documentosRef = useRef(documentos)
  useEffect(() => { documentosRef.current = documentos }, [documentos])

  const passageirosFiltrados = agsDoDia.filter(a => a.turno === form.turno_filtro)

  useEffect(() => {
    try {
      const savedPlaca = localStorage.getItem('vangenda_pdf_placa')
      const savedEmpresa = localStorage.getItem('vangenda_pdf_empresa')
      const updates: Partial<typeof form> = {}
      if (savedPlaca) updates.placa = savedPlaca
      if (savedEmpresa) {
        const parsed = JSON.parse(savedEmpresa)
        if (parsed.nome_empresa) updates.nome_empresa = parsed.nome_empresa
        if (parsed.razao_social) updates.razao_social = parsed.razao_social
        if (parsed.cnpj) updates.cnpj = parsed.cnpj
      }
      if (Object.keys(updates).length > 0) setForm(f => ({ ...f, ...updates }))
    } catch {}
  }, [])

  useEffect(() => {
    setForm(f => ({ ...f, motorista: nomeMotorista }))
  }, [nomeMotorista])

  async function gerarPDF() {
    setGerando(true)
    try {
      localStorage.setItem('vangenda_pdf_placa', form.placa)
      localStorage.setItem('vangenda_pdf_empresa', JSON.stringify({
        nome_empresa: form.nome_empresa,
        razao_social: form.razao_social,
        cnpj: form.cnpj,
      }))
    } catch {}

    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
    doc.setLineWidth(0.3)

    const pageW = 210
    const mg = 15
    const W = pageW - 2 * mg

    function trunc(s: string, max = 30) { return s.length > max ? s.slice(0, max - 1) + '…' : s }
    function fmtDate(d: string) { return d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '—' }

    function cell(cx: number, cy: number, cw: number, ch: number, lbl: string, val: string) {
      doc.setDrawColor(0, 0, 0)
      doc.rect(cx, cy, cw, ch)
      doc.setFontSize(6.5)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(120, 120, 120)
      doc.text(lbl, cx + 2, cy + 4)
      doc.setFontSize(9)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(20, 20, 20)
      doc.text(trunc(val || '—'), cx + 2, cy + 8.5)
    }

    let y = 15

    // Cabeçalho da empresa — compacto (2026-08-16): cliente com 20+
    // passageiros reclamou que o cabeçalho grande empurrava a lista pra
    // uma segunda página. Fontes e espaçamentos reduzidos aqui pra sobrar
    // altura suficiente pra lista inteira caber numa página só.
    if (form.nome_empresa) {
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(0, 0, 0)
      doc.text(form.nome_empresa.toUpperCase(), pageW / 2, y, { align: 'center' })
      y += 6
    }

    if (form.razao_social) {
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(60, 60, 60)
      doc.text(form.razao_social, pageW / 2, y, { align: 'center' })
      y += 4
    }

    if (form.cnpj) {
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(60, 60, 60)
      doc.text(`CNPJ: ${form.cnpj}`, pageW / 2, y, { align: 'center' })
      y += 4
    }

    if (form.nome_empresa || form.razao_social || form.cnpj) {
      y += 5
    }

    doc.setFontSize(form.nome_empresa ? 9 : 11)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(20, 20, 20)
    doc.text('LISTA DE PASSAGEIROS — FRETAMENTO', pageW / 2, y, { align: 'center' })
    y += 6

    const rowH = 11
    const half = W / 2
    const third = W / 3

    cell(mg, y, half, rowH, 'PLACA', form.placa)
    cell(mg + half, y, half, rowH, 'MOTORISTA', form.motorista)
    y += rowH

    cell(mg, y, half, rowH, 'ORIGEM DA VIAGEM', form.origem)
    cell(mg + half, y, half, rowH, 'DESTINO', form.destino)
    y += rowH

    cell(mg, y, third, rowH, 'HORÁRIO DE SAÍDA', form.horario_saida)
    cell(mg + third, y, third, rowH, 'HORÁRIO DA VOLTA', form.horario_volta)
    cell(mg + 2 * third, y, third, rowH, 'QUANTIDADE DE PASSAGEIROS', String(passageirosFiltrados.length))
    y += rowH

    cell(mg, y, half, rowH, 'DATA DA SAÍDA', fmtDate(form.data_saida))
    cell(mg + half, y, half, rowH, 'DATA DA VOLTA', fmtDate(form.data_volta))
    y += rowH + 4

    const hdrH = 7
    const nameW = W * 0.65
    doc.setFillColor(15, 110, 86)
    doc.rect(mg, y, W, hdrH, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.text('PASSAGEIROS', mg + 3, y + 4.9)
    doc.text('DOCUMENTO DE PORTE', mg + nameW + 3, y + 4.9)
    y += hdrH

    const passH = 8
    passageirosFiltrados.forEach((ag, i) => {
      if (y + passH > 280) { doc.addPage(); y = 20 }
      if (i % 2 === 1) { doc.setFillColor(245, 245, 245); doc.rect(mg, y, W, passH, 'F') }
      doc.setDrawColor(0, 0, 0)
      doc.rect(mg, y, W, passH)
      doc.line(mg + nameW, y, mg + nameW, y + passH)
      doc.setTextColor(30, 30, 30)
      doc.setFontSize(8.5)
      doc.setFont('helvetica', 'normal')
      doc.text(`${i + 1}.  ${trunc(ag.nome_passageiro.replace(/\s*\(\d+\/\d+\)\s*$/, '').toUpperCase(), 40)}`, mg + 3, y + 5.5)
      const docText = documentosRef.current[ag.id] || ''
      if (docText) {
        doc.text(trunc(docText, 25), mg + nameW + 3, y + 5.5)
      } else {
        doc.setTextColor(180, 180, 180)
        doc.text('RG/CPF', mg + nameW + 3, y + 5.5)
        doc.setTextColor(30, 30, 30)
      }
      y += passH
    })

    y += 10
    doc.setFontSize(7)
    doc.setFont('helvetica', 'italic')
    doc.setTextColor(150, 150, 150)
    doc.text(
      `Gerado em ${new Date().toLocaleDateString('pt-BR')} via RotaGenda`,
      pageW / 2, y, { align: 'center' }
    )

    const turnoLabel = form.turno_filtro === 'ida' ? 'ida' : 'volta'
    doc.save(`lista-passageiros-${turnoLabel}-${format(diaSelecionado, 'dd-MM-yyyy')}.pdf`)
    setGerando(false)
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#f0f0ec' }}>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <button onClick={onFechar} style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
        <div>
          <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold">Lista de Passageiros</p>
          <p style={{ color: '#5DCAA5' }} className="text-xs">
            {format(diaSelecionado, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })} · {passageirosFiltrados.length} passageiro{passageirosFiltrados.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">

        {/* Seletor de turno */}
        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Turno</p>
          <div className="grid grid-cols-2 gap-2">
            {(['ida', 'volta'] as const).map(t => (
              <button key={t} onClick={() => setForm(f => ({
                ...f,
                turno_filtro: t,
                horario_saida: t === 'ida'
                  ? rotaPrimaria?.horario_ida?.slice(0, 5) || f.horario_saida
                  : rotaPrimaria?.horario_volta?.slice(0, 5) || f.horario_saida,
                origem: t !== f.turno_filtro ? f.destino : f.origem,
                destino: t !== f.turno_filtro ? f.origem : f.destino,
              }))}
                className="py-2.5 rounded-xl text-sm font-medium border transition-all"
                style={form.turno_filtro === t
                  ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                  : { background: '#fff', color: '#666', borderColor: '#e5e7eb' }}>
                {t === 'ida' ? '↑ Ida' : '↓ Volta'}
              </button>
            ))}
          </div>
        </div>

        {/* Preview dos passageiros filtrados */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
            Passageiros no PDF ({passageirosFiltrados.length})
          </p>
          {passageirosFiltrados.length === 0 ? (
            <p className="text-sm text-gray-400">Nenhum passageiro neste turno</p>
          ) : (
            passageirosFiltrados.map((ag, i) => (
              <div key={ag.id} className="flex items-center gap-2 py-1.5 border-b border-gray-50 last:border-0">
                <span className="text-sm text-gray-700 flex-1 min-w-0 truncate">{i + 1}. {ag.nome_passageiro}</span>
                <input
                  value={documentos[ag.id] || ''}
                  onChange={e => setDocumentos(d => ({ ...d, [ag.id]: e.target.value }))}
                  placeholder="RG ou CPF"
                  className="w-28 px-2 py-1 rounded-lg border border-gray-200 text-xs outline-none focus:border-green-600 bg-gray-50 flex-shrink-0"
                />
              </div>
            ))
          )}
        </div>

        {/* Dados da empresa */}
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">Dados da empresa</p>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Nome da empresa</p>
          <input
            value={form.nome_empresa}
            onChange={e => setForm(f => ({ ...f, nome_empresa: e.target.value }))}
            placeholder="Ex: Transportes Silva"
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
          />
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Razão social</p>
          <input
            value={form.razao_social}
            onChange={e => setForm(f => ({ ...f, razao_social: e.target.value }))}
            placeholder="Ex: Silva Transportes ME"
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
          />
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">CNPJ</p>
          <input
            value={form.cnpj}
            onChange={e => setForm(f => ({ ...f, cnpj: e.target.value }))}
            placeholder="Ex: 00.000.000/0001-00"
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
          />
        </div>

        {/* Dados da viagem */}
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mt-1">Dados da viagem</p>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Placa do veículo</p>
          <input
            value={form.placa}
            onChange={e => setForm(f => ({ ...f, placa: e.target.value.toUpperCase() }))}
            placeholder="Ex: ABC-1234"
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
          />
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1">Motorista</p>
          <input
            value={form.motorista}
            onChange={e => setForm(f => ({ ...f, motorista: e.target.value }))}
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Origem da viagem</p>
            <input
              value={form.origem}
              onChange={e => setForm(f => ({ ...f, origem: e.target.value }))}
              placeholder="Ex: Boa Vista"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Destino</p>
            <input
              value={form.destino}
              onChange={e => setForm(f => ({ ...f, destino: e.target.value }))}
              placeholder="Ex: Manaus"
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Horário de saída</p>
            <input
              type="time"
              value={form.horario_saida}
              onChange={e => setForm(f => ({ ...f, horario_saida: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Horário de volta (opcional)</p>
            <input
              type="time"
              value={form.horario_volta}
              onChange={e => setForm(f => ({ ...f, horario_volta: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Data da saída</p>
            <input
              type="date"
              value={form.data_saida}
              onChange={e => setForm(f => ({ ...f, data_saida: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Data da volta (opcional)</p>
            <input
              type="date"
              value={form.data_volta}
              onChange={e => setForm(f => ({ ...f, data_volta: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-green-600 bg-white"
            />
          </div>
        </div>

        <div className="h-24" />
      </div>

      <div style={{ padding: '8px 16px 80px', background: 'white', borderTop: '1px solid #e5e7eb' }}>
        <button
          onClick={gerarPDF}
          disabled={gerando || passageirosFiltrados.length === 0}
          className="w-full py-3.5 rounded-xl text-white text-sm font-semibold disabled:opacity-40 flex items-center justify-center gap-2"
          style={{ background: '#185FA5' }}>
          {gerando ? 'Gerando PDF...' : '📄 Gerar e baixar PDF'}
        </button>
      </div>
    </div>
  )
}

function Campo({ label, children }: { label: string, children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
      {children}
    </div>
  )
}
