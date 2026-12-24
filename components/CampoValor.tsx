'use client'

import { reais } from '@/lib/pagamento-corrida'
import { lerValor } from '@/lib/valor'

// Campo de dinheiro. É texto (e não type="number") para aceitar ponto e vírgula,
// e mostra embaixo como o sistema entendeu, para o erro aparecer antes de salvar.
export default function CampoValor({ value, onChange, placeholder = '0,00', curto = false, automatico = false }: {
  value: string; onChange: (v: string) => void; placeholder?: string
  curto?: boolean       // listas de preços: campo estreito, alinhado à direita
  automatico?: boolean  // valor veio da tabela de preços: fundo verde
}) {
  const n = lerValor(value)
  return (
    <>
      <input type="text" inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder}
        className={curto
          ? 'w-24 text-right text-sm font-semibold border border-gray-200 rounded-lg px-2 py-1.5 outline-none bg-white'
          : 'w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base outline-none focus:border-[#1D9E75]'}
        style={{ color: curto ? '#0F6E56' : '#222', ...(automatico ? { background: '#E1F5EE', borderColor: '#9FE1CB' } : {}) }}
        onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ''))} />
      {value.trim() !== '' && (!curto || isNaN(n) || /[.,]/.test(value)) && (
        <span className="block text-xs mt-1 font-semibold" style={{ color: isNaN(n) ? '#B91C1C' : '#0F6E56' }}>
          {isNaN(n) ? (curto ? 'Confira' : 'Confira o valor. Exemplo: 1.200,00') : `= ${reais(n)}`}
        </span>
      )}
    </>
  )
}
