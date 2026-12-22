import { createHmac, timingSafeEqual } from 'crypto'
import { botao, limpo, moldura, paragrafo as p, primeiroNome, umaLinha } from './email-base'
import { PLANOS_EMPRESA } from './planos-empresa'
import { linkSuporte, URL_SISTEMA } from './suporte'

export type EtapaEmail = 'comecar' | 'link' | 'terminando' | 'terminou' | 'pergunta'

export type EmpresaEmTeste = {
  id: string
  nome: string
  nomeGestor: string
  tipoOperacao: string
  trialInicio: string
  trialFim: string
  temServico: boolean
  temLink: boolean
}

const UM_DIA = 24 * 60 * 60 * 1000

/** Dia do calendário em Brasília, como número, para contar diferença de dias. */
function diaBrasilia(quando: Date): number {
  return Math.floor((quando.getTime() - 3 * 60 * 60 * 1000) / UM_DIA)
}

/** Último dia em que a pessoa ainda consegue usar o teste, em Brasília. */
function ultimoDia(trialFim: string): number {
  return diaBrasilia(new Date(new Date(trialFim).getTime() - 1))
}

/**
 * Qual e-mail a empresa recebe hoje, se algum. O começo conta do cadastro; o
 * fim conta do vencimento, para acompanhar quem ganhou dias a mais.
 */
export function etapaDeHoje(e: EmpresaEmTeste, agora: Date): EtapaEmail | null {
  const hoje = diaBrasilia(agora)
  const faltam = ultimoDia(e.trialFim) - hoje
  if (faltam === 2) return 'terminando'
  if (faltam === -1) return 'terminou'
  if (faltam === -6) return 'pergunta'
  if (faltam < 0) return null

  const usando = hoje - diaBrasilia(new Date(e.trialInicio))
  if (usando === 2 && !e.temServico) return 'comecar'
  if (usando === 5 && !e.temLink) return 'link'
  return null
}

const reais = (n: number) => `R$ ${n.toFixed(2).replace('.', ',')}`
const verde = (texto: string, href: string) => botao(texto, href, '#0F6E56', '#ffffff')
const amarelo = (texto: string, href: string) => botao(texto, href, '#FFC629', '#04342C')

export function montarEmail(etapa: EtapaEmail, e: EmpresaEmTeste, linkCancelar: string): { assunto: string; html: string } {
  const nome = primeiroNome(e.nomeGestor)
  const empresa = `<strong>${limpo(umaLinha(e.nome))}</strong>`
  const rotaFixa = e.tipoOperacao === 'rota_fixa'
  const whats = (msg: string) => linkSuporte(`Olá, Rogério! ${msg} Minha empresa é ${umaLinha(e.nome)}.`)
  const { mensal, semestral, anual } = PLANOS_EMPRESA
  const planos = `
    ${verde(`Plano anual: ${reais(anual.porMes)} por mês`, anual.kiwifyUrl)}
    ${p(`<span style="font-size:14px;">São ${reais(anual.preco)} por ano. Se preferir: <a href="${semestral.kiwifyUrl}" style="color:#0F6E56;">semestral, ${reais(semestral.preco)}</a> ou <a href="${mensal.kiwifyUrl}" style="color:#0F6E56;">mensal, ${reais(mensal.preco)}</a>. Na hora de pagar, use o mesmo e-mail do seu cadastro, para a liberação ser automática.</span>`)}`

  let assunto: string
  let corpo: string

  switch (etapa) {
    case 'comecar':
      assunto = `${nome}, você não precisa fazer isso sozinho`
      corpo = `
    ${p('Quem tem uma empresa de transporte conhece bem essa rotina. O celular não para. É cliente pedindo horário, motorista perguntando endereço, e você tentando lembrar se aquele serviço já foi pago.')}
    ${p('No fim do dia, o trabalho acabou, mas a cabeça continua ligada: <em>"será que esqueci alguma coisa?"</em>')}
    ${p('Foi para tirar esse peso das suas costas que o RotaGenda existe.')}
    ${p(`Vi que você criou a conta da ${empresa}, mas ainda não cadastrou ${rotaFixa ? 'nenhuma rota' : 'nenhum serviço'}. Eu entendo. A correria não deixa, e mexer em coisa nova dá um friozinho na barriga.`)}
    ${p(`Mas só dá para saber se algo é bom para a nossa empresa quando a gente testa. Por isso, te faço um convite: <strong>cadastre ${rotaFixa ? 'uma única rota, uma de verdade' : 'um único serviço, um de verdade'}.</strong> E veja como é ter tudo no lugar.`)}
    ${p('Se travar em qualquer parte, me chame. Eu faço esse primeiro junto com você.')}
    ${amarelo('Quero ajuda para começar', whats('Quero ajuda para começar no RotaGenda.'))}
    ${verde('Entrar no RotaGenda', URL_SISTEMA)}`
      break
    case 'link':
      assunto = 'O cliente chamou, e você estava dirigindo'
      corpo = `
    ${p('Já aconteceu com você? O cliente manda mensagem, você está na estrada e só consegue responder horas depois. Às vezes, ele já fechou com outro.')}
    ${p('Dói, porque não faltou qualidade no seu serviço. Faltou braço.')}
    ${p('Agora imagine diferente: o cliente abre o seu link, preenche os dados da viagem, e o pedido fica esperando no seu painel. Você confere quando puder, com calma.')}
    ${p('Seu cliente vê uma empresa organizada. E você dirige tranquilo.')}
    ${p('Crie seu link hoje e mande para um cliente de confiança. Se quiser, eu te ajudo a montar.')}
    ${verde('Criar meu link', `${URL_SISTEMA}/empresa/configuracoes`)}
    ${amarelo('Quero ajuda para montar', whats('Quero ajuda para criar meu link de agendamento.'))}`
      break
    case 'terminando': {
      const data = new Date(ultimoDia(e.trialFim) * UM_DIA).toISOString().slice(0, 10).split('-').reverse().slice(0, 2).join('/')
      assunto = `${nome}, antes que o seu teste termine`
      corpo = `
    ${p(`Seu teste vai até <strong>${data}</strong>, e eu queria falar com você antes disso.`)}
    ${p('Você já carrega muita coisa: os clientes, os motoristas, as contas, a família que depende desse trabalho. A organização da empresa não precisa ser mais um peso.')}
    ${p('Se o RotaGenda te ajudou nesses dias, continue com ele:')}
    ${planos}
    ${p('E se não conseguiu testar direito, me fale com sinceridade. Prefiro te ajudar a ver funcionando do que te ver decidir na dúvida.')}
    ${amarelo('Falar com o Rogério', whats('Meu teste está terminando e quero conversar.'))}`
      break
    }
    case 'terminou':
      assunto = 'Guardei tudo para você'
      corpo = `
    ${p('Seu teste terminou, mas fique tranquilo: tudo o que você cadastrou continua guardado.')}
    ${p('Você deu um passo que muita gente adia, que é parar para cuidar da própria empresa. Eu não queria que ele se perdesse na correria.')}
    ${p('Se quiser seguir, é só escolher um plano e continuar de onde parou:')}
    ${planos}
    ${p('Se faltou tempo ou algo deu errado, <strong>me chame antes de desistir.</strong> A gente conversa e acha um jeito.')}
    ${amarelo('Conversar com o Rogério', whats('Meu teste terminou e quero conversar.'))}`
      break
    case 'pergunta':
      assunto = 'Posso te pedir uma coisa?'
      corpo = `
    ${p('Este é meu último e-mail sobre o seu teste, e não é para vender nada.')}
    ${p('Queria só te ouvir: <strong>o que faltou para o RotaGenda ajudar a sua empresa?</strong> Foi o tempo, o preço, alguma dificuldade?')}
    ${p('Responda com sinceridade, mesmo que seja uma linha. Sua resposta me ajuda a melhorar o sistema para quem vive essa mesma rotina.')}
    ${p(`E, se um dia precisar, a porta continua aberta. Desejo muito sucesso para a ${empresa}.`)}`
      break
  }

  const html = moldura(
    `${p(`Olá, ${limpo(nome)}!`)}${corpo}
    <p style="margin:20px 0 0 0;">Um abraço,<br>Rogério</p>`,
    `Você recebeu este e-mail porque está testando o RotaGenda. <a href="${limpo(linkCancelar)}" style="color:#6b7280;">Não quero mais receber</a>.`
  )
  return { assunto, html }
}

// ── Link de "não quero mais receber" ────────────────────────────────────
// Assinado, para ninguém cancelar os e-mails de outra empresa.

export function assinarCancelamento(empresaId: string): string {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(`cancelar-emails:${empresaId}`).digest('hex')
}

export function cancelamentoValido(empresaId: string, assinatura: string): boolean {
  const certa = Buffer.from(assinarCancelamento(empresaId))
  const veio = Buffer.from(assinatura)
  return certa.length === veio.length && timingSafeEqual(certa, veio)
}
