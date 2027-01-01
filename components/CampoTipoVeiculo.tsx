'use client'
import { useState } from 'react'
import { TIPOS_VEICULO } from '@/lib/tipo-veiculo'

const CAMPO = 'w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none focus:border-[#1D9E75]'

/** Tipo de veículo, opcional: lista pronta ou "Outro" com texto livre. */
export default function CampoTipoVeiculo({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const [outro, setOutro] = useState(!!valor && !TIPOS_VEICULO.includes(valor))
  return (
    <div>
      <label className="block">
        <span className="text-xs font-medium text-gray-600">Tipo de veículo</span>
        <select value={outro ? 'outro' : valor} className={CAMPO}
          onChange={e => { const v = e.target.value; setOutro(v === 'outro'); onChange(v === 'outro' ? '' : v) }}>
          <option value="">Escolha (opcional)</option>
          {TIPOS_VEICULO.map(t => <option key={t} value={t}>{t}</option>)}
          <option value="outro">Outro</option>
        </select>
      </label>
      {outro && (
        <input value={valor} onChange={e => onChange(e.target.value)} aria-label="Qual tipo de veículo"
          placeholder="Escreva o tipo" maxLength={40} className={CAMPO} />
      )}
    </div>
  )
}
