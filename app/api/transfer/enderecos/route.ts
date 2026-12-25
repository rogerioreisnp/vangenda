import { ehPorTempo } from '@/lib/tipo-servico'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { JANELA_PEDIDO_MS } from '@/lib/pedido-recente'

/**
 * Enderecos ja usados por um telefone, para o link publico das empresas.
 *
 * Quem agenda nao tem login. Por isso a tabela fica fechada e esta rota:
 *   - so lista para quem informa o telefone completo (DDD + numero);
 *   - so grava enderecos de um pedido que acabou de ser feito com ele.
 */
export async function POST(req: NextRequest) {
  try {
    const { empresa_id, telefone, salvar } = await req.json()
    const tel = String(telefone ?? '').trim()
    if (!empresa_id || tel.replace(/\D/g, '').length < 10) {
      return NextResponse.json({ enderecos: [] })
    }
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    if (!salvar) {
      const { data, error } = await supabase
        .from('enderecos_clientes')
        .select('endereco')
        .eq('empresa_id', empresa_id)
        .eq('telefone', tel)
        .order('contador', { ascending: false })
        .limit(20)
      if (error) throw error
      return NextResponse.json({ enderecos: (data || []).map(r => r.endereco) })
    }

    // Vem do banco, e nao de quem chamou: so entra endereco de pedido real.
    const { data: pedido, error: erroPedido } = await supabase
      .from('corridas_empresa')
      .select('origem, destino, tipo_servico')
      .eq('empresa_id', empresa_id)
      .eq('cliente_telefone', tel)
      .gte('created_at', new Date(Date.now() - JANELA_PEDIDO_MS).toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (erroPedido) throw erroPedido
    if (!pedido) return NextResponse.json({ ok: false })

    // Em Diária e Disposição a origem é o nome do serviço, não um endereço.
    const enderecos = Array.from(new Set([ehPorTempo(pedido.tipo_servico) ? '' : pedido.origem, pedido.destino].map(e => (e || '').trim()).filter(Boolean)))
    for (const endereco of enderecos) {
      const { data: existentes } = await supabase
        .from('enderecos_clientes')
        .select('id, contador')
        .eq('empresa_id', empresa_id)
        .eq('telefone', tel)
        .eq('endereco', endereco)
        .limit(1)
      const existente = existentes?.[0]
      const { error } = existente
        ? await supabase.from('enderecos_clientes').update({ contador: (existente.contador || 1) + 1 }).eq('id', existente.id)
        : await supabase.from('enderecos_clientes').insert({ empresa_id, telefone: tel, endereco, contador: 1 })
      if (error) throw error
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[transfer/enderecos]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
