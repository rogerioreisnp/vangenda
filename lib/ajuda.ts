import { URL_SISTEMA } from '@/lib/suporte'

// Conteúdo da central de ajuda do gestor. Os nomes entre aspas nas respostas
// são os textos dos botões nas telas: se mudar um botão, mude aqui também.

export type TipoAjuda = 'transfer' | 'rota_fixa'

export type Duvida = {
  id: string
  tema: string
  pergunta: string
  passos: string[]
  /** Resposta em texto corrido, sem numerar como passo a passo. */
  semNumero?: boolean
  dica?: string
  /** Outras formas de o cliente escrever a mesma dúvida. */
  busca?: string
  /** Sem valor: aparece para os dois tipos de empresa. */
  so?: TipoAjuda
  link?: { href: string; texto: string }
  /** Mensagem pronta para o gestor mandar ao motorista. */
  enviarMotorista?: string
}

export const TEMAS: { id: string; nome: string; emoji: string; so?: TipoAjuda }[] = [
  { id: 'instalar', nome: 'Instalar e entrar', emoji: '📲' },
  { id: 'motoristas', nome: 'Motoristas', emoji: '🚗' },
  { id: 'corridas', nome: 'Corridas', emoji: '📋', so: 'transfer' },
  { id: 'passageiros', nome: 'Passageiros e encomendas', emoji: '📋', so: 'rota_fixa' },
  { id: 'rotas', nome: 'Rotas', emoji: '🛣️' },
  { id: 'link', nome: 'Link para clientes', emoji: '🔗' },
  { id: 'documentos', nome: 'Voucher, recibo e relatórios', emoji: '📄', so: 'transfer' },
  { id: 'financeiro', nome: 'Financeiro', emoji: '💰' },
  { id: 'conta', nome: 'Plano e minha empresa', emoji: '⚙️' },
]

const LINK_MOTORISTA = `${URL_SISTEMA}/motorista/instalar`

export const DUVIDAS: Duvida[] = [
  // ── Instalar e entrar ──
  {
    id: 'instalar-gestor', tema: 'instalar',
    pergunta: 'Como instalo o aplicativo no meu celular?',
    busca: 'baixar app play store loja icone tela inicial android iphone atalho download',
    passos: [
      'Toque no botão "Ver passo a passo" aqui embaixo.',
      'Escolha o seu aparelho: Android ou iPhone.',
      'Siga os passos da tela. Leva menos de 1 minuto.',
      'Depois, abra sempre pelo ícone do RotaGenda.',
    ],
    dica: 'O RotaGenda não fica na Play Store nem na App Store. Ele é instalado direto pelo navegador.',
    link: { href: '/instalar', texto: 'Ver passo a passo' },
  },
  {
    id: 'instalar-motorista', tema: 'instalar',
    pergunta: 'Como o motorista instala o aplicativo dele?',
    busca: 'baixar app motorista link celular icone mandar enviar rg motorista',
    passos: [
      'Primeiro, cadastre o motorista em "Motoristas", com e-mail e senha.',
      'Toque em "Enviar link ao motorista" aqui embaixo e escolha o contato dele no WhatsApp.',
      'O motorista abre o link no celular dele e segue o passo a passo.',
      'Ele entra com o e-mail e a senha que você cadastrou.',
    ],
    dica: 'O motorista não precisa criar conta. Quem faz o cadastro dele é você.',
    enviarMotorista: `Olá! Instale o aplicativo do motorista do RotaGenda por este link: ${LINK_MOTORISTA}\n\nDepois, entre com o e-mail e a senha que vou te passar.`,
  },
  {
    id: 'mesmo-link', tema: 'instalar', semNumero: true,
    pergunta: 'O link do motorista é o mesmo que o meu?',
    busca: 'diferente igual gestor cliente passageiro qual link instalar',
    passos: [
      'Não. São três links diferentes, um para cada pessoa.',
      'Você, gestor: usa o RotaGenda completo, com agenda, financeiro e configurações.',
      'Motorista: tem um aplicativo só dele, que não mostra o financeiro da empresa.',
      'Seu cliente: não instala nada. Ele só abre o seu link de agendamento.',
    ],
    dica: 'Não passe o seu e-mail e a sua senha ao motorista. Cadastre um acesso para ele em "Motoristas".',
    enviarMotorista: `Olá! Este é o link do aplicativo do motorista do RotaGenda: ${LINK_MOTORISTA}`,
  },
  {
    id: 'computador', tema: 'instalar', semNumero: true,
    pergunta: 'Posso usar no computador?',
    busca: 'notebook pc desktop navegador dois aparelhos',
    passos: [
      `Sim. No computador, abra o navegador e entre em ${URL_SISTEMA.replace('https://', '')}`,
      'Use o mesmo e-mail e a mesma senha do celular.',
      'Tudo o que você faz em um aparece no outro.',
    ],
  },
  {
    id: 'senha', tema: 'instalar',
    pergunta: 'Esqueci a minha senha. E agora?',
    busca: 'recuperar trocar redefinir nao consigo entrar login acesso',
    passos: [
      'Na tela de entrada, toque em "Esqueci minha senha".',
      'Digite o e-mail da sua conta.',
      'Abra o e-mail que vai chegar e toque no link para criar a senha nova.',
    ],
    dica: 'Se o e-mail não chegar em alguns minutos, olhe também na caixa de spam.',
  },
  {
    id: 'avisos', tema: 'instalar',
    pergunta: 'Como ligo os avisos no celular?',
    busca: 'notificacao notificacoes nao chega alerta sino som lembrete',
    passos: [
      'Instale o aplicativo e abra pelo ícone.',
      'Vá em "Painel".',
      'No aviso que aparece no topo, toque em "Ligar avisos".',
      'Quando o celular perguntar, toque em "Permitir".',
    ],
    dica: 'Cada pessoa precisa ligar os avisos no próprio celular.',
    link: { href: '/empresa', texto: 'Ir para o Painel' },
  },

  // ── Motoristas ──
  {
    id: 'cadastrar-motorista', tema: 'motoristas',
    pergunta: 'Como cadastro um motorista?',
    busca: 'adicionar novo funcionario parceiro email veiculo placa',
    passos: [
      'No menu de baixo, toque em "Motoristas".',
      'Toque em "+ Adicionar motorista".',
      'Preencha o nome. Se quiser, coloque também telefone, CNH e veículo.',
      'Para ele usar o aplicativo, preencha o e-mail e uma senha com 6 caracteres ou mais. No transfer isso é opcional: marque "Dar acesso ao aplicativo".',
      'Toque em "Adicionar motorista" no fim da tela.',
    ],
    dica: 'Anote o e-mail e a senha: é com eles que o motorista entra no aplicativo.',
    link: { href: '/empresa/motoristas', texto: 'Ir para Motoristas' },
  },
  {
    id: 'motorista-sem-acesso', tema: 'motoristas', so: 'transfer',
    pergunta: 'O motorista precisa ter acesso ao aplicativo?',
    busca: 'login senha email obrigatorio freelancer contratado diarista parceiro sem acesso fixo',
    passos: [
      'Não é obrigatório. Para cadastrar, basta o nome.',
      'Motorista fixo: vale a pena dar acesso. Ele recebe os avisos e marca início, embarque e fim pelo celular.',
      'Motorista contratado só de vez em quando: pode ficar sem acesso. Você envia a ficha pelo WhatsApp e marca o início e o fim.',
      'Para dar acesso depois: em "Motoristas", toque em "Editar", marque "Dar acesso ao aplicativo", preencha e-mail e senha e salve.',
    ],
    dica: 'Use um e-mail do próprio motorista. O e-mail da sua conta não serve.',
    link: { href: '/empresa/motoristas', texto: 'Ir para Motoristas' },
  },
  {
    id: 'cadastrar-veiculos', tema: 'motoristas', so: 'transfer',
    pergunta: 'Como cadastro os veículos da empresa?',
    busca: 'carro van onibus frota placa adicionar limite varios trocar veiculo freelancer foto imagem',
    passos: [
      'No menu de baixo, toque em "Motoristas" e depois na aba "Veículos".',
      'Escreva o nome do veículo, a placa, a cor e quantos lugares ele tem.',
      'Em "Tipo de veículo", escolha van, blindado, ônibus ou outro. É opcional.',
      'Se quiser, coloque uma foto por fora e uma por dentro. Elas saem no voucher do cliente.',
      'Toque em "+ Adicionar veículo". Não tem limite.',
      'Ao criar um atendimento, escolha o motorista e o veículo.',
      'O voucher e a ficha enviada ao cliente já saem com o motorista, o veículo e os lugares.',
    ],
    dica: 'Para trocar o carro depois, abra a ficha do atendimento e escolha outro na parte do motorista.',
    link: { href: '/empresa/veiculos', texto: 'Ir para Veículos' },
  },
  {
    id: 'senha-motorista', tema: 'motoristas',
    pergunta: 'O motorista esqueceu a senha. Como troco?',
    busca: 'redefinir nao consegue entrar login acesso motorista',
    passos: [
      'Toque em "Motoristas" no menu de baixo.',
      'Toque em "Editar" no nome dele.',
      'Digite a senha nova em "Nova senha".',
      'Toque em "Salvar alterações" e passe a senha nova para ele.',
    ],
    link: { href: '/empresa/motoristas', texto: 'Ir para Motoristas' },
  },
  {
    id: 'motorista-saiu', tema: 'motoristas',
    pergunta: 'O motorista saiu da empresa. O que faço?',
    busca: 'excluir apagar remover inativar demitir desligar reativar',
    passos: [
      'Toque em "Motoristas" no menu de baixo.',
      'Toque em "Inativar" no nome dele.',
      'Ele vai para a lista de "Inativos", e o histórico continua guardado.',
    ],
    dica: 'Se ele voltar, é só tocar em "Reativar".',
    link: { href: '/empresa/motoristas', texto: 'Ir para Motoristas' },
  },
  {
    id: 'repasse-cadastro', tema: 'motoristas', so: 'transfer',
    pergunta: 'Como defino quanto o motorista recebe?',
    busca: 'repasse porcentagem comissao percentual parceiro valor combinado',
    passos: [
      'Em "Motoristas", toque em "Editar" no nome dele.',
      'Em "Modo de repasse", escolha porcentagem ou valor combinado.',
      'Na porcentagem, o sistema calcula o repasse sozinho em cada atendimento.',
      'No valor combinado, você digita o valor a cada atendimento.',
      'Toque em "Salvar alterações".',
    ],
    link: { href: '/empresa/motoristas', texto: 'Ir para Motoristas' },
  },

  // ── Corridas (transfer) ──
  {
    id: 'nova-corrida', tema: 'corridas', so: 'transfer',
    pergunta: 'Como crio uma corrida?',
    busca: 'novo atendimento agendar agendamento transfer servico reserva cadastrar',
    passos: [
      'No menu de baixo, toque em "Corridas".',
      'Toque em "+ Novo atendimento".',
      'Preencha origem, destino, data, horário, cliente e valor.',
      'Escolha o motorista, se já souber quem vai.',
      'Confirme no botão do fim da tela.',
    ],
    link: { href: '/empresa/agendamentos/fretamentos?nova=1', texto: 'Criar uma corrida' },
  },
  {
    id: 'nome-servico', tema: 'corridas', so: 'transfer',
    pergunta: 'Como coloco um nome no serviço?',
    busca: 'titulo nome evento show banda identificar topico',
    passos: [
      'Ao criar ou editar o atendimento, preencha "Nome do serviço", no começo da tela.',
      'Salve. O nome aparece na lista, na ficha, no voucher e no recibo.',
    ],
    dica: 'O motorista também vê este nome. Não escreva nele o que só a empresa deve saber.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'varios-veiculos', tema: 'corridas', so: 'transfer',
    pergunta: 'Como coloco vários veículos no mesmo serviço?',
    busca: 'duas tres vans mais de um carro grupo evento banda comboio adicionar veiculo',
    passos: [
      'Crie o atendimento normalmente, com o primeiro veículo.',
      'Depois do preço, toque em "+ Adicionar outro veículo".',
      'Escolha motorista, veículo e preço. Se o horário, o local ou o repasse for outro, abra "Mais detalhes".',
      'Repita para quantos veículos precisar e confirme.',
      'Na lista, eles aparecem juntos, com o valor total. Cada motorista vê só o serviço dele.',
    ],
    dica: 'Para incluir depois, abra a ficha e toque em "+ Adicionar outro veículo a este serviço". Ao cancelar, você escolhe se é só um veículo ou todos.',
    link: { href: '/empresa/agendamentos/fretamentos?nova=1', texto: 'Criar um atendimento' },
  },
  {
    id: 'van-cargo', tema: 'corridas', so: 'transfer',
    pergunta: 'Como uso uma van cargo (furgão)?',
    busca: 'carga furgao bagagem equipamento instrumentos som malas sem passageiro',
    passos: [
      'Em "Motoristas", na aba "Veículos", cadastre a van com o tipo "Van cargo (furgão)".',
      'No atendimento, escolha o motorista e esse veículo.',
      'No lugar do passageiro, escreva o que vai ser levado.',
      'Salve. O motorista vê a carga no aplicativo.',
    ],
    link: { href: '/empresa/veiculos', texto: 'Ir para Veículos' },
  },
  {
    id: 'segundo-motorista', tema: 'corridas', so: 'transfer',
    pergunta: 'Como coloco dois motoristas na mesma viagem?',
    busca: 'segundo 2 dois motoristas revezar viagem longa diaria freelance repasse',
    passos: [
      'No atendimento, escolha o motorista principal.',
      'Toque em "+ Adicionar 2º motorista (opcional)".',
      'Escolha o nome e digite o valor dele.',
      'Salve. O nome sai na ficha e no voucher.',
      'O pagamento de cada um fica separado em "Financeiro", na aba "Repasse".',
    ],
    dica: 'Quem inicia e finaliza a viagem no aplicativo é o motorista principal.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'ida-volta', tema: 'corridas', so: 'transfer',
    pergunta: 'Como faço uma corrida de ida e volta?',
    busca: 'retorno duas viagens valor unico total dividido',
    passos: [
      'Ao criar o atendimento, ligue a opção "Ida e volta?".',
      'Preencha a data e o horário do retorno.',
      'Se a volta tiver outro motorista, escolha em "Motorista da volta".',
      'No tipo "Viagem", digite um valor só, da viagem inteira. Nos outros tipos, há um valor para a ida e outro para a volta.',
      'O sistema cria os dois atendimentos, ligados um ao outro.',
    ],
    dica: 'Dá para cancelar só a ida ou só a volta, sem mexer na outra.',
  },
  {
    id: 'mandar-ficha', tema: 'corridas', so: 'transfer',
    pergunta: 'Como mando a corrida para o motorista?',
    busca: 'enviar ficha whatsapp atribuir motorista avisar',
    passos: [
      'Em "Corridas", toque em "Ver ficha" no atendimento.',
      'Em "Motorista do atendimento", escolha o motorista.',
      'Se o atendimento estiver pendente, toque em "Mover para Confirmada".',
      'Toque em "Enviar ficha ao motorista". O WhatsApp abre com tudo escrito.',
    ],
    dica: 'O atendimento também aparece no aplicativo do motorista.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'responsavel-motorista', tema: 'corridas', so: 'transfer',
    pergunta: 'Como mostro o responsável ao motorista?',
    busca: 'solicitante responsavel contato nome telefone aparecer ficha motorista voucher quem contratou',
    passos: [
      'No menu de baixo, toque em "Config.".',
      'Em "Responsável para o motorista", marque a opção.',
      'Toque em "Salvar alterações" no fim da página.',
      'O nome e o telefone do solicitante (responsável) passam a aparecer na ficha, no voucher do motorista e no aplicativo dele.',
    ],
    dica: 'A opção vem desligada. Deixe assim se você não quer que o motorista tenha o contato de quem contratou.',
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },
  {
    id: 'iniciar-finalizar', tema: 'corridas', so: 'transfer',
    pergunta: 'Como inicio e finalizo um atendimento?',
    busca: 'km quilometragem concluir terminar andamento status concluida',
    passos: [
      'Abra a ficha do atendimento confirmado.',
      'Digite o KM inicial e toque em "Iniciar atendimento".',
      'Quando o serviço acabar, digite o KM final.',
      'Toque em "Finalizar atendimento".',
    ],
    dica: 'Se o botão estiver apagado, veja se falta escolher o motorista ou informar o KM.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'acompanhar-servico', tema: 'corridas', so: 'transfer',
    pergunta: 'Como acompanho o serviço do motorista?',
    busca: 'iniciou embarcou finalizou embarque passageiro status aviso andamento horario acompanhar',
    passos: [
      'No aplicativo, o motorista toca em "Iniciar atendimento", "Passageiro embarcou" e "Finalizar atendimento".',
      'A cada toque, você recebe um aviso no celular.',
      'Para ver os horários, abra a ficha do atendimento em Corridas.',
      'Deixe a tela aberta: ela se atualiza sozinha em até 30 segundos.',
    ],
    dica: 'Para receber os avisos, eles precisam estar ligados no seu celular. O botão de embarque é opcional: sem ele o motorista também consegue finalizar.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'cancelar-corrida', tema: 'corridas', so: 'transfer',
    pergunta: 'Como cancelo ou apago uma corrida?',
    busca: 'excluir remover desmarcar reativar lixeira',
    passos: [
      'Abra a ficha do atendimento.',
      'Toque em "Cancelar" para cancelar e guardar os dados. Depois dá para reativar.',
      'Toque na lixeira para apagar de vez. Isso não tem volta.',
    ],
    dica: 'Na dúvida, cancele em vez de apagar.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'duplicar', tema: 'corridas', so: 'transfer',
    pergunta: 'Dá para repetir uma corrida sem digitar tudo?',
    busca: 'duplicar copiar igual mesma novamente',
    passos: [
      'Abra a ficha do atendimento que você quer repetir.',
      'Toque em "Duplicar".',
      'Mude a data e o que mais precisar, e confirme.',
    ],
    dica: 'A corrida original não muda.',
  },
  {
    id: 'nao-acho-corrida', tema: 'corridas', so: 'transfer',
    pergunta: 'Não encontro uma corrida. Onde ela está?',
    busca: 'sumiu desapareceu procurar buscar filtro antiga',
    passos: [
      'Em "Corridas", toque em "Ver todos".',
      'Confira se o filtro de situação está em "Todas".',
      'Para corridas antigas, escolha o período, como "Mês passado" ou "Personalizado".',
    ],
    link: { href: '/empresa/agendamentos/fretamentos?todos=1', texto: 'Ver todas as corridas' },
  },

  // ── Passageiros e encomendas (rota fixa) ──
  {
    id: 'agendar-passageiro', tema: 'passageiros', so: 'rota_fixa',
    pergunta: 'Como agendo um passageiro?',
    busca: 'novo agendamento passagem reserva marcar viagem',
    passos: [
      'No menu de baixo, toque em "Agendamentos".',
      'Toque em "Agendamento de passageiros e encomendas".',
      'Toque no dia da viagem, no calendário.',
      'Toque em "+ Agendar passageiro neste dia".',
      'Preencha a rota, o nome, o embarque e o desembarque, e salve.',
    ],
    link: { href: '/dashboard/agenda', texto: 'Abrir a agenda' },
  },
  {
    id: 'sem-rota-dia', tema: 'passageiros', so: 'rota_fixa',
    pergunta: 'Aparece "Sem rota neste dia". O que faço?',
    busca: 'nao consigo agendar bloqueado dias operacao trabalho',
    passos: [
      'Isso acontece quando nenhuma rota roda naquele dia da semana.',
      'Toque em "Rotas" no menu de baixo e depois em "Editar" na sua rota.',
      'Em "Dias de operação", marque os dias em que ela roda.',
      'Confira se "Rota ativa" está ligada e salve.',
    ],
    link: { href: '/empresa/rotas', texto: 'Ir para Rotas' },
  },
  {
    id: 'lista-passageiros', tema: 'passageiros', so: 'rota_fixa',
    pergunta: 'Como tiro a lista de passageiros do dia?',
    busca: 'pdf imprimir relacao nomes fiscalizacao',
    passos: [
      'Abra a agenda e toque no dia da viagem.',
      'Toque em "Gerar lista de passageiros (PDF)".',
      'Escolha o turno e confira os dados da empresa e da viagem.',
      'Gere o PDF.',
    ],
    dica: 'O botão só aparece quando já tem passageiro agendado no dia.',
    link: { href: '/dashboard/agenda', texto: 'Abrir a agenda' },
  },
  {
    id: 'editar-passageiro', tema: 'passageiros', so: 'rota_fixa',
    pergunta: 'Como mudo ou apago um agendamento?',
    busca: 'editar trocar data cancelar excluir remover passageiro corrida viagem passagem',
    passos: [
      'Abra a agenda e toque no dia da viagem.',
      'Toque no nome do passageiro.',
      'Toque em "Editar agendamento" ou em "Apagar agendamento".',
    ],
    link: { href: '/dashboard/agenda', texto: 'Abrir a agenda' },
  },
  {
    id: 'encomenda', tema: 'passageiros', so: 'rota_fixa',
    pergunta: 'Como registro uma encomenda?',
    busca: 'pacote entrega caixa volume',
    passos: [
      'Abra a agenda e toque no dia da entrega.',
      'Toque em "Agendar encomenda neste dia".',
      'Preencha os dados e salve.',
      'Quando entregar, toque em "Concluir" na encomenda.',
    ],
    link: { href: '/dashboard/agenda', texto: 'Abrir a agenda' },
  },
  {
    id: 'fretamento', tema: 'passageiros', so: 'rota_fixa',
    pergunta: 'Como agendo um fretamento ou uma excursão?',
    busca: 'viagem fechada grupo igreja empresa carro fechado',
    passos: [
      'No menu de baixo, toque em "Agendamentos".',
      'Toque em "Fretamentos".',
      'Toque em "+ Novo atendimento".',
      'Escolha o tipo de serviço, preencha os dados e confirme.',
    ],
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Fretamentos' },
  },

  // ── Rotas ──
  {
    id: 'criar-rota-fixa', tema: 'rotas', so: 'rota_fixa',
    pergunta: 'Como crio uma rota?',
    busca: 'nova linha cidade parada horario saida preco trecho',
    passos: [
      'No menu de baixo, toque em "Rotas" e depois em "+ Nova rota".',
      'Dê um nome, como "São Paulo → Campinas".',
      'Em "Saídas desta rota", adicione os horários.',
      'Marque os dias de operação.',
      'Adicione as paradas e coloque o preço de cada trecho.',
      'Salve no fim da tela.',
    ],
    dica: 'Sem uma saída cadastrada, o passageiro não consegue agendar pelo link.',
    link: { href: '/empresa/rotas', texto: 'Ir para Rotas' },
  },
  {
    id: 'porta-a-porta', tema: 'rotas', so: 'rota_fixa',
    pergunta: 'Como cobro a mais para buscar em casa?',
    busca: 'porta a porta deixar endereco taxa adicional',
    passos: [
      'Em "Rotas", toque em "Editar" na sua rota.',
      'O modo de endereço precisa ser "Paradas fixas".',
      'Ligue a opção "Buscar / deixar na porta".',
      'Coloque quanto cobra a mais para buscar e para deixar em casa.',
      'Salve no fim da tela.',
    ],
    link: { href: '/empresa/rotas', texto: 'Ir para Rotas' },
  },
  {
    id: 'criar-rota-transfer', tema: 'rotas', so: 'transfer',
    pergunta: 'Para que servem as rotas?',
    busca: 'criar nova rota trecho preco aeroporto hotel tabela diaria servico salvar pronto',
    passos: [
      'Elas guardam os trechos que você mais faz, como aeroporto e hotel.',
      'Toque em "Rotas" no menu de baixo e depois em "+ Adicionar rota ou serviço".',
      'Para um trajeto, preencha a origem, o destino e, se quiser, o preço.',
      'Para uma diária, toque em "Diária ou serviço" e escreva só o nome e o valor.',
      'Ao criar um atendimento, escolha a rota e os dados já vêm preenchidos.',
    ],
    dica: 'Se o preço muda para cada cliente, deixe em branco. Assim ele não aparece no seu link.',
    link: { href: '/empresa/rotas', texto: 'Ir para Rotas' },
  },

  // ── Link para clientes ──
  {
    id: 'meu-link', tema: 'link',
    pergunta: 'Como crio o meu link de agendamento?',
    busca: 'personalizado cliente agendar sozinho site instagram bio compartilhar slug',
    passos: [
      'No menu de baixo, toque em "Config.".',
      'Em "Personalização", preencha "Link personalizado" com um nome curto.',
      'Toque em "Salvar alterações" no fim da página.',
      'Volte ao campo do link e toque em "Copiar".',
      'Mande aos clientes pelo WhatsApp ou coloque no seu Instagram. No transfer, a tela "Corridas" também tem o botão "Enviar link de agendamento".',
    ],
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },
  {
    id: 'cliente-instala', tema: 'link', semNumero: true,
    pergunta: 'Meu cliente precisa instalar alguma coisa?',
    busca: 'passageiro baixar app cadastro conta senha',
    passos: [
      'Não. Ele só abre o seu link no celular e faz o pedido.',
      'Também não precisa criar conta nem senha.',
    ],
  },
  {
    id: 'pedido-transfer', tema: 'link', so: 'transfer',
    pergunta: 'Um cliente pediu pelo link. Onde aparece?',
    busca: 'solicitacao pendente aceitar recusar confirmar pedido',
    passos: [
      'O pedido entra em "Corridas" como "Pendente".',
      'Toque em "Ver ficha" para conferir os dados.',
      'Toque em "Mover para Confirmada" para aceitar ou em "Recusar solicitação".',
      'Para avisar o cliente, toque em "Confirmar com cliente via WhatsApp".',
    ],
    link: { href: '/empresa/agendamentos/fretamentos?todos=1', texto: 'Ver os pedidos' },
  },
  {
    id: 'disponibilidade', tema: 'link', so: 'transfer',
    pergunta: 'Como mostro meus horários livres ao cliente?',
    busca: 'disponibilidade agenda ocupado livre compartilhar',
    passos: [
      'Primeiro, crie o seu link personalizado em "Config.".',
      'Em "Corridas", toque em "Compartilhar minha agenda".',
      'Escolha o contato. O cliente vê os próximos 30 dias, sem nomes nem valores.',
    ],
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'logo', tema: 'link',
    pergunta: 'Como coloco a logo e a cor da minha empresa?',
    busca: 'imagem marca personalizar foto',
    passos: [
      'Toque em "Config." no menu de baixo.',
      'Em "Personalização", escolha a "Cor de destaque".',
      'Em "Logo da empresa", toque em "Escolher imagem do celular".',
      'Toque em "Salvar alterações" no fim da página.',
    ],
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },

  // ── Documentos (transfer) ──
  {
    id: 'voucher', tema: 'documentos', so: 'transfer',
    pergunta: 'Como envio o voucher ao cliente ou ao motorista?',
    busca: 'sem valor comprovante reserva pdf nota de servico cnh habilitacao motorista placa',
    passos: [
      'Em "Corridas", toque em "Ver ficha" no atendimento.',
      'Toque em "Gerar voucher PDF".',
      'Escolha "Para o cliente", com os valores, ou "Para o motorista", sem nenhum valor.',
      'Se o cliente pedir a habilitação do motorista, marque "Incluir a CNH do motorista".',
      'Compartilhe o arquivo.',
    ],
    dica: 'A "nota de serviço" é parecida com o voucher, para o cliente que pede esse documento.',
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'recibo', tema: 'documentos', so: 'transfer',
    pergunta: 'Como faço um recibo? O botão não aparece.',
    busca: 'recibo pagamento comprovante quitacao',
    passos: [
      'O recibo só aparece depois que o pagamento é marcado como recebido.',
      'Abra a ficha e toque em "Marcar pagamento como recebido".',
      'Informe a data e a forma de pagamento.',
      'Depois, toque em "Gerar recibo de pagamento".',
    ],
    link: { href: '/empresa/agendamentos/fretamentos', texto: 'Ir para Corridas' },
  },
  {
    id: 'fechamento', tema: 'documentos', so: 'transfer',
    pergunta: 'Como faço o fechamento do mês de um cliente?',
    busca: 'relatorio excel fatura faturado cobrar periodo planilha',
    passos: [
      'No "Painel", toque em "Relatórios / Fechamento".',
      'Escolha o cliente e o período.',
      'Confira os atendimentos marcados e o total.',
      'Baixe em PDF ou em Excel.',
    ],
    dica: 'Para filtrar por cliente, ele precisa estar cadastrado em "Clientes".',
    link: { href: '/empresa/relatorios', texto: 'Ir para Relatórios' },
  },
  {
    id: 'cliente-cadastro', tema: 'documentos', so: 'transfer',
    pergunta: 'Como cadastro um cliente?',
    busca: 'empresa hotel agencia cnpj cpf novo cliente',
    passos: [
      'No "Painel", toque em "Clientes".',
      'Toque em "+ Novo cliente".',
      'Escolha se é empresa ou pessoa, preencha os dados e salve.',
      'Ao criar um atendimento, escolha em "Cliente cadastrado".',
    ],
    link: { href: '/empresa/clientes', texto: 'Ir para Clientes' },
  },

  // ── Financeiro ──
  {
    id: 'marcar-recebido', tema: 'financeiro', so: 'transfer',
    pergunta: 'Como marco que o cliente já pagou?',
    busca: 'recebido pagamento baixa a receber pix',
    passos: [
      'Em "Corridas", abra a ficha do atendimento.',
      'Toque em "Marcar pagamento como recebido".',
      'Confira a data, o valor e a forma de pagamento, e confirme.',
    ],
    link: { href: '/empresa/agendamentos/fretamentos?todos=1', texto: 'Ver as corridas' },
  },
  {
    id: 'pagamento-parcial', tema: 'financeiro', so: 'transfer',
    pergunta: 'O cliente pagou só uma parte (sinal). O que eu faço?',
    busca: 'metade 50% cinquenta entrada adiantamento restante falta pagar reserva vermelho amarelo verde parcial',
    passos: [
      'Em "Corridas", abra a ficha do atendimento.',
      'Toque em "Recebi só uma parte".',
      'Escreva quanto ele já pagou, ou toque em "50%".',
      'Confira o dia em que o dinheiro entrou. Se quiser, coloque a data combinada para o restante, e salve.',
      'Quando ele pagar o resto, toque em "Marcar pagamento como recebido".',
    ],
    dica: 'Na lista, vermelho é quem ainda não pagou, amarelo é quem pagou uma parte e verde é quem já pagou tudo. O voucher mostra o que foi pago e o que falta. O restante aparece em "Financeiro", na aba "Receitas".',
    link: { href: '/empresa/agendamentos/fretamentos?todos=1', texto: 'Ver as corridas' },
  },
  {
    id: 'custo-na-ficha', tema: 'financeiro', so: 'transfer',
    pergunta: 'Como vejo o lucro de verdade de cada viagem?',
    busca: 'custo combustivel pedagio manutencao nota fiscal imposto porcentagem lucro real gasto ficha',
    passos: [
      'Em "Corridas", toque em "Ver ficha" no atendimento.',
      'Em "Custos do atendimento", toque em "+ Adicionar custo".',
      'Escolha o tipo, escreva o valor e salve. O lucro muda na hora.',
      'Para descontar nota fiscal e manutenção, toque em "Definir" e escreva a porcentagem.',
    ],
    dica: 'O custo vai sozinho para as Despesas do Financeiro. As porcentagens são estimativas e aparecem só na ficha. Para valer em todos os atendimentos, preencha em Configurações.',
    link: { href: '/empresa/agendamentos/fretamentos?todos=1', texto: 'Ver as corridas' },
  },
  {
    id: 'diaria', tema: 'corridas', so: 'transfer',
    pergunta: 'Como cadastro uma diária por horas?',
    busca: 'diaria 12 horas 24 horas disposicao sem destino servico',
    passos: [
      'Em "Tipo de serviço", escolha "Diária" ou "Disposição".',
      'Em "Serviço", escreva o que foi combinado. Exemplo: Diária de 12 horas em Cuiabá.',
      'Preencha a data e a hora de início. O destino é opcional.',
      'Em "Endereço de embarque", coloque onde o motorista busca o cliente.',
    ],
    dica: 'Faz sempre a mesma diária? Salve em "Rotas", como "Diária ou serviço". Depois é só escolher na hora de criar o atendimento.',
  },
  {
    id: 'somas-painel', tema: 'financeiro', so: 'transfer',
    pergunta: 'O que são "Receita do mês" e "A receber" no Painel?',
    busca: 'soma total valor zerado zero painel receita receber',
    passos: [
      '"Receita do mês" é o dinheiro que já entrou neste mês, contando o sinal.',
      '"Na agenda" soma o valor de tudo que está na agenda deste mês: transfer, viagem, diária, disposição, turismo e city tour.',
      '"A receber" é tudo que falta entrar: dos atendimentos já feitos e dos que ainda vão acontecer.',
      'Quando o cliente pagar, marque na ficha do atendimento. O valor sai de "A receber" e entra na receita do mês em que ele pagou.',
    ],
  },
  {
    id: 'despesa-transfer', tema: 'financeiro', so: 'transfer',
    pergunta: 'Como lanço uma despesa?',
    busca: 'gasto combustivel gasolina pedagio manutencao custo comprovante nota recibo anexar foto pdf arquivo',
    passos: [
      'Toque em "Financeiro" no menu de baixo.',
      'Toque na aba "Despesas" e em "+ Adicionar despesa".',
      'Escolha a categoria, escreva a descrição, o valor e a data.',
      'Se quiser guardar o comprovante, toque em "Anexar foto ou PDF". É opcional.',
      'Salve no fim da tela. Depois, para abrir o arquivo, toque em "Ver comprovante" na lista.',
    ],
    dica: 'O gasto é de uma viagem? É mais fácil lançar direto na ficha dela. Se o cliente vai devolver esse gasto, vincule ao atendimento e marque "Reembolsável pelo cliente".',
    link: { href: '/empresa/financeiro?aba=despesas', texto: 'Ir para Despesas' },
  },
  {
    id: 'pagar-repasse', tema: 'financeiro', so: 'transfer',
    pergunta: 'Como vejo quanto devo a cada motorista?',
    busca: 'repasse pagar comissao relatorio parceiro',
    passos: [
      'Toque em "Financeiro" no menu de baixo.',
      'Toque na aba "Repasse".',
      'Veja o total de cada motorista no período escolhido.',
      'Depois de pagar, selecione os atendimentos e toque em "Marcar como pagas".',
    ],
    link: { href: '/empresa/financeiro', texto: 'Ir para o Financeiro' },
  },
  {
    id: 'lancar-rf', tema: 'financeiro', so: 'rota_fixa',
    pergunta: 'Como lanço uma receita ou uma despesa?',
    busca: 'gasto combustivel gasolina pedagio entrada custo diaria motorista',
    passos: [
      'Toque em "Financeiro" no menu de baixo.',
      'Toque em "+ Receita" ou em "+ Despesa".',
      'Escolha a categoria, coloque o valor e a data, e salve.',
    ],
    dica: 'O pagamento do motorista entra como despesa, em "Repasse / diária motorista".',
    link: { href: '/empresa/financeiro', texto: 'Ir para o Financeiro' },
  },
  {
    id: 'fiado', tema: 'financeiro', so: 'rota_fixa',
    pergunta: 'Como controlo o fiado?',
    busca: 'divida devendo caderninho cobrar pagar depois baixa cliente pagou pagamento recebido',
    passos: [
      'Ao agendar o passageiro, escolha "Fiado" na forma de pagamento.',
      'Para ver quem deve, toque em "Financeiro" e em "Cobrar fiado".',
      'Quando a pessoa pagar, abra o nome dela e toque em "Dar baixa".',
    ],
    link: { href: '/dashboard/financeiro?aba=fiado', texto: 'Ver o fiado' },
  },

  // ── Plano e minha empresa ──
  {
    id: 'planos', tema: 'conta', semNumero: true,
    pergunta: 'Quanto custa e quais são os planos?',
    busca: 'preco valor mensalidade assinatura assinar anual semestral mensal teste gratis',
    passos: [
      'O teste grátis dura 10 dias, com tudo liberado.',
      'Depois, você escolhe entre: {PLANOS}.',
      'Todos os planos têm os mesmos recursos e motoristas ilimitados. Só muda o período do pagamento.',
    ],
  },
  {
    id: 'quem-paga', tema: 'conta', semNumero: true,
    pergunta: 'Quem paga o RotaGenda? Motorista e cliente pagam?',
    busca: 'pagar paga pagam alguma coisa cobra cobrado mensalidade gratis gratuito de graca passageiro passageiros motoristas clientes gestor taxa comissao',
    passos: [
      'Só o gestor paga, com a mensalidade da empresa.',
      'Os motoristas usam de graça, e você pode cadastrar quantos quiser.',
      'Os clientes também não pagam nada pelo RotaGenda. Eles pagam só a viagem, direto para você.',
    ],
    dica: 'Para ver os valores, abra "Quanto custa e quais são os planos?".',
  },
  {
    id: 'como-pagar', tema: 'conta',
    pergunta: 'Como pago o plano? É por Pix, boleto ou cartão?',
    busca: 'pagamento funciona pagar assinar assinatura mensalidade automatico kiwify manda enviar boleto pix cartao parcelar parcelado parcelas dividir vezes 12x depois teste acabar 10 dias vencer',
    passos: [
      'Quando os 10 dias de teste acabam, o próprio sistema mostra os planos na tela.',
      'Escolha um plano e toque em "Assinar". A página de pagamento da Kiwify, a empresa que cuida da cobrança, vai abrir.',
      'Preencha usando o mesmo e-mail da sua conta no RotaGenda.',
      'Escolha cartão, boleto ou Pix Automático e toque em "Pagar agora".',
      'Quando o pagamento é aprovado, o acesso é liberado sozinho. Não precisa mandar comprovante.',
    ],
    dica: 'O Pix Automático é ótimo para o plano mensal: você autoriza uma vez e a cobrança sai sozinha todo mês. No semestral e no anual, o Pix e o boleto cobram o valor inteiro de uma vez. Para parcelar, use o cartão (tem acréscimo). O boleto pode levar até 2 dias úteis para ser aprovado.',
  },
  {
    id: 'paguei', tema: 'conta',
    pergunta: 'Paguei e o acesso não liberou. O que faço?',
    busca: 'pagamento assinatura bloqueado vencida kiwify liberar nao entrou',
    passos: [
      'Confira se você pagou usando o mesmo e-mail da sua conta no RotaGenda.',
      'Feche o aplicativo e abra de novo.',
      'Se continuar bloqueado, fale com a gente e mande o comprovante.',
    ],
  },
  {
    id: 'dados-seguros', tema: 'conta', semNumero: true,
    pergunta: 'Se o plano vencer, perco os meus dados?',
    busca: 'apagar sumir vencimento trial acabou renovar',
    passos: [
      'Não. O acesso fica parado, mas os seus dados continuam guardados.',
      'Quando você assina ou renova, tudo volta como estava.',
    ],
  },
  {
    id: 'cancelar-plano', tema: 'conta',
    pergunta: 'Como cancelo a minha assinatura?',
    busca: 'cancelamento parar cobranca reembolso',
    passos: [
      'Toque em "Falar com a gente" aqui embaixo.',
      'Diga o nome da sua empresa e o e-mail da conta, e nós te ajudamos.',
    ],
  },
  {
    id: 'mensagem-whatsapp', tema: 'conta',
    pergunta: 'Posso mudar o texto das mensagens do WhatsApp?',
    busca: 'mensagem confirmacao personalizar frase motorista cliente',
    passos: [
      'Toque em "Config." no menu de baixo.',
      'Procure "Mensagens de confirmação (WhatsApp)" ou "Mensagem para o motorista (WhatsApp)".',
      'Mude o texto e toque em "Salvar alterações" no fim da página.',
    ],
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },
  {
    id: 'valor-por-km', tema: 'conta',
    pergunta: 'Como calculo o valor da corrida por km?',
    busca: 'quilometro quilometragem distancia preco cobrar calcular tarifa minimo fretamento orcamento',
    passos: [
      'Toque em "Config." no menu de baixo e preencha "Valor por km". O valor mínimo é opcional.',
      'Toque em "Salvar alterações" no fim da página.',
      'No atendimento, preencha a origem e o destino e, perto do preço, toque em "Calcular por km".',
      'Toque em "Ver distância", veja os km no Google Maps e digite no campo.',
      'Confira a conta e toque no botão verde para colocar o valor no preço.',
    ],
    dica: 'O sistema só sugere: você pode mudar o preço antes de salvar. Diária e disposição não usam essa conta.',
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },
  {
    id: 'formas-pagamento', tema: 'conta', so: 'transfer',
    pergunta: 'Como escolho as formas de pagamento que saem no voucher?',
    busca: 'boleto tirar remover pix cartao dinheiro transferencia faturado aceita',
    passos: [
      'Toque em "Config." no menu de baixo.',
      'Em "Formas de pagamento que você aceita", marque só as que você aceita.',
      'Toque em "Salvar alterações" no fim da página.',
    ],
    dica: 'Vale para os próximos vouchers que você gerar. Os que já foram enviados não mudam.',
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },
  {
    id: 'lembrete', tema: 'conta',
    pergunta: 'Como o motorista recebe um lembrete antes da corrida?',
    busca: 'antecedencia avisar horas antes notificacao esquecer',
    so: 'transfer',
    passos: [
      'Toque em "Config." no menu de baixo.',
      'Em "Lembrete antes do atendimento", escolha com quanta antecedência avisar.',
      'Toque em "Salvar alterações" no fim da página.',
    ],
    dica: 'O motorista precisa ligar os avisos no aplicativo dele, em "Config.".',
    link: { href: '/empresa/configuracoes', texto: 'Ir para Configurações' },
  },
]

/** Dúvidas mais úteis em cada tela, na ordem. O primeiro trecho que casar vale. */
const POR_TELA: [string, string[]][] = [
  ['/empresa/agendamentos/fretamentos', ['nova-corrida', 'mandar-ficha', 'acompanhar-servico', 'iniciar-finalizar', 'nao-acho-corrida', 'voucher', 'fretamento', 'agendar-passageiro', 'lista-passageiros']],
  ['/empresa/agendamentos', ['agendar-passageiro', 'fretamento', 'encomenda', 'lista-passageiros']],
  ['/dashboard/agenda', ['agendar-passageiro', 'sem-rota-dia', 'lista-passageiros', 'editar-passageiro', 'encomenda']],
  ['/dashboard/financeiro', ['fiado', 'lancar-rf', 'encomenda']],
  ['/empresa/veiculos', ['cadastrar-veiculos', 'cadastrar-motorista']],
  ['/empresa/motoristas', ['cadastrar-motorista', 'motorista-sem-acesso', 'cadastrar-veiculos', 'instalar-motorista', 'senha-motorista', 'repasse-cadastro', 'motorista-saiu']],
  ['/empresa/financeiro', ['marcar-recebido', 'despesa-transfer', 'pagar-repasse', 'lancar-rf', 'fiado', 'fechamento']],
  ['/empresa/rotas', ['criar-rota-fixa', 'porta-a-porta', 'sem-rota-dia', 'criar-rota-transfer', 'meu-link']],
  ['/empresa/configuracoes', ['meu-link', 'logo', 'formas-pagamento', 'valor-por-km', 'mensagem-whatsapp', 'planos', 'como-pagar', 'quem-paga', 'lembrete']],
  ['/empresa/clientes', ['cliente-cadastro', 'fechamento', 'nova-corrida']],
  ['/empresa/relatorios', ['fechamento', 'recibo', 'voucher']],
]
const GERAL = ['instalar-gestor', 'instalar-motorista', 'mesmo-link', 'avisos', 'meu-link']

export function duvidasDoTipo(tipo: TipoAjuda): Duvida[] {
  return DUVIDAS.filter(d => !d.so || d.so === tipo)
}

export function duvidasDaTela(caminho: string, tipo: TipoAjuda): Duvida[] {
  const lista = duvidasDoTipo(tipo)
  const pegar = (ids: string[]) => ids.map(id => lista.find(d => d.id === id)).filter((d): d is Duvida => !!d).slice(0, 5)
  const daTela = pegar(POR_TELA.find(([trecho]) => caminho.startsWith(trecho))?.[1] ?? [])
  return daTela.length ? daTela : pegar(GERAL)
}

const VAZIAS = new Set(('a o e as os um uma de do da dos das no na nos nas em para pra pro por com que eu meu minha ' +
  'como faco faz fazer quero queria posso consigo onde qual quais ser esta ta se isso aqui ele ela').split(' '))

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ')
}

export function buscarDuvidas(texto: string, tipo: TipoAjuda): Duvida[] {
  const termos = normalizar(texto).split(/\s+/)
    .filter(t => t.length > 1 && !VAZIAS.has(t))
    // Tira o fim da palavra: "instalar", "instalo" e "instalação" viram "insta".
    .map(t => (t.length > 5 ? t.slice(0, Math.max(5, t.length - 3)) : t))
  if (!termos.length) return []

  const comeca = (alvo: string, termo: string) => (' ' + normalizar(alvo)).includes(' ' + termo)
  const notas = duvidasDoTipo(tipo).map(d => {
    const corpo = [...d.passos, d.dica ?? ''].join(' ')
    let nota = 0
    let achados = 0
    for (const t of termos) {
      const pontos = comeca(d.pergunta, t) ? 5 : comeca(d.busca ?? '', t) ? 3 : comeca(corpo, t) ? 1 : 0
      if (pontos) achados++
      nota += pontos
    }
    return { d, nota, achados }
  })
  // Palavra solta no meio da resposta não basta: precisa casar na pergunta ou nos sinônimos.
  const melhores = notas.filter(n => n.nota >= 3)
  const maisAchados = Math.max(0, ...melhores.map(n => n.achados))
  return melhores.filter(n => n.achados === maisAchados).sort((a, b) => b.nota - a.nota).slice(0, 8).map(n => n.d)
}
