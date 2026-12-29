import { supabase } from '@/lib/supabase'
import { reduzirImagem } from '@/lib/foto-perfil'

// Comprovantes de despesa: pasta privada, guardada pelo caminho (não por
// link). Para ver, pede-se um link que vale poucos minutos.
const BUCKET = 'comprovantes-despesas'
const LIMITE_PDF = 5 * 1024 * 1024

export const MAX_COMPROVANTES = 5
export const ehPdf = (nome: string) => /\.pdf$/i.test(nome)

/** Motivo para não aceitar o arquivo, ou null se está tudo certo. */
export function problemaNoArquivo(a: File): string | null {
  const pdf = a.type === 'application/pdf' || ehPdf(a.name)
  if (!pdf && a.type && !a.type.startsWith('image/')) return `"${a.name}" não é foto nem PDF.`
  if (pdf && a.size > LIMITE_PDF) return `"${a.name}" passa de 5 MB. Envie um PDF menor ou uma foto.`
  return null
}

/** Envia todos ou nenhum: se um falhar, apaga os que já tinham subido. */
export async function enviarComprovantes(empresaId: string, arquivos: File[]): Promise<string[]> {
  const enviados: string[] = []
  try {
    for (const a of arquivos) {
      const pdf = a.type === 'application/pdf' || ehPdf(a.name)
      // Nota fiscal tem letra miúda: guarda maior que as outras fotos.
      const corpo: Blob = pdf ? a : await reduzirImagem(a, 1800).catch(() => {
        throw new Error(`não foi possível abrir a foto "${a.name}"`)
      })
      const caminho = `${empresaId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${pdf ? 'pdf' : 'jpg'}`
      const { error } = await supabase.storage.from(BUCKET)
        .upload(caminho, corpo, { contentType: pdf ? 'application/pdf' : 'image/jpeg', upsert: false })
      if (error) throw error
      enviados.push(caminho)
    }
    return enviados
  } catch (e) {
    apagarComprovantes(enviados)
    throw e
  }
}

/** Se falhar, só sobra um arquivo que ninguém de fora consegue abrir. */
export function apagarComprovantes(caminhos: string[] | null | undefined) {
  if (caminhos?.length) supabase.storage.from(BUCKET).remove(caminhos).then(({ error }) => {
    if (error) console.error('[comprovantes]', error.message)
  })
}

export async function linksComprovantes(caminhos: string[]): Promise<{ caminho: string; url: string | null }[]> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(caminhos, 600)
  if (error) throw error
  return caminhos.map(c => ({ caminho: c, url: data?.find(d => d.path === c)?.signedUrl || null }))
}
