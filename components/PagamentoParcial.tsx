'use client'
import { lerValor } from '@/lib/valor'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { dividirPago, emAberto, jaPago, reais, seloPagamento } from '@/lib/pagamento-corrida'

type Trecho = {
  id: string; status: string; status_pagamento: string | null
  valor: number; valor_recebido: number | null; data_prevista_pagamento: string | null; sinal_data?: string | null
}
type Patch = { status_pagamento: string; valor_recebido: number; data_prevista_pagamento: string | null; sinal_valor: number; sinal_data: string }

const hoje = () => new Date().toLocaleDateString('sv')

/** Registrar sinal (ex.: 50% na reserva) e a data combinada para o restante. */
export default function PagamentoParcial({ ida, volta, onPatch }: {
  ida: Trecho; volta: Trecho | null; onPatch: (id: string, patch: Patch) => void
}) {
  const abertos = emAberto([ida, volta])
  const total = abertos.reduce((s, c) => s + Number(c.valor), 0)
  const pago = abertos.reduce((s, c) => s + jaPago(c), 0)
  const [aberto, setAberto] = useState(false)
  const [valor, setValor] = useState('')
  const [ate, setAte] = useState('')
  const [quando, setQuando] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  if (abertos.length === 0) return null

  function abrir() {
    setValor(pago > 0 ? pago.toFixed(2).replace('.', ',') : '')
    setAte(abertos.find(c => c.data_prevista_pagamento)?.data_prevista_pagamento?.slice(0, 10) || '')
    setQuando(abertos.find(c => c.sinal_data)?.sinal_data?.slice(0, 10) || hoje())
    setErro('')
    setAberto(true)
  }

  async function salvar() {
    const n = lerValor(valor)
    if (!(n > 0)) { setErro('Escreva quanto o cliente já pagou. Exemplo: 1.200,00'); return }
    if (n >= total) { setErro(`O total é ${reais(total)}. Se ele pagou tudo, use o botão "Marcar pagamento como recebido".`); return }
    setSalvando(true)
    setErro('')
    const partes = dividirPago(abertos.map(c => c.valor), n)
    for (let i = 0; i < abertos.length; i++) {
      const patch: Patch = { status_pagamento: 'parcial', valor_recebido: partes[i], data_prevista_pagamento: ate || null, sinal_valor: partes[i], sinal_data: quando || hoje() }
      const { data, error } = await supabase.from('corridas_empresa').update(patch).eq('id', abertos[i].id).select('id')
      if (error || !data?.length) {
        setSalvando(false)
        setErro('Não foi possível salvar. Confira o valor e tente de novo.' + (error ? ` (${error.message})` : ''))
        return
      }
      onPatch(abertos[i].id, patch)
    }
    setSalvando(false)
    setAberto(false)
  }

  const selo = seloPagamento(...abertos)
  return (
    <div className="mt-2">
      {pago > 0 && selo && (
        <p className="text-xs font-semibold mb-1.5" style={{ color: selo.pago ? '#166534' : '#92400E' }}>
          Já pago {reais(pago)} · Falta {reais(Math.max(0, total - pago))}
        </p>
      )}
      {!aberto ? (
        <button onClick={abrir} className="w-full py-2.5 rounded-xl text-xs font-semibold border bg-white"
          style={{ color: '#374151', borderColor: '#D1D5DB' }}>
          {pago > 0 ? 'Alterar o valor já pago' : 'Recebi só uma parte'}
        </button>
      ) : (
        <div className="rounded-xl p-3 border flex flex-col gap-3" style={{ background: '#F9FAFB', borderColor: '#E5E7EB' }}>
          <label className="block">
            <span className="text-xs font-medium text-gray-600">
              Quanto o cliente já pagou, somando tudo? {abertos.length > 1 ? 'Ida e volta: ' : 'Total: '}{reais(total)}
            </span>
            <span className="flex gap-2 mt-1">
              <input inputMode="decimal" value={valor} onChange={e => { setValor(e.target.value); setErro('') }} placeholder="Valor já pago"
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none" />
              <button type="button" onClick={() => { setValor((Math.round(total * 50) / 100).toFixed(2).replace('.', ',')); setErro('') }}
                className="px-4 rounded-xl text-sm font-semibold" style={{ background: '#E1F5EE', color: '#0F6E56' }}>50%</button>
            </span>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-gray-600">Quando esse dinheiro entrou?</span>
            <input type="date" value={quando} max={hoje()} onChange={e => setQuando(e.target.value)} aria-label="Data do sinal"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-gray-600">O restante fica para (opcional)</span>
            <input type="date" value={ate} onChange={e => setAte(e.target.value)} aria-label="Data do restante"
              className="w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none" />
          </label>
          {erro && <p className="text-xs" style={{ color: '#B91C1C' }}>⚠️ {erro}</p>}
          <button onClick={salvar} disabled={salvando} className="w-full py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
            style={{ background: '#0F6E56' }}>{salvando ? 'Salvando…' : 'Salvar valor pago'}</button>
          <button onClick={() => setAberto(false)} className="text-xs py-1 text-gray-600">Cancelar</button>
        </div>
      )}
    </div>
  )
}
