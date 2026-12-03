// Baixa ou compartilha um PDF ja gerado como Blob.
//
// Historico: o download tradicional (`<a href="blob:...">`) salva o PDF
// no celular, mas quando o usuario compartilha pelo WhatsApp dentro do
// navegador o Chrome inclui a propria URL blob como texto na mensagem
// (blob:https://vangenda.vercel.app/<uuid>). O destinatario clica e ve 404
// porque blob URLs sao locais do navegador que as criou. Julimar reportou
// isso em 2026-12-03.
//
// `compartilharOuBaixarPdf` usa Web Share API Level 2 (`navigator.share
// ({ files })`) quando disponivel: o SO abre o compositor nativo e o
// WhatsApp (ou outro app) recebe o ARQUIVO como File, sem URL embutida.
// Fallback: download tradicional via <a download>. Aproveita o mesmo
// fluxo pra todo tipo de PDF do app (voucher, recibo, nota, repasse).

export type PdfParaCompartilhar = {
  blob: Blob
  nomeArquivo: string
  titulo?: string
  texto?: string
}

type ResultadoCompartilhamento = 'compartilhado' | 'baixado' | 'cancelado'

export async function compartilharOuBaixarPdf(args: PdfParaCompartilhar): Promise<ResultadoCompartilhamento> {
  const file = typeof File !== 'undefined'
    ? new File([args.blob], args.nomeArquivo, { type: 'application/pdf' })
    : null
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null
  const podeCompartilharArquivo = !!file
    && !!nav
    && typeof nav.share === 'function'
    && typeof nav.canShare === 'function'
    && nav.canShare({ files: [file] })
  if (podeCompartilharArquivo) {
    try {
      await nav.share({
        files: [file],
        title: args.titulo || args.nomeArquivo,
        text: args.texto || '',
      })
      return 'compartilhado'
    } catch (err: any) {
      // Usuario cancelou — AbortError. Nao caia no download, pra nao
      // duplicar arquivo. Qualquer outro erro: cai no fallback.
      if (err && (err.name === 'AbortError' || err.code === 20)) return 'cancelado'
    }
  }
  baixarComoArquivo(args.blob, args.nomeArquivo)
  return 'baixado'
}

export function baixarComoArquivo(blob: Blob, nomeArquivo: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
