// Guarda no aparelho o cadastro de motorista ainda não salvo, para a pessoa não
// perder o que digitou se der erro ou se ela sair da tela. A senha nunca entra.
const VALIDADE = 7 * 24 * 60 * 60 * 1000
const chave = (empresaId: string) => `rotagenda-rascunho-motorista-${empresaId}`

export function guardarRascunho(empresaId: string, form: Record<string, any>) {
  const { senha: _senha, ...dados } = form
  try { localStorage.setItem(chave(empresaId), JSON.stringify({ em: Date.now(), dados })) } catch {}
}

export function lerRascunho(empresaId: string): Record<string, any> | null {
  try {
    const { em, dados } = JSON.parse(localStorage.getItem(chave(empresaId)) || 'null') ?? {}
    if (!dados || Date.now() - em > VALIDADE || !Array.isArray(dados.veiculos) || !Array.isArray(dados.idiomas)) return null
    return dados
  } catch { return null }
}

export function apagarRascunho(empresaId: string) {
  try { localStorage.removeItem(chave(empresaId)) } catch {}
}
