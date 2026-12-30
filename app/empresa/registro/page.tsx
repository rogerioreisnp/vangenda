'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { formatoDeEmail, sugerirEmail } from '@/lib/email-digitado'
import { AVISO_TELEFONE, pareceTelefoneReal } from '@/lib/telefone'
import { entrarNoAppSemPixel, pixelAbriuCadastro, pixelConcluiuCadastro } from '@/lib/pixel-meta'

// Entrada direta no cadastro (2026-08-05). Antes, quem clicava "iniciar teste
// gratis" na pagina de vendas caia primeiro numa tela de escolha de plano com
// os precos. Isso era friccao pura: os planos so mudam o periodo de cobranca,
// nao os recursos — entao a escolha nao alterava nada no que a pessoa ia
// receber, e o periodo escolhido nem chegava a ser gravado (o cadastro sempre
// mandava um valor fixo). Quem clica em teste gratis quer testar, nao comprar.
// Os planos com link de pagamento continuam onde fazem sentido: na tela de
// bloqueio pos-trial (TelaTrialExpirado, em app/empresa/layout.tsx).

type FormDados = {
  nomeEmpresa: string
  nome: string
  telefone: string
  email: string
  senha: string
  tipoOperacao: string
}

const FORM_VAZIO: FormDados = {
  nomeEmpresa: '',
  nome: '',
  telefone: '',
  email: '',
  senha: '',
  tipoOperacao: 'transfer',
}

const TIPOS = [
  { valor: 'transfer',  nome: 'Transfer',  detalhe: 'Executivo e turismo' },
  { valor: 'rota_fixa', nome: 'Rota fixa', detalhe: 'Van e táxi entre cidades' },
]

export default function RegistroEmpresaPage() {
  const [form, setForm] = useState<FormDados>(FORM_VAZIO)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState('')
  const [erroTelefone, setErroTelefone] = useState('')
  // Só reclama depois que a pessoa sai do campo, não a cada letra.
  const [conferirEmail, setConferirEmail] = useState(false)
  const [emailConfirmado, setEmailConfirmado] = useState('')
  const sugestao = emailConfirmado === form.email ? null : sugerirEmail(form.email)

  const [verSenha, setVerSenha] = useState(false)

  useEffect(() => { pixelAbriuCadastro() }, [])

  // A página de vendas manda ?op=rota ou ?op=transfer conforme o que a pessoa
  // estava vendo. Sem isso, o dono de rota fixa caía no cadastro de transfer.
  useEffect(() => {
    const op = new URLSearchParams(window.location.search).get('op')
    if (op === 'rota') setForm(f => ({ ...f, tipoOperacao: 'rota_fixa' }))
    if (op === 'transfer') setForm(f => ({ ...f, tipoOperacao: 'transfer' }))
  }, [])

  const set = (k: keyof FormDados) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(f => ({ ...f, [k]: e.target.value }))

  async function cadastrar() {
    if (!form.nomeEmpresa.trim()) { setErro('Nome da empresa é obrigatório'); return }
    if (!form.nome.trim())        { setErro('Seu nome é obrigatório'); return }
    if (!form.telefone.trim()) { setErroTelefone('Informe seu telefone para continuar'); return }
    if (!pareceTelefoneReal(form.telefone)) {
      setErroTelefone(AVISO_TELEFONE)
      // No celular o campo fica acima do botão: volta até ele para o aviso aparecer.
      document.querySelector<HTMLInputElement>('input[name="telefone"]')?.focus()
      return
    }
    setErroTelefone('')
    if (!form.email.trim())       { setErro('E-mail é obrigatório'); return }
    if (sugestao) { setConferirEmail(true); setErro('Confira o seu e-mail: parece que tem um erro de digitação.'); return }
    if (!formatoDeEmail(form.email)) { setErro('Este e-mail não existe do jeito que foi escrito. Exemplo certo: nome@gmail.com'); return }
    if (form.senha.length < 6)    { setErro('A senha precisa ter pelo menos 6 caracteres'); return }

    setLoading(true)
    setErro('')

    try {
      // 1. Criar usuário no Auth
      const { data: authData, error: errAuth } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.senha,
        options: { data: { nome: form.nome.trim(), telefone: form.telefone.trim(), tipo: 'gestor' } },
      })
      if (errAuth) throw errAuth

      const userId = authData.user?.id
      if (!userId) throw new Error('Erro ao criar usuário. Tente novamente.')

      // 2. Inserir empresa e gestor via API route (usa service_role, bypassa RLS)
      // O token ainda não está ativo no cliente logo após o signUp
      const res = await fetch('/api/empresa/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          nomeEmpresa:  form.nomeEmpresa.trim(),
          nomeGestor:   form.nome.trim(),
          email:        form.email.trim(),
          telefone:     form.telefone.trim(),
          tipoOperacao: form.tipoOperacao,
        }),
      })

      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Erro ao criar empresa')

      pixelConcluiuCadastro(form.tipoOperacao, {
        email: form.email, telefone: form.telefone, nome: form.nome,
      })
      entrarNoAppSemPixel('/empresa')
    } catch (err: any) {
      const msgs: Record<string, string> = {
        'User already registered':                    'Este e-mail já está cadastrado. Tente fazer login.',
        'Password should be at least 6 characters':   'A senha precisa ter pelo menos 6 caracteres.',
        'Database error saving new user':              'Erro ao salvar. Tente novamente ou fale com o suporte.',
      }
      setErro(msgs[err.message] || err.message || 'Erro ao criar conta. Tente novamente.')
      // Só libera o botão se deu erro: no sucesso a página já está saindo, e
      // reabilitar deixaria a pessoa clicar de novo.
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh" style={{ background: '#f0f0ec' }}>
      {/* Header */}
      <div style={{ background: '#0F6E56' }} className="px-4 pt-12 pb-5">
        <div className="flex items-center gap-3">
          <Link href="/" style={{ color: '#9FE1CB' }} className="text-sm font-medium leading-none">← Voltar</Link>
          <div className="flex-1 min-w-0">
            <p style={{ color: '#E1F5EE' }} className="text-base font-semibold">
              Criar conta empresarial
            </p>
            <p style={{ color: '#5DCAA5' }} className="text-xs">
              RotaGenda Empresarial
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 pb-16">
        <div className="flex flex-col gap-3">

          {/* Reforço do que ele já clicou na página de vendas — sem preço,
              porque nesse momento ele quer testar, não comprar. */}
          <div className="rounded-xl px-4 py-3 text-center"
            style={{ background: '#E1F5EE', border: '1px solid #9FE1CB' }}>
            <p className="text-sm font-semibold" style={{ color: '#085041' }}>
              🎉 10 dias de teste grátis
            </p>
            <p className="text-xs mt-0.5" style={{ color: '#0F6E56' }}>
              Sem cartão de crédito · acesso completo a todos os recursos
            </p>
          </div>

          <fieldset>
            <legend className="text-sm font-semibold mb-1.5" style={{ color: '#374151' }}>
              Com o que você trabalha?
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {TIPOS.map(t => {
                const escolhido = form.tipoOperacao === t.valor
                return (
                  <label key={t.valor}
                    className="tipo relative rounded-xl px-3 py-2.5 cursor-pointer"
                    style={{
                      border: `2px solid ${escolhido ? '#0F6E56' : '#e5e7eb'}`,
                      background: escolhido ? '#E1F5EE' : '#fff',
                    }}>
                    <input type="radio" name="tipoOperacao" value={t.valor} checked={escolhido}
                      onChange={set('tipoOperacao')} className="sr-only" />
                    <span className="block text-base font-semibold leading-tight"
                      style={{ color: escolhido ? '#085041' : '#374151' }}>
                      {escolhido ? '✓ ' : ''}{t.nome}
                    </span>
                    <span className="block text-sm leading-snug mt-0.5" style={{ color: '#4B5563' }}>{t.detalhe}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <Campo label="Nome da empresa *">
            <input value={form.nomeEmpresa} onChange={set('nomeEmpresa')}
              name="empresa" autoComplete="organization"
              placeholder="Ex: Turismo Costa Norte" className="campo-input" />
          </Campo>

          <Campo label="Seu nome completo *">
            <input value={form.nome} onChange={set('nome')}
              name="nome" autoComplete="name"
              placeholder="Ex: Maria Souza" className="campo-input" />
          </Campo>

          <Campo label="Telefone / WhatsApp *">
            <input value={form.telefone}
              onChange={e => { set('telefone')(e); setErroTelefone('') }} type="tel"
              name="telefone" autoComplete="tel"
              placeholder="(95) 99999-9999" className="campo-input"
              style={erroTelefone ? { borderColor: '#f87171' } : undefined} />
            {erroTelefone && <p className="text-xs text-red-600 mt-1">⚠️ {erroTelefone}</p>}
          </Campo>

          <Campo label="E-mail (será o login) *">
            <input value={form.email} type="email"
              onChange={e => { set('email')(e); setConferirEmail(false) }}
              onBlur={() => setConferirEmail(true)}
              name="email" autoComplete="email" autoCapitalize="none"
              placeholder="empresa@email.com" className="campo-input"
              style={conferirEmail && sugestao ? { borderColor: '#f59e0b' } : undefined} />
          </Campo>
          {conferirEmail && sugestao && (
            <div className="rounded-xl px-4 py-3 border flex flex-col gap-2" style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}>
              <p className="text-sm" style={{ color: '#92400E' }}>
                ⚠️ Este e-mail parece errado. Você quis dizer este?{' '}
                <strong className="block break-words mt-1">{sugestao}</strong>
              </p>
              <button type="button" onClick={() => { setForm(f => ({ ...f, email: sugestao })); setErro('') }}
                className="w-full py-2.5 rounded-xl text-white text-sm font-semibold" style={{ background: '#1D9E75' }}>
                Sim, corrigir
              </button>
              <button type="button" onClick={() => { setEmailConfirmado(form.email); setErro('') }}
                className="text-xs underline py-1" style={{ color: '#92400E' }}>
                Não, o que eu escrevi está certo
              </button>
            </div>
          )}

          <Campo label="Crie uma senha *">
            <div className="relative">
              <input value={form.senha} onChange={set('senha')} type={verSenha ? 'text' : 'password'}
                name="senha" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                placeholder="Mínimo 6 caracteres" className="campo-input" style={{ paddingRight: 92 }} />
              <button type="button" onClick={e => { e.preventDefault(); setVerSenha(v => !v) }}
                aria-pressed={verSenha} aria-label={verSenha ? 'Esconder senha' : 'Mostrar senha'}
                className="absolute inset-y-0 right-0 px-4 text-sm font-semibold" style={{ color: '#0F6E56' }}>
                {verSenha ? 'Esconder' : 'Mostrar'}
              </button>
            </div>
          </Campo>

          {erro && (
            <div className="rounded-xl px-4 py-3 text-sm border"
              style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C' }}>
              ⚠️ {erro}
            </div>
          )}

          <button onClick={cadastrar} disabled={loading}
            className="w-full py-3.5 rounded-xl text-white text-base font-semibold mt-1 disabled:opacity-40 active:opacity-80"
            style={{ background: '#0F6E56' }}>
            {loading ? 'Criando conta...' : '🚀 Criar conta e começar o teste'}
          </button>

          <p className="text-xs text-gray-400 text-center">
            Ao criar sua conta você concorda com a nossa{' '}
            <a href="/privacidade" target="_blank" className="underline" style={{ color: '#0F6E56' }}>
              Política de Privacidade
            </a>.
          </p>

          <div className="text-center py-2">
            <p className="text-xs text-gray-400">
              Já tem uma conta?{' '}
              <Link href="/" className="font-semibold" style={{ color: '#0F6E56' }}>
                Fazer login
              </Link>
            </p>
          </div>
        </div>
      </div>

      <style jsx>{`
        .campo-input {
          width: 100%; padding: 10px 12px; border-radius: 12px;
          border: 1px solid #e5e7eb; font-size: 16px; color: #222;
          background: #fff; outline: none;
        }
        .campo-input:focus { border-color: #1D9E75; }
        .tipo:focus-within { outline: 2px solid #1D9E75; outline-offset: 2px; }
      `}</style>
    </div>
  )
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold mb-1" style={{ color: '#374151' }}>{label}</span>
      {children}
    </label>
  )
}
