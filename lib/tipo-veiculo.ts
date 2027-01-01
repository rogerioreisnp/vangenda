/** Opções do cadastro de veículo. "Outro" grava o que o gestor escrever. */
export const VAN_CARGO = 'Van cargo (furgão)'
export const TIPOS_VEICULO = ['Carro executivo', 'Carro blindado', 'Van', VAN_CARGO, 'Micro-ônibus', 'Ônibus']

const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)/g, '').trim().toLowerCase()

/** Nome com o tipo, sem repetir: "Van Sprinter" do tipo Van continua "Van Sprinter". */
export function nomeComTipo(veiculo?: string | null, tipo?: string | null): string {
  const nome = (veiculo || '').trim(), t = (tipo || '').trim()
  if (!t || (` ${simples(nome)} `).includes(` ${simples(t)} `)) return nome
  return [nome, t].filter(Boolean).join(' · ')
}

/**
 * O veículo do atendimento é de carga? O atendimento guarda o veículo em texto
 * ("Ducato · Van cargo (furgão) · Branca"), e o tipo vai escrito nele.
 */
export const ehVanCargo = (texto?: string | null): boolean => !!texto && /(^|[^a-z])van cargo([^a-z]|$)/i.test(texto)
