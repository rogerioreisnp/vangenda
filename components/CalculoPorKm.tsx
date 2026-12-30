'use client'

import { useState } from 'react'
import { reais } from '@/lib/pagamento-corrida'
import { lerNumero, lerValor, paraCampo } from '@/lib/valor'
import { contaPorKm, linkDistancia } from '@/lib/valor-km'

type Trecho = { origem: string; destino: string; paradas?: string[] }

// Calculadora opcional ao lado do preço. Só sugere: o preço muda apenas quando
// o gestor toca no botão.
export default function CalculoPorKm({ valorPorKm, minimo, ida, volta, valorUnico = false, preco, precoVolta = '', onUsar }: {
  valorPorKm: number; minimo: number | null
  ida: Trecho; volta?: Trecho | null
  valorUnico?: boolean            // "Viagem": um valor só para ida e volta
  preco: string; precoVolta?: string
  onUsar: (preco: string, precoVolta?: string) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [kmIda, setKmIda] = useState('')
  // null = ainda não mexeu: a volta acompanha a ida.
  const [kmVoltaDigitado, setKmVolta] = useState<string | null>(null)
  const kmVolta = kmVoltaDigitado ?? kmIda

  const nIda = lerNumero(kmIda), nVolta = lerNumero(kmVolta)
  const linha = (rotulo: string, km: number) => {
    const c = contaPorKm(km, valorPorKm, minimo)
    return c && { ...c, texto: `${rotulo}${km.toLocaleString('pt-BR')} km x ${reais(valorPorKm)} = ${reais(Math.round(km * valorPorKm * 100) / 100)}` }
  }
  const contas = !volta ? [linha('', nIda)]
    : valorUnico ? [linha('Ida e volta: ', nIda + nVolta)]
    : [linha('Ida: ', nIda), linha('Volta: ', nVolta)]
  const prontas = contas.filter((c): c is NonNullable<typeof c> => !!c)
  const completa = prontas.length === contas.length

  const igual = (texto: string, valor: number) => Math.abs((lerValor(texto) || 0) - valor) < 0.005
  const jaUsado = completa && igual(preco, prontas[0].valor) && (!prontas[1] || igual(precoVolta, prontas[1].valor))
  const troca = (lerValor(preco) || 0) > 0 || (!!prontas[1] && (lerValor(precoVolta) || 0) > 0)
  const total = prontas.reduce((s, c) => s + c.valor, 0)

  if (!aberto) return (
    <button type="button" onClick={() => setAberto(true)}
      className="w-full py-2.5 rounded-xl text-sm font-semibold border"
      style={{ background: '#fff', borderColor: '#0F6E56', color: '#0F6E56' }}>
      📏 Calcular por km
    </button>
  )

  const campo = (rotulo: string, valor: string, mudar: (v: string) => void, t: Trecho) => {
    const link = linkDistancia(t.origem, t.destino, t.paradas)
    return (
      <div>
        <p className="text-xs font-medium text-gray-600 mb-1">{rotulo}</p>
        <div className="flex gap-2">
          <input type="text" inputMode="decimal" autoComplete="off" value={valor} placeholder="Ex: 50" aria-label={rotulo}
            onChange={e => mudar(e.target.value.replace(/[^\d.,]/g, ''))}
            className="min-w-0 flex-1 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base outline-none focus:border-[#1D9E75]" />
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-xl text-sm font-semibold flex-shrink-0 border"
              style={{ background: '#fff', borderColor: '#9FE1CB', color: '#0F6E56' }}>
              🗺️ Ver distância
            </a>
          )}
        </div>
        {valor.trim() !== '' && !(lerNumero(valor) > 0) && (
          <p className="text-xs mt-1 font-semibold" style={{ color: '#B91C1C' }}>Confira os km. Exemplo: 50 ou 50,5</p>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-xl p-3 flex flex-col gap-2.5" style={{ background: '#F0FAF6', border: '1px solid #9FE1CB' }}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold" style={{ color: '#085041' }}>📏 Calcular por km</p>
        <button type="button" onClick={() => setAberto(false)} className="text-xs underline py-1" style={{ color: '#085041' }}>Fechar</button>
      </div>
      <p className="text-xs text-gray-600">
        {linkDistancia(ida.origem, ida.destino)
          ? 'Toque em "Ver distância", veja os km no Google Maps e digite aqui.'
          : 'Preencha a origem e o destino para ver a distância no mapa, ou digite os km direto.'}
      </p>
      {campo(volta ? 'Km da ida' : 'Distância em km', kmIda, setKmIda, ida)}
      {volta && campo('Km da volta', kmVolta, setKmVolta, volta)}
      {completa && (
        <>
          <div className="text-sm" style={{ color: '#085041' }}>
            {prontas.map(c => (
              <p key={c.texto}>{c.texto}{c.usouMinimo && <b> → vale o mínimo: {reais(c.valor)}</b>}</p>
            ))}
            {prontas.length > 1 && <p className="font-bold">Total: {reais(total)}</p>}
          </div>
          <button type="button" disabled={jaUsado}
            onClick={() => onUsar(paraCampo(prontas[0].valor), prontas[1] && paraCampo(prontas[1].valor))}
            className="w-full py-2.5 rounded-xl text-white text-sm font-semibold disabled:opacity-60" style={{ background: '#1D9E75' }}>
            {jaUsado ? '✓ Valor colocado no preço' : `${troca ? 'Trocar o preço para' : 'Usar'} ${reais(total)}`}
          </button>
        </>
      )}
    </div>
  )
}
