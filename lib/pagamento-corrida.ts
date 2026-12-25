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

type ComDatas = Trecho & { data_pagamento?: string | null; sinal_valor?: number | string | null; sinal_data?: string | null; created_at?: string | null }

/**
 * Dinheiro que entrou neste trecho, com a data de cada entrada: o sinal conta no
 * mês em que foi pago e só o restante no mês da quitação (Júnior, 2026-12-25).
 */
export function entradas(c: ComDatas): { data: string; valor: number }[] {
  const total = centavos(c.valor)
  if (c.status_pagamento === 'recebido') {
    const sinal = c.sinal_data ? Math.max(0, Math.min(total, centavos(c.sinal_valor))) : 0
    return [
      ...(sinal > 0 ? [{ data: c.sinal_data!, valor: sinal / 100 }] : []),
      ...(c.data_pagamento && total > sinal ? [{ data: c.data_pagamento, valor: (total - sinal) / 100 }] : []),
    ]
  }
  // Sem a data do sinal (gravado por versão antiga do app), vale a do cadastro.
  const data = c.sinal_data || c.data_pagamento || c.created_at?.slice(0, 10)
  const pago = c.status_pagamento === 'parcial' && vale(c) ? jaPago(c) : 0
  return pago > 0 && data ? [{ data, valor: pago }] : []
}

/** Quanto entrou deste trecho entre duas datas (yyyy-MM-dd, as duas inclusas). */
export function entrouNoPeriodo(c: ComDatas, inicio: string, fim: string): number {
  return entradas(c).filter(e => e.data.slice(0, 10) >= inicio && e.data.slice(0, 10) <= fim).reduce((s, e) => s + centavos(e.valor), 0) / 100
}

/** Filtro `.or()` do banco para os trechos com alguma entrada no período. */
export const filtroEntradas = (inicio: string, fim: string) =>
  `and(status_pagamento.eq.recebido,data_pagamento.gte.${inicio},data_pagamento.lte.${fim}),` +
  `and(status_pagamento.in.(parcial,recebido),sinal_data.gte.${inicio},sinal_data.lte.${fim}),` +
  `and(status_pagamento.eq.parcial,sinal_data.is.null)`

export const COLS_ENTRADAS = 'valor, status, valor_recebido, status_pagamento, data_pagamento, sinal_valor, sinal_data, created_at'
