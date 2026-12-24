'use client'

import { reais } from '@/lib/pagamento-corrida'
import { lerValor } from '@/lib/valor'

// Campo de dinheiro. É texto (e não type="number") para aceitar ponto e vírgula,
// e mostra embaixo como o sistema entendeu, para o erro aparecer antes de salvar.
export default function CampoValor({ value, onChange, placeholder = '0,00' }: {
  value: string; onChange: (v: string) => void; placeholder?: string
}) {
  const n = lerValor(value)
  return (
    <>
      <input type="text" inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base outline-none focus:border-[#1D9E75]" style={{ color: '#222' }}
        onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ''))} />
      {value.trim() !== '' && (
        <span className="block text-xs mt-1 font-semibold" style={{ color: isNaN(n) ? '#B91C1C' : '#0F6E56' }}>
          {isNaN(n) ? 'Confira o valor. Exemplo: 1.200,00' : `= ${reais(n)}`}
        </span>
      )}
    </>
  )
}
