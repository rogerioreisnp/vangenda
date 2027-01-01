-- Varios veiculos no mesmo servico (transfer, 2027-01-01).
-- So acrescenta uma coluna opcional. Cada veiculo continua sendo uma linha;
-- as linhas do mesmo servico tem o mesmo grupo_id. par_id segue so para ida e volta.
alter table public.corridas_empresa add column if not exists grupo_id uuid;
create index if not exists corridas_empresa_grupo_id_idx
  on public.corridas_empresa (grupo_id) where grupo_id is not null;

notify pgrst, 'reload schema';
