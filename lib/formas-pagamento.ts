// Formas de pagamento que a empresa aceita, escolhidas em Configurações e
// impressas no voucher e nos relatórios. `null` = a empresa nunca escolheu:
// vale a lista que o voucher sempre mostrou.

export const FORMAS_PAGAMENTO = [
  { id: 'pix', rotulo: 'Pix', noTexto: 'pix' },
  { id: 'dinheiro', rotulo: 'Dinheiro', noTexto: 'dinheiro' },
  { id: 'cartao_credito', rotulo: 'Cartão de crédito', noTexto: 'cartão de crédito' },
  { id: 'cartao_debito', rotulo: 'Cartão de débito', noTexto: 'cartão de débito' },
  { id: 'transferencia', rotulo: 'Transferência bancária', noTexto: 'transferência bancária' },
  { id: 'boleto', rotulo: 'Boleto', noTexto: 'boleto' },
  { id: 'faturado', rotulo: 'Faturado', noTexto: 'faturado' },
]

const PADRAO = ['boleto', 'transferencia', 'dinheiro', 'cartao_credito', 'cartao_debito', 'pix']

export function formasAceitas(formas: string[] | null | undefined): string[] {
  return formas ?? PADRAO
}

export function alternarForma(formas: string[] | null | undefined, id: string): string[] {
  const atuais = formasAceitas(formas)
  return FORMAS_PAGAMENTO.map(f => f.id).filter(f => (f === id ? !atuais.includes(f) : atuais.includes(f)))
}

/** "Pix, dinheiro ou cartão de crédito." Vazio quando nenhuma foi marcada. */
export function textoFormas(formas: string[] | null | undefined): string {
  const nomes = formasAceitas(formas)
    .map(id => FORMAS_PAGAMENTO.find(f => f.id === id)?.noTexto)
    .filter((n): n is string => !!n)
  if (nomes.length === 0) return ''
  const texto = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} ou ${nomes[nomes.length - 1]}`
  return texto[0].toUpperCase() + texto.slice(1) + '.'
}

/** O que imprimir na parte "Pagamento": chave Pix e banco só saem se a forma estiver marcada. */
export function blocoPagamento(e: {
  formas_pagamento?: string[] | null
  chave_pix?: string | null
  banco_nome?: string | null
}) {
  const aceitas = formasAceitas(e.formas_pagamento)
  const pix = !!e.chave_pix && aceitas.includes('pix')
  const banco = !!e.banco_nome && aceitas.includes('transferencia')
  const texto = textoFormas(e.formas_pagamento)
  // Quem nunca escolheu só tinha essa parte com Pix ou banco cadastrado.
  return { pix, banco, texto, mostrar: pix || banco || (e.formas_pagamento != null && texto !== '') }
}
