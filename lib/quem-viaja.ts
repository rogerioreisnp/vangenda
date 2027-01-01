import { ehVanCargo } from '@/lib/tipo-veiculo'

/**
 * Linha do cartão no app do motorista. Sem passageiro, NUNCA mostra o
 * solicitante: é o cliente comercial da empresa (Rogério, 2026-08-12).
 */
export function quemViaja(c: { passageiro1_nome: string | null; carga_descricao?: string | null; veiculo_atribuido?: string | null }): string {
  if (c.passageiro1_nome) return `👤 ${c.passageiro1_nome}`
  if (c.carga_descricao || ehVanCargo(c.veiculo_atribuido)) return `📦 ${c.carga_descricao || 'Carga a confirmar'}`
  return '👤 Passageiro a confirmar'
}
