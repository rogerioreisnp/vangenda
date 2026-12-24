// Pega erro de digitação no e-mail do cadastro (Realtur, 2026-12-24: gravou
// "hotmail.om", não conseguia entrar e o link de senha não tinha para onde ir).

const COMUNS = ['gmail.com', 'hotmail.com', 'hotmail.com.br', 'outlook.com', 'outlook.com.br', 'yahoo.com', 'yahoo.com.br', 'icloud.com']
// Existem de verdade e são parecidos com os de cima: não reclamar.
const VALIDOS = new Set([...COMUNS, 'mail.com', 'email.com', 'ymail.com', 'gmx.com', 'googlemail.com', 'hotmail.es', 'hotmail.fr', 'hotmail.it', 'outlook.pt', 'outlook.es', 'yahoo.es', 'yahoo.fr', 'yahoo.it'])
// Finais que ninguém usa em e-mail no Brasil: quase sempre é ".com" errado.
const FINAL_ERRADO = /\.(con|cm|om|cmo|ocm|comm|coom|ccom|vom|xom|cim|cpm|cok|coml|copm)(?=(\.br)?$)/

function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    // Letras trocadas de lugar ("gmial") contam como um erro só.
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}

export const formatoDeEmail = (email: string) => /^[^\s@,;]+@[^\s@,;.]+(\.[^\s@,;.]+)+$/.test(email.trim())

/** O e-mail que a pessoa provavelmente quis escrever, ou null se parece certo. */
export function sugerirEmail(email: string): string | null {
  const [nome, dominio, ...resto] = email.trim().toLowerCase().split('@')
  if (!nome || !dominio || resto.length || VALIDOS.has(dominio)) return null
  const arrumado = dominio.replace(/,/g, '.').replace(FINAL_ERRADO, '.com')
    .replace(/^(gmail|icloud)\.com\.br$/, '$1.com')  // só existem sem o .br
  if (VALIDOS.has(arrumado)) return `${nome}@${arrumado}`
  const semPonto = COMUNS.find(c => c.replace(/\./g, '') === arrumado.replace(/\./g, '') || c.split('.')[0] === arrumado)
  const perto = semPonto ?? COMUNS.map(c => ({ c, d: distancia(arrumado, c) })).sort((a, b) => a.d - b.d).find(x => x.d <= 1)?.c
  const certo = perto ?? arrumado
  return certo === dominio ? null : `${nome}@${certo}`
}
