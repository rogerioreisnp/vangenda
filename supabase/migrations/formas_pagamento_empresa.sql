-- Formas de pagamento que cada empresa aceita (2026-12-26): o voucher trazia
-- uma frase fixa com boleto, igual para todas. Vazio (null) = nunca escolheu,
-- e o voucher continua como era.
alter table public.empresas
  add column if not exists formas_pagamento text[];

notify pgrst, 'reload schema';
