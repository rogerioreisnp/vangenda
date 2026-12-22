import { supabase } from './supabase'
import { cabecalhoComLogin } from './cabecalho-login'

/**
 * Refaz o lembrete do motorista de acordo com a situação atual da corrida
 * (cancela, agenda ou reagenda). Nunca lança erro: lembrete é conveniência e
 * não pode travar a tela.
 */
export async function agendarLembrete(corridaId: string): Promise<void> {
  try {
    await fetch('/api/agendar-lembrete', {
      method: 'POST',
      headers: await cabecalhoComLogin(),
      body: JSON.stringify({ corrida_id: corridaId }),
    })
  } catch (e) {
    console.error('agendar-lembrete falhou:', e)
  }
}

/**
 * Apaga a corrida limpando antes o lembrete. O id do lembrete fica na própria
 * corrida: depois de apagada, não dá mais para cancelar o aviso.
 */
export async function apagarCorridaDoBanco(corridaId: string): Promise<string | null> {
  await supabase.from('corridas_empresa').update({ status: 'cancelada' }).eq('id', corridaId)
  await Promise.race([agendarLembrete(corridaId), new Promise(r => setTimeout(r, 5000))])
  const { error } = await supabase.from('corridas_empresa').delete().eq('id', corridaId)
  return error?.message ?? null
}
