/**
 * Gera Excel do relatorio de repasse ao motorista. Cliente-side.
 * Paralelo ao gerar-relatorio-excel.ts (que e por cliente).
 */
import ExcelJS from 'exceljs'
import type { RelatorioRepasseMotoristaProps } from '@/components/RelatorioRepasseMotoristaPDF'

const fmtData = (iso: string) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : ''
const FORMA_LABEL: Record<string, string> = {
  pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', cartao: 'Cartão',
}

export async function baixarRelatorioRepasseExcel(props: RelatorioRepasseMotoristaProps) {
  const { empresa, motorista, periodo, linhas, reembolsos = [] } = props
  const wb = new ExcelJS.Workbook()
  wb.creator = empresa.nome
  wb.created = new Date()

  const ws = wb.addWorksheet('Repasse', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
  })

  // Titulo empresa
  ws.mergeCells('A1:F1')
  ws.getCell('A1').value = empresa.nome
  ws.getCell('A1').font = { size: 14, bold: true, color: { argb: 'FF0F6E56' } }

  ws.mergeCells('A2:F2')
  ws.getCell('A2').value = [
    empresa.cnpj ? `CNPJ: ${empresa.cnpj}` : null,
    [empresa.endereco_rua, empresa.endereco_numero].filter(Boolean).join(', '),
    empresa.cidade && empresa.estado ? `${empresa.cidade}/${empresa.estado}` : null,
  ].filter(Boolean).join(' · ')
  ws.getCell('A2').font = { size: 9, color: { argb: 'FF6B7280' } }

  // Motorista + periodo
  ws.mergeCells('A4:F4')
  ws.getCell('A4').value = `Motorista: ${motorista.nome}`
  ws.getCell('A4').font = { size: 11, bold: true }

  ws.mergeCells('A5:F5')
  ws.getCell('A5').value =
    `Período: ${fmtData(periodo.inicio)} até ${fmtData(periodo.fim)} · ${linhas.length} atendimento${linhas.length !== 1 ? 's' : ''}`
  ws.getCell('A5').font = { size: 10 }

  // Header da tabela (linha 7)
  const headerRow = ws.getRow(7)
  headerRow.values = ['Nº', 'Data', 'Origem', 'Destino', 'Status', 'Repasse (R$)']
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

  let totalPago = 0
  let totalAPagar = 0
  linhas.forEach((l, i) => {
    const pago = l.status === 'pago'
    const statusTxt = pago
      ? `✓ Pago${l.data_pagamento ? ` em ${fmtData(l.data_pagamento)}` : ''}${l.forma_pagamento ? ` (${FORMA_LABEL[l.forma_pagamento] || l.forma_pagamento})` : ''}`
      : 'A pagar'
    const v = Number(l.valor_repasse || 0)
    if (pago) totalPago += v; else totalAPagar += v
    const row = ws.addRow([
      l.numero || '—',
      fmtData(l.data_hora),
      l.origem,
      l.destino,
      statusTxt,
      v,
    ])
    row.getCell(6).numFmt = 'R$ #,##0.00'
    row.getCell(5).font = { color: { argb: pago ? 'FF0F6E56' : 'FF1D4ED8' } }
    if (i % 2 === 1) {
      row.eachCell(c => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAFBFC' } }
      })
    }
    row.eachCell(c => {
      c.border = { bottom: { style: 'hair', color: { argb: 'FFD9DCE3' } } }
    })
  })

  // Reembolsos ao motorista (despesa que ele pagou do bolso) — Antonio
  // 2026-12-15. Somam no total, junto do repasse.
  if (reembolsos.length > 0) {
    const subRep = ws.addRow(['', '', '', '', 'Subtotal repasses', totalPago + totalAPagar])
    subRep.font = { bold: true }
    subRep.getCell(5).alignment = { horizontal: 'right' }
    subRep.getCell(6).numFmt = 'R$ #,##0.00'

    ws.addRow([])
    const tituloReemb = ws.addRow(['Reembolsos ao motorista'])
    tituloReemb.font = { bold: true, size: 11, color: { argb: 'FF854F0B' } }
    const headReemb = ws.addRow(['Atend.', 'Data', 'Categoria', 'Descrição', 'Status', 'Valor (R$)'])
    headReemb.eachCell(c => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF854F0B' } }
    })
    let totalReemb = 0
    reembolsos.forEach(r => {
      const pago = r.status === 'pago'
      const v = Number(r.valor || 0)
      totalReemb += v
      if (pago) totalPago += v; else totalAPagar += v
      const row = ws.addRow([
        r.atendimento_numero || '—',
        fmtData(r.data),
        r.categoria || '',
        r.descricao,
        pago ? `✓ Pago${r.data_pagamento ? ` em ${fmtData(r.data_pagamento)}` : ''}` : 'A pagar',
        v,
      ])
      row.getCell(6).numFmt = 'R$ #,##0.00'
      row.getCell(5).font = { color: { argb: pago ? 'FF0F6E56' : 'FF1D4ED8' } }
      row.eachCell(c => {
        c.border = { bottom: { style: 'hair', color: { argb: 'FFD9DCE3' } } }
      })
    })
    const subReemb = ws.addRow(['', '', '', '', 'Subtotal reembolsos', totalReemb])
    subReemb.font = { bold: true }
    subReemb.getCell(5).alignment = { horizontal: 'right' }
    subReemb.getCell(6).numFmt = 'R$ #,##0.00'
    ws.addRow([])
  }

  // Subtotais pago / a pagar (so quando tem os dois)
  if (totalPago > 0 && totalAPagar > 0) {
    const subPago = ws.addRow(['', '', '', '', 'Subtotal pago', totalPago])
    subPago.getCell(5).alignment = { horizontal: 'right' }
    subPago.getCell(6).numFmt = 'R$ #,##0.00'
    subPago.font = { bold: true, color: { argb: 'FF0F6E56' } }

    const subAPagar = ws.addRow(['', '', '', '', 'Subtotal a pagar', totalAPagar])
    subAPagar.getCell(5).alignment = { horizontal: 'right' }
    subAPagar.getCell(6).numFmt = 'R$ #,##0.00'
    subAPagar.font = { bold: true, color: { argb: 'FF1D4ED8' } }
  }

  // Total geral
  ws.addRow([])
  const totalRow = ws.addRow(['', '', '', '', 'TOTAL', totalPago + totalAPagar])
  totalRow.font = { bold: true }
  totalRow.getCell(5).alignment = { horizontal: 'right' }
  totalRow.getCell(6).numFmt = 'R$ #,##0.00'
  totalRow.eachCell((c, colIdx) => {
    if (colIdx >= 5) {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE1F5EE' } }
      c.font = { bold: true, color: { argb: 'FF0F6E56' } }
    }
  })

  ws.columns = [
    { width: 10 },  // Nº
    { width: 12 },  // Data
    { width: 28 },  // Origem
    { width: 28 },  // Destino
    { width: 30 },  // Status
    { width: 15 },  // Valor
  ]

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const nomeArq = `repasse-${motorista.nome.replace(/[^a-zA-Z0-9]/g, '_')}-${periodo.inicio}-a-${periodo.fim}.xlsx`
  a.href = url
  a.download = nomeArq
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
