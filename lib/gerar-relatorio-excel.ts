/**
 * Gera Excel do relatorio consolidado usando exceljs. Cliente-side.
 * Formato profissional: cabecalho colorido, largura de colunas ajustada,
 * total na ultima linha em bold com formato R$.
 */
import ExcelJS from 'exceljs'
import type { LinhaConsolidado, ReciboConsolidadoProps } from '@/components/ReciboConsolidadoPDF'

const fmtData = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''

export async function baixarRelatorioExcel(props: ReciboConsolidadoProps) {
  const { empresa, cliente, periodo, linhas, reembolsos = [] } = props
  const wb = new ExcelJS.Workbook()
  wb.creator = empresa.nome
  wb.created = new Date()

  const ws = wb.addWorksheet('Atendimentos', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
  })

  // Coluna Motorista so entra se tiver pelo menos 1 linha com motorista
  // (Julimar 2026-12-10). Com ela sao 7 colunas, sem ela 6.
  const temMotorista = linhas.some(l => l.motorista)
  const ultimaColLetra = temMotorista ? 'G' : 'F'
  const colValorIdx = temMotorista ? 7 : 6
  const colPenultimaIdx = colValorIdx - 1

  // Titulo empresa
  ws.mergeCells(`A1:${ultimaColLetra}1`)
  ws.getCell('A1').value = empresa.nome
  ws.getCell('A1').font = { size: 14, bold: true, color: { argb: 'FF0F6E56' } }
  ws.getCell('A1').alignment = { horizontal: 'left' }

  ws.mergeCells(`A2:${ultimaColLetra}2`)
  ws.getCell('A2').value = [
    empresa.cnpj ? `CNPJ: ${empresa.cnpj}` : null,
    empresa.inscricao_estadual ? `IE: ${empresa.inscricao_estadual}` : null,
    [empresa.endereco_rua, empresa.endereco_numero].filter(Boolean).join(', '),
    empresa.cidade && empresa.estado ? `${empresa.cidade}/${empresa.estado}` : null,
  ].filter(Boolean).join(' · ')
  ws.getCell('A2').font = { size: 9, color: { argb: 'FF6B7280' } }

  // Cliente + periodo
  ws.mergeCells(`A4:${ultimaColLetra}4`)
  ws.getCell('A4').value = `Cliente: ${cliente.nome}`
  ws.getCell('A4').font = { size: 11, bold: true }

  ws.mergeCells(`A5:${ultimaColLetra}5`)
  ws.getCell('A5').value =
    `Período: ${fmtData(periodo.inicio)} até ${fmtData(periodo.fim)} · ${linhas.length} atendimento${linhas.length !== 1 ? 's' : ''}`
  ws.getCell('A5').font = { size: 10 }

  // Header da tabela (linha 7)
  const headerRow = ws.getRow(7)
  headerRow.values = temMotorista
    ? ['Nº', 'Data', 'Origem', 'Destino', 'Passageiro', 'Motorista', 'Valor (R$)']
    : ['Nº', 'Data', 'Origem', 'Destino', 'Passageiro', 'Valor (R$)']
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F6E56' } }
    cell.alignment = { vertical: 'middle', horizontal: 'left' }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD9DCE3' } },
      left: { style: 'thin', color: { argb: 'FFD9DCE3' } },
      bottom: { style: 'thin', color: { argb: 'FFD9DCE3' } },
      right: { style: 'thin', color: { argb: 'FFD9DCE3' } },
    }
  })
  ws.getRow(7).height = 22

  // Linhas de dados
  linhas.forEach((l, i) => {
    // Excedentes somam no `valor` da linha. Breakdown vira sub-linhas em
    // italico recuadas, mostrando "Servico base + extras" (Julimar 2026-11-29).
    const exc = (l.excedentes || []).filter(e => Number(e.total) > 0)
    const somaExc = exc.reduce((s, e) => s + Number(e.total), 0)
    const base = Number(l.valor || 0) - somaExc
    const corFundoAlt = i % 2 === 1
    const row = ws.addRow(temMotorista
      ? [l.numero || '—', fmtData(l.data_hora), l.origem, l.destino, l.passageiro || '—', l.motorista || '—', Number(l.valor || 0)]
      : [l.numero || '—', fmtData(l.data_hora), l.origem, l.destino, l.passageiro || '—', Number(l.valor || 0)]
    )
    row.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
    if (corFundoAlt) {
      row.eachCell(c => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFBFC' } }
      })
    }
    row.eachCell(c => {
      c.border = {
        bottom: { style: 'hair', color: { argb: 'FFD9DCE3' } },
      }
    })
    if (exc.length > 0) {
      const subBaseRow = temMotorista
        ? ['', '', '· Serviço base', '', '', '', base]
        : ['', '', '· Serviço base', '', '', base]
      const subBase = ws.addRow(subBaseRow)
      subBase.getCell(3).font = { italic: true, color: { argb: 'FF6B7280' }, size: 10 }
      subBase.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
      subBase.getCell(colValorIdx).font = { italic: true, color: { argb: 'FF6B7280' }, size: 10 }
      if (corFundoAlt) subBase.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFBFC' } } })
      exc.forEach(e => {
        const subExcRow = temMotorista
          ? ['', '', `· ${e.descricao}`, '', '', '', Number(e.total)]
          : ['', '', `· ${e.descricao}`, '', '', Number(e.total)]
        const subExc = ws.addRow(subExcRow)
        subExc.getCell(3).font = { italic: true, color: { argb: 'FF6B7280' }, size: 10 }
        subExc.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
        subExc.getCell(colValorIdx).font = { italic: true, color: { argb: 'FF6B7280' }, size: 10 }
        if (corFundoAlt) subExc.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFBFC' } } })
      })
    }
  })

  // Subtotal atendimentos (so quando ha reembolsos pra somar depois)
  const totalAt = linhas.reduce((s, l) => s + Number(l.valor || 0), 0)
  const totalReemb = reembolsos.reduce((s, r) => s + Number(r.valor || 0), 0)
  // Monta uma linha "label na penultima coluna + valor na ultima" sem
  // depender do numero de colunas da tabela. Util pros subtotais e total.
  const linhaRotuloValor = (rotulo: string, valor: number) => {
    const arr: (string | number)[] = Array(colValorIdx).fill('')
    arr[colPenultimaIdx - 1] = rotulo
    arr[colValorIdx - 1] = valor
    return arr
  }
  if (reembolsos.length > 0) {
    const subAt = ws.addRow(linhaRotuloValor('Subtotal atendimentos', totalAt))
    subAt.getCell(colPenultimaIdx).alignment = { horizontal: 'right' }
    subAt.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
    subAt.font = { bold: true }

    // Cabecalho da secao de reembolsos
    ws.addRow([])
    const rHeaderRow = ws.addRow(['Despesas reembolsáveis'])
    rHeaderRow.font = { bold: true, size: 11, color: { argb: 'FF854F0B' } }
    ws.mergeCells(`A${rHeaderRow.number}:${ultimaColLetra}${rHeaderRow.number}`)

    // Cabecalho da tabela de reembolsos usa as mesmas colunas: Data,
    // Descricao, Categoria, Atendimento, [Motorista], Valor
    const rHeadArr: (string)[] = temMotorista
      ? ['Data', 'Descrição', 'Categoria', 'Atendimento', '', '', 'Valor (R$)']
      : ['Data', 'Descrição', 'Categoria', 'Atendimento', '', 'Valor (R$)']
    const rHead = ws.addRow(rHeadArr)
    rHead.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    rHead.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF854F0B' } }
      cell.alignment = { vertical: 'middle', horizontal: 'left' }
    })

    reembolsos.forEach((r, i) => {
      const rowArr: (string | number)[] = temMotorista
        ? [fmtData(r.data), r.descricao, r.categoria || '', r.atendimento_numero || '—', '', '', Number(r.valor || 0)]
        : [fmtData(r.data), r.descricao, r.categoria || '', r.atendimento_numero || '—', '', Number(r.valor || 0)]
      const row = ws.addRow(rowArr)
      row.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
      if (i % 2 === 1) {
        row.eachCell(c => {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF9E7' } }
        })
      }
    })
    const subReemb = ws.addRow(linhaRotuloValor('Subtotal reembolsos', totalReemb))
    subReemb.getCell(colPenultimaIdx).alignment = { horizontal: 'right' }
    subReemb.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
    subReemb.font = { bold: true }
  }

  // Total geral
  ws.addRow([])
  const totalRow = ws.addRow(linhaRotuloValor('TOTAL', totalAt + totalReemb))
  totalRow.font = { bold: true }
  totalRow.getCell(colPenultimaIdx).alignment = { horizontal: 'right' }
  totalRow.getCell(colValorIdx).numFmt = 'R$ #,##0.00'
  totalRow.eachCell((c, colIdx) => {
    if (colIdx >= colPenultimaIdx) {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F5EE' } }
      c.font = { bold: true, color: { argb: 'FF0F6E56' } }
    }
  })

  // Largura das colunas
  ws.columns = temMotorista
    ? [
        { width: 10 },  // Nº
        { width: 12 },  // Data
        { width: 28 },  // Origem
        { width: 28 },  // Destino
        { width: 22 },  // Passageiro
        { width: 22 },  // Motorista
        { width: 15 },  // Valor
      ]
    : [
        { width: 10 },  // Nº
        { width: 12 },  // Data
        { width: 30 },  // Origem
        { width: 30 },  // Destino
        { width: 25 },  // Passageiro
        { width: 15 },  // Valor
      ]

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const nomeArq = `relatorio-${cliente.nome.replace(/[^a-zA-Z0-9]/g, '_')}-${periodo.inicio}-a-${periodo.fim}.xlsx`
  a.href = url
  a.download = nomeArq
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
