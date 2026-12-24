import Link from 'next/link'

/** Abas do topo: Motoristas | Veículos (só transfer). */
export default function AbasMotoristasVeiculos({ ativa }: { ativa: 'motoristas' | 'veiculos' }) {
  const abas = [['motoristas', 'Motoristas'], ['veiculos', 'Veículos']] as const
  return (
    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl" style={{ background: '#E5E7EB' }}>
      {abas.map(([id, nome]) => (
        <Link key={id} href={`/empresa/${id}`} aria-current={ativa === id ? 'page' : undefined}
          className="py-2.5 rounded-lg text-sm font-semibold text-center"
          style={ativa === id ? { background: '#fff', color: '#0F6E56' } : { color: '#4B5563' }}>
          {nome}
        </Link>
      ))}
    </div>
  )
}
