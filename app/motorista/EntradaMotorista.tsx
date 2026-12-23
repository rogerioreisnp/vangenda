'use client'
import { useState } from 'react'
import Link from 'next/link'
import MarcaRotagenda from '@/components/MarcaRotagenda'
import { supabase } from '@/lib/supabase'
import { linkSuporte, URL_SISTEMA } from '@/lib/suporte'

// Entrada só do motorista de empresa. Ele não cria conta: o gestor cadastra.
export default function EntradaMotorista({ aoEntrar }: { aoEntrar: () => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [recuperando, setRecuperando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(''); setAviso(''); setEnviando(true)
    try {
      if (recuperando) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${URL_SISTEMA}/redefinir-senha`,
        })
        if (error) throw error
        setAviso('Enviamos um link para o seu e-mail. Se não chegar, peça ao gestor para trocar a sua senha.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
        if (error) throw error
        aoEntrar()
      }
    } catch (err: any) {
      setErro(err?.message === 'Invalid login credentials'
        ? 'E-mail ou senha incorretos. Confira com o gestor da empresa.'
        : 'Não deu certo. Confira a internet e tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const campo = 'w-full px-3 py-3 rounded-xl border border-gray-200 text-base outline-none focus:border-green-600'

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-4" style={{ background: '#f0f0ec' }}>
      <div className="mb-6 text-center">
        <MarcaRotagenda tamanho={80} className="mb-3 mx-auto" />
        <h1 className="text-2xl font-bold" style={{ color: '#0F6E56' }}>RotaGenda</h1>
        <p className="inline-block mt-2 px-4 py-1 rounded-full text-sm font-bold"
          style={{ background: '#FFC629', color: '#04342C' }}>
          Área do motorista
        </p>
      </div>

      <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <p className="text-sm text-gray-600 mb-4 leading-snug">
          {recuperando
            ? 'Digite o seu e-mail para receber um link e criar uma nova senha.'
            : 'Entre com o e-mail e a senha que a empresa te passou.'}
        </p>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <div>
            <label htmlFor="email-motorista" className="text-xs font-medium text-gray-500 mb-1 block">E-mail</label>
            <input id="email-motorista" required type="email" autoComplete="username" value={email}
              onChange={e => setEmail(e.target.value)} placeholder="seuemail@email.com" className={campo} />
          </div>
          {!recuperando && (
            <div>
              <label htmlFor="senha-motorista" className="text-xs font-medium text-gray-500 mb-1 block">Senha</label>
              <input id="senha-motorista" required type="password" autoComplete="current-password" value={senha}
                onChange={e => setSenha(e.target.value)} className={campo} />
            </div>
          )}

          {erro && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-sm text-red-700">{erro}</p>}
          {aviso && <p role="status" className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 text-sm text-green-700">{aviso}</p>}

          <button type="submit" disabled={enviando} className="w-full py-3.5 rounded-xl text-white font-semibold text-base"
            style={{ background: enviando ? '#9FE1CB' : '#0F6E56' }}>
            {enviando ? 'Aguarde...' : recuperando ? 'Enviar link' : 'Entrar'}
          </button>
          <button type="button" onClick={() => { setRecuperando(v => !v); setErro(''); setAviso('') }}
            className="text-sm py-1" style={{ color: '#0F6E56' }}>
            {recuperando ? '← Voltar' : 'Esqueci minha senha'}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-gray-100 text-center flex flex-col gap-3 text-sm">
          <p className="text-gray-500">Não precisa criar conta. Quem faz o seu cadastro é a empresa.</p>
          <Link href="/motorista/instalar" className="underline font-medium" style={{ color: '#0F6E56' }}>
            Como instalar no celular
          </Link>
          <a href={linkSuporte('Olá! Sou motorista e não consigo entrar no RotaGenda.')} target="_blank" rel="noopener noreferrer"
            className="underline" style={{ color: '#0F6E56' }}>
            Preciso de ajuda
          </a>
        </div>
      </div>

      <Link href="/" className="text-sm mt-4 underline text-gray-500">Sou gestor da empresa</Link>
    </div>
  )
}
