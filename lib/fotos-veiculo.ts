import { supabase } from '@/lib/supabase'
import { reduzirImagem } from '@/lib/foto-perfil'
import { textoLugares } from '@/lib/lugares'
import { nomeComTipo } from '@/lib/tipo-veiculo'

const BUCKET = 'fotos-veiculos'

export type VeiculoFrota = {
  veiculo: string; cor: string | null; placa: string | null; capacidade: number | null; tipo: string | null
  foto_externa_url: string | null; foto_interna_url: string | null
}

/** Texto gravado no atendimento: "Ducato · Van cargo (furgão) · Branca · ABC1D23". */
export const nomeVeiculo = (v: VeiculoFrota) =>
  [nomeComTipo(v.veiculo, v.tipo), v.cor, v.placa, textoLugares(v.capacidade)].filter(Boolean).join(' · ')

const soPlaca = (t: string | null) => (t || '').replace(/[^a-z0-9]/gi, '').toUpperCase()

/**
 * Fotos do carro escolhido no atendimento. Procura pelo texto igual e, se o
 * cadastro mudou depois (cor, lugares), pela placa.
 */
export function fotosDoVeiculo(texto: string | null | undefined, frota: VeiculoFrota[]): string[] {
  if (!texto) return []
  const partes = texto.split(' · ').map(soPlaca)
  const v = frota.find(x => nomeVeiculo(x) === texto)
    ?? frota.find(x => soPlaca(x.placa) !== '' && partes.includes(soPlaca(x.placa)))
  return v ? [v.foto_externa_url, v.foto_interna_url].filter((u): u is string => !!u) : []
}

export async function enviarFotoVeiculo(empresaId: string, arquivo: File): Promise<string> {
  const imagem = await reduzirImagem(arquivo, 900)
  const caminho = `${empresaId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, imagem, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl
}

/** Apaga arquivos que não são mais usados. Se falhar, só sobra um arquivo pequeno. */
export function apagarFotosVeiculo(urls: (string | null | undefined)[]) {
  const marcador = `/storage/v1/object/public/${BUCKET}/`
  const caminhos = urls.flatMap(u => (u?.includes(marcador) ? [decodeURIComponent(u.split(marcador)[1])] : []))
  if (caminhos.length) supabase.storage.from(BUCKET).remove(caminhos).then(({ error }) => {
    if (error) console.error('[fotos veiculo]', error.message)
  })
}
