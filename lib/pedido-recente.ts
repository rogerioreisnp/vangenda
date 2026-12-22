/** Tempo máximo entre o pedido ser gravado e o aviso ser pedido. */
export const JANELA_PEDIDO_MS = 5 * 60 * 1000

/**
 * Entre os pedidos lidos do banco, devolve os que acabaram de ser gravados, do
 * mais novo para o mais antigo. É o que impede disparar aviso sem um pedido real.
 */
export function pedidosRecentes<T>(linhas: T[] | null, quando: (l: T) => string | null | undefined, agora = Date.now()): T[] {
  return (linhas || [])
    .map(l => ({ l, t: new Date(quando(l) || 0).getTime() }))
    .filter(x => agora - x.t <= JANELA_PEDIDO_MS && x.t - agora <= JANELA_PEDIDO_MS)
    .sort((a, b) => b.t - a.t)
    .map(x => x.l)
}

/** Pedido com o mesmo nome informado pela tela; se nenhum bater, o mais novo. */
export function escolherPedido<T>(recentes: T[], nome: (l: T) => string | null, nomeInformado: unknown): T | null {
  const alvo = typeof nomeInformado === 'string' ? nomeInformado.trim() : ''
  return recentes.find(l => (nome(l) || '').trim() === alvo) ?? recentes[0] ?? null
}
