/** Linha do tempo do serviço na ficha: iniciou, embarcou, finalizou. */
export default function AndamentoAtendimento({ iniciado, embarcado, finalizado }: {
  iniciado: string | null; embarcado: string | null; finalizado: string | null
}) {
  if (!iniciado && !embarcado && !finalizado) return null
  const hora = (iso: string) =>
    new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
  const etapas = [['Iniciou', iniciado], ['Embarcou', embarcado], ['Finalizou', finalizado]] as const
  return (
    <div className="rounded-xl p-3 mt-1 bg-white border border-gray-100">
      <p className="text-xs font-semibold mb-2" style={{ color: '#0F6E56' }}>Andamento do serviço</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        {etapas.map(([nome, quando]) => (
          <div key={nome} className="rounded-lg py-2" style={{ background: quando ? '#E1F5EE' : '#F9FAFB' }}>
            <p className="text-[11px]" style={{ color: quando ? '#085041' : '#6B7280' }}>{quando ? '✓ ' : ''}{nome}</p>
            <p className="text-sm font-bold" style={{ color: quando ? '#085041' : '#9CA3AF' }}>{quando ? `${hora(quando)}h` : '—'}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
