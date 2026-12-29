import { botao, limpo, moldura, primeiroNome, umaLinha } from './email-base'
import { formatarTelefoneWhatsApp } from './telefone'
import { linkSuporte, URL_SISTEMA, WHATSAPP_SUPORTE_VISIVEL } from './suporte'

export type NovoCadastro = {
  nomeEmpresa: string
  nomeGestor: string
  email: string
  telefone: string
  tipoOperacao: string
}

export function emailBoasVindas(c: NovoCadastro): { assunto: string; html: string } {
  const segundoPasso = c.tipoOperacao === 'rota_fixa' ? 'Crie sua primeira rota' : 'Crie sua primeira corrida'
  const passos = ['Cadastre um motorista', segundoPasso, 'Crie seu link de agendamento e mande para os clientes']
  const ajuda = linkSuporte(`Olá, Rogério! Acabei de me cadastrar no RotaGenda. Minha empresa é ${umaLinha(c.nomeEmpresa)}.`)
  const html = moldura(`<p style="margin:0 0 14px 0;">Olá, ${limpo(primeiroNome(c.nomeGestor))}!</p>
    <p style="margin:0 0 14px 0;">Aqui é o Rogério, do RotaGenda. A conta da <strong>${limpo(umaLinha(c.nomeEmpresa))}</strong> está pronta, e você tem 10 dias para testar tudo de graça.</p>
    <p style="margin:0 0 20px 0;">Guarde este e-mail. Ele tem o link para entrar quando você quiser.</p>
    ${botao('Entrar no RotaGenda', URL_SISTEMA, '#0F6E56', '#ffffff')}
    ${botao('Como instalar no celular', `${URL_SISTEMA}/instalar`, '#E1F5EE', '#085041')}
    <p style="margin:0 0 20px 0;font-size:14px;color:#4b5563;">Seu login é <strong>${limpo(c.email)}</strong>, com a senha que você criou.</p>
    <p style="margin:0 0 8px 0;font-weight:bold;color:#085041;">Para começar:</p>
    <ol style="margin:0 0 20px 0;padding-left:22px;">
      ${passos.map(p => `<li style="margin-bottom:6px;">${p}</li>`).join('')}
    </ol>
    <p style="margin:0 0 14px 0;">Ficou com dúvida ou quer ajuda para configurar? Me chame no WhatsApp <strong>${WHATSAPP_SUPORTE_VISIVEL}</strong>.</p>
    ${botao('Falar com o Rogério no WhatsApp', ajuda, '#FFC629', '#04342C')}
    <p style="margin:20px 0 0 0;">Um abraço,<br>Rogério</p>`, 'Você recebeu este e-mail porque criou uma conta no RotaGenda. Se preferir, também pode responder por aqui mesmo.')
  return { assunto: `${primeiroNome(c.nomeGestor)}, sua conta no RotaGenda está pronta`, html }
}

export function emailAvisoCadastro(c: NovoCadastro): { assunto: string; html: string } {
  const mensagem = `Olá, ${primeiroNome(c.nomeGestor)}! Tudo bem? Aqui é o Rogério, do RotaGenda. Vi que você acabou de cadastrar a ${umaLinha(c.nomeEmpresa)}. Que bom ter você com a gente!\n\nVou te enviar aqui 4 vídeos curtinhos, para você entender melhor o sistema. Assista na ordem e vá fazendo junto, que fica bem mais fácil.\n\nE já deixe o RotaGenda na tela do seu celular, igual a um aplicativo. O passo a passo está aqui:\n${URL_SISTEMA}/instalar\n\nQualquer coisa, pode me chamar aqui neste WhatsApp. Sou eu mesmo que te atendo. 🤝`
  const whats = `https://wa.me/${formatarTelefoneWhatsApp(c.telefone)}?text=${encodeURIComponent(mensagem)}`
  const linha = (rotulo: string, valor: string) =>
    `<p style="margin:0 0 8px 0;"><strong>${rotulo}:</strong> ${limpo(valor)}</p>`
  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"></head><body style="margin:0;padding:0;">
<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:20px;color:#1f2937;font-size:16px;line-height:1.5;">
  <p style="margin:0 0 14px 0;font-size:20px;font-weight:bold;color:#085041;">Novo cadastro no RotaGenda</p>
  ${linha('Nome', c.nomeGestor)}
  ${linha('Empresa', c.nomeEmpresa)}
  ${linha('Telefone', c.telefone)}
  ${linha('E-mail', c.email)}
  ${linha('Tipo', c.tipoOperacao === 'rota_fixa' ? 'Rota fixa' : 'Transfer')}
  <div style="height:12px;"></div>
  ${botao('Chamar no WhatsApp', whats, '#0F6E56', '#ffffff')}
  <p style="margin:0;font-size:13px;color:#6b7280;">A mensagem já abre escrita. É só conferir e enviar.</p>
</div>
</body></html>`
  return { assunto: `Novo cadastro: ${umaLinha(c.nomeEmpresa)}`, html }
}

/** Só no servidor. Nunca lança erro: e-mail não pode atrapalhar o cadastro. */
export async function enviarEmailsDoCadastro(c: NovoCadastro): Promise<void> {
  const chave = process.env.RESEND_API_KEY
  if (!chave) { console.error('[cadastro] RESEND_API_KEY ausente, e-mails não enviados'); return }

  const enviar = async (qual: string, de: string, para: string, corpo: { assunto: string; html: string }) => {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: de, to: [para], subject: corpo.assunto, html: corpo.html }),
        signal: AbortSignal.timeout(5000),
      })
      if (!resp.ok) console.error(`[cadastro] e-mail "${qual}" recusado:`, resp.status)
    } catch (e) {
      console.error(`[cadastro] e-mail "${qual}" falhou:`, e instanceof Error ? e.name : 'erro')
    }
  }

  const envios = [enviar('boas-vindas', 'Rogério do RotaGenda <atendimento@rotagenda.com.br>', c.email, emailBoasVindas(c))]
  // Quem recebe o aviso fica só na configuração da Vercel, não no código.
  const avisarPara = process.env.ADMIN_EMAIL
  if (avisarPara) envios.push(enviar('aviso', 'RotaGenda Avisos <alertas@rotagenda.com.br>', avisarPara, emailAvisoCadastro(c)))
  else console.error('[cadastro] ADMIN_EMAIL ausente, aviso de novo cadastro não enviado')
  await Promise.all(envios)
}
