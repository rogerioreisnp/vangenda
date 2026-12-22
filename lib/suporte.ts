// Contato e endereços do suporte do RotaGenda, num lugar só.
export const WHATSAPP_SUPORTE = '5595984143839'
export const WHATSAPP_SUPORTE_VISIVEL = '(95) 98414-3839'
export const URL_SISTEMA = 'https://vangenda.vercel.app'

export function linkSuporte(mensagem: string): string {
  return `https://wa.me/${WHATSAPP_SUPORTE}?text=${encodeURIComponent(mensagem)}`
}
