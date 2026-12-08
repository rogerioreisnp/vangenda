// Idiomas que o motorista fala alem do portugues (implicito).
//
// Lista fixa dos mais comuns pra transfer corporativo / aeroporto. Se um
// dia aparecer outro, o campo e array livre — da pra adicionar sem mexer
// no banco, so acrescentar aqui.

export type Idioma = {
  codigo: string      // ISO 639-1 — usado no banco
  nome: string        // rotulo visivel
  bandeira: string    // emoji
}

export const IDIOMAS: Idioma[] = [
  { codigo: 'en', nome: 'Inglês',    bandeira: '🇺🇸' },
  { codigo: 'es', nome: 'Espanhol',  bandeira: '🇪🇸' },
  { codigo: 'fr', nome: 'Francês',   bandeira: '🇫🇷' },
  { codigo: 'it', nome: 'Italiano',  bandeira: '🇮🇹' },
  { codigo: 'de', nome: 'Alemão',    bandeira: '🇩🇪' },
  { codigo: 'zh', nome: 'Mandarim',  bandeira: '🇨🇳' },
  { codigo: 'ja', nome: 'Japonês',   bandeira: '🇯🇵' },
  { codigo: 'ar', nome: 'Árabe',     bandeira: '🇸🇦' },
]

const POR_CODIGO: Record<string, Idioma> = Object.fromEntries(IDIOMAS.map(i => [i.codigo, i]))

// Resolve codigo pra idioma; devolve { nome: codigo } pra codigo
// desconhecido (ex: um idioma que algum motorista digitou fora da lista).
export function idiomaDe(codigo: string): Idioma {
  return POR_CODIGO[codigo] ?? { codigo, nome: codigo, bandeira: '🌐' }
}

// Normaliza a lista do banco (pode vir null, lista vazia, ou com lixo).
export function normalizarIdiomas(valor: unknown): string[] {
  if (!Array.isArray(valor)) return []
  const unicos = new Set<string>()
  for (const v of valor) {
    if (typeof v === 'string' && v.trim()) unicos.add(v.trim())
  }
  return Array.from(unicos)
}

// "🇺🇸 Inglês · 🇪🇸 Espanhol" pra exibir em cards.
export function listarIdiomas(codigos: string[]): string {
  return codigos.map(c => {
    const i = idiomaDe(c)
    return `${i.bandeira} ${i.nome}`
  }).join(' · ')
}
