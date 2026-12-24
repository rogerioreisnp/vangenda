// 2º motorista do atendimento (Júnior, 2026-12-24): viagem longa vai com dois.
// O principal continua nos campos de sempre e é quem inicia, informa KM e
// finaliza. O 2º tem repasse e baixa próprios.

export type CamposSegundo = {
  motorista2_id: string | null
  valor_repasse_motorista2: number | null
  repasse2_status: 'a_pagar' | 'pago' | null
  repasse2_data_pago: string | null
  repasse2_forma_pagamento: string | null
}

/** O repasse do 2º nos nomes de campo do principal. */
export const repasseDoSegundo = (c: CamposSegundo) => ({
  valor_repasse_motorista: c.valor_repasse_motorista2,
  repasse_status: c.repasse2_status,
  repasse_data_pago: c.repasse2_data_pago,
  repasse_forma_pagamento: c.repasse2_forma_pagamento,
  pagador_repasse: 'empresa' as const,
})

/**
 * O atendimento visto pelo 2º motorista, para usar as mesmas telas (mensagem,
 * recibo e baixa) do principal. `segundo` avisa quem grava para usar os campos
 * repasse2_*. Excedentes ficam de fora: são do principal.
 */
export const visaoDoSegundo = <T extends CamposSegundo & { motorista_id: string | null }>(c: T): T & { segundo: true } => ({
  ...c,
  ...repasseDoSegundo(c),
  motorista_id: c.motorista2_id,
  motorista2_id: c.motorista_id,
  motoristas_empresa: null,
  excedentes: null,
  segundo: true as const,
})

/** Quanto sai para os dois motoristas neste atendimento. */
export const repasseTotal = (c: { valor_repasse_motorista?: number | null; valor_repasse_motorista2?: number | null }) =>
  (Number(c.valor_repasse_motorista) || 0) + (Number(c.valor_repasse_motorista2) || 0)
