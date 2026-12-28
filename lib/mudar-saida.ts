import { supabase } from './supabase'

export type SaidaRota = { id: string; horario: string; sentido: 'ida' | 'volta'; capacidade: number | null; dias_semana: number[] | null }
export type RotaDaReserva = { horario_ida: string | null; horario_volta: string | null; capacidade: number | null; dias_semana: number[] | null }

/** O que a agenda precisa saber de uma reserva do link para trocar de dia ou de saída. */
export type VinculoCorrida = { rota_id: string | null; horario_rota_id: string | null; tipo_servico: string | null; hora: string }

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** Só assento da van ocupa vaga e segue a grade. Carro fechado e pré-reserva têm horário próprio. */
export const seguraAGrade = (tipo: string | null) => !tipo || tipo === 'rota_fixa'

export async function carregarRotaESaidas(rotaId: string): Promise<{ rota: RotaDaReserva; saidas: SaidaRota[] } | null> {
  const [r, s] = await Promise.all([
    supabase.from('rotas_empresa').select('horario_ida, horario_volta, capacidade, dias_semana').eq('id', rotaId).maybeSingle(),
    supabase.from('horarios_rota').select('id, horario, sentido, capacidade, dias_semana').eq('rota_id', rotaId).eq('ativo', true).order('horario'),
  ])
  if (r.error || s.error || !r.data) return null
  return {
    rota: r.data as RotaDaReserva,
    saidas: (s.data || []).map(x => ({ ...x, horario: (x.horario as string).slice(0, 5) })) as SaidaRota[],
  }
}

/** Saída em que a reserva está hoje. Reserva antiga não tem vínculo: acha pelo horário. */
export function saidaAtual(v: VinculoCorrida, turno: 'ida' | 'volta', saidas: SaidaRota[]): string {
  if (v.horario_rota_id) return v.horario_rota_id
  return saidas.find(s => s.sentido === turno && s.horario === v.hora)?.id ?? ''
}

/**
 * Confere dia de operação e vaga do novo dia/saída. Devolve o que gravar ou o
 * motivo de não poder. Não grava nada.
 */
export async function conferirMudanca(v: VinculoCorrida, data: string, turno: 'ida' | 'volta', saidaId: string, turnoAntes: 'ida' | 'volta'):
  Promise<{ erro: string } | { data_hora: string; horario_rota_id: string | null }> {
  if (!data) return { erro: 'Escolha a data da viagem.' }

  if (!v.rota_id || !seguraAGrade(v.tipo_servico)) {
    if (turno !== turnoAntes) return { erro: 'Este pedido tem horário próprio e não segue a ida e a volta da rota. Aqui dá para mudar só a data.' }
    return { data_hora: `${data}T${v.hora}:00`, horario_rota_id: v.horario_rota_id }
  }

  const dados = await carregarRotaESaidas(v.rota_id)
  if (!dados) return { erro: 'Não consegui conferir as saídas da rota. Verifique a internet e tente de novo.' }
  const { rota, saidas } = dados
  const nome = turno === 'ida' ? 'ida' : 'volta'

  let saida: SaidaRota | null = null
  let hora = ''
  if (saidas.length > 0) {
    const doTurno = saidas.filter(s => s.sentido === turno)
    if (doTurno.length === 0) return { erro: `Esta rota não tem saída de ${nome} cadastrada.` }
    saida = doTurno.find(s => s.id === saidaId) ?? (doTurno.length === 1 ? doTurno[0] : null)
    if (!saida) return { erro: 'Escolha a saída: esta rota tem mais de um horário.' }
    hora = saida.horario
  } else {
    hora = (turno === 'ida' ? rota.horario_ida : rota.horario_volta)?.slice(0, 5) ?? ''
    if (!hora) return { erro: `Esta rota não tem horário de ${nome} cadastrado.` }
    // Sem saída vinculada, a agenda descobre o turno pelo relógio.
    if (turno === 'ida' && rota.horario_volta?.slice(0, 5) === hora) return { erro: 'A ida e a volta desta rota estão com o mesmo horário. Cadastre as saídas em Rotas.' }
  }

  const dias = (saida?.dias_semana?.length ? saida.dias_semana : rota.dias_semana ?? []).map(Number)
  const dia = new Date(data + 'T00:00:00').getDay()
  if (dias.length > 0 && !dias.includes(dia)) {
    return { erro: `Esta rota não roda nesse dia (${DIAS[dia]}). Ela roda: ${dias.map(d => DIAS[d]).join(', ')}.` }
  }

  const capacidade = saida?.capacidade ?? rota.capacidade
  if (capacidade != null) {
    const { data: ocupadas, error } = saida
      ? await supabase.rpc('count_vagas_saida', { p_horario_id: saida.id, p_data: data })
      : await supabase.rpc('count_vagas_ocupadas', { p_rota_id: v.rota_id, p_data: data, p_horario: hora, p_turno: turno })
    if (error) return { erro: 'Não consegui conferir as vagas. Verifique a internet e tente de novo.' }
    if (Number(ocupadas) >= capacidade) return { erro: `Não há vaga na ${nome} das ${hora} nesse dia (${Number(ocupadas)} de ${capacidade} lugares ocupados).` }
  }
  return { data_hora: `${data}T${hora}:00`, horario_rota_id: saida?.id ?? null }
}
