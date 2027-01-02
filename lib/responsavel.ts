export type Responsavel = { nome: string; telefone: string | null }

export const ROTULO_RESPONSAVEL = 'Solicitante (responsável)'

/**
 * Responsável que o MOTORISTA pode ver. Só existe se a empresa ligou a opção em
 * Configurações: o padrão é esconder, porque o solicitante costuma ser o cliente
 * comercial dela (agência, hotel) — Rogério, 2026-08-12 e 2027-01-02.
 */
export function responsavelParaMotorista(
  c: { cliente_nome: string | null; cliente_telefone: string | null; passageiro1_nome: string | null; passageiro1_telefone: string | null },
  ligado: boolean | null | undefined,
): Responsavel | null {
  const nome = c.cliente_nome?.trim()
  if (ligado !== true || !nome) return null
  const telefone = c.cliente_telefone?.trim() || null
  // A mesma pessoa já aparece como passageiro: não repete.
  const numeros = (t: string | null) => (t || '').replace(/\D/g, '')
  const mesmoNome = nome.toLowerCase() === (c.passageiro1_nome || '').trim().toLowerCase()
  if (mesmoNome && (!telefone || numeros(telefone) === numeros(c.passageiro1_telefone))) return null
  return { nome, telefone }
}
