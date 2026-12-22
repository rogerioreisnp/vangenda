import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Como instalar o RotaGenda no celular',
  description: 'Passo a passo para colocar o RotaGenda na tela inicial do Android ou do iPhone.',
}

export default function InstalarLayout({ children }: { children: React.ReactNode }) {
  return children
}
