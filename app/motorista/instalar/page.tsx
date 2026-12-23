import type { Metadata } from 'next'
import PassoAPassoInstalar from '@/components/PassoAPassoInstalar'

export const metadata: Metadata = { title: 'Como instalar o RotaGenda Motorista' }

export default function InstalarMotoristaPage() {
  return <PassoAPassoInstalar motorista />
}
