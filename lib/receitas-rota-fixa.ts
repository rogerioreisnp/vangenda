import { supabase } from '@/lib/supabase'

/**
 * Receitas da ROTA FIXA empresarial num periodo — conta unica, usada pelo
 * Painel e pelo Financeiro. Antes cada tela somava do seu jeito: o Financeiro
 * esquecia os passageiros cadastrados pelo gestor e o Painel esquecia as
 * reservas do link publico, entao os dois mostravam valores diferentes.
 *
 * O dinheiro vem de tres lugares:
 *   agendamentos     — passageiros lancados na agenda (dono = gestor ou motorista)
 *   encomendas       — so as ja pagas, na data do pagamento
 *   corridas_empresa — reservas do link publico, fretamento e excursao
 */
export type ReceitaAgendamento = {
  id: string
  valor: number
  data_viagem: string
  nome_passageiro: string | null
  parada_origem: string | null
  parada_destino: string | null
  forma_pagamento: string | null
}

export type ReceitaEncomenda = {
  id: string
  nome: string | null
  valor: number
  data_pago: string | null
  criado_em: string
  forma_pagamento: string | null
}

export type ReceitaCorridaRF = {
  id: string
  origem: string
  destino: string
  data_hora: string
  valor: number
  cliente_nome: string | null
  tipo_servico: string | null
  valor_repasse_motorista: number | null
}

export type ReceitasRotaFixa = {
  agendamentos: ReceitaAgendamento[]
  encomendas: ReceitaEncomenda[]
  corridas: ReceitaCorridaRF[]
}

const PAGINA = 1000

// O Supabase devolve no maximo 1000 linhas por consulta. Uma van cheia passa
// disso em poucos meses, e a soma saia cortada sem aviso.
async function buscarTudo<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const linhas: T[] = []
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await consulta(de, de + PAGINA - 1)
    if (error) { console.error('[receitas rota fixa]', error.message); return linhas }
    const pagina = (data ?? []) as T[]
    linhas.push(...pagina)
    if (pagina.length < PAGINA) return linhas
  }
}

export const dataDaEncomenda = (e: ReceitaEncomenda) => e.data_pago ?? e.criado_em.slice(0, 10)

/** inicio e fim no formato yyyy-MM-dd, os dois inclusos. */
export async function buscarReceitasRotaFixa(empresaId: string, inicio: string, fim: string): Promise<ReceitasRotaFixa> {
  // Sem filtro de status: motorista desativado depois continua no historico.
  // O gestor entra na lista porque tudo que ele cadastra (e o que o motorista
  // funcionario cadastra) fica gravado no nome dele — ver lib/motorista-salvar.ts.
  const [{ data: mots }, { data: { session } }] = await Promise.all([
    supabase.from('motoristas_empresa').select('user_id').eq('empresa_id', empresaId),
    supabase.auth.getSession(),
  ])
  const donos = Array.from(new Set(
    [...(mots ?? []).map(m => m.user_id), session?.user.id].filter(Boolean)
  )) as string[]

  const [agendamentos, encomendas, corridas] = await Promise.all([
    donos.length === 0 ? [] : buscarTudo<ReceitaAgendamento>((de, ate) => supabase
      .from('agendamentos')
      .select('id, valor, data_viagem, nome_passageiro, parada_origem, parada_destino, forma_pagamento')
      .in('motorista_id', donos)
      .neq('status', 'cancelado')
      .gte('data_viagem', inicio)
      .lte('data_viagem', fim)
      // Fiado so conta depois de pago.
      .or('forma_pagamento.neq.fiado,forma_pagamento.is.null,fiado_pago.eq.true')
      .order('data_viagem', { ascending: false }).order('id')
      .range(de, ate)),
    donos.length === 0 ? [] : buscarTudo<ReceitaEncomenda>((de, ate) => supabase
      .from('encomendas')
      .select('id, nome, valor, data_pago, criado_em, forma_pagamento')
      .in('motorista_id', donos)
      .eq('pago', true)
      .order('criado_em', { ascending: false }).order('id')
      .range(de, ate)),
    buscarTudo<ReceitaCorridaRF>((de, ate) => supabase
      .from('corridas_empresa')
      .select('id, origem, destino, data_hora, valor, cliente_nome, tipo_servico, valor_repasse_motorista')
      .eq('empresa_id', empresaId)
      .neq('status', 'cancelada')
      .gte('data_hora', `${inicio}T00:00:00`)
      .lte('data_hora', `${fim}T23:59:59`)
      .order('data_hora', { ascending: false }).order('id')
      .range(de, ate)),
  ])

  return {
    agendamentos,
    encomendas: encomendas.filter(e => dataDaEncomenda(e) >= inicio && dataDaEncomenda(e) <= fim),
    corridas,
  }
}

/** Lista plana { data, valor } — pro Painel somar por dia, semana ou mes. */
export function receitasPorData(r: ReceitasRotaFixa): { data: string; valor: number }[] {
  return [
    ...r.agendamentos.map(a => ({ data: a.data_viagem, valor: Number(a.valor) || 0 })),
    ...r.encomendas.map(e => ({ data: dataDaEncomenda(e), valor: Number(e.valor) || 0 })),
    ...r.corridas.map(c => ({ data: c.data_hora.slice(0, 10), valor: Number(c.valor) || 0 })),
  ]
}
