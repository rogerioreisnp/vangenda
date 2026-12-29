'use client'
import { useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { lerValor } from '@/lib/valor'
import { diaLocal } from '@/lib/data-hora'
import { reais } from '@/lib/pagamento-corrida'
import CampoValor from '@/components/CampoValor'
import { apagarComprovantes } from '@/lib/comprovantes'
import {
  CATEGORIAS_DA_VIAGEM, CATEGORIAS_DESPESA, lerPercentual, mostrarPct, percentuaisDe, rotuloGasto,
  type PercentuaisDaFicha,
} from '@/lib/custos-corrida'

export type Gasto = { id: string; data: string; categoria: string; descricao: string | null; valor: number; corrida_id: string | null }
type Trecho = { id: string; rotulo: string; veiculo: string | null }

const CAMPO = 'w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none focus:border-[#1D9E75]'
const OPCOES = CATEGORIAS_DESPESA.filter(c => CATEGORIAS_DA_VIAGEM.includes(c.valor))

/** Custos dentro da ficha: gastos da viagem (vão para o Financeiro) e as
 *  porcentagens de nota fiscal e manutenção (só estimativa da ficha). */
export default function CustosCorrida({ empresaId, trechos, gastos, percentuais, onGastos, onPercentuais }: {
  empresaId: string
  trechos: Trecho[]   // mais de um só quando ida e volta têm preço separado
  gastos: Gasto[]
  percentuais: PercentuaisDaFicha | null
  onGastos: (muda: (g: Gasto[]) => Gasto[]) => void
  onPercentuais: (p: PercentuaisDaFicha) => void
}) {
  const [aberto, setAberto] = useState<null | 'custo' | 'pct'>(null)
  const [categoria, setCategoria] = useState('combustivel')
  const [valor, setValor] = useState('')
  const [data, setData] = useState('')
  const [descricao, setDescricao] = useState('')
  const [trecho, setTrecho] = useState('')
  const [nota, setNota] = useState('')
  const [manutencao, setManutencao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const atual = percentuaisDe(percentuais, trechos[0].id)
  const temPct = !!(atual.nota || atual.manutencao)
  const ajustada = !!percentuais && trechos.some(t => {
    const c = percentuais.porCorrida[t.id]
    return c && (c.nota != null || c.manutencao != null)
  })

  function abrirCusto() {
    setCategoria('combustivel'); setValor(''); setDescricao(''); setData(diaLocal()); setTrecho(trechos[0].id)
    setErro(''); setAberto('custo')
  }
  function abrirPct() {
    setNota(mostrarPct(atual.nota)); setManutencao(mostrarPct(atual.manutencao))
    setErro(''); setAberto('pct')
  }

  async function salvarCusto() {
    const n = lerValor(valor)
    if (!(n > 0)) { setErro('Escreva o valor. Exemplo: 350,00'); return }
    if (!data) { setErro('Escolha a data do gasto.'); return }
    setSalvando(true); setErro('')
    const t = trechos.find(x => x.id === trecho) ?? trechos[0]
    const { data: novo, error } = await supabase.from('despesas_empresa').insert({
      empresa_id: empresaId, tipo: 'despesa', categoria, valor: n, data, corrida_id: t.id,
      descricao: descricao.trim() || OPCOES.find(c => c.valor === categoria)!.label,
      veiculo: t.veiculo || null, reembolsavel: false, pago_por: 'empresa',
    }).select('id, data, categoria, descricao, valor, corrida_id').single()
    setSalvando(false)
    if (error || !novo) { setErro('Não foi possível salvar. Tente de novo.' + (error ? ` (${error.message})` : '')); return }
    onGastos(g => [...g, novo as Gasto])
    setAberto(null)
  }

  async function apagar(g: Gasto) {
    if (!confirm(`Apagar ${rotuloGasto(g)} de ${reais(Number(g.valor))}? Ele também sai das Despesas do Financeiro.`)) return
    const { data: ok, error } = await supabase.from('despesas_empresa').delete().eq('id', g.id).select('id, comprovantes')
    if (error || !ok?.length) { alert('Não foi possível apagar. Tente de novo.' + (error ? ` (${error.message})` : '')); return }
    apagarComprovantes(ok[0].comprovantes)
    onGastos(l => l.filter(x => x.id !== g.id))
  }

  async function salvarPct(voltarAoPadrao = false) {
    if (!percentuais) return
    // Campo vazio é "não descontar nesta viagem", por isso grava 0.
    const n = voltarAoPadrao ? null : lerPercentual(nota) ?? 0
    const m = voltarAoPadrao ? null : lerPercentual(manutencao) ?? 0
    if (Number.isNaN(n) || Number.isNaN(m)) { setErro('Use um número de 0 a 100. Exemplo: 6 ou 6,5'); return }
    setSalvando(true); setErro('')
    const ids = trechos.map(t => t.id)
    const { data: ok, error } = await supabase.from('corridas_empresa')
      .update({ pct_nota_fiscal: n, pct_manutencao: m }).in('id', ids).select('id')
    setSalvando(false)
    if (error || !ok?.length) { setErro('Não foi possível salvar. Tente de novo.' + (error ? ` (${error.message})` : '')); return }
    onPercentuais({
      ...percentuais,
      porCorrida: { ...percentuais.porCorrida, ...Object.fromEntries(ids.map(id => [id, { nota: n, manutencao: m }])) },
    })
    setAberto(null)
  }

  const botoes = (salvar: () => void) => (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setAberto(null)} className="py-3 rounded-xl text-sm font-semibold border bg-white text-gray-700 border-gray-200">Cancelar</button>
      <button type="button" onClick={salvar} disabled={salvando} className="py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
        style={{ background: '#0F6E56' }}>{salvando ? 'Salvando…' : 'Salvar'}</button>
    </div>
  )

  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
      <div>
        <p className="text-sm font-semibold text-gray-800">Custos do atendimento</p>
        <p className="text-xs text-gray-600 mt-0.5">O motorista e o cliente não veem. Lance antes ou depois da viagem.</p>
      </div>

      {gastos.map(g => (
        <div key={g.id} className="flex items-center gap-2 text-sm">
          <span className="flex-1 min-w-0 truncate text-gray-700">{rotuloGasto(g)}</span>
          <span className="font-semibold text-gray-800">{reais(Number(g.valor))}</span>
          <button type="button" onClick={() => apagar(g)} aria-label={`Apagar ${rotuloGasto(g)}`}
            className="w-9 h-9 -my-1 rounded-lg text-sm" style={{ color: '#A32D2D' }}>✕</button>
        </div>
      ))}

      {aberto === 'custo' ? (
        <div className="rounded-xl p-3 border flex flex-col gap-3" style={{ background: '#F9FAFB', borderColor: '#E5E7EB' }}>
          <label className="block text-xs font-medium text-gray-600">Tipo de custo
            <select value={categoria} onChange={e => setCategoria(e.target.value)} className={CAMPO}>
              {OPCOES.map(c => <option key={c.valor} value={c.valor}>{c.emoji} {c.label}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-gray-600">Valor (R$)
            <span className="block mt-1"><CampoValor value={valor} onChange={v => { setValor(v); setErro('') }} /></span>
          </label>
          <label className="block text-xs font-medium text-gray-600">Data do gasto
            <input type="date" value={data} onChange={e => setData(e.target.value)} className={CAMPO} />
          </label>
          {trechos.length > 1 && (
            <label className="block text-xs font-medium text-gray-600">De qual trecho?
              <select value={trecho} onChange={e => setTrecho(e.target.value)} className={CAMPO}>
                {trechos.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
              </select>
            </label>
          )}
          <label className="block text-xs font-medium text-gray-600">Observação (opcional)
            <input value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Ex: Posto da saída" className={CAMPO} />
          </label>
          <p className="text-xs text-gray-600">Vai sozinho para as Despesas do Financeiro. Não precisa lançar lá de novo.</p>
          {erro && <p className="text-xs" style={{ color: '#B91C1C' }}>⚠️ {erro}</p>}
          {botoes(salvarCusto)}
        </div>
      ) : (
        <button type="button" onClick={abrirCusto} className="w-full py-3 rounded-xl text-sm font-semibold border"
          style={{ background: '#E1F5EE', color: '#0F6E56', borderColor: '#9FE1CB' }}>+ Adicionar custo</button>
      )}

      {percentuais && (aberto === 'pct' ? (
        <div className="rounded-xl p-3 border flex flex-col gap-3" style={{ background: '#F9FAFB', borderColor: '#E5E7EB' }}>
          <p className="text-sm font-semibold text-gray-800">Só neste atendimento</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-medium text-gray-600">Nota fiscal (%)
              <input inputMode="decimal" value={nota} onChange={e => { setNota(e.target.value); setErro('') }} placeholder="0" className={CAMPO} />
            </label>
            <label className="block text-xs font-medium text-gray-600">Manutenção (%)
              <input inputMode="decimal" value={manutencao} onChange={e => { setManutencao(e.target.value); setErro('') }} placeholder="0" className={CAMPO} />
            </label>
          </div>
          <p className="text-xs text-gray-600">Sem nota? Deixe em branco. Para valer em todos, use as <Link href="/empresa/configuracoes#custos" className="underline font-semibold" style={{ color: '#0F6E56' }}>Configurações</Link>.</p>
          {erro && <p className="text-xs" style={{ color: '#B91C1C' }}>⚠️ {erro}</p>}
          {botoes(() => salvarPct())}
          {ajustada && (
            <button type="button" onClick={() => salvarPct(true)} disabled={salvando} className="text-xs font-semibold underline py-1" style={{ color: '#0F6E56' }}>
              Voltar para as porcentagens das Configurações
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3 pt-3 border-t border-gray-100">
          <p className="text-xs text-gray-600">
            {temPct ? (
              <>
                <span className="font-semibold text-gray-800">
                  {[atual.nota ? `Nota fiscal ${mostrarPct(atual.nota)}%` : '', atual.manutencao ? `Manutenção ${mostrarPct(atual.manutencao)}%` : ''].filter(Boolean).join(' · ')}
                </span><br />
                Estimativa: desconta do lucro aqui, não no Financeiro.
              </>
            ) : 'Quer descontar também a nota fiscal e a manutenção? Use uma porcentagem.'}
          </p>
          <button type="button" onClick={abrirPct} className="text-xs font-semibold underline flex-shrink-0 py-1" style={{ color: '#0F6E56' }}>
            {temPct || ajustada ? 'Alterar' : 'Definir'}
          </button>
        </div>
      ))}
    </div>
  )
}
