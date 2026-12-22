export type Aparelho = 'android' | 'iphone' | 'computador'

/** Só no navegador. */
export function qualAparelho(): Aparelho {
  const ua = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(ua)) return 'iphone'
  if (/android/i.test(ua)) return 'android'
  return 'computador'
}

/** Aberto como aplicativo, pelo ícone da tela inicial. */
export function jaInstalado(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** Navegador embutido do Facebook/Instagram: não deixa instalar. */
export function dentroDeRedeSocial(): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram/i.test(navigator.userAgent)
}
