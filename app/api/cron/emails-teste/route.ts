import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { assinarCancelamento, etapaDeHoje, montarEmail, type EmpresaEmTeste } from '@/lib/emails-teste-gratis'
import { URL_SISTEMA } from '@/lib/suporte'

/**
 * E-mails de acompanhamento de quem está no teste grátis. Roda 1x por dia.
 *
 * Só entra empresa com status 'trial': quem assina muda para 'ativo' e para
 * de receber no mesmo instante. Cada e-mail corresponde a um dia exato, então
 * rodar todo dia não repete; a chave de idempotência cobre duas execuções no
 * mesmo dia.
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Cadastros anteriores a esta data não entram na sequência. */
const CADASTROS_A_PARTIR_DE = '2026-12-21T03:00:00Z'
const MAXIMO_POR_DIA = 60
const espera = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET
  if (!segredo || req.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const chave = process.env.RESEND_API_KEY
  if (!chave) return NextResponse.json({ error: 'RESEND_API_KEY ausente' }, { status: 500 })

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const agora = new Date()

  const { data: empresas, error } = await supabase
    .from('empresas')
    .select('id, nome, tipo_operacao, trial_inicio, trial_fim, slug')
    .eq('status', 'trial')
    .is('emails_cancelados_em', null)
    .gte('trial_inicio', CADASTROS_A_PARTIR_DE)
    .gte('trial_fim', new Date(agora.getTime() - 8 * 24 * 60 * 60 * 1000).toISOString())
    .order('trial_inicio')
    .limit(500)
  if (error) {
    console.error('[emails-teste] empresas:', error.message)
    return NextResponse.json({ error: 'Falha ao buscar empresas' }, { status: 500 })
  }

  const enviados: Record<string, number> = {}
  let falhas = 0
  let total = 0

  for (const emp of empresas || []) {
    if (total >= MAXIMO_POR_DIA) { console.error('[emails-teste] limite do dia atingido'); break }
    const dados: EmpresaEmTeste = {
      id: emp.id, nome: emp.nome || '', nomeGestor: '', tipoOperacao: emp.tipo_operacao || 'transfer',
      trialInicio: emp.trial_inicio, trialFim: emp.trial_fim, temServico: false, temLink: !!emp.slug,
    }
    const etapa = etapaDeHoje(dados, agora)
    if (!etapa) continue

    const { data: gestores } = await supabase
      .from('gestores').select('nome, email').eq('empresa_id', emp.id).limit(1)
    const gestor = gestores?.[0]
    if (!gestor?.email) continue
    dados.nomeGestor = gestor.nome || ''

    if (etapa === 'comecar') {
      const { data: servicos, error: errServicos } = await supabase
        .from(dados.tipoOperacao === 'rota_fixa' ? 'rotas_empresa' : 'corridas_empresa')
        .select('id').eq('empresa_id', emp.id).limit(1)
      // Na dúvida, não dizer a quem já usa que ele ainda não começou.
      if (errServicos || servicos?.length) continue
    }

    const linkCancelar = `${URL_SISTEMA}/api/emails/cancelar?e=${emp.id}&t=${assinarCancelamento(emp.id)}`
    const { assunto, html } = montarEmail(etapa, dados, linkCancelar)
    total++
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `teste-${emp.id}-${etapa}`,
        },
        body: JSON.stringify({
          from: 'Rogério do RotaGenda <atendimento@rotagenda.com.br>',
          to: [gestor.email],
          subject: assunto,
          html,
          headers: {
            'List-Unsubscribe': `<${linkCancelar}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        }),
        signal: AbortSignal.timeout(8000),
      })
      if (resp.ok) enviados[etapa] = (enviados[etapa] || 0) + 1
      else { falhas++; console.error(`[emails-teste] "${etapa}" recusado:`, resp.status) }
    } catch (e) {
      falhas++
      console.error(`[emails-teste] "${etapa}" falhou:`, e instanceof Error ? e.name : 'erro')
    }
    // O Resend limita quantos pedidos aceita por segundo.
    await espera(550)
  }

  console.log('[emails-teste]', { enviados, falhas })
  return NextResponse.json({ ok: true, enviados, falhas })
}
