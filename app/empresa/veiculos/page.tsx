'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import MarcaRotagenda from '@/components/MarcaRotagenda'
import AbasMotoristasVeiculos from '@/components/AbasMotoristasVeiculos'
import { textoLugares } from '@/lib/lugares'
import { apagarFotosVeiculo, enviarFotoVeiculo, type VeiculoFrota } from '@/lib/fotos-veiculo'
import FotosVeiculo from '@/components/FotosVeiculo'
import CampoTipoVeiculo from '@/components/CampoTipoVeiculo'
import { ehVanCargo, nomeComTipo } from '@/lib/tipo-veiculo'

type Veiculo = VeiculoFrota & { id: string }
type Lado = 'foto_externa_url' | 'foto_interna_url'
// `previa` é o que aparece na tela; `arquivo` só existe se a foto é nova.
type Foto = { previa: string | null; arquivo: File | null }
const SEM_FOTOS: Record<Lado, Foto> = {
  foto_externa_url: { previa: null, arquivo: null },
  foto_interna_url: { previa: null, arquivo: null },
}
const VAZIO = { veiculo: '', tipo: '', placa: '', cor: '', capacidade: '' }

export default function VeiculosPage() {
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const [veiculos, setVeiculos] = useState<Veiculo[]>([])
  const [loading, setLoading] = useState(true)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [form, setForm] = useState(VAZIO)
  const [vezForm, setVezForm] = useState(0) // muda a cada veículo aberto, para o campo de tipo recomeçar
  const [fotos, setFotos] = useState(SEM_FOTOS)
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
      .select('id, veiculo, tipo, placa, cor, capacidade, foto_externa_url, foto_interna_url').eq('empresa_id', eid).order('veiculo')
    if (error) { setErro('Não foi possível carregar os veículos: ' + error.message); return }
    setVeiculos(data || [])
  }

  function limpar() { setEditandoId(null); setVezForm(n => n + 1); setForm(VAZIO); setFotos(SEM_FOTOS); setErro('') }

  function escolherFoto(lado: Lado, arquivo: File | undefined) {
    if (!arquivo) return
    if (!arquivo.type.startsWith('image/')) { setErro('Escolha uma imagem (foto da galeria ou da câmera).'); return }
    setErro('')
    setFotos(f => ({ ...f, [lado]: { previa: URL.createObjectURL(arquivo), arquivo } }))
  }

  const soCarga = ehVanCargo(form.tipo)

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
    const lugares = !soCarga && form.capacidade.trim() ? Number(form.capacidade) : null
    if (lugares !== null && !(Number.isInteger(lugares) && lugares >= 1 && lugares <= 100)) {
      setErro('Em lugares, coloque um número de 1 a 100.'); return
    }
    setSalvando(true)
    setErro('')
    const antes = veiculos.find(v => v.id === editandoId)
    const novas: string[] = []
    const urls = {} as Record<Lado, string | null>
    try {
      for (const lado of ['foto_externa_url', 'foto_interna_url'] as Lado[]) {
        const { arquivo, previa } = fotos[lado]
        urls[lado] = previa
        if (arquivo) novas.push(urls[lado] = await enviarFotoVeiculo(empresaId, arquivo))
      }
    } catch (err) {
      console.error('[fotos veiculo]', err)
      apagarFotosVeiculo(novas)
      setSalvando(false)
      setErro('Não foi possível enviar a foto. Tente outra foto ou salve sem ela.')
      return
    }
    const dados = { veiculo: form.veiculo.trim(), tipo: form.tipo.trim() || null, placa: placa || null, cor: form.cor.trim() || null, capacidade: lugares, ...urls }
    const { data, error } = editandoId
      ? await supabase.from('veiculos_empresa').update(dados).eq('id', editandoId).select('id')
      : await supabase.from('veiculos_empresa').insert({ ...dados, empresa_id: empresaId }).select('id')
    setSalvando(false)
    if (error || !data?.length) {
      apagarFotosVeiculo(novas)
      setErro('Não foi possível salvar. ' + (error?.message || 'Tente novamente.'))
      return
    }
    // Trocadas ou removidas: o arquivo antigo não serve mais.
    if (antes) apagarFotosVeiculo([antes.foto_externa_url, antes.foto_interna_url].filter(u => u && !Object.values(urls).includes(u)))
    limpar()
    setSalvo(`✓ ${dados.veiculo} salvo.`)
    carregar(empresaId)
  }

  async function excluir(v: Veiculo) {
    if (!empresaId || !confirm(`Excluir "${[v.veiculo, v.placa].filter(Boolean).join(' · ')}"?\n\nAs fichas antigas continuam com o nome dele.`)) return
    const { error } = await supabase.from('veiculos_empresa').delete().eq('id', v.id)
    if (error) { setErro('Erro ao excluir: ' + error.message); return }
    apagarFotosVeiculo([v.foto_externa_url, v.foto_interna_url])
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

  const campoFoto = (rotulo: string, lado: Lado) => (
    <div>
      <label className="block cursor-pointer">
        <span className="text-xs font-medium text-gray-600">{rotulo}</span>
        <span className="mt-1 rounded-xl border border-dashed border-gray-300 bg-gray-50 overflow-hidden flex items-center justify-center text-sm font-medium"
          style={{ height: 104, color: '#0F6E56' }}>
          {fotos[lado].previa
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={fotos[lado].previa!} alt={rotulo} className="w-full h-full object-cover" />
            : '+ Foto'}
        </span>
        <input type="file" accept="image/*" className="sr-only" aria-label={rotulo}
          onChange={e => { escolherFoto(lado, e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {fotos[lado].previa && (
        <button type="button" onClick={() => setFotos(f => ({ ...f, [lado]: { previa: null, arquivo: null } }))}
          className="text-xs underline py-1.5 text-gray-600">Remover foto</button>
      )}
    </div>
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
          <CampoTipoVeiculo key={vezForm} valor={form.tipo} onChange={tipo => setForm(f => ({ ...f, tipo }))} />
          {soCarga && <p className="text-xs text-gray-600 -mt-1">Veículo só para bagagem e equipamento. No atendimento, você escreve o que ele vai levar.</p>}
          <div className="grid grid-cols-2 gap-2">
            {campo('Placa', 'placa', 'ABC1D23')}
            {campo('Cor', 'cor', 'Branca')}
          </div>
          {!soCarga && campo('Quantos lugares (passageiros)', 'capacidade', 'Ex: 15')}
          <div>
            <div className="grid grid-cols-2 gap-2">
              {campoFoto('Foto por fora', 'foto_externa_url')}
              {campoFoto('Foto por dentro', 'foto_interna_url')}
            </div>
            <p className="text-xs text-gray-600 mt-1.5">Opcional. As fotos saem no voucher do cliente.</p>
          </div>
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
              <p className="text-sm font-semibold text-gray-800 break-words">{nomeComTipo(v.veiculo, v.tipo)}</p>
              {(v.placa || v.cor || v.capacidade) && <p className="text-xs text-gray-500 mt-0.5">{[v.cor, v.placa, textoLugares(v.capacidade)].filter(Boolean).join(' · ')}</p>}
              {(v.foto_externa_url || v.foto_interna_url) && (
                <div className="mt-2"><FotosVeiculo altura={48} fotos={[v.foto_externa_url, v.foto_interna_url].filter((u): u is string => !!u)} /></div>
              )}
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <button onClick={() => { setEditandoId(v.id); setVezForm(n => n + 1); setForm({ veiculo: v.veiculo, tipo: v.tipo || '', placa: v.placa || '', cor: v.cor || '', capacidade: v.capacidade ? String(v.capacidade) : '' }); setFotos({ foto_externa_url: { previa: v.foto_externa_url, arquivo: null }, foto_interna_url: { previa: v.foto_interna_url, arquivo: null } }); setErro(''); setSalvo(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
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
