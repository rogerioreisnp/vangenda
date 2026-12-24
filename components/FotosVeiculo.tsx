/** Miniaturas do carro escolhido (por fora e por dentro). */
export default function FotosVeiculo({ fotos, altura = 72 }: { fotos: string[]; altura?: number }) {
  if (fotos.length === 0) return null
  return (
    <div className="flex gap-2">
      {fotos.map(url => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} src={url} alt="Foto do veículo" crossOrigin="anonymous" loading="lazy"
          className="rounded-lg object-cover bg-gray-100" style={{ height: altura, width: altura * 1.4 }} />
      ))}
    </div>
  )
}
