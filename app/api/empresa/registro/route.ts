import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { enviarEmailsDoCadastro } from '@/lib/email-boas-vindas'

const UM_DIA = 24 * 60 * 60 * 1000

export async function POST(req: NextRequest) {
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  try {
    const { userId, nomeEmpresa, nomeGestor, email, telefone, tipoOperacao } = await req.json()

    // `plano` deixou de ser exigido no cadastro (2026-08-05): quem entra pelo
    // "iniciar teste gratis" nao escolhe plano nenhum, so testa. O que a
    // pessoa contrata de fato — o periodo (mensal/semestral/anual) — e
    // gravado na coluna `periodo` pelo webhook do Kiwify quando ela paga.
    if (!userId || !nomeEmpresa || !nomeGestor || !email) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }

    const telLimpo = (telefone ?? '').replace(/\D/g, '')
    if (telLimpo.length < 10) {
      return NextResponse.json({ error: 'Telefone obrigatório (mínimo 10 dígitos com DDD)' }, { status: 400 })
    }

    // Logo após o signUp a tela ainda não tem login para mandar. Então a
    // conferência é pela própria conta: tem que existir, ser nova, ter este
    // e-mail e ainda não ter empresa. Sem isso, qualquer um poderia criar
    // empresas e disparar e-mails em nome do RotaGenda.
    const [{ data: conta, error: errConta }, { data: jaGestor, error: errJaGestor }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(userId),
      supabaseAdmin.from('gestores').select('id').eq('user_id', userId).limit(1),
    ])
    const usuario = conta?.user
    if (
      errConta || !usuario?.email ||
      usuario.email.toLowerCase() !== String(email).trim().toLowerCase() ||
      Date.now() - new Date(usuario.created_at).getTime() > UM_DIA
    ) {
      return NextResponse.json(
        { error: 'Não foi possível confirmar sua conta. Se você já tem cadastro, faça login ou fale com o suporte.' },
        { status: 403 }
      )
    }
    if (errJaGestor) throw errJaGestor
    if (jaGestor?.length) {
      return NextResponse.json({ error: 'Esta conta já tem uma empresa. Faça login para entrar.' }, { status: 409 })
    }

    // Com a hora junto: só a data vencia à meia-noite de Londres, 21h da
    // véspera em Brasília, e a pessoa perdia o último dia.
    const trialFim = new Date()
    trialFim.setDate(trialFim.getDate() + 10)

    const { data: empresa, error: errEmpresa } = await supabaseAdmin
      .from('empresas')
      .insert({
        nome:          nomeEmpresa,
        email:         email,
        telefone:      telefone,
        tipo_operacao: tipoOperacao,
        // Coluna legada de "nivel" de plano (starter/pro/fleet), de quando os
        // planos tinham recursos diferentes. Hoje todos tem os mesmos recursos
        // — o que varia e so o periodo. Gravamos o nome do produto pra nao
        // deixar um rotulo antigo que nao existe mais.
        plano:         'empresarial',
        status:        'trial',
        trial_inicio:  new Date().toISOString(),
        trial_fim:     trialFim.toISOString(),
      })
      .select('id')
      .single()

    if (errEmpresa) throw errEmpresa

    const { error: errGestor } = await supabaseAdmin
      .from('gestores')
      .insert({
        user_id:    userId,
        empresa_id: empresa.id,
        nome:       nomeGestor,
        email:      email,
      })

    if (errGestor) throw errGestor

    await enviarEmailsDoCadastro({
      nomeEmpresa:  String(nomeEmpresa),
      nomeGestor:   String(nomeGestor),
      email:        usuario.email,
      telefone:     String(telefone),
      tipoOperacao: String(tipoOperacao || 'transfer'),
    })

    return NextResponse.json({ success: true, empresaId: empresa.id })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Erro ao criar empresa' }, { status: 500 })
  }
}
