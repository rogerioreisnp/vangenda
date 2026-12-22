import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { cancelamentoValido } from '@/lib/emails-teste-gratis'

export const dynamic = 'force-dynamic'

function pagina(miolo: string, status = 200) {
  return new NextResponse(
    `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>RotaGenda</title></head>
<body style="margin:0;background:#f0f0ec;font-family:Arial,sans-serif;color:#1f2937;"><div style="max-width:420px;margin:60px auto;padding:24px;background:#fff;border-radius:16px;text-align:center;font-size:16px;line-height:1.5;">${miolo}</div></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  )
}

function pedidoValido(req: NextRequest): string | null {
  const id = req.nextUrl.searchParams.get('e') || ''
  const assinatura = req.nextUrl.searchParams.get('t') || ''
  return id && assinatura && cancelamentoValido(id, assinatura) ? id : null
}

// Só mostra o botão: leitores de e-mail abrem os links sozinhos para checar
// vírus, e isso não pode cancelar nada.
export async function GET(req: NextRequest) {
  if (!pedidoValido(req)) return pagina('<p>Este link não é válido.</p>', 400)
  return pagina(`<p>Quer parar de receber os e-mails do RotaGenda sobre o seu teste?</p>
<form method="post"><button style="width:100%;padding:14px;border:0;border-radius:10px;background:#0F6E56;color:#fff;font-size:16px;font-weight:bold;">Parar de receber</button></form>`)
}

export async function POST(req: NextRequest) {
  const id = pedidoValido(req)
  if (!id) return pagina('<p>Este link não é válido.</p>', 400)
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { error } = await supabase.from('empresas').update({ emails_cancelados_em: new Date().toISOString() }).eq('id', id)
  if (error) {
    console.error('[emails] falha ao cancelar:', error.message)
    return pagina('<p>Não deu certo agora. Tente de novo em alguns minutos.</p>', 500)
  }
  return pagina('<p><strong>Pronto.</strong> Você não vai mais receber esses e-mails.</p><p>Sua conta continua normal.</p>')
}
