import type { SupabaseClient } from '@supabase/supabase-js'
import { trajeto } from '@/lib/tipo-servico'
import { dataHoraBrasilia } from './data-hora'

const ONESIGNAL_URL = 'https://onesignal.com/api/v1/notifications'

// O OneSignal recusa send_after alem de 30 dias. Folga de 1h.
const LIMITE_ONESIGNAL_MS = (30 * 24 - 1) * 60 * 60 * 1000

async function cancelarLembrete(notificationId: string, appId: string, apiKey: string) {
  try {
    await fetch(`${ONESIGNAL_URL}/${notificationId}?app_id=${appId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Key ${apiKey}` },
    })
  } catch (e) {
    // Cancelamento e best-effort: se a notificacao ja foi entregue ou
    // nao existe mais, o DELETE falha e tudo bem — seguimos pro reagendamento.
    console.warn('[agendar-lembrete] falha ao cancelar', notificationId, e)
  }
}

/** Só no servidor. Cancela o lembrete anterior da corrida e agenda de novo, se couber. */
export async function agendarLembreteCorrida(supabase: SupabaseClient, corridaId: string) {
  const appId = process.env.ONESIGNAL_APP_ID
  const apiKey = process.env.ONESIGNAL_API_KEY
  if (!appId || !apiKey) return { ok: true, agendado: false, motivo: 'OneSignal não configurado' }

  const { data: c } = await supabase
    .from('corridas_empresa')
    .select('id, empresa_id, motorista_id, motorista2_id, data_hora, origem, destino, status, onesignal_lembrete_id, numero_reserva')
    .eq('id', corridaId)
    .maybeSingle()

  if (!c) return { ok: true, skipped: 'Atendimento não encontrado' }

  // 1. Cancela lembrete anterior (horario/motorista podem ter mudado)
  if (c.onesignal_lembrete_id) {
    await cancelarLembrete(c.onesignal_lembrete_id, appId, apiKey)
    await supabase.from('corridas_empresa')
      .update({ onesignal_lembrete_id: null })
      .eq('id', c.id)
  }

  // 2. Decide se reagenda
  if (['cancelada', 'recusada', 'concluida'].includes(c.status)) {
    return { ok: true, agendado: false, motivo: `status ${c.status}` }
  }
  if (!c.motorista_id) {
    return { ok: true, agendado: false, motivo: 'sem motorista atribuído' }
  }

  const { data: empresa } = await supabase
    .from('empresas')
    .select('nome, minutos_antes_lembrete')
    .eq('id', c.empresa_id)
    .maybeSingle()

  const minutos = empresa?.minutos_antes_lembrete ?? 60
  if (minutos <= 0) {
    return { ok: true, agendado: false, motivo: 'lembrete desativado na empresa' }
  }

  const inicio = dataHoraBrasilia(c.data_hora)
  const quandoAvisar = new Date(inicio.getTime() - minutos * 60 * 1000)
  if (quandoAvisar.getTime() <= Date.now()) {
    return { ok: true, agendado: false, motivo: 'horário do lembrete já passou' }
  }

  if (quandoAvisar.getTime() - Date.now() > LIMITE_ONESIGNAL_MS) {
    return { ok: true, agendado: false, motivo: 'mais de 30 dias à frente, o cron diário agenda depois' }
  }

  // 3. Descobre o user_id do motorista (tag do OneSignal)
  const { data: motoristas } = await supabase
    .from('motoristas_empresa')
    .select('user_id, nome')
    .in('id', [c.motorista_id, c.motorista2_id].filter(Boolean))
  const comLogin = (motoristas || []).filter(m => m.user_id)

  if (comLogin.length === 0) {
    return { ok: true, agendado: false, motivo: 'motorista sem login' }
  }

  const primeiroNome = comLogin.length > 1 ? 'Motoristas' : (comLogin[0].nome || '').split(' ')[0] || 'motorista'
  const hora = c.data_hora.slice(11, 16)
  const num = c.numero_reserva ? `#${c.numero_reserva}` : ''
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://vangenda.vercel.app'

  const horasLabel = minutos >= 60 && minutos % 60 === 0
    ? `${minutos / 60}h`
    : `${minutos} min`

  const resp = await fetch(ONESIGNAL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Key ${apiKey}` },
    body: JSON.stringify({
      app_id: appId,
      // Um aviso só para os dois: "OU" entre as tags mantém um único id para cancelar.
      filters: comLogin.flatMap((m, i) => [
        ...(i > 0 ? [{ operator: 'OR' }] : []),
        { field: 'tag', key: 'motorista_id', relation: '=', value: m.user_id },
      ]),
      headings: { pt: `⏰ ${primeiroNome}, atendimento em ${horasLabel}`, en: 'Upcoming ride' },
      contents: {
        pt: `${hora} · ${trajeto(c.origem, c.destino)} ${num}`.trim(),
        en: `${hora} · ${trajeto(c.origem, c.destino)}`,
      },
      url: `${appUrl}/motorista/corrida/${c.id}`,
      send_after: quandoAvisar.toISOString(),
    }),
  })

  const data = await resp.json()

  if (data?.id) {
    await supabase.from('corridas_empresa')
      .update({ onesignal_lembrete_id: data.id })
      .eq('id', c.id)
  }

  console.log('[agendar-lembrete]', {
    corrida_id: c.id,
    envia_em: quandoAvisar.toISOString(),
    minutos_antes: minutos,
    onesignal_id: data?.id ?? null,
    erro: data?.errors ?? null,
  })

  return {
    ok: true,
    agendado: !!data?.id,
    envia_em: quandoAvisar.toISOString(),
    onesignal: data,
  }
}
