'use client'
import { useEffect, useState } from 'react'
import { jaInstalado, qualAparelho } from '@/lib/aparelho'
import { linkSuporte, URL_SISTEMA } from '@/lib/suporte'

// No Android com o app instalado, quem manda na permissao sao as configuracoes
// do CELULAR, nao as do navegador. O aviso antigo mandava todo mundo ao
// navegador e o cliente ficava rodando sem achar (caso Carlos, 2026-12-23).
// Os passos nao podem depender do icone na tela inicial: em muitos Androids o
// app fica so na lista de aplicativos, ou vira atalho do Chrome.
function passosPara(nome: string): string[] {
  const aparelho = qualAparelho()
  if (aparelho === 'iphone') return [
    'Abra os Ajustes do iPhone.',
    'Toque em Notificações e depois em ' + nome + '.',
    'Ligue "Permitir Notificações".',
  ]
  if (aparelho === 'android' && jaInstalado()) return [
    'Abra as Configurações do celular e toque em Notificações.',
    'Toque em "Notificações de apps" ou "Configurações do app".',
    'Procure ' + nome + ' na lista e ligue a chave.',
  ]
  return [
    'Toque no desenho que fica ao lado do endereço do site, lá em cima.',
    aparelho === 'android' ? 'Toque em Permissões.' : 'Procure Notificações.',
    'Ligue as Notificações.',
  ]
}

export default function ComoLigarAvisos({ nome }: { nome: string }) {
  const [passos, setPassos] = useState<string[]>([])
  const [appNoAndroid, setAppNoAndroid] = useState(false)
  useEffect(() => {
    setPassos(passosPara(nome))
    setAppNoAndroid(qualAparelho() === 'android' && jaInstalado())
  }, [nome])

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

      {/* Quando e atalho do Chrome, o app nao aparece na lista do celular. */}
      {appNoAndroid && (
        <p className="text-sm text-gray-600 mt-3 leading-snug">
          <strong>Não achou o {nome} na lista?</strong> Abra {URL_SISTEMA.replace('https://', '')} no Chrome,
          toque no desenho ao lado do endereço, depois em Permissões, e ligue as Notificações.
        </p>
      )}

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
