// Símbolo do Rotagenda: a estrada tracejada que chega no ponto amarelo.
// O mesmo desenho está nos ícones de /public e na página de vendas.
// Sobre cabeçalho verde, usar `escuro`, senão o quadrado some no fundo.
type Props = { tamanho?: number; escuro?: boolean; className?: string }

export default function MarcaRotagenda({ tamanho = 64, escuro = false, className }: Props) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"
      role="img" aria-label="Rotagenda" className={className}>
      <rect width="64" height="64" rx="14.5" fill={escuro ? '#04342C' : '#0F6E56'} />
      <path d="M12.5 52C12.5 35 47 44 47 28.5" pathLength={100} fill="none" stroke="#fff"
        strokeWidth="7" strokeLinecap="round" strokeDasharray="17 24.5" />
      <circle cx="47" cy="13" r="7.5" fill="#FFC629" />
    </svg>
  )
}
