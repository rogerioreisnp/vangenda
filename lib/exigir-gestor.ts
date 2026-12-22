import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

/**
 * Só no servidor. Confere se quem chamou a rota está logado como gestor de
 * uma empresa. Devolve a resposta de erro pronta, ou null se pode seguir.
 */
export async function exigirGestor(req: NextRequest): Promise<NextResponse | null> {
  const authHeader = req.headers.get('Authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !user) {
    return NextResponse.json({ error: 'Sessão inválida. Entre novamente.' }, { status: 401 })
  }

  const { data: gestor } = await supabaseAdmin
    .from('gestores')
    .select('empresa_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  if (!gestor?.empresa_id) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  return null
}
