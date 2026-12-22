import type { SupabaseClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'

export type QuemChamou = {
  userId: string
  /** Empresas em que a pessoa é gestora. */
  empresasGestor: string[]
  /** Empresas em que a pessoa é gestora ou motorista. */
  empresas: string[]
}

/** Só no servidor. Identifica quem está logado pelo cabeçalho, ou null. */
export async function quemChamou(req: NextRequest, admin: SupabaseClient): Promise<QuemChamou | null> {
  const authHeader = req.headers.get('Authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) return null

  const { data: { user }, error } = await admin.auth.getUser(token)
  if (error || !user) return null

  const [{ data: gestor }, { data: motorista }] = await Promise.all([
    admin.from('gestores').select('empresa_id').eq('user_id', user.id),
    admin.from('motoristas_empresa').select('empresa_id').eq('user_id', user.id),
  ])
  const ids = (linhas: { empresa_id: string | null }[] | null) =>
    (linhas || []).map(l => l.empresa_id).filter((id): id is string => !!id)

  const empresasGestor = ids(gestor)
  return { userId: user.id, empresasGestor, empresas: [...empresasGestor, ...ids(motorista)] }
}
