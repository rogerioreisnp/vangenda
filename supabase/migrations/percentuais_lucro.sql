-- Porcentagem de nota fiscal e de manutencao para o "lucro" da ficha
-- (Junior, 2026-12-25). E uma estimativa: nao vira despesa no Financeiro.
-- Em empresas fica o padrao; em corridas_empresa, o ajuste daquela viagem
-- (vazio = usa o padrao, 0 = nao desconta).
alter table public.empresas
  add column if not exists pct_nota_fiscal numeric(5,2) check (pct_nota_fiscal between 0 and 100),
  add column if not exists pct_manutencao numeric(5,2) check (pct_manutencao between 0 and 100);

alter table public.corridas_empresa
  add column if not exists pct_nota_fiscal numeric(5,2) check (pct_nota_fiscal between 0 and 100),
  add column if not exists pct_manutencao numeric(5,2) check (pct_manutencao between 0 and 100);

notify pgrst, 'reload schema';
