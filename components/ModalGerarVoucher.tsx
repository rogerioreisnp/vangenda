'use client'
/**
 * Modal simples pro gestor gerar o voucher PDF de um atendimento.
 * Duas acoes: Baixar PDF (blob local) ou Enviar por email (Resend server-side).
 * O PDF e gerado 100% no cliente com @react-pdf/renderer — nao chama servico
 * externo pra criar (so pra enviar email).
 */
import { trajeto } from '@/lib/tipo-servico'
import { useState } from 'react'
import { pdf } from '@react-pdf/renderer'
import { VoucherPDF, type VoucherEmpresa, type VoucherCliente, type VoucherAtendimento } from './VoucherPDF'
import { compartilharOuBaixarPdf } from '@/lib/baixar-pdf'
import { cabecalhoComLogin } from '@/lib/cabecalho-login'

type Props = {
  empresa: VoucherEmpresa
  cliente: VoucherCliente
  atendimento: VoucherAtendimento
  emailCliente?: string | null
  onFechar: () => void
  // 'nota_servico' = mesmo espelho do voucher, sem observacoes e com outro
  // titulo. Default 'voucher'. Ver VoucherPDF.tsx.
  modo?: 'voucher' | 'nota_servico'
}

// Detecta se o aparelho suporta compartilhar ARQUIVO (Web Share Level 2).
// Nesses navegadores o botao "Baixar" vira "Compartilhar" — abre o SO e
// o WhatsApp recebe so o PDF, sem link blob (Julimar 2026-12-03).
function suportaCompartilharArquivo(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as any
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false
  try {
    const dummy = new File([new Blob(['x'], { type: 'application/pdf' })], 'teste.pdf', { type: 'application/pdf' })
    return nav.canShare({ files: [dummy] })
  } catch { return false }
}

export default function ModalGerarVoucher({ empresa, cliente, atendimento: dados, emailCliente, onFechar, modo = 'voucher' }: Props) {
  const [gerando, setGerando] = useState<null | 'baixar' | 'email'>(null)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [podeCompartilhar] = useState(() => suportaCompartilharArquivo())
  const ehNota = modo === 'nota_servico'
  // CNH e dado pessoal do motorista: so vai se o gestor marcar, a cada voucher.
  const [incluirCnh, setIncluirCnh] = useState(false)
  // Dois vouchers: o do cliente (com valor) e o do motorista (sem valor).
  const [destino, setDestino] = useState<'cliente' | 'motorista'>('cliente')
  const paraMotorista = !ehNota && destino === 'motorista'
  const motoristas = ehNota ? [] : [dados.motorista, dados.volta?.motorista, dados.motorista2].filter(m => m?.nome)
  const temCnh = motoristas.some(m => m?.cnh)
  const semCnh = <T extends VoucherAtendimento['motorista']>(m: T) => m && { ...m, cnh: null }
  const atendimento: VoucherAtendimento = incluirCnh && !paraMotorista ? dados : {
    ...dados,
    motorista: semCnh(dados.motorista),
    motorista2: semCnh(dados.motorista2),
    volta: dados.volta && { ...dados.volta, motorista: semCnh(dados.volta.motorista) },
  }
  const docLabel = ehNota ? 'Nota de serviço' : paraMotorista ? 'Voucher do motorista' : 'Voucher'
  const arquivoPrefixo = ehNota ? 'nota-servico' : paraMotorista ? 'voucher-motorista' : 'voucher'

  async function baixarPDF() {
    setErro(''); setSucesso('')
    setGerando('baixar')
    try {
      const blob = await pdf(
        <VoucherPDF empresa={empresa} cliente={cliente} atendimento={atendimento} modo={modo} paraMotorista={paraMotorista} />
      ).toBlob()
      // Em celular, abre o "Compartilhar" do sistema (WhatsApp, email etc)
      // mandando o arquivo puro. No desktop ou browser sem suporte, cai no
      // download tradicional. Evita o link blob aparecer como texto no
      // WhatsApp (Julimar 2026-12-03).
      const resultado = await compartilharOuBaixarPdf({
        blob,
        nomeArquivo: `${arquivoPrefixo}-${atendimento.numero || 'reserva'}.pdf`,
        titulo: `${docLabel}${atendimento.numero ? ` ${atendimento.numero}` : ''}`,
      })
      if (resultado === 'compartilhado') setSucesso(`${docLabel} ${ehNota ? 'compartilhada' : 'compartilhado'}.`)
      else if (resultado === 'baixado') setSucesso(`${docLabel} ${ehNota ? 'baixada' : 'baixado'} com sucesso.`)
    } catch (e: any) {
      setErro(e?.message || 'Erro ao gerar PDF')
    } finally {
      setGerando(null)
    }
  }

  async function enviarPorEmail() {
    setErro(''); setSucesso('')
    if (!emailCliente) {
      setErro('Cliente sem email cadastrado. Use "Baixar" e envie manualmente.')
      return
    }
    setGerando('email')
    try {
      const blob = await pdf(
        <VoucherPDF empresa={empresa} cliente={cliente} atendimento={atendimento} modo={modo} paraMotorista={paraMotorista} />
      ).toBlob()
      const base64 = await new Promise<string>((res, rej) => {
        const reader = new FileReader()
        reader.onloadend = () => {
          const result = reader.result as string
          const b64 = result.split(',')[1] || ''
          res(b64)
        }
        reader.onerror = () => rej(new Error('Falha ao ler PDF'))
        reader.readAsDataURL(blob)
      })
      const resp = await fetch('/api/enviar-voucher-email', {
        method: 'POST',
        headers: await cabecalhoComLogin(),
        body: JSON.stringify({
          email: emailCliente,
          cliente_nome: cliente.nome,
          empresa_nome: empresa.nome,
          numero: atendimento.numero,
          pdf_base64: base64,
          documento: modo,
        }),
      })
      const data = await resp.json()
      if (!resp.ok) throw new Error(data?.error || 'Erro ao enviar')
      setSucesso(`Enviado para ${emailCliente}`)
    } catch (e: any) {
      setErro(e?.message || 'Erro ao enviar email')
    } finally {
      setGerando(null)
    }
  }

  // z-[70] fica acima da ficha do atendimento (z-[60]) e da bottom nav (z-50).
  // pb-24 evita botao final ser cortado pela nav — fix Julimar 2026-07-26.
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ background: 'rgba(0,0,0,0.4)' }} onClick={onFechar}>
      <div className="w-full max-w-lg bg-white rounded-t-2xl p-5 pb-24 flex flex-col gap-3" style={{ maxHeight: '92dvh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="text-base font-bold text-gray-800">📄 {ehNota ? 'Nota de serviço' : 'Voucher do atendimento'}</p>
          <button onClick={onFechar} className="text-gray-400 text-xl leading-none">✕</button>
        </div>

        <div className="rounded-xl p-3" style={{ background: '#F5F6F8' }}>
          <p className="text-xs text-gray-500">
            {atendimento.numero ? `Nº ${atendimento.numero} · ` : ''}
            {trajeto(atendimento.origem, atendimento.destino)}
          </p>
          <p className="text-sm font-semibold text-gray-800 mt-0.5">Cliente: {cliente.nome}</p>
        </div>

        {!ehNota && (
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1.5">Para quem é este voucher?</p>
            <div className="grid grid-cols-2 gap-2">
              {([['cliente', '👤 Para o cliente'], ['motorista', '🚗 Para o motorista']] as const).map(([v, label]) => (
                <button key={v} type="button" onClick={() => { setDestino(v); setErro(''); setSucesso('') }}
                  className="py-2.5 rounded-xl text-xs font-semibold border"
                  style={destino === v
                    ? { background: '#0F6E56', color: '#fff', borderColor: '#0F6E56' }
                    : { background: '#fff', color: '#374151', borderColor: '#e5e7eb' }}>
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-600 mt-1.5">
              {paraMotorista ? (dados.responsavel ? 'Sai sem nenhum valor, com o nome e o telefone do responsável.' : 'Sai sem nenhum valor e sem os dados de quem contratou.') : 'Sai completo, com os valores.'}
            </p>
          </div>
        )}

        {!paraMotorista && motoristas.length > 0 && (temCnh ? (
          <label className="rounded-xl p-3 border flex items-start gap-3 cursor-pointer" style={{ borderColor: '#E5E7EB' }}>
            <input type="checkbox" checked={incluirCnh} onChange={e => setIncluirCnh(e.target.checked)}
              className="mt-0.5 w-5 h-5 flex-shrink-0" style={{ accentColor: '#0F6E56' }} />
            <span>
              <span className="block text-sm font-semibold text-gray-800">Incluir a CNH do motorista</span>
              <span className="block text-xs text-gray-600 mt-0.5">É um dado pessoal dele. Marque só quando o cliente pedir.</span>
            </span>
          </label>
        ) : (
          <p className="text-xs text-gray-600">Para incluir a CNH no voucher, preencha o número no cadastro do motorista.</p>
        ))}

        <button onClick={baixarPDF} disabled={gerando !== null}
          className="w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
          style={{ background: '#0F6E56', color: '#fff' }}>
          {gerando === 'baixar'
            ? 'Gerando PDF...'
            : podeCompartilhar
              ? '📤 Compartilhar PDF'
              : '⬇️ Baixar PDF'}
        </button>

        {!paraMotorista && (
          <button onClick={enviarPorEmail} disabled={gerando !== null || !emailCliente}
            className="w-full py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            style={{ background: '#1D9E75', color: '#fff' }}>
            {gerando === 'email'
              ? 'Enviando...'
              : emailCliente
                ? `✉ Enviar para ${emailCliente}`
                : '✉ Sem email do cliente'}
          </button>
        )}

        {erro && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-xl">{erro}</p>}
        {sucesso && <p className="text-xs text-green-700 bg-green-50 px-3 py-2 rounded-xl">✓ {sucesso}</p>}

        {!paraMotorista && <p className="text-[10px] text-gray-400 mt-1 text-center">
          {ehNota ? 'A nota de serviço usa' : 'O voucher usa'} os dados fiscais e bancários da empresa. Preencha em <b>Configurações</b> se faltar informação.
        </p>}
      </div>
    </div>
  )
}
