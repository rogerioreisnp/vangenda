import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { agendarLembreteCorrida } from '@/lib/lembrete'
import { quemChamou } from '@/lib/quem-chamou'

/**
 * Agenda (ou reagenda/cancela) o lembrete pre-atendimento no OneSignal.
 * Item 1 da lista de notificacoes pedida por clientes via Rogerio.
 *
 * Chamado sempre que um atendimento e criado ou editado. Fluxo:
 *   1. Cancela o lembrete anterior, se existir (gestor pode ter mudado
 *      o horario ou trocado o motorista — o push antigo avisaria errado)
 *   2. Reagenda com o novo horario, se ainda fizer sentido
 *   3. Guarda o novo ID em corridas_empresa.onesignal_lembrete_id
 *
 * Usa send_after do OneSignal (entrega programada nativa) em vez de cron
 * de minuto em minuto — mais preciso e sem custo de infraestrutura.
 *
 * NAO agenda quando:
 *   - Atendimento cancelado, recusado ou ja concluido
 *   - Sem motorista atribuido (nao ha quem avisar)
 *   - O horario do lembrete ja passou (ex: atendimento criado 20 min antes
 *     de comecar, com lembrete configurado pra 60 min — nao adianta)
 *   - Falta mais de 30 dias (limite do OneSignal): o cron diario agenda
 *     quando a corrida entrar na janela
 */

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const { corrida_id } = await req.json()
    if (!corrida_id) {
      return NextResponse.json({ error: 'corrida_id obrigatório' }, { status: 400 })
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const quem = await quemChamou(req, supabase)
    if (!quem) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

    const { data: corrida } = await supabase
      .from('corridas_empresa')
      .select('empresa_id')
      .eq('id', corrida_id)
      .maybeSingle()
    if (corrida && !quem.empresas.includes(corrida.empresa_id)) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }

    return NextResponse.json(await agendarLembreteCorrida(supabase, corrida_id))
  } catch (err) {
    console.error('[agendar-lembrete] erro interno:', err)
    // Falha silenciosa pro client: lembrete e conveniencia, nao pode
    // travar o salvamento do atendimento.
    return NextResponse.json({ ok: true, agendado: false, motivo: 'erro interno' })
  }
}
