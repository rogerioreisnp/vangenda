'use client'
import { useEffect, useState } from 'react'
import MarcaRotagenda from '@/components/MarcaRotagenda'
import { Aparelho, dentroDeRedeSocial, jaInstalado, qualAparelho } from '@/lib/aparelho'
import { linkSuporte, URL_SISTEMA } from '@/lib/suporte'

type EventoInstalar = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type Passo = { desenho: React.ReactNode; titulo: string; texto: string }

const ABAS: { id: Aparelho; nome: string }[] = [
  { id: 'android', nome: 'Android' },
  { id: 'iphone', nome: 'iPhone' },
  { id: 'computador', nome: 'Computador' },
]

const ENDERECO = URL_SISTEMA.replace('https://', '')

const passosDe = (endereco: string, motorista: boolean): Record<Aparelho, Passo[]> => ({
  android: [
    { desenho: <DesenhoEndereco />, titulo: 'Abra no Chrome', texto: `O endereço é ${endereco}` },
    { desenho: <DesenhoPontinhos />, titulo: 'Toque nos 3 pontinhos', texto: 'Ficam no canto de cima, do lado direito.' },
    { desenho: <DesenhoOpcao texto="Instalar" tamanho={10} />, titulo: 'Toque em "Instalar"', texto: 'Não use "Criar atalho". Se o seu celular só mostrar "Adicionar à tela inicial", toque nela e depois em "Instalar".' },
    { desenho: <DesenhoIcone motorista={motorista} />, titulo: 'Pronto! Abra pelo ícone', texto: motorista ? 'Na primeira vez, entre com o e-mail e a senha que a empresa te passou.' : 'Na primeira vez, entre com o e-mail e a senha do seu cadastro.' },
  ],
  iphone: [
    { desenho: <DesenhoEndereco />, titulo: 'Abra no Safari', texto: `O endereço é ${endereco}` },
    { desenho: <DesenhoCompartilhar />, titulo: 'Toque em Compartilhar', texto: 'É o quadrado com a seta para cima. Se não aparecer, toque antes nos 3 pontinhos.' },
    { desenho: <DesenhoOpcao texto="Tela de Início" />, titulo: 'Toque em "Adicionar à Tela de Início"', texto: 'Role a lista para baixo até achar. Depois toque em "Adicionar".' },
    { desenho: <DesenhoIcone motorista={motorista} />, titulo: 'Pronto! Abra pelo ícone', texto: motorista ? 'Na primeira vez, entre com o e-mail e a senha que a empresa te passou.' : 'Na primeira vez, entre com o e-mail e a senha do seu cadastro.' },
  ],
  computador: [
    { desenho: <DesenhoEndereco />, titulo: 'Abra no Chrome ou no Edge', texto: `O endereço é ${endereco}` },
    { desenho: <DesenhoIcone motorista={motorista} />, titulo: 'Salve nos favoritos', texto: 'Aperte Ctrl + D no teclado. Assim você não perde o link.' },
  ],
})

export default function PassoAPassoInstalar({ motorista = false }: { motorista?: boolean }) {
  const nome = motorista ? 'RotaGenda Motorista' : 'RotaGenda'
  const inicio = motorista ? '/motorista' : '/'
  const caminho = motorista ? '/motorista/instalar' : '/instalar'
  const passos = passosDe(motorista ? `${ENDERECO}/motorista` : ENDERECO, motorista)
  const [aba, setAba] = useState<Aparelho>('android')
  const [aparelho, setAparelho] = useState<Aparelho | null>(null)
  const [instalado, setInstalado] = useState(false)
  const [redeSocial, setRedeSocial] = useState(false)
  const [evento, setEvento] = useState<EventoInstalar | null>(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    const qual = qualAparelho()
    setAparelho(qual)
    setAba(qual)
    setInstalado(jaInstalado())
    setRedeSocial(dentroDeRedeSocial())

    // O Chrome avisa quando dá para instalar com um toque só.
    const guardar = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar) }
    const concluir = () => { setInstalado(true); setEvento(null) }
    window.addEventListener('beforeinstallprompt', guardar)
    window.addEventListener('appinstalled', concluir)
    return () => {
      window.removeEventListener('beforeinstallprompt', guardar)
      window.removeEventListener('appinstalled', concluir)
    }
  }, [])

  async function instalar() {
    if (!evento) return
    await evento.prompt()
    await evento.userChoice
    // O navegador só deixa usar cada aviso uma vez.
    setEvento(null)
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${URL_SISTEMA}${caminho}`)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      window.prompt('Copie o endereço:', `${URL_SISTEMA}${caminho}`)
    }
  }

  return (
    <div className="min-h-dvh pb-10" style={{ background: '#f0f0ec' }}>
      <div style={{ background: '#0F6E56' }} className="px-4 pt-10 pb-6">
        <div className="max-w-md mx-auto flex items-center gap-3">
          <MarcaRotagenda tamanho={48} escuro className="flex-shrink-0" />
          <div>
            <h1 className="text-lg font-bold leading-tight" style={{ color: '#fff' }}>
              Coloque o {nome} no seu celular
            </h1>
            <p className="text-sm mt-0.5" style={{ color: '#C9EFE2' }}>Leva menos de 1 minuto</p>
          </div>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
        {instalado && (
          <div className="rounded-2xl p-4" style={{ background: '#E1F5EE', border: '1px solid #9FE1CB' }}>
            <p className="text-base font-bold" style={{ color: '#085041' }}>✓ O {nome} está instalado</p>
            <p className="text-sm mt-1" style={{ color: '#0F6E56' }}>
              {aparelho === 'android'
                ? `Pode levar 1 minuto para o ícone aparecer. Não achou? Abra a lista de aplicativos, pesquise "${motorista ? 'RG Motorista' : 'RotaGenda'}", segure o dedo nele e coloque na tela inicial.`
                : 'Procure o ícone verde na tela do celular.'}
            </p>
          </div>
        )}

        {redeSocial && (
          <div className="rounded-2xl p-4" style={{ background: '#FAEEDA', border: '1px solid #FAC775' }}>
            <p className="text-base font-bold" style={{ color: '#6B3D06' }}>Falta um passo antes</p>
            <p className="text-sm mt-1" style={{ color: '#6B3D06' }}>
              Você está dentro do Facebook ou do Instagram, e aqui não dá para instalar.
              {aparelho === 'iphone'
                ? ' Toque nos 3 pontinhos no alto da tela e escolha a opção de abrir no navegador.'
                : ' Toque no botão abaixo para abrir no Chrome.'}
            </p>
            {aparelho === 'android' && (
              <a href={`intent://${ENDERECO}${caminho}#Intent;scheme=https;package=com.android.chrome;end`}
                className="block text-center mt-3 py-3 rounded-xl text-base font-semibold"
                style={{ background: '#0F6E56', color: '#fff' }}>
                Abrir no Chrome
              </a>
            )}
            <button onClick={copiar} className="w-full mt-2 py-3 rounded-xl text-sm font-semibold bg-white"
              style={{ color: '#6B3D06', border: '1px solid #FAC775' }}>
              {copiado ? '✓ Endereço copiado' : 'Não abriu? Copie o endereço'}
            </button>
          </div>
        )}

        {evento && !instalado && !redeSocial && (
          <div className="bg-white rounded-2xl p-4 border border-gray-100">
            <button onClick={instalar} className="w-full py-3.5 rounded-xl text-base font-semibold"
              style={{ background: '#0F6E56', color: '#fff' }}>
              Instalar agora
            </button>
            <p className="text-sm text-gray-500 text-center mt-2">Se não funcionar, siga os passos abaixo.</p>
          </div>
        )}

        <div className="flex bg-white rounded-xl p-1 border border-gray-100" role="tablist" aria-label="Tipo de aparelho">
          {ABAS.map(a => (
            <button key={a.id} role="tab" aria-selected={aba === a.id} onClick={() => setAba(a.id)}
              className="flex-1 py-2.5 rounded-lg text-sm font-semibold"
              style={aba === a.id ? { background: '#0F6E56', color: '#fff' } : { color: '#4B5563' }}>
              {a.nome}
            </button>
          ))}
        </div>

        <ol className="flex flex-col gap-3">
          {passos[aba].map((p, i) => (
            <li key={`${aba}-${i}`} className="bg-white rounded-2xl p-3 border border-gray-100 flex items-center gap-4">
              <div className="flex-shrink-0">{p.desenho}</div>
              <div className="min-w-0">
                <p className="text-base font-bold leading-snug" style={{ color: '#085041' }}>{i + 1}. {p.titulo}</p>
                <p className="text-sm text-gray-600 mt-1 leading-snug break-words">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>

        {/* Quando o Android nao consegue montar o app completo, o Chrome oferece
            um atalho com essa mensagem. Quem toca em "Agora nao" fica sem icone. */}
        {aba === 'android' && (
          <div className="rounded-2xl p-4" style={{ background: '#FAEEDA', border: '1px solid #FAC775' }}>
            <p className="text-base font-bold" style={{ color: '#6B3D06' }}>Apareceu &quot;Toque no widget&quot;?</p>
            <p className="text-sm mt-1 leading-snug" style={{ color: '#6B3D06' }}>
              É normal em alguns celulares. Toque em <strong>Adicionar</strong> e o ícone vai para a tela inicial.
            </p>
          </div>
        )}

        <a href={inicio} className="block text-center py-3.5 rounded-xl text-base font-semibold"
          style={{ background: '#0F6E56', color: '#fff' }}>
          {motorista ? 'Entrar na área do motorista' : 'Entrar no sistema'}
        </a>
        <a href={linkSuporte('Olá! Preciso de ajuda para instalar o RotaGenda no celular.')}
          target="_blank" rel="noopener noreferrer"
          className="block text-center py-3.5 rounded-xl text-base font-semibold bg-white"
          style={{ color: '#0F6E56', border: '1px solid #9FE1CB' }}>
          Não consegui, quero ajuda no WhatsApp
        </a>
      </div>
    </div>
  )
}

function Quadro({ children }: { children: React.ReactNode }) {
  return (
    <svg width="92" height="92" viewBox="0 0 92 92" aria-hidden="true">
      <rect width="92" height="92" rx="14" fill="#E1F5EE" />
      {children}
    </svg>
  )
}

function DesenhoEndereco() {
  return (
    <Quadro>
      <rect x="10" y="24" width="72" height="44" rx="7" fill="#fff" stroke="#9FE1CB" />
      <rect x="16" y="31" width="60" height="12" rx="6" fill="#0F6E56" />
      <text x="46" y="39.6" fontSize="7" fill="#fff" textAnchor="middle" fontFamily="Arial, sans-serif">vangenda</text>
      <rect x="16" y="50" width="40" height="4" rx="2" fill="#D1D5DB" />
      <rect x="16" y="58" width="28" height="4" rx="2" fill="#D1D5DB" />
    </Quadro>
  )
}

function DesenhoPontinhos() {
  return (
    <Quadro>
      <rect x="10" y="24" width="72" height="44" rx="7" fill="#fff" stroke="#9FE1CB" />
      <rect x="16" y="32" width="36" height="10" rx="5" fill="#E5E7EB" />
      <circle cx="69" cy="37" r="13" fill="#FFC629" />
      {[31, 37, 43].map(y => <circle key={y} cx="69" cy={y} r="2.2" fill="#04342C" />)}
      <rect x="16" y="54" width="34" height="4" rx="2" fill="#D1D5DB" />
    </Quadro>
  )
}

function DesenhoCompartilhar() {
  return (
    <Quadro>
      <circle cx="46" cy="46" r="28" fill="#FFC629" />
      <g fill="none" stroke="#04342C" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M39 42h-5v20h24V42h-5" />
        <path d="M46 52V29M39 36l7-7 7 7" />
      </g>
    </Quadro>
  )
}

function DesenhoOpcao({ texto, tamanho = 6.4 }: { texto: string; tamanho?: number }) {
  return (
    <Quadro>
      <rect x="6" y="16" width="80" height="60" rx="7" fill="#fff" stroke="#9FE1CB" />
      <rect x="13" y="24" width="38" height="4" rx="2" fill="#D1D5DB" />
      <rect x="6" y="35" width="80" height="22" fill="#FFC629" />
      <text x="46" y={46 + tamanho * 0.36} fontSize={tamanho} fontWeight="700" fill="#04342C" textAnchor="middle" fontFamily="Arial, sans-serif">{texto}</text>
      <rect x="13" y="65" width="30" height="4" rx="2" fill="#D1D5DB" />
    </Quadro>
  )
}

function DesenhoIcone({ motorista }: { motorista: boolean }) {
  return (
    <Quadro>
      {motorista && <image href="/icon-motorista-192.png" x="24" y="15" width="44" height="44" />}
      <g transform="translate(24 15) scale(0.69)" display={motorista ? 'none' : undefined}>
        <rect width="64" height="64" rx="14.5" fill="#0F6E56" />
        <path d="M12.5 52C12.5 35 47 44 47 28.5" pathLength={100} fill="none" stroke="#fff"
          strokeWidth="7" strokeLinecap="round" strokeDasharray="17 24.5" />
        <circle cx="47" cy="13" r="7.5" fill="#FFC629" />
      </g>
      <text x="46" y="74" fontSize="9" fill="#085041" textAnchor="middle" fontFamily="Arial, sans-serif">{motorista ? 'RG Motorista' : 'RotaGenda'}</text>
    </Quadro>
  )
}
