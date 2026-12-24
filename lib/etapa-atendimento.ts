import { createHash } from 'crypto'

/** Etapas que o motorista marca e o gestor acompanha (só transfer). */
export type Etapa = 'iniciou' | 'embarcou' | 'finalizou'

export type CorridaDaEtapa = {
  id: string
  origem: string | null
  destino: string | null
  cliente_nome: string | null
  passageiro1_nome: string | null
  iniciado_em: string | null
  embarcado_em: string | null
  finalizado_em: string | null
}

const CAMPO = { iniciou: 'iniciado_em', embarcou: 'embarcado_em', finalizou: 'finalizado_em' } as const

export const ehEtapa = (v: unknown): v is Etapa => typeof v === 'string' && Object.keys(CAMPO).includes(v)

/** Texto do aviso, ou null se a etapa ainda não está gravada no banco. */
export function montarAviso(etapa: Etapa, c: CorridaDaEtapa, nomeMotorista: string | null) {
  const quando = c[CAMPO[etapa]]
  if (!quando) return null
  const motorista = (nomeMotorista || '').trim().split(' ')[0] || 'Motorista'
  const hora = new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
  const titulo = etapa === 'iniciou' ? `▶️ ${motorista} iniciou o atendimento`
    : etapa === 'embarcou' ? `🧍 Passageiro embarcou com ${motorista}`
    : `✅ ${motorista} finalizou o atendimento`
  const trajeto = [c.origem, c.destino].filter(Boolean).join(' → ')
  const corpo = [`${hora}h`, c.passageiro1_nome || c.cliente_nome, trajeto].filter(Boolean).join(' · ')

  // Mesmo toque enviado duas vezes (internet ruim) vira um aviso só.
  const h = createHash('sha256').update(`${c.id}|${etapa}|${quando}`).digest('hex')
  const chave = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
  return { titulo, corpo, chave }
}
