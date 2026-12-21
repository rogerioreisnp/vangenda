// Pixel da Meta no app — o MESMO da página de vendas (rotagenda.com.br).
//
// Usado só em três pontos: abrir o cadastro, concluir o cadastro e clicar em
// Assinar. NÃO colocar nas telas internas (agenda, clientes, corrida...) nem
// nas páginas públicas de agendamento: ali estão os dados dos passageiros,
// que são clientes dos nossos clientes.
//
// NÃO trocar pelo script de pixel da UTMify: ele escuta todos os campos da
// página (nome, telefone, e-mail) e preenche sozinho os que estão vazios com
// o que capturou antes. Dentro do app isso vazaria dado de passageiro e
// misturaria fichas.

const PIXEL_ID = '31434929712821532'

export type DadosDoCadastro = { email?: string; telefone?: string; nome?: string }

type Fbq = {
  (...args: unknown[]): void
  callMethod?: (...args: unknown[]) => void
  queue: unknown[]
  push?: Fbq
  loaded?: boolean
  version?: string
  disablePushState?: boolean
}

declare global {
  interface Window { fbq?: Fbq; _fbq?: Fbq }
}

function carregar(): Fbq | null {
  if (typeof window === 'undefined') return null
  if (/^(localhost|127\.|192\.168\.)/.test(window.location.hostname)) return null
  if (window.fbq) return window.fbq

  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args)
    else fbq.queue.push(args)
  } as Fbq
  fbq.queue = []
  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  // Não registrar sozinho cada troca de tela do app.
  fbq.disablePushState = true
  window.fbq = fbq
  window._fbq = fbq

  const script = document.createElement('script')
  script.async = true
  script.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.appendChild(script)

  // Desliga a captura automática de cliques e textos da página.
  fbq('set', 'autoConfig', false, PIXEL_ID)
  fbq('init', PIXEL_ID)
  return fbq
}

// Medição nunca pode atrapalhar o cadastro nem o pagamento.
function enviar(acao: (fbq: Fbq) => void) {
  try {
    const fbq = carregar()
    if (fbq) acao(fbq)
  } catch {}
}

export function pixelAbriuCadastro() {
  enviar(fbq => fbq('trackSingle', PIXEL_ID, 'PageView'))
}

export function pixelConcluiuCadastro(tipo: string, dados: DadosDoCadastro) {
  enviar(fbq => {
    // Dados da própria pessoa que se cadastrou. O script da Meta
    // criptografa (SHA-256) no navegador antes de enviar.
    const telefone = (dados.telefone ?? '').replace(/\D/g, '')
    const nomes = (dados.nome ?? '').trim().toLowerCase().split(/\s+/)
    fbq('init', PIXEL_ID, {
      em: (dados.email ?? '').trim().toLowerCase(),
      ph: telefone.length <= 11 ? `55${telefone}` : telefone,
      fn: nomes[0] ?? '',
      ln: nomes.length > 1 ? nomes[nomes.length - 1] : '',
      country: 'br',
    })
    fbq('trackSingle', PIXEL_ID, 'CompleteRegistration', { content_name: tipo, status: true })
  })
}

export function pixelClicouAssinar(plano: string, valor: number) {
  enviar(fbq => fbq('trackSingle', PIXEL_ID, 'InitiateCheckout', {
    content_name: plano, value: valor, currency: 'BRL',
  }))
}

// Sai do cadastro com carregamento completo da página, e não com
// router.push: assim o script da Meta não segue junto para dentro do app.
// A pausa curta dá tempo de o evento sair.
export function entrarNoAppSemPixel(destino: string) {
  if (typeof window !== 'undefined' && window.fbq) {
    setTimeout(() => window.location.assign(destino), 700)
  } else {
    window.location.assign(destino)
  }
}
