'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import MarcaRotagenda from '@/components/MarcaRotagenda'
import AbasMotoristasVeiculos from '@/components/AbasMotoristasVeiculos'
import { textoLugares } from '@/lib/lugares'

type Veiculo = { id: string; veiculo: string; placa: string | null; cor: string | null; capacidade: number | null }
const VAZIO = { veiculo: '', placa: '', cor: '', capacidade: '' }

export default function VeiculosPage() {
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const [veiculos, setVeiculos] = useState<Veiculo[]>([])
  const [loading, setLoading] = useState(true)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [form, setForm] = useState(VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState('')

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      const { data: gestor } = await supabase.from('gestores').select('empresa_id').eq('user_id', session.user.id).single()
      if (!gestor) return
      setEmpresaId(gestor.empresa_id)
      await carregar(gestor.empresa_id)
      setLoading(false)
    })()
  }, [])

  async function carregar(eid: string) {
    const { data, error } = await supabase.from('veiculos_empresa')
      .select('id, veiculo, placa, cor, capacidade').eq('empresa_id', eid).order('veiculo')
    if (error) { setErro('Não foi possível carregar os veículos: ' + error.message); return }
    setVeiculos(data || [])
  }

  function limpar() { setEditandoId(null); setForm(VAZIO); setErro('') }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (salvando || !empresaId) return
    setSalvo('')
    if (!form.veiculo.trim()) { setErro('Escreva o nome do veículo, por exemplo: Van Sprinter.'); return }
    const placa = form.placa.trim().toUpperCase()
    const soPlaca = (p: string | null) => (p || '').replace(/[^A-Z0-9]/gi, '').toUpperCase()
    if (placa && veiculos.some(v => v.id !== editandoId && soPlaca(v.placa) === soPlaca(placa))) {
      setErro(`A placa ${placa} já está cadastrada.`); return
    }
    const lugares = form.capacidade.trim() ? Number(form.capacidade) : null
    if (lugares !== null && !(Number.isInteger(lugares) && lugares >= 1 && lugares <= 100)) {
      setErro('Em lugares, coloque um número de 1 a 100.'); return
    }
    setSalvando(true)
    setErro('')
    const dados = { veiculo: form.veiculo.trim(), placa: placa || null, cor: form.cor.trim() || null, capacidade: lugares }
    const { data, error } = editandoId
      ? await supabase.from('veiculos_empresa').update(dados).eq('id', editandoId).select('id')
      : await supabase.from('veiculos_empresa').insert({ ...dados, empresa_id: empresaId }).select('id')
    setSalvando(false)
    if (error || !data?.length) { setErro('Não foi possível salvar. ' + (error?.message || 'Tente novamente.')); return }
    limpar()
    setSalvo(`✓ ${dados.veiculo} salvo.`)
    carregar(empresaId)
  }

  async function excluir(v: Veiculo) {
    if (!empresaId || !confirm(`Excluir "${[v.veiculo, v.placa].filter(Boolean).join(' · ')}"?\n\nAs fichas antigas continuam com o nome dele.`)) return
    const { error } = await supabase.from('veiculos_empresa').delete().eq('id', v.id)
    if (error) { setErro('Erro ao excluir: ' + error.message); return }
    if (editandoId === v.id) limpar()
    setSalvo('')
    carregar(empresaId)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse"><MarcaRotagenda tamanho={64} /></div>
      </div>
    )
  }

  const campo = (rotulo: string, chave: keyof typeof VAZIO, exemplo: string) => (
    <label className="block">
      <span className="text-xs font-medium text-gray-600">{rotulo}</span>
      <input value={form[chave]} onChange={e => setForm(f => ({ ...f, [chave]: e.target.value }))}
        placeholder={exemplo} inputMode={chave === 'capacidade' ? 'numeric' : undefined}
        className="w-full mt-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base text-gray-800 outline-none focus:border-[#1D9E75]" />
    </label>
  )

  return (
    <div>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3">
        <Link href="/empresa" style={{ color: '#9FE1CB' }} className="text-2xl leading-none flex-shrink-0">‹</Link>
        <div>
          <p style={{ color: '#E1F5EE' }} className="text-base font-semibold">Veículos</p>
          <p style={{ color: '#5DCAA5' }} className="text-xs mt-0.5">
            {veiculos.length} cadastrado{veiculos.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="px-4 py-4 flex flex-col gap-3">
        <AbasMotoristasVeiculos ativa="veiculos" />

        <p className="text-sm text-gray-600">
          Cadastre aqui os carros da empresa. No atendimento, você escolhe o motorista e qualquer um destes veículos.
        </p>

        <form onSubmit={salvar} className="bg-white rounded-2xl p-4 border border-gray-100 flex flex-col gap-3">
          <p className="text-sm font-semibold text-gray-800">{editandoId ? 'Editar veículo' : 'Novo veículo'}</p>
          {campo('Veículo *', 'veiculo', 'Ex: Van Sprinter')}
          <div className="grid grid-cols-2 gap-2">
            {campo('Placa', 'placa', 'ABC1D23')}
            {campo('Cor', 'cor', 'Branca')}
          </div>
          {campo('Quantos lugares (passageiros)', 'capacidade', 'Ex: 15')}
          {erro && <p className="text-sm" style={{ color: '#B91C1C' }}>⚠️ {erro}</p>}
          {salvo && <p className="text-sm font-semibold" style={{ color: '#0F6E56' }}>{salvo}</p>}
          <button type="submit" disabled={salvando}
            className="w-full py-3 rounded-xl text-sm font-semibold text-white disabled:opacity-40"
            style={{ background: '#0F6E56' }}>
            {salvando ? 'Salvando…' : editandoId ? 'Salvar alterações' : '+ Adicionar veículo'}
          </button>
          {editandoId && (
            <button type="button" onClick={limpar} className="text-sm py-1 text-gray-600">Cancelar edição</button>
          )}
        </form>

        {veiculos.map(v => (
          <div key={v.id} className="bg-white rounded-2xl p-4 border border-gray-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-800 break-words">{v.veiculo}</p>
              {(v.placa || v.cor || v.capacidade) && <p className="text-xs text-gray-500 mt-0.5">{[v.cor, v.placa, textoLugares(v.capacidade)].filter(Boolean).join(' · ')}</p>}
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <button onClick={() => { setEditandoId(v.id); setForm({ veiculo: v.veiculo, placa: v.placa || '', cor: v.cor || '', capacidade: v.capacidade ? String(v.capacidade) : '' }); setErro(''); setSalvo(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                className="px-3 py-2 rounded-lg text-xs font-medium" style={{ background: '#E1F5EE', color: '#0F6E56' }}>Editar</button>
              <button onClick={() => excluir(v)}
                className="px-3 py-2 rounded-lg text-xs font-medium" style={{ background: '#FCEBEB', color: '#A32D2D' }}>Excluir</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
