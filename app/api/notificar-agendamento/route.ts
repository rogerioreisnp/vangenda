import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { quemChamou } from '@/lib/quem-chamou'
import { trajeto } from '@/lib/tipo-servico'
import { escolherPedido, pedidosRecentes, JANELA_PEDIDO_MS } from '@/lib/pedido-recente'

/**
 * Avisa o gestor (empresa_id) ou o motorista individual (motorista_id) de um
 * pedido novo feito pelo link publico.
 *
 * Quem agenda pelo link nao tem login, entao a rota e aberta. Por isso ela NAO
 * usa os textos recebidos: so avisa se houver um pedido gravado ha poucos
 * minutos, e monta a mensagem com os dados do banco.
 *
 * Com `teste: true` exige login e avisa so a propria pessoa.
 */

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://vangenda.vercel.app'

/** Grupo e gravado como "Nome (1/3)", "Nome (2/3)"... e avisado uma vez so. */
const nomeBase = (n: string | null) => (n || '').replace(/ \(\d+\/\d+\)$/, '')

async function enviarPush(userId: string, titulo: string, corpo: string, caminho: string) {
  const response = await fetch('https://onesignal.com/api/v1/notifications', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Key ${process.env.ONESIGNAL_API_KEY}`,
    },
    body: JSON.stringify({
      app_id: process.env.ONESIGNAL_APP_ID,
      filters: [{ field: 'tag', key: 'motorista_id', relation: '=', value: userId }],
      headings: { pt: titulo, en: titulo },
      contents: { pt: corpo, en: corpo },
      url: `${APP_URL}${caminho}`,
    }),
  })
  const data = await response.json()
  console.log('[notificar-agendamento]', { destino: userId, status: response.status, id: data?.id ?? null, erros: data?.errors ?? null })
  return data
}

export async function POST(req: NextRequest) {
  if (!process.env.ONESIGNAL_APP_ID || !process.env.ONESIGNAL_API_KEY) {
    return NextResponse.json({ error: 'OneSignal não configurado' }, { status: 500 })
  }

  try {
    const { motorista_id, empresa_id, nome_cliente, nome_passageiro, data_viagem, teste } = await req.json()
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    if (teste) {
      const quem = await quemChamou(req, supabase)
      if (!quem) return NextResponse.json({ errors: ['Sessão expirada. Entre novamente.'] }, { status: 401 })
      const data = await enviarPush(
        quem.userId,
        '🔔 Notificação de teste',
        'Se você recebeu isso, as notificações do RotaGenda estão ativas ✅',
        empresa_id ? '/empresa/agendamentos/fretamentos' : '/dashboard/agenda',
      )
      return NextResponse.json({ ...data, _tag_value: quem.userId })
    }

    // ── Empresa: avisa o gestor ───────────────────────────────────────────────
    if (empresa_id) {
      const { data: linhas, error } = await supabase
        .from('corridas_empresa')
        .select('cliente_nome, origem, destino, created_at')
        .eq('empresa_id', empresa_id)
        .eq('status', 'pendente')
        .gte('created_at', new Date(Date.now() - JANELA_PEDIDO_MS).toISOString())
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error

      const pedido = escolherPedido(pedidosRecentes(linhas, l => l.created_at), l => nomeBase(l.cliente_nome), nome_cliente)
      if (!pedido) return NextResponse.json({ ok: false, motivo: 'nenhum pedido recente' })

      const { data: gestor } = await supabase
        .from('gestores')
        .select('user_id')
        .eq('empresa_id', empresa_id)
        .limit(1)
        .maybeSingle()
      if (!gestor?.user_id) return NextResponse.json({ ok: false, motivo: 'empresa sem gestor' })

      await enviarPush(
        gestor.user_id,
        '🚗 Nova solicitação!',
        `${nomeBase(pedido.cliente_nome) || 'Cliente'} solicitou: ${trajeto(pedido.origem, pedido.destino)}`,
        '/empresa/agendamentos/fretamentos',
      )
      return NextResponse.json({ ok: true })
    }

    // ── Motorista individual ──────────────────────────────────────────────────
    if (!motorista_id || !data_viagem) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const { data: linhas, error } = await supabase
      .from('agendamentos')
      .select('*')
      .eq('motorista_id', motorista_id)
      .eq('data_viagem', data_viagem)
      .limit(1000)
    if (error) throw error

    const informado = typeof nome_passageiro === 'string' ? nome_passageiro.replace(/ \(\+\d+\)$/, '') : null
    const pedido = escolherPedido(
      pedidosRecentes(linhas, (l: any) => l.created_at ?? l.criado_em),
      (l: any) => nomeBase(l.nome_passageiro),
      informado,
    ) as any
    if (!pedido) return NextResponse.json({ ok: false, motivo: 'nenhum pedido recente' })

    const total = Number(/ \(\d+\/(\d+)\)$/.exec(pedido.nome_passageiro || '')?.[1] || 1)
    const nome = nomeBase(pedido.nome_passageiro) + (total > 1 ? ` (+${total - 1})` : '')
    const dataFormatada = pedido.data_viagem.slice(0, 10).split('-').reverse().join('/')
    await enviarPush(
      motorista_id,
      '📅 Novo agendamento!',
      `${nome} agendou ${pedido.parada_origem} → ${pedido.parada_destino} — ${pedido.turno === 'ida' ? 'Ida' : 'Volta'} ${dataFormatada}`,
      '/dashboard/agenda',
    )
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[notificar-agendamento] erro interno:', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
