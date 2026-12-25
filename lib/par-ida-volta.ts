// Decide se dois registros formam par ida-volta. Usado na tela de Corridas e no
// Painel: antes cada um tinha a sua regra e o Painel juntava atendimentos
// diferentes do mesmo cliente.
//
// Caminho principal: par_id. Quando o gestor marca "Ida e volta", as duas
// linhas nascem com o mesmo par_id — o vínculo é um FATO gravado, não um
// palpite.
//
// Caminho legado: registros criados antes do par_id existir (2026-08-05). Aí
// ainda é palpite — mesmo cliente, mesmo tipo de serviço, criados com pouco
// tempo de diferença, telefones compatíveis. De lá para cá todo par nasce com
// par_id, então dois registros novos sem par_id são sempre atendimentos
// separados, mesmo criados em seguida (duas diárias do mesmo cliente).

export type TrechoDePar = {
  cliente_nome: string | null
  cliente_telefone?: string | null
  tipo_servico?: string | null
  par_id?: string | null
  created_at: string
}

// 5 minutos: latência de rede podia espaçar as duas gravações.
const JANELA_PAR_MS = 5 * 60 * 1000
const PAR_ID_DESDE = new Date('2026-08-07T00:00:00Z').getTime()

// Tolera maiúsculas e espaços: "Nextour  Giulia" e "nextour giulia" são iguais.
const normalizar = (s: string | null | undefined) => (s || '').trim().replace(/\s+/g, ' ').toLowerCase()

export function saoParIdaVolta(a: TrechoDePar, b: TrechoDePar): boolean {
  // Quem tem vínculo só casa com o próprio par, nunca por palpite com um avulso.
  if (a.par_id || b.par_id) return a.par_id === b.par_id

  const ca = new Date(a.created_at).getTime(), cb = new Date(b.created_at).getTime()
  if (ca >= PAR_ID_DESDE || cb >= PAR_ID_DESDE || Math.abs(ca - cb) >= JANELA_PAR_MS) return false
  if (normalizar(a.cliente_nome) !== normalizar(b.cliente_nome)) return false
  // Ida e volta são sempre o MESMO serviço: uma Diária nunca é a volta de um Transfer.
  if ((a.tipo_servico || 'transfer') !== (b.tipo_servico || 'transfer')) return false
  const telA = (a.cliente_telefone || '').trim()
  const telB = (b.cliente_telefone || '').trim()
  return !(telA && telB && telA !== telB)
}
