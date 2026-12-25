'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { lerPercentual, mostrarPct } from '@/lib/custos-corrida'

const CAMPO = 'w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none focus:border-[#1D9E75]'

/** Configurações: porcentagens usadas no lucro da ficha. Carrega e salva
 *  sozinho, para nunca atrapalhar o resto da página. */
export default function PercentuaisLucro({ empresaId }: { empresaId: string }) {
  const [pronto, setPronto] = useState(false)
  const [nota, setNota] = useState('')
  const [manutencao, setManutencao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    supabase.from('empresas').select('pct_nota_fiscal, pct_manutencao').eq('id', empresaId).maybeSingle().then(({ data, error }) => {
      if (error || !data) return
      setNota(mostrarPct(data.pct_nota_fiscal == null ? null : Number(data.pct_nota_fiscal)))
      setManutencao(mostrarPct(data.pct_manutencao == null ? null : Number(data.pct_manutencao)))
      setPronto(true)
      // Veio pelo link da ficha: a seção só existe depois de carregar.
      if (window.location.hash === '#custos') setTimeout(() => document.getElementById('custos')?.scrollIntoView({ block: 'center' }), 100)
    })
  }, [empresaId])

  async function salvar() {
    const n = lerPercentual(nota), m = lerPercentual(manutencao)
    if (Number.isNaN(n) || Number.isNaN(m)) { setAviso({ ok: false, texto: 'Use um número de 0 a 100. Exemplo: 6 ou 6,5' }); return }
    setSalvando(true); setAviso(null)
    const { data, error } = await supabase.from('empresas').update({ pct_nota_fiscal: n, pct_manutencao: m }).eq('id', empresaId).select('id')
    setSalvando(false)
    setAviso(error || !data?.length
      ? { ok: false, texto: 'Não foi possível salvar. Tente de novo.' + (error ? ` (${error.message})` : '') }
      : { ok: true, texto: 'Porcentagens salvas.' })
  }

  if (!pronto) return null
  return (
    <div id="custos" className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
      <p className="text-sm font-semibold text-gray-700">💰 Custos no lucro do atendimento</p>
      <p className="text-xs leading-relaxed text-gray-600">
        Preencha uma vez e a ficha de cada atendimento já mostra o lucro com esses descontos. É opcional.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs font-medium text-gray-600">Nota fiscal (%)
          <input inputMode="decimal" value={nota} onChange={e => { setNota(e.target.value); setAviso(null) }} placeholder="Ex: 6" className={CAMPO} />
        </label>
        <label className="block text-xs font-medium text-gray-600">Manutenção (%)
          <input inputMode="decimal" value={manutencao} onChange={e => { setManutencao(e.target.value); setAviso(null) }} placeholder="Ex: 5" className={CAMPO} />
        </label>
      </div>
      <p className="text-xs leading-relaxed text-gray-600">
        São estimativas e não entram no Financeiro. Quando pagar a oficina ou o imposto, lance o valor real em Financeiro, na aba Despesas.
      </p>
      {aviso && <p className="text-xs font-semibold" style={{ color: aviso.ok ? '#0F6E56' : '#B91C1C' }}>{aviso.ok ? '✓' : '⚠️'} {aviso.texto}</p>}
      <button type="button" onClick={salvar} disabled={salvando} className="w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
        style={{ background: '#0F6E56' }}>{salvando ? 'Salvando…' : 'Salvar porcentagens'}</button>
    </div>
  )
}
