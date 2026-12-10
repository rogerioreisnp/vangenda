/**
 * Relatorio de repasse ao motorista — Antonio 2026-12-10 via Julimar.
 *
 * Paralelo ao ReciboConsolidadoPDF (que e por cliente): agrupa os
 * atendimentos de UM motorista no periodo, com valor de repasse e status
 * (pago/a pagar). Serve pra ele mandar pro motorista acertar as contas.
 *
 * Diferenca pro ReciboRepasseMotoristaPDF (recibo individual de 1
 * atendimento): aqui sao VARIOS atendimentos agrupados.
 */
import { Document, Page, View, Text, Image, StyleSheet } from '@react-pdf/renderer'
import type { VoucherEmpresa } from './VoucherPDF'

export type LinhaRepasse = {
  numero: string | null
  data_hora: string
  origem: string
  destino: string
  valor_repasse: number
  status: 'pago' | 'a_pagar'
  data_pagamento?: string | null
  forma_pagamento?: string | null
}

export type RelatorioRepasseMotoristaProps = {
  empresa: VoucherEmpresa
  motorista: {
    nome: string
    documento?: string | null
    telefone?: string | null
    veiculo?: string | null
    placa?: string | null
  }
  periodo: { inicio: string; fim: string }
  linhas: LinhaRepasse[]
}

const fmtBRL = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtData = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''

const AZUL = '#0F6E56'
const AZUL_ESCURO = '#1D4ED8'
const CINZA_BG = '#F5F6F8'
const CINZA_BORDA = '#D9DCE3'
const CINZA_TXT = '#6B7280'

const FORMA_LABEL: Record<string, string> = {
  pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', cartao: 'Cartão',
}

const s = StyleSheet.create({
  page: { padding: 28, fontFamily: 'Helvetica', fontSize: 9, color: '#111' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  headerLeft: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  logo: { width: 40, height: 40 },
  empresaNome: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  empresaSub: { fontSize: 8, color: CINZA_TXT, marginTop: 1 },
  tag: {
    backgroundColor: AZUL, color: '#fff', paddingVertical: 5, paddingHorizontal: 12,
    fontFamily: 'Helvetica-Bold', fontSize: 10,
  },
  subtag: { fontSize: 8, color: CINZA_TXT, marginTop: 3, textAlign: 'right' },

  faixa: { backgroundColor: CINZA_BG, padding: 5, marginTop: 8, marginBottom: 5 },
  faixaTitulo: { fontFamily: 'Helvetica-Bold', fontSize: 10 },

  valor: { fontSize: 9, color: '#333' },

  // Tabela
  thead: {
    flexDirection: 'row',
    backgroundColor: AZUL,
    color: '#fff',
    paddingVertical: 5,
    paddingHorizontal: 4,
    marginTop: 4,
  },
  th: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: '#fff' },
  trow: {
    flexDirection: 'row',
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderBottom: `0.5pt solid ${CINZA_BORDA}` as any,
  },
  trowAlt: { backgroundColor: '#FAFBFC' },
  td: { fontSize: 8, color: '#333' },
  tdSub: { fontSize: 7, color: CINZA_TXT, marginTop: 1 },
  colNumero:   { width: 40 },
  colData:     { width: 55 },
  colTrecho:   { flex: 1 },
  colStatus:   { width: 90 },
  colValor:    { width: 60, textAlign: 'right' },

  resumoRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: 6, paddingVertical: 4,
  },

  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    backgroundColor: CINZA_BG, padding: 8, marginTop: 6,
  },
  totalLabel: { fontFamily: 'Helvetica-Bold', fontSize: 11 },
  totalValor: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: AZUL },

  rodape: {
    marginTop: 16, paddingTop: 8,
    borderTop: `1pt solid ${CINZA_BORDA}` as any,
  },
  rodapeLinha: { fontSize: 7, color: CINZA_TXT },
})

export function RelatorioRepasseMotoristaPDF({ empresa, motorista, periodo, linhas }: RelatorioRepasseMotoristaProps) {
  const totalPago = linhas.filter(l => l.status === 'pago').reduce((s, l) => s + Number(l.valor_repasse || 0), 0)
  const totalAPagar = linhas.filter(l => l.status !== 'pago').reduce((s, l) => s + Number(l.valor_repasse || 0), 0)
  const total = totalPago + totalAPagar
  const dataEmissao = new Date().toLocaleDateString('pt-BR')
  const endEmpresa = [empresa.endereco_rua, empresa.endereco_numero].filter(Boolean).join(', ')
  const cidUF = [empresa.cidade, empresa.estado].filter(Boolean).join('/')

  return (
    <Document>
      <Page size="A4" style={s.page} wrap>
        <View style={s.header}>
          <View style={s.headerLeft}>
            {empresa.logo_url && (
              // eslint-disable-next-line jsx-a11y/alt-text
              <Image src={empresa.logo_url} style={s.logo} />
            )}
            <View>
              <Text style={s.empresaNome}>{empresa.nome}</Text>
              {empresa.cnpj && <Text style={s.empresaSub}>CNPJ: {empresa.cnpj}</Text>}
            </View>
          </View>
          <View>
            <Text style={s.tag}>RELATÓRIO DE REPASSE</Text>
            <Text style={s.subtag}>Emitido em {dataEmissao}</Text>
          </View>
        </View>

        {/* Motorista */}
        <View style={s.faixa}><Text style={s.faixaTitulo}>Motorista</Text></View>
        <Text style={{ ...s.valor, fontFamily: 'Helvetica-Bold' }}>{motorista.nome}</Text>
        {motorista.documento && <Text style={s.valor}>Documento: {motorista.documento}</Text>}
        {motorista.telefone && <Text style={s.valor}>Tel: {motorista.telefone}</Text>}
        {(motorista.veiculo || motorista.placa) && (
          <Text style={s.valor}>
            {[motorista.veiculo, motorista.placa].filter(Boolean).join(' · ')}
          </Text>
        )}

        {/* Periodo */}
        <View style={s.faixa}><Text style={s.faixaTitulo}>Período</Text></View>
        <Text style={s.valor}>
          De {fmtData(periodo.inicio)} até {fmtData(periodo.fim)}
          {' · '}{linhas.length} atendimento{linhas.length !== 1 ? 's' : ''}
        </Text>

        {/* Tabela */}
        <View style={s.faixa}><Text style={s.faixaTitulo}>Atendimentos</Text></View>
        <View style={s.thead}>
          <Text style={{ ...s.th, ...s.colNumero }}>Nº</Text>
          <Text style={{ ...s.th, ...s.colData }}>Data</Text>
          <Text style={{ ...s.th, ...s.colTrecho }}>Trecho</Text>
          <Text style={{ ...s.th, ...s.colStatus }}>Status</Text>
          <Text style={{ ...s.th, ...s.colValor }}>Repasse</Text>
        </View>
        {linhas.map((l, i) => {
          const pago = l.status === 'pago'
          const statusTxt = pago
            ? `✓ Pago${l.data_pagamento ? ` ${fmtData(l.data_pagamento)}` : ''}${l.forma_pagamento ? ` (${FORMA_LABEL[l.forma_pagamento] || l.forma_pagamento})` : ''}`
            : 'A pagar'
          return (
            <View key={i} style={{ ...s.trow, ...(i % 2 === 1 ? s.trowAlt : {}) }} wrap={false}>
              <Text style={{ ...s.td, ...s.colNumero }}>{l.numero || '—'}</Text>
              <Text style={{ ...s.td, ...s.colData }}>{fmtData(l.data_hora)}</Text>
              <Text style={{ ...s.td, ...s.colTrecho }}>{l.origem} → {l.destino}</Text>
              <Text style={{ ...s.td, ...s.colStatus, color: pago ? AZUL : AZUL_ESCURO }}>{statusTxt}</Text>
              <Text style={{ ...s.td, ...s.colValor }}>R$ {fmtBRL(l.valor_repasse)}</Text>
            </View>
          )
        })}

        {/* Subtotais pago/a pagar — so aparecem quando ha os dois tipos */}
        {totalPago > 0 && totalAPagar > 0 && (
          <>
            <View style={s.resumoRow}>
              <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 9, color: AZUL }}>Subtotal pago</Text>
              <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 9, color: AZUL }}>R$ {fmtBRL(totalPago)}</Text>
            </View>
            <View style={s.resumoRow}>
              <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 9, color: AZUL_ESCURO }}>Subtotal a pagar</Text>
              <Text style={{ fontFamily: 'Helvetica-Bold', fontSize: 9, color: AZUL_ESCURO }}>R$ {fmtBRL(totalAPagar)}</Text>
            </View>
          </>
        )}

        {/* Total geral */}
        <View style={s.totalRow}>
          <View>
            <Text style={s.totalLabel}>Total do período</Text>
            {totalAPagar > 0 && (
              <Text style={{ fontSize: 8, color: AZUL_ESCURO, marginTop: 2 }}>
                Pendente: R$ {fmtBRL(totalAPagar)}
              </Text>
            )}
          </View>
          <Text style={s.totalValor}>R$ {fmtBRL(total)}</Text>
        </View>

        {/* Rodape */}
        <View style={s.rodape}>
          <Text style={s.rodapeLinha}>{empresa.nome.toUpperCase()}</Text>
          {(endEmpresa || cidUF) && (
            <Text style={s.rodapeLinha}>
              {[endEmpresa, empresa.endereco_bairro, cidUF, empresa.endereco_cep ? `CEP ${empresa.endereco_cep}` : ''].filter(Boolean).join(' · ')}
            </Text>
          )}
          <Text style={s.rodapeLinha}>
            {[empresa.telefone, empresa.email_comercial, empresa.instagram ? `@${empresa.instagram.replace(/^@/,'')}` : '', empresa.site].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Page>
    </Document>
  )
}
