-- Quem paga o repasse do motorista.
--
-- Alexandre 2026-12-08 via Julimar: no voucher que vai pro motorista
-- aparece "💰 Seu repasse: R$ 120,00", mas o motorista nao sabe se e a
-- empresa que paga ou se e o cliente que paga direto (ex: em dinheiro
-- no fim do servico). Pedido dos motoristas dele.
--
--   pagador_repasse TEXT ('empresa' | 'cliente'), default 'empresa'.
--
-- Idempotente. Execute no SQL Editor do Vangenda.

ALTER TABLE corridas_empresa
  ADD COLUMN IF NOT EXISTS pagador_repasse TEXT NOT NULL DEFAULT 'empresa';

ALTER TABLE corridas_empresa
  DROP CONSTRAINT IF EXISTS corridas_empresa_pagador_repasse_check;
ALTER TABLE corridas_empresa
  ADD CONSTRAINT corridas_empresa_pagador_repasse_check
  CHECK (pagador_repasse IN ('empresa', 'cliente'));

NOTIFY pgrst, 'reload schema';
