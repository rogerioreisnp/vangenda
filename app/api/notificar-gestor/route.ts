import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { quemChamou } from '@/lib/quem-chamou'
import { ehEtapa, montarAviso } from '@/lib/etapa-atendimento'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://vangenda.vercel.app'

/**
 * Avisa o gestor quando o motorista inicia, embarca o passageiro ou finaliza.
 * Só o motorista daquele atendimento pode chamar, e o texto sai do banco.
 * Só transfer.
 */
export async function POST(req: NextRequest) {
  if (!process.env.ONESIGNAL_APP_ID || !process.env.ONESIGNAL_API_KEY) {
    return NextResponse.json({ error: 'OneSignal não configurado' }, { status: 500 })
  }
  try {
    const { corrida_id, etapa } = await req.json()
    if (typeof corrida_id !== 'string' || !ehEtapa(etapa)) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
    const quem = await quemChamou(req, supabase)
    if (!quem) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { data: corrida, error } = await supabase
      .from('corridas_empresa')
      .select('id, empresa_id, motorista_id, origem, destino, cliente_nome, passageiro1_nome, iniciado_em, embarcado_em, finalizado_em')
      .eq('id', corrida_id)
      .maybeSingle()
    if (error) throw error
    if (!corrida?.motorista_id) return NextResponse.json({ error: 'Atendimento não encontrado' }, { status: 404 })

    const [{ data: motorista }, { data: empresa }, { data: gestores }] = await Promise.all([
      supabase.from('motoristas_empresa').select('nome, user_id').eq('id', corrida.motorista_id).maybeSingle(),
      supabase.from('empresas').select('tipo_operacao').eq('id', corrida.empresa_id).maybeSingle(),
      supabase.from('gestores').select('user_id').eq('empresa_id', corrida.empresa_id),
    ])
    if (motorista?.user_id !== quem.userId) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    if (empresa?.tipo_operacao === 'rota_fixa') return NextResponse.json({ ok: false, motivo: 'só transfer' })

    const aviso = montarAviso(etapa, corrida, motorista.nome)
    if (!aviso) return NextResponse.json({ ok: false, motivo: 'etapa não registrada' })

    // Dono que também dirige não precisa ser avisado do que ele mesmo fez.
    const destinos = (gestores || []).map(g => g.user_id).filter((id): id is string => !!id && id !== quem.userId)
    if (!destinos.length) return NextResponse.json({ ok: false, motivo: 'sem gestor para avisar' })

    const resp = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Key ${process.env.ONESIGNAL_API_KEY}` },
      body: JSON.stringify({
        app_id: process.env.ONESIGNAL_APP_ID,
        idempotency_key: aviso.chave,
        filters: destinos.flatMap((id, i) => [
          ...(i ? [{ operator: 'OR' }] : []),
          { field: 'tag', key: 'motorista_id', relation: '=', value: id },
        ]),
        headings: { pt: aviso.titulo, en: aviso.titulo },
        contents: { pt: aviso.corpo, en: aviso.corpo },
        url: `${APP_URL}/empresa/agendamentos/fretamentos?ficha=${corrida.id}`,
      }),
    })
    const data = await resp.json().catch(() => null)
    console.log('[notificar-gestor]', { etapa, corrida: corrida.id, status: resp.status, id: data?.id ?? null, erros: data?.errors ?? null })
    return NextResponse.json({ ok: resp.ok && !!data?.id })
  } catch (err) {
    console.error('[notificar-gestor] erro interno:', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
