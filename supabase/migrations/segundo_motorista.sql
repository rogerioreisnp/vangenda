-- 2o motorista (opcional) do atendimento, com o proprio repasse.
-- De proposito SEM foreign key: duas ligacoes de corridas_empresa para
-- motoristas_empresa deixam o "motoristas_empresa(nome)" das consultas
-- ambiguo e as listas de atendimento param de abrir.
alter table public.corridas_empresa
  add column if not exists motorista2_id uuid,
  add column if not exists valor_repasse_motorista2 numeric(10,2),
  add column if not exists repasse2_status text,
  add column if not exists repasse2_data_pago date,
  add column if not exists repasse2_forma_pagamento text;

create index if not exists idx_corridas_empresa_motorista2
  on public.corridas_empresa (motorista2_id) where motorista2_id is not null;

notify pgrst, 'reload schema';
