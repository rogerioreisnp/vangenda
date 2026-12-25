type Trecho = { status: string; status_pagamento: string | null; valor: number | string | null; valor_recebido: number | string | null }

const centavos = (n: unknown) => Math.round((Number(n) || 0) * 100)
export const reais = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const vale = (c: Trecho) => c.status !== 'cancelada' && c.status !== 'recusada'
// Corrida antiga concluída sem status de pagamento conta como recebida (mesma
// regra do formulário de edição).
const recebida = (c: Trecho) => c.status_pagamento === 'recebido' || (!c.status_pagamento && c.status === 'concluida')

/** Quanto deste trecho o cliente já pagou, em reais. */
export function jaPago(c: Trecho): number {
  if (recebida(c)) return centavos(c.valor) / 100
  if (c.status_pagamento === 'parcial') return Math.max(0, Math.min(centavos(c.valor), centavos(c.valor_recebido))) / 100
  return 0
}

/**
 * Na edição de ida e volta, o valor recebido do formulário vale para os dois
 * trechos? Não, se a volta foi cancelada ou já foi quitada separada da ida.
 */
export function pagamentoJunto(ida: Trecho, volta: Trecho): boolean {
  return vale(volta) && (!recebida(volta) || recebida(ida))
}

/** Trechos em que ainda cabe registrar pagamento. */
export function emAberto<T extends Trecho>(trechos: (T | null | undefined)[]): T[] {
  return trechos.filter((c): c is T => !!c && vale(c) && !recebida(c) && centavos(c.valor) > 0)
}

/** Selo da lista: vermelho sem pagamento, amarelo com uma parte paga, verde quando quitou. */
export function seloPagamento(...trechos: Trecho[]): { texto: string; pago: boolean; parcial: boolean } | null {
  const ativos = trechos.filter(vale)
  if (!ativos.some(c => c.status_pagamento)) return null
  const pago = ativos.reduce((s, c) => s + centavos(jaPago(c)), 0)
  const falta = ativos.reduce((s, c) => s + centavos(c.valor), 0) - pago
  if (ativos.every(recebida) || (pago > 0 && falta <= 0)) return { texto: '✓ Pago', pago: true, parcial: false }
  return { texto: pago > 0 ? `💰 Falta ${reais(falta / 100)}` : '💰 Aguardando pagamento', pago: false, parcial: pago > 0 }
}

/** Divide o que foi pago entre ida e volta, na proporção do valor de cada uma. */
export function dividirPago(valores: (number | string | null)[], pago: number): number[] {
  const v = valores.map(centavos), total = v.reduce((a, b) => a + b, 0)
  let resta = centavos(pago)
  return v.map((x, i) => {
    const parte = i === v.length - 1 ? resta : Math.round((centavos(pago) * x) / total)
    resta -= parte
    return parte / 100
  })
}

/**
 * Viagem de ida e volta tem um preço só (Júnior, 2026-12-24): fica inteiro na
 * ida, e a linha da volta existe só para data, motorista, KM e repasse.
 */
export function voltaSemPreco(c: { tipo_servico?: string | null; valor: number | string | null } | null | undefined): boolean {
  return !!c && c.tipo_servico === 'viagem' && !(Number(c.valor) > 0)
}
