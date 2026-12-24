export const textoLugares = (n: number | null | undefined) =>
  n ? `${n} ${n === 1 ? 'lugar' : 'lugares'}` : ''
