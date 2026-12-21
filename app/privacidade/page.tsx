import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Política de Privacidade | RotaGenda',
  description: 'Quais dados o RotaGenda usa, para que servem e como pedir correção ou exclusão.',
}

// Texto baseado no que o sistema realmente faz. Ao ligar um serviço externo
// novo ou passar a guardar outro tipo de dado, atualizar esta página e a data.
const ATUALIZADA_EM = '21 de dezembro de 2026'
const WHATSAPP = 'https://wa.me/5595984143839?text=' +
  encodeURIComponent('Olá, tenho um pedido sobre os meus dados no RotaGenda.')

export default function PrivacidadePage() {
  return (
    <main className="min-h-dvh px-5 py-10" style={{ background: '#f0f0ec', color: '#26332f' }}>
      <article className="mx-auto w-full max-w-2xl bg-white rounded-2xl border border-gray-100 px-5 py-7 sm:px-9 sm:py-10">
        <p className="text-sm font-semibold" style={{ color: '#0F6E56' }}>RotaGenda</p>
        <h1 className="text-2xl font-bold mt-1" style={{ color: '#04342C' }}>Política de Privacidade</h1>
        <p className="text-sm text-gray-500 mt-1">Atualizada em {ATUALIZADA_EM}</p>

        <P>
          Esta página explica quais dados o RotaGenda usa, para que servem e como você pode pedir
          para corrigir ou apagar. Ela vale para o site rotagenda.com.br e para o sistema de
          agendamento, e segue a Lei Geral de Proteção de Dados (Lei 13.709/2018).
        </P>

        <H>Quem é responsável</H>
        <P>
          O RotaGenda é mantido por Rogério Reis. Para qualquer assunto sobre dados pessoais, fale
          pelo WhatsApp <A href={WHATSAPP}>(95) 98414-3839</A>.
        </P>
        <P>
          Quando uma empresa de transporte usa o RotaGenda para atender os passageiros dela, é a
          empresa que decide quais dados pedir e como usar. O RotaGenda guarda e processa esses
          dados em nome dela.
        </P>

        <H>Quais dados usamos</H>
        <Lista itens={[
          ['De quem contrata o sistema', 'nome, nome da empresa, telefone, e-mail, senha (guardada de forma criptografada) e situação da assinatura. Os dados do cartão são digitados na Kiwify e não passam pelo RotaGenda.'],
          ['De motoristas', 'nome, telefone, e-mail, veículo e placa e, se a empresa preencher, número e validade da CNH, foto de perfil, chave Pix e comprovantes de despesas.'],
          ['De passageiros e clientes', 'nome, telefone, endereços de embarque e destino, data e horário da viagem, valores, observações e, quando a viagem exige, documento e nomes dos acompanhantes.'],
          ['De quem visita o site e o cadastro', 'páginas vistas, cliques, tipo de aparelho, endereço IP, cookies e o anúncio ou link que trouxe a pessoa.'],
        ]} />

        <H>Para que usamos</H>
        <Lista itens={[
          ['Fazer o sistema funcionar', 'criar a conta, organizar agendamentos, avisar motoristas, emitir voucher, recibo e lista de passageiros, e controlar as finanças da empresa.'],
          ['Dar suporte e cobrar a assinatura', 'responder dúvidas e liberar ou suspender o acesso.'],
          ['Medir nossos anúncios', 'saber qual anúncio trouxe visitas e cadastros, e mostrar anúncios para pessoas com interesse parecido.'],
          ['Cumprir a lei', 'guardar registros quando houver obrigação legal ou para defesa em processos.'],
        ]} />

        <H>Anúncios e cookies</H>
        <P>
          O site usa o pixel da Meta (Facebook e Instagram), a etiqueta do Google Ads e a UTMify. No
          cadastro da empresa e nos botões de assinatura usamos somente o pixel da Meta. Quando o
          cadastro é concluído, nome, e-mail e telefone de quem se cadastrou são embaralhados por
          criptografia no próprio navegador e enviados à Meta, para ela reconhecer qual anúncio
          gerou aquele cadastro.
        </P>
        <P>
          <strong>Dados de passageiros não são enviados para anúncios.</strong> As telas de agenda,
          clientes, corridas e financeiro, e as páginas em que o passageiro faz a reserva, não têm
          pixel.
        </P>
        <P>
          Você pode bloquear ou apagar cookies nas configurações do navegador e ajustar os anúncios
          que vê nas configurações da sua conta do Facebook, do Instagram e do Google.
        </P>

        <H>Com quem compartilhamos</H>
        <P>Não vendemos dados pessoais. Usamos serviços de outras empresas para o sistema funcionar:</P>
        <Lista itens={[
          ['Supabase, Vercel e Hostinger', 'banco de dados e hospedagem.'],
          ['OneSignal e Resend', 'notificações no aparelho e envio de e-mails.'],
          ['Kiwify', 'pagamento da assinatura.'],
          ['Google Maps e Waze', 'abrir o endereço da viagem quando alguém toca no botão de rota.'],
          ['WhatsApp', 'enviar mensagens e documentos quando alguém toca no botão de envio.'],
          ['Gerador de QR Code (goqr.me)', 'criar a imagem do QR Code para pagamento por Pix.'],
          ['Meta, Google e UTMify', 'medição de anúncios, como explicado acima.'],
        ]} />
        <P>
          Alguns desses serviços guardam dados fora do Brasil. Também podemos entregar dados quando
          uma autoridade exigir por lei.
        </P>

        <H>Por quanto tempo guardamos</H>
        <P>
          Guardamos os dados enquanto a conta da empresa existir. Depois de um pedido de exclusão,
          apagamos o que não precisar ser mantido por obrigação legal ou para defesa em processos.
        </P>

        <H>Segurança</H>
        <P>
          O acesso exige senha, a conexão é criptografada e cada empresa vê somente os próprios
          dados. Nenhum sistema é totalmente livre de risco. Se acontecer um incidente que possa
          causar dano relevante, avisaremos as pessoas afetadas e a autoridade responsável.
        </P>

        <H>Seus direitos</H>
        <P>
          Você pode pedir para confirmar se temos dados seus, ver, corrigir, receber uma cópia ou
          apagar esses dados, e pode retirar uma autorização que tenha dado. Basta chamar no{' '}
          <A href={WHATSAPP}>WhatsApp</A>. Podemos pedir uma confirmação de identidade antes de
          atender.
        </P>
        <P>
          Se você é passageiro, faça o pedido primeiro à empresa de transporte que atendeu você. Se
          precisar, nós ajudamos a encaminhar. Você também pode reclamar à Autoridade Nacional de
          Proteção de Dados (ANPD).
        </P>

        <H>Mudanças nesta política</H>
        <P>
          Se algo mudar, a nova versão fica nesta página, com a data atualizada no topo.
        </P>
      </article>
    </main>
  )
}

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-bold mt-8" style={{ color: '#04342C' }}>{children}</h2>
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-base leading-relaxed mt-3">{children}</p>
}

function A({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline" style={{ color: '#0F6E56' }}>
      {children}
    </a>
  )
}

function Lista({ itens }: { itens: [string, string][] }) {
  return (
    <ul className="mt-3 flex flex-col gap-2.5 list-disc pl-5">
      {itens.map(([titulo, texto]) => (
        <li key={titulo} className="text-base leading-relaxed"><strong>{titulo}:</strong> {texto}</li>
      ))}
    </ul>
  )
}
