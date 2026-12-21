// Descobre o código de afiliado da Kiwify a partir dos parâmetros do link.
//
// O afiliado chega pelo utm_content (o link curto da Kiwify descarta um
// `?afid=` cru, testado em 2026-08-16). Só que o anúncio da Meta/Google usa
// esse MESMO campo pro nome do anúncio, e a UTMify, na página de vendas,
// ainda cola o id do clique no fim. O que chega de verdade (testado em
// 2026-12-21):
//   afiliado               utm_content=aB3dE5fG
//   afiliado via Facebook  utm_content=aB3dE5fG::IwAR...::
//   anúncio                utm_source=FB&utm_campaign=X|1&utm_content=AD01|3::IwAR...::
//   Google                 utm_content=::Cj0...::&gclid=Cj0...
// Sem este filtro, o nome do anúncio era gravado como se fosse afiliado.

const FORMATO_CODIGO = /^[A-Za-z0-9]{4,24}$/

const FONTES_DE_ANUNCIO = [
  'fb', 'facebook', 'ig', 'instagram', 'an', 'msg', 'meta',
  'google', 'youtube', 'tiktok', 'taboola', 'outbrain', 'kwai', 'organic',
]

type Parametros = { get(nome: string): string | null }

export function lerCodigoAfiliado(params: Parametros): string | null {
  const valor = (nome: string) => (params.get(nome) ?? '').split('::')[0].trim()

  // Link direto com ?afid= é explícito: vale sempre.
  const afid = valor('afid')
  if (FORMATO_CODIGO.test(afid)) return afid

  const veioDeAnuncio =
    !!valor('utm_campaign') || !!valor('utm_medium') || !!valor('utm_term') ||
    !!valor('gclid') || !!valor('ttclid') ||
    FONTES_DE_ANUNCIO.includes(valor('utm_source').toLowerCase())
  if (veioDeAnuncio) return null

  const conteudo = valor('utm_content')
  return FORMATO_CODIGO.test(conteudo) ? conteudo : null
}
