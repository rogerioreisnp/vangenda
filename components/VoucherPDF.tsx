import { ehPorTempo } from '@/lib/tipo-servico'
/**
 * Voucher em PDF do transfer empresarial — layout inspirado no modelo
 * Carrion (referencia enviada pelo Julimar). Comprovante de reserva formal
 * que o cliente pode apresentar/arquivar.
 *
 * Composicao:
 *  - Cabecalho: logo (se cadastrado) + nome empresa + subtitulo (descricao)
 *  - Tag "Voucher de transporte Nº" + subtitulo do servico (Diaria/etc)
 *  - Bloco Cliente (nome + telefone + endereco se PJ tiver)
 *  - Bloco Informacoes basicas (origem, destino, data/hora, voo)
 *  - Bloco Servicos com descricao detalhada + preco + total
 *  - Bloco Pagamento (meios aceitos + PIX + dados bancarios)
 *  - Assinatura "cidade, dd/mm/yyyy" + linha de agradecimento
 *  - Rodape: dados fiscais da empresa (razao/CNPJ/endereco + contatos)
 *
 * Retrocompatibilidade: cada linha aparece SO se o dado correspondente
 * estiver preenchido — empresa com poucos dados cadastrados gera um voucher
 * mais enxuto, sem "Sem CNPJ" ou linhas vazias.
 */
import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer'
import { normalizarParadas, enderecoDaParada, tituloParada } from '@/lib/paradas-atendimento'
import { blocoPagamento } from '@/lib/formas-pagamento'

export type VoucherEmpresa = {
  nome: string
  descricao?: string | null
  cnpj?: string | null
  inscricao_estadual?: string | null
  logo_url?: string | null
  telefone?: string | null
  email_comercial?: string | null
  whatsapp_comercial?: string | null
  instagram?: string | null
  site?: string | null
  endereco_rua?: string | null
  endereco_numero?: string | null
  endereco_bairro?: string | null
  endereco_cep?: string | null
  cidade?: string | null
  estado?: string | null
  chave_pix?: string | null
  tipo_chave_pix?: string | null
  banco_nome?: string | null
  banco_agencia?: string | null
  banco_conta?: string | null
  banco_tipo_conta?: string | null
  banco_titular_nome?: string | null
  banco_titular_documento?: string | null
  formas_pagamento?: string[] | null
}

export type VoucherCliente = {
  nome: string
  // Nome de quem LIGOU pedindo a corrida, quando é diferente de quem paga
  // (ex: empresa contratante "Thirteen Executive", solicitante "Maria do
  // RH"). So preenchido quando os dois nomes divergem — evita repetir o
  // mesmo nome duas vezes no documento.
  solicitante?: string | null
  telefone?: string | null
  email?: string | null
  endereco_linha?: string | null   // ex: "Hotel Intercity Pamplona 83, São Paulo -SP"
}

// `veiculo` ja vem pronto: "Van · Branca · ABC1D23 · 15 lugares".
export type VoucherMotorista = { nome: string; telefone?: string | null; veiculo?: string | null; cnh?: { numero: string; vencimento: string | null } | null; fotos?: string[] }

export type VoucherAtendimento = {
  numero: string | null            // formato exibido, ex: "123-2026"
  tipo_servico?: string | null     // transfer | diaria | city_tour
  embarque?: string | null         // Diária/Disposição: onde buscar o cliente
  nome_servico?: string | null     // "Show da banda em Recife"
  carga?: string | null            // o que a van cargo leva
  subtitulo_servico?: string | null // ex: "1/2 diária 5 horas" (livre)
  origem: string
  destino: string
  data_hora: string                // ISO
  data_hora_termino?: string | null
  numero_voo?: string | null
  passageiros_nomes?: string[]     // opcional (P1 + adicionais)
  // So no voucher do motorista: quem viaja, com telefone.
  passageiros_contato?: { nome: string; telefone?: string | null }[]
  // So no voucher do motorista, e so se a empresa ligou a opcao.
  responsavel?: { nome: string; telefone?: string | null } | null
  motorista?: VoucherMotorista | null
  observacoes?: string | null
  // 2o motorista, o mesmo na ida e na volta.
  motorista2?: VoucherMotorista | null
  descricao_servico?: string | null // narrativa longa (ex: "Me pegar no hotel...")
  trajetos?: { origem?: string | null; destino?: string | null }[] | null
  // Paradas intermediarias planejadas (Alexandre 2026-12-08): aparecem entre
  // origem e destino. JSONB cru vindo de corridas_empresa.paradas_atendimento,
  // normalizado via `normalizarParadas` — mantem o tipo unknown pra nao
  // acoplar o PDF ao tipo canonico.
  paradas?: unknown
  valor: number
  // Quanto o cliente ja pagou (ida + volta + reembolsos). So quando pagou algo.
  pagamento?: { pago: number; restante_ate: string | null } | null
  // Excedentes ja lancados (hora parada, hora extra, km excedente). O `valor`
  // JA os inclui; o voucher mostra o servico pela base contratada e lista os
  // excedentes a parte, com o mesmo total (Julimar 2026-11-19).
  excedentes?: { descricao: string; total: number }[] | null
  // Corridas ida-volta sao gravadas como 2 linhas separadas em
  // corridas_empresa. Quando presente, o voucher mostra a volta tambem
  // (antes so gerava o voucher da ida, mesmo pra reservas ida-volta).
  volta?: { origem: string; destino: string; data_hora: string; valor?: number | null; motorista?: VoucherMotorista | null; excedentes?: { descricao: string; total: number }[] | null } | null
  // Despesas reembolsaveis vinculadas ao atendimento (estacionamento,
  // pedagio...). Entram como linhas de cobranca e somam no total — caso
  // Julimar 2026-09-16: lancou estacionamento "reembolso a cobrar" e ele
  // nao aparecia no voucher (so o recibo buscava reembolsos).
  reembolsos?: { descricao?: string | null; categoria?: string | null; data?: string | null; valor: number }[] | null
}

export type VoucherProps = {
  empresa: VoucherEmpresa
  cliente: VoucherCliente
  atendimento: VoucherAtendimento
  // 'nota_servico' = mesmo espelho do voucher, mas com titulo "Nota de
  // servico" e SEM o bloco de observacoes (pedido de cliente 2026-09-10:
  // clientes finais dele pedem esse documento, e ele nao pode carregar as
  // observacoes internas). Default 'voucher' — nada muda pra quem ja usa.
  modo?: 'voucher' | 'nota_servico'
  // Voucher que vai para o motorista (Junior, 2026-12-24): sem nenhum valor e
  // sem o contato de quem contratou, mesma regra da mensagem do WhatsApp.
  paraMotorista?: boolean
}

const fmtBRL = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtData = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''
const fmtHora = (iso: string) => iso ? iso.slice(11, 16) : ''

const AZUL = '#0F6E56'
const CINZA_BG = '#F5F6F8'
const VERDE = '#166534'
const VERMELHO = '#B91C1C'
const CINZA_BORDA = '#D9DCE3'
const CINZA_TXT = '#6B7280'

const s = StyleSheet.create({
  page: { padding: 32, fontFamily: 'Helvetica', fontSize: 10, color: '#111' },

  // Cabecalho
  header: { alignItems: 'center', marginBottom: 14 },
  logo: { width: 60, height: 60, marginBottom: 6 },
  empresaNome: { fontFamily: 'Helvetica-Bold', fontSize: 14, color: '#111', textAlign: 'center' },
  empresaSub: { fontSize: 9, color: CINZA_TXT, marginTop: 2, textAlign: 'center' },

  // Blocos com faixa cinza
  faixa: {
    backgroundColor: CINZA_BG,
    padding: 6,
    marginTop: 10,
    marginBottom: 6,
  },
  faixaTitulo: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: '#111' },
  faixaSub: { fontSize: 8, color: CINZA_TXT, marginTop: 1 },

  // Linhas de dado
  linha: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 9, color: '#111' },
  valor: { fontSize: 9, color: '#333' },
  bloco2col: { flexDirection: 'row', gap: 20, paddingVertical: 4 },
  coluna: { flex: 1 },

  // Servicos
  servicoLinha: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  servicoDesc: { fontSize: 9, color: '#333', lineHeight: 1.5, marginBottom: 6 },
  totalLinha: {
    flexDirection: 'row', justifyContent: 'space-between',
    backgroundColor: CINZA_BG,
    padding: 6,
    marginTop: 6,
  },
  totalLabel: { fontFamily: 'Helvetica-Bold', fontSize: 11 },
  totalValor: { fontFamily: 'Helvetica-Bold', fontSize: 11 },

  // Assinatura
  agradecimento: { fontSize: 9, color: CINZA_TXT, fontStyle: 'italic', textAlign: 'center', marginTop: 14 },
  cidadeData: { fontSize: 9, color: '#111', textAlign: 'center', marginTop: 4 },

  // Rodape fiscal
  rodape: {
    marginTop: 20, paddingTop: 10,
    borderTop: `1pt solid ${CINZA_BORDA}` as any,
    flexDirection: 'row', gap: 16,
  },
  rodapeCol: { flex: 1 },
  rodapeNome: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: '#111' },
  rodapeLinha: { fontSize: 8, color: CINZA_TXT, marginTop: 1 },
})

function enderecoLinhaEmpresa(e: VoucherEmpresa): string {
  const rua = [e.endereco_rua, e.endereco_numero].filter(Boolean).join(', ')
  const bairro = e.endereco_bairro || ''
  const cid = [e.cidade, e.estado].filter(Boolean).join('-')
  return [rua, bairro, cid].filter(Boolean).join(', ')
}

function tipoServicoLabel(t?: string | null): string {
  if (t === 'diaria') return 'Diária'
  if (t === 'city_tour') return 'City tour'
  if (t === 'disposicao') return 'Disposição'
  if (t === 'turismo') return 'Turismo'
  if (t === 'viagem') return 'Viagem'
  return 'Transfer'
}

export function VoucherPDF({ empresa, cliente, atendimento, modo = 'voucher', paraMotorista = false }: VoucherProps) {
  const ehNota = modo === 'nota_servico'
  const pagamento = blocoPagamento(empresa)
  const dataViagem = fmtData(atendimento.data_hora)
  const horaViagem = fmtHora(atendimento.data_hora)
  const dataEmissao = new Date().toLocaleDateString('pt-BR')
  const cidadeEmissao = empresa.cidade || ''
  const passageiros = atendimento.passageiros_nomes?.filter(Boolean) || []
  const trajetos = (atendimento.trajetos || []).filter(t => t?.origem || t?.destino)
  const paradas = normalizarParadas(atendimento.paradas)
  const volta = atendimento.volta
  const valorVolta = volta?.valor ?? 0
  // Motorista e veiculo: so no voucher. Ida e volta iguais viram uma linha so.
  const motIda = ehNota ? null : atendimento.motorista
  const motVolta = ehNota ? null : volta?.motorista
  const mot2 = ehNota || !atendimento.motorista2?.nome ? null : atendimento.motorista2
  const mesmoMot = JSON.stringify(motIda ?? null) === JSON.stringify(motVolta ?? null)
  const motoristas = [
    { trecho: volta && !mesmoMot ? 'Ida' : '', m: motIda },
    { trecho: 'Volta', m: mesmoMot ? null : motVolta },
  ].filter(x => x.m?.nome)
  const reembolsos = (atendimento.reembolsos || []).filter(r => Number(r.valor) > 0)
  const totalReembolsos = reembolsos.reduce((s, r) => s + Number(r.valor), 0)
  const valorTotal = atendimento.valor + valorVolta + totalReembolsos
  // Situacao do pagamento: so no voucher; a nota de servico nao muda.
  const pagto = ehNota || paraMotorista ? null : atendimento.pagamento
  const falta = pagto ? Math.max(0, Math.round((valorTotal - pagto.pago) * 100) / 100) : 0
  // Excedentes ja estao dentro do valor de cada trecho: a linha do servico
  // mostra a base e a secao "Excedentes" mostra o resto. Total nao muda.
  const excIda = (atendimento.excedentes || []).filter(e => Number(e.total) > 0)
  const excVolta = (volta?.excedentes || []).filter(e => Number(e.total) > 0)
  const somaExc = (l: { total: number }[]) => l.reduce((s, e) => s + Number(e.total), 0)
  const baseIda = atendimento.valor - somaExc(excIda)
  const baseVolta = valorVolta - somaExc(excVolta)

  return (
    <Document>
      <Page size="A4" style={s.page}>
        {/* Cabecalho */}
        <View style={s.header}>
          {empresa.logo_url && (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={empresa.logo_url} style={s.logo} />
          )}
          <Text style={s.empresaNome}>{empresa.nome}</Text>
          {empresa.descricao && <Text style={s.empresaSub}>{empresa.descricao}</Text>}
        </View>

        {/* Titulo Voucher */}
        <View style={s.faixa}>
          <Text style={s.faixaTitulo}>
            {ehNota ? 'Nota de serviço' : paraMotorista ? 'Voucher do motorista' : 'Voucher de transporte'} {atendimento.numero ? `Nº ${atendimento.numero}` : ''}
          </Text>
          {atendimento.subtitulo_servico
            ? <Text style={s.faixaSub}>{atendimento.subtitulo_servico}</Text>
            : atendimento.tipo_servico
              ? <Text style={s.faixaSub}>{tipoServicoLabel(atendimento.tipo_servico)}</Text>
              : null}
        </View>
        {!!atendimento.nome_servico && (
          <Text style={{ ...s.label, fontSize: 12, marginBottom: 6 }}>{atendimento.nome_servico}</Text>
        )}

        {/* Cliente; no do motorista, quem viaja. */}
        {paraMotorista ? (
          <View style={{ marginBottom: 4 }}>
            {!!atendimento.carga && <Text style={{ ...s.valor, marginBottom: 2 }}><Text style={s.label}>Carga: </Text>{atendimento.carga}</Text>}
            {(!atendimento.carga || !!atendimento.passageiros_contato?.length) && <Text style={{ ...s.label, marginBottom: 2 }}>Passageiros</Text>}
            {(atendimento.passageiros_contato || []).map((p, i) => (
              <Text key={i} style={s.valor}>{p.nome}{p.telefone ? ` · ${p.telefone}` : ''}</Text>
            ))}
            {!atendimento.carga && !atendimento.passageiros_contato?.length && <Text style={s.valor}>A confirmar com a empresa</Text>}
            {!!atendimento.responsavel && (
              <Text style={{ ...s.valor, marginTop: 4 }}>
                <Text style={s.label}>Solicitante (responsável): </Text>{atendimento.responsavel.nome}{atendimento.responsavel.telefone ? ` · ${atendimento.responsavel.telefone}` : ''}
              </Text>
            )}
          </View>
        ) : (
          <View style={{ marginBottom: 4 }}>
            <Text style={{ ...s.label, marginBottom: 2 }}>Cliente: <Text style={s.valor}>{cliente.nome}</Text></Text>
            {cliente.solicitante && <Text style={s.valor}>Solicitante (responsável): {cliente.solicitante}</Text>}
            {cliente.endereco_linha && <Text style={s.valor}>{cliente.endereco_linha}</Text>}
            {cliente.telefone && <Text style={s.valor}>Tel: {cliente.telefone}</Text>}
            {cliente.email && <Text style={s.valor}>{cliente.email}</Text>}
          </View>
        )}

        {/* Informacoes basicas */}
        <View style={s.faixa}>
          <Text style={s.faixaTitulo}>Informações básicas{volta ? ' — Ida' : ''}</Text>
        </View>
        <View style={s.bloco2col}>
          <View style={s.coluna}>
            <Text style={s.label}>{ehPorTempo(atendimento.tipo_servico) ? 'Serviço' : 'Origem'}</Text>
            <Text style={s.valor}>{atendimento.origem}</Text>
          </View>
          {!!atendimento.destino && (
            <View style={s.coluna}>
              <Text style={s.label}>Destino</Text>
              <Text style={s.valor}>{atendimento.destino}</Text>
            </View>
          )}
          {!!atendimento.embarque && (
            <View style={s.coluna}>
              <Text style={s.label}>Local de embarque</Text>
              <Text style={s.valor}>{atendimento.embarque}</Text>
            </View>
          )}
        </View>

        {/* Paradas intermediarias — origem → paradas → destino. Alexandre
            2026-12-08 reportou que a nota de servico nao trazia as paradas. */}
        {paradas.length > 0 && (
          <View style={{ marginTop: 4, paddingVertical: 4, paddingHorizontal: 6, backgroundColor: '#FFF7E6', borderRadius: 2 }}>
            <Text style={{ ...s.label, marginBottom: 2 }}>
              Paradas pelo caminho ({paradas.length})
            </Text>
            {paradas.map((p, i) => {
              const titulo = tituloParada(p, i)
              const end = enderecoDaParada(p)
              const temEnderecoNoTitulo = titulo === end
              return (
                <View key={i} style={{ marginTop: 2 }}>
                  <Text style={s.valor}>
                    {i + 1}. {titulo}{p.horario ? `  ·  ${p.horario}` : ''}
                  </Text>
                  {end && !temEnderecoNoTitulo && (
                    <Text style={{ ...s.valor, fontSize: 8, color: CINZA_TXT, marginLeft: 10 }}>{end}</Text>
                  )}
                  {p.referencia && (
                    <Text style={{ ...s.valor, fontSize: 8, color: CINZA_TXT, marginLeft: 10 }}>
                      Ref: {p.referencia}
                    </Text>
                  )}
                </View>
              )
            })}
          </View>
        )}

        {/* Motorista e veiculo */}
        {(motoristas.length > 0 || mot2) && (
          <View wrap={false}>
            <View style={s.faixa}><Text style={s.faixaTitulo}>Motorista e veículo</Text></View>
            <View style={s.bloco2col}>
              {motoristas.map(({ trecho, m }) => (
                // Um motorista: fotos a direita. Ida e volta diferentes: embaixo de cada um.
                <View key={trecho} style={motoristas.length === 1 ? { ...s.coluna, flexDirection: 'row', gap: 12 } : s.coluna}>
                  <View style={motoristas.length === 1 ? { flex: 1 } : {}}>
                  <Text style={s.label}>{trecho ? `${trecho}: ` : ''}{m!.nome}</Text>
                  {m!.telefone && <Text style={s.valor}>Celular: {m!.telefone}</Text>}
                  {m!.veiculo && <Text style={s.valor}>Veículo: {m!.veiculo}</Text>}
                  {m!.cnh && <Text style={s.valor}>CNH: {m!.cnh.numero}{m!.cnh.vencimento ? ` · válida até ${fmtData(m!.cnh.vencimento)}` : ''}</Text>}
                  </View>
                  {!!m!.fotos?.length && (
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: motoristas.length === 1 ? 0 : 6 }}>
                      {m!.fotos.map(url => (
                        // eslint-disable-next-line jsx-a11y/alt-text
                        <Image key={url} src={url} style={{ width: 112, height: 80, objectFit: 'cover', borderRadius: 4 }} />
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </View>
            {mot2 && (
              <View style={{ marginTop: 6 }}>
                <Text style={s.label}>2º motorista: {mot2.nome}</Text>
                {mot2.telefone && <Text style={s.valor}>Celular: {mot2.telefone}</Text>}
                {mot2.cnh && <Text style={s.valor}>CNH: {mot2.cnh.numero}{mot2.cnh.vencimento ? ` · válida até ${fmtData(mot2.cnh.vencimento)}` : ''}</Text>}
              </View>
            )}
          </View>
        )}

        {/* Servicos */}
        <View style={s.faixa}>
          <View style={s.linha}>
            <Text style={s.faixaTitulo}>Serviços</Text>
            {!paraMotorista && <Text style={{ ...s.label, fontSize: 8 }}>Preço</Text>}
          </View>
        </View>
        <View style={s.servicoLinha}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{atendimento.subtitulo_servico || tipoServicoLabel(atendimento.tipo_servico)}</Text>
            <Text style={{ ...s.valor, marginTop: 2 }}>Data {dataViagem}</Text>
            <Text style={s.valor}>Horário {horaViagem}h</Text>
            {passageiros.length > 0 && (
              <Text style={s.valor}>Passageiros: {passageiros.length}</Text>
            )}
            {!!atendimento.carga && !paraMotorista && <Text style={s.valor}>Carga: {atendimento.carga}</Text>}
            {atendimento.numero_voo && <Text style={s.valor}>Voo: {atendimento.numero_voo}</Text>}
          </View>
          {!paraMotorista && <Text style={s.valor}>R$ {fmtBRL(baseIda)}</Text>}
        </View>

        {atendimento.descricao_servico && (
          <Text style={s.servicoDesc}>{atendimento.descricao_servico}</Text>
        )}

        {trajetos.length > 0 && (
          <View style={{ marginTop: 4 }}>
            <Text style={s.label}>Próximas rotas:</Text>
            {trajetos.map((t, i) => (
              <Text key={i} style={s.valor}>• {t.origem || '...'} — {t.destino || '...'}</Text>
            ))}
          </View>
        )}

        {/* Observacoes — mostrado no voucher E na nota de servico. Antes a
            nota escondia (pedido 2026-09-10 pra evitar vazar anotacoes
            internas); Alexandre 2026-12-09 pediu o oposto porque usa o campo
            pra info de servico (receptivo, destino final). Quem nao quer que
            apareca basta deixar o campo vazio no atendimento. */}
        {atendimento.observacoes && (
          <View style={{ marginTop: 6 }}>
            <Text style={s.label}>Observações</Text>
            <Text style={s.valor}>{atendimento.observacoes}</Text>
          </View>
        )}

        {/* Volta — reservas ida-volta sao 2 corridas separadas no banco;
            quando ha uma volta vinculada, mostra aqui pra sair no mesmo
            voucher (antes o voucher so trazia a ida). */}
        {volta && (
          <>
            <View style={s.faixa}><Text style={s.faixaTitulo}>Informações básicas — Volta</Text></View>
            <View style={s.bloco2col}>
              <View style={s.coluna}>
                <Text style={s.label}>Origem</Text>
                <Text style={s.valor}>{volta.origem}</Text>
              </View>
              <View style={s.coluna}>
                <Text style={s.label}>Destino</Text>
                <Text style={s.valor}>{volta.destino}</Text>
              </View>
            </View>
            <View style={s.servicoLinha}>
              <View style={{ flex: 1 }}>
                <Text style={{ ...s.valor, marginTop: 2 }}>Data {fmtData(volta.data_hora)}</Text>
                <Text style={s.valor}>Horário {fmtHora(volta.data_hora)}h</Text>
              </View>
              {volta.valor != null && !paraMotorista && <Text style={s.valor}>R$ {fmtBRL(baseVolta)}</Text>}
            </View>
          </>
        )}

        {/* Excedentes lancados (hora parada, hora extra, km) — ja somados no
            total; aqui o cliente ve o que foi cobrado alem do contratado. */}
        {!paraMotorista && (excIda.length > 0 || excVolta.length > 0) && (
          <>
            <View style={s.faixa}>
              <View style={s.linha}>
                <Text style={s.faixaTitulo}>Excedentes</Text>
                <Text style={{ ...s.label, fontSize: 8 }}>Valor</Text>
              </View>
            </View>
            {[
              ...excIda.map(e => ({ ...e, trecho: volta ? 'Ida — ' : '' })),
              ...excVolta.map(e => ({ ...e, trecho: 'Volta — ' })),
            ].map((e, i) => (
              <View key={i} style={s.linha}>
                <Text style={s.valor}>{e.trecho}{e.descricao}</Text>
                <Text style={s.valor}>R$ {fmtBRL(Number(e.total))}</Text>
              </View>
            ))}
          </>
        )}

        {/* Reembolsos vinculados (estacionamento, pedagio...) — compoem a
            cobranca do cliente, por isso entram antes do Total. */}
        {!paraMotorista && reembolsos.length > 0 && (
          <>
            <View style={s.faixa}>
              <View style={s.linha}>
                <Text style={s.faixaTitulo}>Reembolsos</Text>
                <Text style={{ ...s.label, fontSize: 8 }}>Valor</Text>
              </View>
            </View>
            {reembolsos.map((r, i) => {
              const catLabel = r.categoria
                ? r.categoria.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
                : 'Despesa'
              const rotulo = r.descricao ? `${catLabel} — ${r.descricao}` : catLabel
              return (
                <View key={i} style={s.linha}>
                  <Text style={s.valor}>
                    {rotulo}{r.data ? `  (${fmtData(r.data)})` : ''}
                  </Text>
                  <Text style={s.valor}>R$ {fmtBRL(Number(r.valor))}</Text>
                </View>
              )
            })}
          </>
        )}

        {/* Total */}
        {!paraMotorista && (
          <View style={s.totalLinha}>
            <Text style={s.totalLabel}>Total</Text>
            <Text style={s.totalValor}>R$ {fmtBRL(valorTotal)}</Text>
          </View>
        )}
        {pagto && (
          <View style={{ paddingHorizontal: 6, paddingTop: 4 }} wrap={false}>
            <View style={s.linha}>
              <Text style={{ ...s.label, color: VERDE }}>{falta > 0 ? 'Já pago' : 'Pagamento quitado'}</Text>
              <Text style={{ ...s.label, color: VERDE }}>R$ {fmtBRL(pagto.pago)}</Text>
            </View>
            {falta > 0 && (
              <View style={s.linha}>
                <Text style={{ ...s.label, color: VERMELHO }}>Falta pagar{pagto.restante_ate ? ` até ${fmtData(pagto.restante_ate)}` : ''}</Text>
                <Text style={{ ...s.label, color: VERMELHO }}>R$ {fmtBRL(falta)}</Text>
              </View>
            )}
          </View>
        )}

        {/* Pagamento */}
        {!paraMotorista && pagamento.mostrar && (
          <>
            <View style={s.faixa}><Text style={s.faixaTitulo}>Pagamento</Text></View>
            <View style={s.bloco2col}>
              {pagamento.texto !== '' && (
                <View style={s.coluna}>
                  <Text style={s.label}>Meios de pagamento</Text>
                  <Text style={s.valor}>{pagamento.texto}</Text>
                </View>
              )}
              {pagamento.pix && (
                <View style={s.coluna}>
                  <Text style={s.label}>PIX</Text>
                  <Text style={s.valor}>{empresa.chave_pix}</Text>
                  {empresa.tipo_chave_pix && (
                    <Text style={{ ...s.valor, fontSize: 8, color: CINZA_TXT }}>
                      ({empresa.tipo_chave_pix})
                    </Text>
                  )}
                </View>
              )}
            </View>

            {pagamento.banco && (
              <View style={{ marginTop: 4 }}>
                <Text style={s.label}>Dados bancários</Text>
                <Text style={s.valor}>Banco: {empresa.banco_nome}</Text>
                {empresa.banco_agencia && <Text style={s.valor}>Agência: {empresa.banco_agencia}</Text>}
                {empresa.banco_conta && <Text style={s.valor}>Conta: {empresa.banco_conta}</Text>}
                {empresa.banco_tipo_conta && <Text style={s.valor}>Tipo de conta: {empresa.banco_tipo_conta}</Text>}
                {empresa.banco_titular_nome && (
                  <Text style={s.valor}>
                    Titular da conta{empresa.banco_titular_documento ? ' (CPF/CNPJ)' : ''}:
                    {' '}{empresa.banco_titular_nome}
                    {empresa.banco_titular_documento ? ` — ${empresa.banco_titular_documento}` : ''}
                  </Text>
                )}
              </View>
            )}
          </>
        )}

        {/* Assinatura */}
        {!paraMotorista && <Text style={s.agradecimento}>Sua confiança é o nosso sucesso, grato!</Text>}
        {cidadeEmissao && (
          <Text style={s.cidadeData}>{cidadeEmissao}, {dataEmissao}</Text>
        )}

        {/* Rodape com dados fiscais */}
        <View style={s.rodape}>
          <View style={s.rodapeCol}>
            <Text style={s.rodapeNome}>{empresa.nome.toUpperCase()}</Text>
            {empresa.cnpj && <Text style={s.rodapeLinha}>CNPJ: {empresa.cnpj}</Text>}
            {empresa.inscricao_estadual && <Text style={s.rodapeLinha}>IE: {empresa.inscricao_estadual}</Text>}
            {enderecoLinhaEmpresa(empresa) && (
              <Text style={s.rodapeLinha}>{enderecoLinhaEmpresa(empresa)}</Text>
            )}
            {empresa.endereco_cep && (
              <Text style={s.rodapeLinha}>CEP {empresa.endereco_cep}</Text>
            )}
          </View>
          <View style={s.rodapeCol}>
            {/* Sem emoji no rodape — Helvetica do react-pdf nao renderiza
                todos os pictogramas (aparece como = ou < antes do texto).
                Labels em texto simples ficam mais formais e nunca quebram. */}
            {empresa.email_comercial && <Text style={s.rodapeLinha}>Email: {empresa.email_comercial}</Text>}
            {empresa.telefone && <Text style={s.rodapeLinha}>Tel: {empresa.telefone}</Text>}
            {empresa.whatsapp_comercial && <Text style={s.rodapeLinha}>WhatsApp: {empresa.whatsapp_comercial}</Text>}
            {empresa.instagram && <Text style={s.rodapeLinha}>Instagram: @{empresa.instagram.replace(/^@/, '')}</Text>}
            {empresa.site && <Text style={s.rodapeLinha}>Site: {empresa.site}</Text>}
          </View>
        </View>
      </Page>
    </Document>
  )
}
