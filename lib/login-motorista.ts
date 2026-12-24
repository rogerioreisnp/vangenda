import type { SupabaseClient } from '@supabase/supabase-js'

type Resultado = { id: string } | { erro: string; status: number }

/** Só no servidor. Cria o login do motorista no aplicativo. */
export async function criarLoginMotorista(
  admin: SupabaseClient,
  d: { nome: string; email: string; senha: string; telefone: string | null; emailGestor?: string | null },
): Promise<Resultado> {
  const email = d.email.trim().toLowerCase()
  if (d.senha.length < 6) return { erro: 'A senha deve ter no mínimo 6 caracteres', status: 400 }
  if (email === d.emailGestor?.trim().toLowerCase()) {
    return { erro: 'Este e-mail é o da sua própria conta. Para o motorista, use um e-mail só dele.', status: 400 }
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: d.senha,
    email_confirm: true,
    user_metadata: { tipo: 'motorista_empresa', nome: d.nome, telefone: d.telefone },
  })
  if (error) {
    console.error('[login-motorista] criar conta:', error.message)
    const msg = error.message.toLowerCase()
    // O serviço de login responde de várias formas para e-mail repetido.
    if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')
      || msg.includes('database error creating new user') || (error as any).status === 422) {
      return { erro: 'Este e-mail já está em uso no RotaGenda. Use outro para o motorista.', status: 400 }
    }
    return { erro: error.message, status: 500 }
  }
  if (!data?.user) return { erro: 'Erro inesperado ao criar usuário', status: 500 }

  // Upsert: um gatilho do banco já cria essa linha junto com a conta.
  const { error: errMot } = await admin.from('motoristas').upsert({
    id: data.user.id,
    nome: d.nome,
    telefone: d.telefone,
    assinatura_status: 'ativo',
    assinatura_expira: '2099-12-31T23:59:59Z',
  }, { onConflict: 'id' })
  if (errMot) {
    console.error('[login-motorista] cadastro:', errMot.message)
    await desfazerLoginMotorista(admin, data.user.id)
    return { erro: errMot.message, status: 500 }
  }
  return { id: data.user.id }
}

export async function desfazerLoginMotorista(admin: SupabaseClient, id: string) {
  const { error: e1 } = await admin.from('motoristas').delete().eq('id', id)
  if (e1) console.error('[login-motorista] desfazer cadastro:', e1.message)
  const { error: e2 } = await admin.auth.admin.deleteUser(id)
  if (e2) console.error('[login-motorista] desfazer conta:', e2.message)
}
