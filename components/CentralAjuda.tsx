'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TEMAS, buscarDuvidas, duvidasDaTela, duvidasDoTipo, type Duvida } from '@/lib/ajuda'
import { PLANOS_EMPRESA } from '@/lib/planos-empresa'
import { linkSuporte } from '@/lib/suporte'

const reais = (v: number) => `R$\u00a0${v.toFixed(2).replace('.', ',')}`
const PLANOS = `mensal (${reais(PLANOS_EMPRESA.mensal.preco)}), semestral (${reais(PLANOS_EMPRESA.semestral.preco)}) ou anual (${reais(PLANOS_EMPRESA.anual.preco)})`

/** Botão "?" e central de ajuda, em todas as telas do gestor. */
export default function CentralAjuda({ tipoOperacao }: { tipoOperacao: string }) {
  const tipo = tipoOperacao === 'rota_fixa' ? 'rota_fixa' : 'transfer'
  const pathname = usePathname()
  const [aberta, setAberta] = useState(false)
  const [texto, setTexto] = useState('')
  const [tema, setTema] = useState<string | null>(null)
  const [duvida, setDuvida] = useState<Duvida | null>(null)
  const rolagem = useRef<HTMLDivElement>(null)

  // Trocou de tela pelo botão de uma resposta: fecha a central.
  useEffect(() => { setAberta(false) }, [pathname])
  useEffect(() => { rolagem.current?.scrollTo(0, 0) }, [duvida, tema])
  useEffect(() => {
    if (!aberta) return
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberta(false) }
    window.addEventListener('keydown', tecla)
    return () => { document.body.style.overflow = antes; window.removeEventListener('keydown', tecla) }
  }, [aberta])

  function abrir() {
    setTexto(''); setTema(null); setDuvida(null); setAberta(true)
  }
  function voltar() {
    if (duvida) setDuvida(null)
    else setTema(null)
  }

  const buscando = texto.trim().length > 1
  const resultados = buscando ? buscarDuvidas(texto, tipo) : []
  const temaAtual = TEMAS.find(t => t.id === tema)
  const assunto = duvida?.pergunta ?? (buscando ? texto.trim() : '')
  const mensagem = assunto
    ? `Olá! Preciso de ajuda com o RotaGenda. Minha dúvida: ${assunto}`
    : 'Olá! Preciso de ajuda com o RotaGenda.'

  // O fiado já tem um botão "+" no canto direito.
  const lado = pathname.startsWith('/dashboard/financeiro') ? { left: 16 } : { right: 16 }

  return (
    <>
      <button onClick={abrir} aria-label="Abrir a central de ajuda"
        className="fixed z-30 w-12 h-12 rounded-full text-xl font-bold shadow-lg active:opacity-80"
        style={{ ...lado, bottom: 'calc(76px + env(safe-area-inset-bottom))', background: '#FFC629', color: '#04342C' }}>
        ?
      </button>

      {aberta && (
        <div className="fixed inset-0 z-[80] flex justify-center" style={{ background: 'rgba(0,0,0,0.45)' }}
          onClick={() => setAberta(false)}>
          <div role="dialog" aria-modal="true" aria-label="Central de ajuda" onClick={e => e.stopPropagation()}
            className="w-full max-w-lg h-full flex flex-col" style={{ background: '#f0f0ec' }}>
            <div className="px-4 pt-10 pb-4 flex-shrink-0" style={{ background: '#0F6E56' }}>
              <div className="flex items-center gap-2">
                {(duvida || tema) && (
                  <button onClick={voltar} aria-label="Voltar" className="w-10 h-10 -ml-2 text-3xl leading-none"
                    style={{ color: '#E1F5EE' }}>‹</button>
                )}
                <p className="flex-1 text-lg font-bold" style={{ color: '#fff' }}>
                  {duvida || !temaAtual ? 'Central de ajuda' : temaAtual.nome}
                </p>
                <button onClick={() => setAberta(false)} aria-label="Fechar a ajuda"
                  className="w-10 h-10 rounded-full text-base" style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}>✕</button>
              </div>
              {!duvida && !tema && (
                <input value={texto} onChange={e => setTexto(e.target.value)} type="search"
                  placeholder="Escreva a sua dúvida" aria-label="Escreva a sua dúvida"
                  className="w-full mt-3 px-4 py-3 rounded-xl bg-white text-base text-gray-800 outline-none" />
              )}
            </div>

            <div ref={rolagem} className="flex-1 overflow-y-auto px-4 py-4">
              {duvida ? (
                <Resposta duvida={duvida} aoSair={() => setAberta(false)} />
              ) : temaAtual ? (
                <Lista duvidas={duvidasDoTipo(tipo).filter(d => d.tema === tema)} aoAbrir={setDuvida} />
              ) : buscando ? (
                resultados.length ? (
                  <Lista titulo="Encontramos isto" duvidas={resultados} aoAbrir={setDuvida} />
                ) : (
                  <div className="bg-white rounded-2xl p-5 text-center border border-gray-100">
                    <p className="text-base font-bold text-gray-800">Não achamos essa dúvida</p>
                    <p className="text-sm text-gray-600 mt-1">Tente com outra palavra ou fale com a gente aqui embaixo.</p>
                  </div>
                )
              ) : (
                <>
                  <Lista titulo="Dúvidas mais comuns" duvidas={duvidasDaTela(pathname, tipo)} aoAbrir={setDuvida} />
                  <p className="text-sm font-bold text-gray-700 mt-5 mb-2">Todos os assuntos</p>
                  <div className="grid grid-cols-2 gap-2">
                    {TEMAS.filter(t => !t.so || t.so === tipo).map(t => (
                      <button key={t.id} onClick={() => setTema(t.id)}
                        className="bg-white rounded-2xl border border-gray-100 p-3 text-left active:opacity-75">
                        <span className="text-xl">{t.emoji}</span>
                        <span className="block text-sm font-semibold text-gray-800 mt-1 leading-snug">{t.nome}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="flex-shrink-0 bg-white border-t border-gray-100 px-4 pt-3"
              style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
              <p className="text-xs text-gray-600 text-center mb-2">Não resolveu?</p>
              <a href={linkSuporte(mensagem)} target="_blank" rel="noopener noreferrer"
                className="block text-center py-3 rounded-xl text-sm font-bold"
                style={{ background: '#E1F5EE', color: '#085041' }}>
                Falar com a gente
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Lista({ titulo, duvidas, aoAbrir }: { titulo?: string; duvidas: Duvida[]; aoAbrir: (d: Duvida) => void }) {
  return (
    <>
      {titulo && <p className="text-sm font-bold text-gray-700 mb-2">{titulo}</p>}
      <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100">
        {duvidas.map(d => (
          <button key={d.id} onClick={() => aoAbrir(d)}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:opacity-75">
            <span className="flex-1 text-sm font-medium text-gray-800 leading-snug">{d.pergunta}</span>
            <span className="text-lg leading-none" style={{ color: '#0F6E56' }}>›</span>
          </button>
        ))}
      </div>
    </>
  )
}

function Resposta({ duvida, aoSair }: { duvida: Duvida; aoSair: () => void }) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100">
      <h2 className="text-lg font-bold text-gray-900 leading-snug">{duvida.pergunta}</h2>
      <ol className="mt-4 flex flex-col gap-3">
        {duvida.passos.map((p, i) => (
          <li key={i} className="flex gap-3">
            {!duvida.semNumero && (
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                style={{ background: '#E1F5EE', color: '#085041' }}>{i + 1}</span>
            )}
            <span className="text-base text-gray-700 leading-snug min-w-0 break-words">{p.replace('{PLANOS}', PLANOS)}</span>
          </li>
        ))}
      </ol>
      {duvida.dica && (
        <p className="mt-4 rounded-xl p-3 text-sm leading-snug" style={{ background: '#FEF9E7', color: '#6B430B' }}>
          💡 {duvida.dica}
        </p>
      )}
      {duvida.enviarMotorista && (
        <a href={`https://wa.me/?text=${encodeURIComponent(duvida.enviarMotorista)}`} target="_blank" rel="noopener noreferrer"
          className="block text-center mt-4 py-3.5 rounded-xl text-sm font-bold" style={{ background: '#0F6E56', color: '#fff' }}>
          Enviar link ao motorista
        </a>
      )}
      {duvida.link && (
        <Link href={duvida.link.href} onClick={aoSair}
          className="block text-center mt-4 py-3.5 rounded-xl text-sm font-bold" style={{ background: '#0F6E56', color: '#fff' }}>
          {duvida.link.texto}
        </Link>
      )}
    </div>
  )
}
