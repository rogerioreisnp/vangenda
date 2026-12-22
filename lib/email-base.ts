// Peças comuns dos e-mails que o RotaGenda manda para os donos de empresa.

/** Tudo que a pessoa digitou no cadastro passa por aqui antes de ir para o HTML. */
export function limpo(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Assunto de e-mail não pode ter quebra de linha. */
export function umaLinha(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim().slice(0, 80)
}

export function primeiroNome(nome: string): string {
  return umaLinha(nome).split(' ')[0]
}

export function botao(texto: string, href: string, fundo: string, cor: string): string {
  return `<a href="${limpo(href)}" style="display:block;background:${fundo};color:${cor};text-decoration:none;text-align:center;font-weight:bold;font-size:16px;padding:14px 16px;border-radius:10px;margin:0 0 10px 0;">${texto}</a>`
}

export function paragrafo(html: string): string {
  return `<p style="margin:0 0 14px 0;">${html}</p>`
}

/** Moldura do e-mail. `miolo` e `rodape` já chegam como HTML pronto. */
export function moldura(miolo: string, rodape: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#f0f0ec;">
<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1f2937;font-size:16px;line-height:1.5;">
  <div style="background:#0F6E56;padding:24px;">
    <p style="margin:0;color:#ffffff;font-size:22px;font-weight:bold;">RotaGenda</p>
  </div>
  <div style="padding:24px;">
    ${miolo}
  </div>
  <p style="margin:0;padding:16px 24px;font-size:12px;color:#6b7280;background:#f7f7f4;">${rodape}</p>
</div>
</body></html>`
}
