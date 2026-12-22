// Planos por período: todo mundo tem acesso completo, só muda o período de
// pagamento. Preços a partir de 2026-10-22 (planos novos na Kiwify).
export const PLANOS_EMPRESA = {
  mensal:    { preco: 67.00,  porMes: 67.00, kiwifyUrl: 'https://pay.kiwify.com.br/HEUJ19U' },
  semestral: { preco: 299.40, porMes: 49.90, kiwifyUrl: 'https://pay.kiwify.com.br/lV3FtsB' },
  anual:     { preco: 454.80, porMes: 37.90, kiwifyUrl: 'https://pay.kiwify.com.br/Pz3p5tb' },
} as const
