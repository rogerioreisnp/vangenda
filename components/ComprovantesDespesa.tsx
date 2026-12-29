'use client'
import { useEffect, useState } from 'react'
import { ehPdf, linksComprovantes, MAX_COMPROVANTES, problemaNoArquivo } from '@/lib/comprovantes'

/** Campo opcional do formulário. Os arquivos só sobem quando a despesa é salva. */
export function CampoComprovantes({ salvos, novos, onSalvos, onNovos }: {
  salvos: string[]
  novos: File[]
  onSalvos: (l: string[]) => void
  onNovos: (l: File[]) => void
}) {
  const [aviso, setAviso] = useState('')
  const total = salvos.length + novos.length

  function escolher(lista: FileList | null) {
    const arquivos = Array.from(lista ?? [])
    const problema = arquivos.map(problemaNoArquivo).find(Boolean)
    const bons = arquivos.filter(a => !problemaNoArquivo(a))
    const cabem = bons.slice(0, MAX_COMPROVANTES - total)
    setAviso(problema || (cabem.length < bons.length ? `São no máximo ${MAX_COMPROVANTES} arquivos por despesa.` : ''))
    if (cabem.length) onNovos([...novos, ...cabem])
  }

  const linha = (chave: string, texto: string, tirar: () => void) => (
    <div key={chave} className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2">
      <span className="text-xs text-gray-700 truncate">{texto}</span>
      <button type="button" onClick={tirar} className="text-xs font-semibold underline flex-shrink-0" style={{ color: '#A32D2D' }}>
        remover
      </button>
    </div>
  )

  return (
    <div>
      <p className="text-xs font-medium text-gray-500 mb-1">Comprovante (opcional)</p>
      <div className="flex flex-col gap-2">
        {salvos.map((c, i) => linha(c, `${ehPdf(c) ? '📄 PDF' : '🖼️ Foto'} ${i + 1}, já salvo`, () => onSalvos(salvos.filter(x => x !== c))))}
        {novos.map((a, i) => linha(`${a.name}-${i}`, `📎 ${a.name}`, () => onNovos(novos.filter((_, j) => j !== i))))}
        {total < MAX_COMPROVANTES && (
          <label className="relative block w-full py-3 rounded-xl text-sm font-semibold text-center cursor-pointer border border-dashed bg-white focus-within:ring-2 focus-within:ring-[#1D9E75]"
            style={{ borderColor: '#9FE1CB', color: '#0F6E56' }}>
            {total ? '📎 Adicionar outro' : '📎 Anexar foto ou PDF'}
            <input type="file" accept="image/*,.pdf,application/pdf" multiple className="sr-only"
              onChange={e => { escolher(e.target.files); e.target.value = '' }} />
          </label>
        )}
        {aviso && <p className="text-xs" style={{ color: '#B91C1C' }}>{aviso}</p>}
      </div>
    </div>
  )
}

/** Tela que abre ao tocar no 📎 da lista. */
export function VerComprovantes({ titulo, caminhos, onFechar }: { titulo: string; caminhos: string[]; onFechar: () => void }) {
  const [itens, setItens] = useState<{ caminho: string; url: string | null }[] | null>(null)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    let vivo = true
    linksComprovantes(caminhos)
      .then(l => { if (vivo) setItens(l) })
      .catch(() => { if (vivo) setFalhou(true) })
    return () => { vivo = false }
  }, [caminhos])

  return (
    <div className="fixed inset-0 z-[60] flex flex-col" style={{ background: '#f0f0ec' }} role="dialog" aria-modal="true" aria-label="Comprovantes">
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-4 flex items-center gap-3 flex-shrink-0">
        <button onClick={onFechar} aria-label="Voltar" style={{ color: '#9FE1CB' }} className="text-2xl">‹</button>
        <p style={{ color: '#E1F5EE' }} className="text-sm font-semibold truncate">Comprovante: {titulo}</p>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24 flex flex-col gap-3">
        {falhou && <p className="text-sm text-center py-8" style={{ color: '#B91C1C' }}>Não foi possível abrir agora. Volte e tente de novo.</p>}
        {!falhou && !itens && <p className="text-sm text-center text-gray-400 py-8">Abrindo...</p>}
        {itens?.map(({ caminho, url }, i) => !url ? (
          <p key={caminho} className="text-sm text-gray-500">O arquivo {i + 1} não foi encontrado.</p>
        ) : ehPdf(caminho) ? (
          <a key={caminho} href={url} target="_blank" rel="noopener noreferrer"
            className="w-full py-4 rounded-2xl text-sm font-bold text-center border bg-white" style={{ color: '#0F6E56', borderColor: '#9FE1CB' }}>
            📄 Abrir PDF {itens.length > 1 ? i + 1 : ''}
          </a>
        ) : (
          <a key={caminho} href={url} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Comprovante ${i + 1}`} className="w-full rounded-2xl border border-gray-200 bg-white" />
          </a>
        ))}
      </div>
    </div>
  )
}
