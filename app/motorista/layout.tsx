import type { Metadata } from 'next'
import MotoristaShell from './MotoristaShell'

// Nome e ícone próprios quando o motorista instala o app no celular.
export const metadata: Metadata = {
  title: 'RotaGenda Motorista',
  description: 'Área do motorista: agenda e corridas do dia.',
  manifest: '/manifest-motorista.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'RG Motorista' },
  icons: {
    icon: [
      { url: '/favicon-16.svg', sizes: '16x16', type: 'image/svg+xml' },
      { url: '/favicon-32.svg', sizes: '32x32', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon-motorista.png',
  },
}

export default function MotoristaLayout({ children }: { children: React.ReactNode }) {
  return <MotoristaShell>{children}</MotoristaShell>
}
