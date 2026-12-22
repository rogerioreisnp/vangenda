import { supabase } from './supabase'

/** Cabeçalhos para chamar, da tela, as rotas que exigem login. */
export async function cabecalhoComLogin(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession()
  return {
    'Content-Type': 'application/json',
    ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
  }
}
