'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const navItems = [
  { href: '/empresa', label: 'Painel', emoji: '⌂' },
  { href: '/empresa/agendamentos', label: 'Agendamentos', emoji: '📋' },
  { href: '/empresa/motoristas', label: 'Motoristas', emoji: '🚗' },
  { href: '/empresa/financeiro', label: 'Financeiro', emoji: '💰' },
  { href: '/empresa/rotas', label: 'Rotas', emoji: '🛣️' },
  { href: '/empresa/configuracoes', label: 'Config.', emoji: '⚙' },
]

// Menu de baixo do dono da empresa. Usado no /empresa e tambem nas telas do
// /dashboard que o dono de rota fixa abre (Agenda, Fiado e Encomendas).
//
// "Rotas" mantido pra AMBOS os tipos — transfer usa como templates de
// trecho com preco pre-configurado (Julimar cadastra "GRU -> Marriot
// R$220" e reutiliza em varios atendimentos). Clientes fica como
// atalho no home /empresa (nao no menu bottom por questao de espaco).
export default function MenuEmpresa({ tipoOperacao }: { tipoOperacao: string }) {
  const pathname = usePathname()
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 safe-area-bottom z-50">
      <div className="grid grid-cols-6 max-w-lg mx-auto">
        {navItems.map((item) => {
          const agendamentos = item.href === '/empresa/agendamentos'
          const corridas = agendamentos && tipoOperacao !== 'rota_fixa'
          const href = corridas ? '/empresa/agendamentos/fretamentos' : item.href
          const ativo = agendamentos
            ? pathname.startsWith('/empresa/agendamentos') || pathname === '/dashboard/agenda'
            : pathname === item.href
              || (item.href === '/empresa/motoristas' && pathname === '/empresa/veiculos')
              || (item.href === '/empresa/financeiro' && pathname === '/dashboard/financeiro')
          return (
            <Link key={item.href} href={href}
              className="flex flex-col items-center py-2 pb-3 gap-0.5 transition-colors"
              style={{ color: ativo ? '#0F6E56' : '#aaa' }}>
              <span className="text-lg leading-none">{item.emoji}</span>
              <span className="text-[9px] font-medium">{corridas ? 'Corridas' : item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
