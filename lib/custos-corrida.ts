import { supabase } from '@/lib/supabase'
import { lerNumero } from '@/lib/valor'

// Custos do atendimento (Júnior, 2026-12-25). Dois tipos, de propósito:
//  - gasto de verdade (combustível, pedágio...): linha em despesas_empresa com
//    corrida_id. Conta na ficha E no Financeiro.
//  - nota fiscal e manutenção: porcentagem, só estimativa da ficha. Se virasse
//    despesa, o Financeiro descontaria de novo quando a conta real fosse paga.

export const CATEGORIAS_DESPESA = [
  { valor: 'combustivel',       label: 'Combustível',         emoji: '⛽' },
  { valor: 'manutencao',        label: 'Manutenção',          emoji: '🔧' },
  { valor: 'pneus',             label: 'Pneus',               emoji: '⭕' },
  { valor: 'seguro',            label: 'Seguro',              emoji: '🛡️' },
  { valor: 'ipva_licenciamento',label: 'IPVA/Licenciamento',  emoji: '📄' },
  { valor: 'lavagem',           label: 'Lavagem',             emoji: '🚿' },
  { valor: 'pedagio',           label: 'Pedágio',             emoji: '🛂' },
  { valor: 'estacionamento',    label: 'Estacionamento',      emoji: '🅿️' },
  { valor: 'alimentacao',       label: 'Alimentação',         emoji: '🍽️' },
  { valor: 'hospedagem',        label: 'Hospedagem/Hotel',    emoji: '🏨' },
  { valor: 'financiamento',     label: 'Financiamento/Parcela', emoji: '🚙' },
  { valor: 'multa',             label: 'Multa',               emoji: '⚠️' },
  { valor: 'impostos',          label: 'Impostos/Nota fiscal', emoji: '🏛️' },
  { valor: 'contas',            label: 'Contas',              emoji: '🧾' },
  { valor: 'outros',            label: 'Outros',              emoji: '📦' },
] as const

/** As que fazem sentido em UMA viagem; o resto se lança no Financeiro. */
export const CATEGORIAS_DA_VIAGEM = ['combustivel', 'pedagio', 'estacionamento', 'alimentacao', 'hospedagem', 'lavagem', 'manutencao', 'outros']

const porValor = Object.fromEntries(CATEGORIAS_DESPESA.map(c => [c.valor, c])) as Record<string, { label: string; emoji: string }>

export function rotuloGasto(g: { categoria: string; descricao: string | null }): string {
  const c = porValor[g.categoria] ?? { label: g.categoria, emoji: '💸' }
  const extra = (g.descricao || '').trim()
  return `${c.emoji} ${c.label}${extra && extra !== c.label ? ` (${extra})` : ''}`
}

export type Percentuais = { nota: number | null; manutencao: number | null }
export const SEM_PERCENTUAIS: Percentuais = { nota: null, manutencao: null }

type LinhaPct = { pct_nota_fiscal: number | string | null; pct_manutencao: number | string | null }
const num = (v: number | string | null) => v == null ? null : Number(v)
const ler = (l: LinhaPct | null): Percentuais => l ? { nota: num(l.pct_nota_fiscal), manutencao: num(l.pct_manutencao) } : SEM_PERCENTUAIS

/** null = as colunas ainda não existem no banco: a tela segue sem a estimativa. */
export async function buscarPercentuais(empresaId: string, corridaIds: string[]) {
  const [e, c] = await Promise.all([
    supabase.from('empresas').select('pct_nota_fiscal, pct_manutencao').eq('id', empresaId).maybeSingle(),
    supabase.from('corridas_empresa').select('id, pct_nota_fiscal, pct_manutencao').in('id', corridaIds),
  ])
  if (e.error || c.error) return null
  const linhas = (c.data || []) as (LinhaPct & { id: string })[]
  return {
    padrao: ler(e.data as LinhaPct | null),
    porCorrida: Object.fromEntries(linhas.map(l => [l.id, ler(l)])) as Record<string, Percentuais>,
  }
}
export type PercentuaisDaFicha = NonNullable<Awaited<ReturnType<typeof buscarPercentuais>>>

/** O que vale para o atendimento: o ajuste dele ou, sem ajuste, o padrão. */
export function percentuaisDe(p: PercentuaisDaFicha | null, corridaId: string): Percentuais {
  if (!p) return SEM_PERCENTUAIS
  const c = p.porCorrida[corridaId] ?? SEM_PERCENTUAIS
  return { nota: c.nota ?? p.padrao.nota, manutencao: c.manutencao ?? p.padrao.manutencao }
}

const centavos = (n: number) => Math.round(n * 100) / 100

export function estimativa(valor: number | string | null, p: Percentuais) {
  const v = Number(valor) || 0
  const nota = centavos(v * (p.nota || 0) / 100), manutencao = centavos(v * (p.manutencao || 0) / 100)
  return { nota, manutencao, total: centavos(nota + manutencao) }
}

/** "6,5" → 6.5. Vazio → null. Fora de 0 a 100 ou ilegível → NaN. */
export function lerPercentual(texto: string): number | null {
  if (!texto.replace('%', '').trim()) return null
  const n = lerNumero(texto.replace('%', ''))
  return n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : NaN
}

export const mostrarPct = (n: number | null) => n == null ? '' : String(n).replace('.', ',')
