// Leitura de números digitados à brasileira. parseFloat('1.200') dá 1,2: foi
// assim que uma corrida de R$ 1.200,00 virou R$ 1,20 (Júnior, 2026-12-24).
// Nunca usar parseFloat direto em campo de dinheiro ou de KM.

const MILHAR = /^[1-9]\d{0,2}(?:(?:\.\d{3})+|(?:,\d{3})+)$/
const DECIMAL_VIRGULA = /^(?:\d*|[1-9]\d{0,2}(?:\.\d{3})+),\d*$/
const DECIMAL_PONTO = /^(?:\d*|[1-9]\d{0,2}(?:,\d{3})+)\.\d*$/

/** 1200, 1.200, 1.200,5 e 1200.50 viram número. O que não dá para entender vira NaN. */
export function lerNumero(texto: string | null | undefined): number {
  const t = (texto ?? '').replace(/R\$|\s/g, '')
  if (!/\d/.test(t)) return NaN
  if (/^\d+$/.test(t)) return Number(t)
  if (MILHAR.test(t)) return Number(t.replace(/[.,]/g, ''))
  if (DECIMAL_VIRGULA.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'))
  if (DECIMAL_PONTO.test(t)) return Number(t.replace(/,/g, ''))
  return NaN
}

/** Dinheiro: igual ao lerNumero, mas mais de duas casas ("1.2000") é erro de digitação. */
export function lerValor(texto: string | null | undefined): number {
  const n = lerNumero(texto)
  return Math.abs(n * 100 - Math.round(n * 100)) > 1e-6 || /[.,]\d{4,}$/.test((texto ?? '').trim()) ? NaN : n
}

/** Número do banco para dentro do campo: 1200 → "1200", 22.5 → "22,50". */
export function paraCampo(n: number | string | null | undefined): string {
  if (n == null || n === '') return ''
  const v = Math.round(Number(n) * 100) / 100
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',')
}
