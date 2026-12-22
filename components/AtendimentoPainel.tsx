'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { jaInstalado, qualAparelho } from '@/lib/aparelho'
import { linkSuporte } from '@/lib/suporte'

type Passo = { label: string; href: string; feito: boolean }

const CHAVE_FECHOU = 'rotagenda-instalar-painel-fechado'
const SETE_DIAS = 7 * 24 * 60 * 60 * 1000

/** Topo do painel do gestor: convite para instalar e primeiros passos (só no teste). */
export function PrimeirosPassos({ empresaId, tipoOperacao }: { empresaId: string; tipoOperacao: string }) {
  const [passos, setPassos] = useState<Passo[]>([])
  const [mostrarInstalar, setMostrarInstalar] = useState(false)

  useEffect(() => {
    let fechouEm = 0
    try { fechouEm = Number(localStorage.getItem(CHAVE_FECHOU)) || 0 } catch {}
    setMostrarInstalar(!jaInstalado() && qualAparelho() !== 'computador' && Date.now() - fechouEm > SETE_DIAS)
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId, tipoOperacao])

  async function carregar() {
    const { data: empresa } = await supabase
      .from('empresas').select('status, slug').eq('id', empresaId).single()
    if (empresa?.status !== 'trial') return

    const rotaFixa = tipoOperacao === 'rota_fixa'
    const [motoristas, servicos] = await Promise.all([
      supabase.from('motoristas_empresa').select('id').eq('empresa_id', empresaId).limit(1),
      supabase.from(rotaFixa ? 'rotas_empresa' : 'corridas_empresa').select('id').eq('empresa_id', empresaId).limit(1),
    ])
    // Sem resposta confiável, melhor não mostrar do que dizer que falta algo.
    if (motoristas.error || servicos.error) return

    setPassos([
      { label: 'Cadastre um motorista', href: '/empresa/motoristas', feito: !!motoristas.data?.length },
      rotaFixa
        ? { label: 'Crie sua primeira rota', href: '/empresa/rotas', feito: !!servicos.data?.length }
        : { label: 'Crie sua primeira corrida', href: '/empresa/agendamentos/fretamentos?nova=1', feito: !!servicos.data?.length },
      { label: 'Crie seu link de agendamento', href: '/empresa/configuracoes', feito: !!empresa.slug },
    ])
  }

  function fecharInstalar() {
    try { localStorage.setItem(CHAVE_FECHOU, String(Date.now())) } catch {}
    setMostrarInstalar(false)
  }

  const feitos = passos.filter(p => p.feito).length
  const mostrarPassos = passos.length > 0 && feitos < passos.length

  return (
    <>
      {mostrarInstalar && (
        <div className="rounded-2xl p-4 flex items-center gap-3" style={{ background: '#04342C' }}>
          <Link href="/instalar" className="flex-1 min-w-0 active:opacity-80">
            <p className="text-sm font-bold" style={{ color: '#fff' }}>Instale o RotaGenda no celular</p>
            <p className="text-xs mt-0.5" style={{ color: '#C9EFE2' }}>Abra direto pelo ícone, sem procurar o link</p>
            <span className="inline-block mt-2.5 px-4 py-2 rounded-lg text-xs font-bold"
              style={{ background: '#FFC629', color: '#04342C' }}>
              Ver como instalar
            </span>
          </Link>
          <button onClick={fecharInstalar} aria-label="Fechar aviso de instalação"
            className="self-start w-9 h-9 rounded-full text-sm flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}>
            ✕
          </button>
        </div>
      )}

      {mostrarPassos && (
        <div className="rounded-2xl p-4 border" style={{ background: '#E1F5EE', borderColor: '#9FE1CB' }}>
          <p className="text-sm font-bold" style={{ color: '#085041' }}>Primeiros passos</p>
          <p className="text-xs mt-0.5 mb-3" style={{ color: '#0F6E56' }}>{feitos} de {passos.length} prontos</p>
          <div className="flex flex-col gap-2">
            {passos.map((p, i) => (
              <Link key={p.href} href={p.href}
                className="flex items-center gap-3 bg-white rounded-xl px-3 py-3 active:opacity-75"
                style={{ border: '1px solid #9FE1CB' }}>
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                  style={p.feito ? { background: '#0F6E56', color: '#fff' } : { background: '#E1F5EE', color: '#085041' }}>
                  {p.feito ? '✓' : i + 1}
                </span>
                <p className="text-sm font-semibold flex-1"
                  style={{ color: p.feito ? '#6B7280' : '#085041', textDecoration: p.feito ? 'line-through' : 'none' }}>
                  {p.label}
                </p>
                {!p.feito && <span style={{ color: '#0F6E56' }} className="text-base">›</span>}
              </Link>
            ))}
          </div>
          <a href={linkSuporte('Olá! Estou começando no RotaGenda e preciso de ajuda.')}
            target="_blank" rel="noopener noreferrer"
            className="block text-center mt-3 py-3 rounded-xl text-sm font-semibold"
            style={{ background: '#0F6E56', color: '#fff' }}>
            Preciso de ajuda para começar
          </a>
        </div>
      )}
    </>
  )
}

/** Cartão de ajuda, sempre visível no painel do gestor. */
export function PrecisaDeAjuda({ nomeEmpresa }: { nomeEmpresa: string | null }) {
  const mensagem = `Olá! Preciso de ajuda com o RotaGenda.${nomeEmpresa ? ` Minha empresa é ${nomeEmpresa}.` : ''}`
  return (
    <div className="bg-white rounded-2xl p-4 border border-gray-100">
      <p className="text-sm font-bold text-gray-800">Precisa de ajuda?</p>
      <p className="text-xs text-gray-500 mt-0.5">Fale direto com a gente no WhatsApp.</p>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <a href={linkSuporte(mensagem)} target="_blank" rel="noopener noreferrer"
          className="text-center py-3 rounded-xl text-sm font-semibold"
          style={{ background: '#0F6E56', color: '#fff' }}>
          Chamar
        </a>
        <Link href="/instalar" className="text-center py-3 rounded-xl text-sm font-semibold"
          style={{ background: '#E1F5EE', color: '#085041' }}>
          Como instalar
        </Link>
      </div>
    </div>
  )
}
