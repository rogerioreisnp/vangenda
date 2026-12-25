// Tipos de servico do transfer e helpers.
//
// Historico: no comeco existiam Transfer, City Tour e Diaria. Em 2026-12-08
// Alexandre pediu dois tipos novos pra separar o que ele e o Julimar usavam
// como "Diaria" com subtitulo:
//   - Disposicao  : carro a disposicao POR TEMPO (fracao de dia — 1-2h)
//   - Turismo     : day-use ou viagem curta (1-2 dias), passeio turistico
//
// Comportamentalmente os 4 abaixo seguem a mesma logica: nao tem "volta"
// como par ida/volta, podem ter data_termino, trajetos e KM.

export const TIPOS_DISPOSE = ['diaria', 'city_tour', 'disposicao', 'turismo'] as const
export type TipoDispose = typeof TIPOS_DISPOSE[number]

export function ehServicoDispose(tipo: string | null | undefined): boolean {
  return !!tipo && (TIPOS_DISPOSE as readonly string[]).includes(tipo)
}

// Diária e Disposição são vendidas por TEMPO: não se sabe por onde o cliente vai
// andar. Têm um campo só, "Serviço" (gravado em `origem`), e destino opcional
// (Júnior, 2026-12-25).
export function ehPorTempo(tipo: string | null | undefined): boolean {
  return tipo === 'diaria' || tipo === 'disposicao'
}

/** "Origem → Destino", sem seta sobrando quando o destino está vazio. */
export function trajeto(origem?: string | null, destino?: string | null, separador = ' → '): string {
  return [origem, destino].map(t => (t || '').trim()).filter(Boolean).join(separador) || '—'
}

/**
 * Rota salva que é um serviço por tempo ("Diária de 12 horas em Cuiabá"): o nome
 * fica em `origem` e não há destino. Antes o destino era obrigatório e havia quem
 * repetisse o nome nos dois campos, então texto repetido também conta.
 */
export function rotaEhServico(r: { origem?: string | null; destino?: string | null } | null | undefined): boolean {
  if (!r) return false
  const origem = (r.origem || '').trim().toLowerCase(), destino = (r.destino || '').trim().toLowerCase()
  return !!origem && (!destino || destino === origem)
}

/** Nome da rota nas listas: "Origem → Destino" ou só o nome do serviço. */
export function nomeDaRota(r: { origem?: string | null; destino?: string | null }): string {
  return trajeto(r.origem, rotaEhServico(r) ? '' : r.destino)
}

// Viagem (Júnior, 2026-12-24) é o Transfer com outro nome: origem, destino,
// ida e volta, paradas, KM e hora parada. Usar isto no lugar de === 'transfer'.
export function ehTransferOuViagem(tipo: string | null | undefined): boolean {
  return tipo === 'transfer' || tipo === 'viagem'
}

// Transfer multi-parada faz sentido em transfer e disposicao (roteiro
// definido). Diaria/city_tour/turismo usam `trajetos` livres do motorista.
export function aceitaParadasPlanejadas(tipo: string | null | undefined): boolean {
  return ehTransferOuViagem(tipo) || tipo === 'disposicao'
}

const ROTULOS_TIPO_SERVICO: Record<string, string> = {
  transfer: 'Transfer',
  viagem: 'Viagem',
  diaria: 'Diária',
  city_tour: 'City tour',
  disposicao: 'Disposição',
  turismo: 'Turismo',
  fretamento: 'Fretamento',
  excursao: 'Excursão',
  carro_fechado: 'Carro fechado',
  rota_fixa: 'Rota fixa',
}

// Nome do tipo pra documentos (recibo etc). Tipo desconhecido ou vazio devolve
// '' pra quem chama simplesmente omitir a linha, em vez de chutar "Transfer".
export function rotuloTipoServico(tipo: string | null | undefined): string {
  return (tipo && ROTULOS_TIPO_SERVICO[tipo]) || ''
}
