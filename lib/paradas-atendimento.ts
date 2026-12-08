// Paradas intermediarias de um atendimento (origem → paradas → destino).
//
// Alexandre 2026-12-08: no transfer de laboratorio, o motorista passa em
// 2-3 lugares diferentes antes do destino final. Guardadas em
// corridas_empresa.paradas_atendimento (JSONB), com endereco e horario
// previsto. Diferente de `trajetos` (texto livre feito pelo motorista na
// hora, pra diaria/city tour).

export type ParadaAtendimento = {
  descricao?: string | null   // "Casa Sr. João", "Laboratório CHN"...
  rua?: string | null
  numero?: string | null
  bairro?: string | null
  municipio?: string | null
  cep?: string | null
  referencia?: string | null
  complemento?: string | null
  horario?: string | null     // HH:MM previsto (planejamento do gestor)
  // Cronometro de espera (Antonio 2026-12-08 via Julimar): motorista chega
  // na parada e aperta "iniciar"; ao sair, aperta "encerrar". O sistema
  // soma o tempo de todas as paradas e aplica em minutos_parada da corrida
  // (entra no excedente de hora parada).
  inicio_espera?: string | null  // ISO timestamp
  fim_espera?: string | null     // ISO timestamp
}

// Normaliza o que vem do banco (JSONB aceita qualquer coisa).
export function normalizarParadas(valor: unknown): ParadaAtendimento[] {
  if (!Array.isArray(valor)) return []
  const lista: ParadaAtendimento[] = []
  for (const item of valor) {
    if (!item || typeof item !== 'object') continue
    const p = item as Record<string, unknown>
    lista.push({
      descricao: str(p.descricao),
      rua: str(p.rua),
      numero: str(p.numero),
      bairro: str(p.bairro),
      municipio: str(p.municipio),
      cep: str(p.cep),
      referencia: str(p.referencia),
      complemento: str(p.complemento),
      horario: str(p.horario),
      inicio_espera: str(p.inicio_espera),
      fim_espera: str(p.fim_espera),
    })
  }
  return lista
}

// Minutos de espera de uma parada ja encerrada. Parada em andamento devolve
// o tempo corrido ate agora (uso em UI, nao em agregados do banco).
export function minutosDeEspera(p: ParadaAtendimento): number {
  if (!p.inicio_espera) return 0
  const ini = Date.parse(p.inicio_espera)
  if (!isFinite(ini)) return 0
  const fim = p.fim_espera ? Date.parse(p.fim_espera) : Date.now()
  if (!isFinite(fim) || fim < ini) return 0
  return Math.floor((fim - ini) / 60000)
}

// Soma dos minutos de espera das paradas ENCERRADAS. E o valor que entra no
// minutos_parada da corrida (parada ainda aberta nao conta, pra nao mentir
// no excedente antes do motorista encerrar).
export function somaMinutosParadasEncerradas(lista: ParadaAtendimento[]): number {
  let total = 0
  for (const p of lista) {
    if (p.inicio_espera && p.fim_espera) total += minutosDeEspera(p)
  }
  return total
}

// Lista "limpa" pra gravar: sem campos vazios, so paradas que tem ao menos
// um dado identificavel.
export function limparParadas(lista: ParadaAtendimento[]): ParadaAtendimento[] {
  const saida: ParadaAtendimento[] = []
  for (const p of lista) {
    const nova: ParadaAtendimento = {}
    let temAlgo = false
    for (const [k, v] of Object.entries(p)) {
      const t = str(v)
      if (t) { (nova as any)[k] = t; temAlgo = true }
    }
    if (temAlgo) saida.push(nova)
  }
  return saida
}

// "Rua X, 100 - Bairro Y - Cidade" sem traços duplos ou virgulas vazias.
export function enderecoDaParada(p: ParadaAtendimento): string {
  const partes: string[] = []
  const linhaRua = [p.rua, p.numero].filter(Boolean).join(', ')
  if (linhaRua) partes.push(linhaRua)
  if (p.bairro) partes.push(p.bairro)
  if (p.municipio) partes.push(p.municipio)
  if (p.complemento) partes.push(p.complemento)
  return partes.filter(Boolean).join(' · ')
}

// Titulo da parada pra exibir — descricao se tiver, senao o endereco em
// uma linha, senao "Parada N".
export function tituloParada(p: ParadaAtendimento, indice: number): string {
  if (p.descricao) return p.descricao
  const endereco = enderecoDaParada(p)
  return endereco || `Parada ${indice + 1}`
}

function str(v: unknown): string {
  if (typeof v === 'string') return v.trim()
  return ''
}
