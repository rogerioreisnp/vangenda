'use client'
import { useEffect, useState } from 'react'
import { jaInstalado, qualAparelho } from '@/lib/aparelho'
import { linkSuporte } from '@/lib/suporte'

// No Android com o app instalado, quem manda na permissao sao as configuracoes
// do CELULAR, nao as do navegador. O aviso antigo mandava todo mundo ao
// navegador e o cliente ficava rodando sem achar (caso Carlos, 2026-12-23).
function passosPara(nome: string): string[] {
  const aparelho = qualAparelho()
  if (aparelho === 'iphone') return [
    'Abra os Ajustes do iPhone.',
    'Toque em Notificações e depois em ' + nome + '.',
    'Ligue "Permitir Notificações".',
  ]
  if (aparelho === 'android' && jaInstalado()) return [
    'Na tela inicial do celular, segure o dedo no ícone do ' + nome + '.',
    'Toque em "Informações do app" ou no "i".',
    'Toque em Notificações e ligue a chave.',
  ]
  return [
    'Toque no desenho que fica ao lado do endereço do site, lá em cima.',
    aparelho === 'android' ? 'Toque em Permissões.' : 'Procure Notificações.',
    'Ligue as Notificações.',
  ]
}

export default function ComoLigarAvisos({ nome }: { nome: string }) {
  const [passos, setPassos] = useState<string[]>([])
  useEffect(() => { setPassos(passosPara(nome)) }, [nome])

  return (
    <div className="rounded-2xl p-4 border bg-white" style={{ borderColor: '#FAC775' }}>
      <p className="text-base font-bold text-gray-800">🔔 Ligue os avisos do app</p>
      <p className="text-sm text-gray-500 mt-0.5">Hoje eles estão desligados neste aparelho. São 3 passos:</p>

      <ol className="mt-3 flex flex-col gap-2.5">
        {passos.map((texto, i) => (
          <li key={texto} className="flex items-start gap-3">
            <span className="w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
              style={{ background: '#E1F5EE', color: '#0F6E56' }}>{i + 1}</span>
            <span className="text-sm text-gray-700 leading-snug pt-1">{texto}</span>
          </li>
        ))}
      </ol>

      {/* Recarrega a pagina: so assim a inscricao do OneSignal e refeita. */}
      <button type="button" onClick={() => window.location.reload()}
        className="mt-4 w-full py-3 rounded-xl text-sm font-bold"
        style={{ background: '#0F6E56', color: '#fff' }}>
        Pronto, já liguei
      </button>
      <a href={linkSuporte('Oi! Não consegui ligar os avisos do app. Pode me ajudar?')}
        target="_blank" rel="noopener noreferrer"
        className="block text-center text-sm font-semibold mt-3" style={{ color: '#0F6E56' }}>
        Não consegui, preciso de ajuda
      </a>
    </div>
  )
}
