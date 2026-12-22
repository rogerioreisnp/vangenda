import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

/**
 * Lugares ocupados numa saida, para o link publico do motorista individual.
 * Devolve so o numero: quem agenda nao tem login e nao pode ler os
 * agendamentos dos outros passageiros.
 */
export async function POST(req: NextRequest) {
  try {
    const { rota_id, data, turno } = await req.json()
    if (!rota_id || !data || !turno) {
      return NextResponse.json({ error: 'Dados incompletos' }, { status: 400 })
    }
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    const { count, error } = await supabase
      .from('agendamentos')
      .select('id', { count: 'exact', head: true })
      .eq('rota_id', rota_id)
      .eq('data_viagem', data)
      .eq('turno', turno)
      .neq('status', 'cancelado')
    if (error) throw error
    return NextResponse.json({ ocupadas: count ?? 0 })
  } catch (err) {
    console.error('[agendar/vagas]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
