-- Frota da empresa: veiculos que qualquer motorista pode dirigir.
-- Os veiculos ligados a cada motorista (veiculos_motorista) continuam iguais.
-- No atendimento fica gravado o texto do veiculo, entao apagar um veiculo
-- daqui nao muda nenhuma ficha antiga.
create table if not exists public.veiculos_empresa (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  veiculo     text not null,
  placa       text,
  cor         text,
  criado_em   timestamptz not null default now()
);
create index if not exists veiculos_empresa_empresa_idx on public.veiculos_empresa (empresa_id);

alter table public.veiculos_empresa enable row level security;
revoke all on public.veiculos_empresa from anon;
grant select, insert, update, delete on public.veiculos_empresa to authenticated;

drop policy if exists "gestor_gerencia_veiculos_empresa" on public.veiculos_empresa;
create policy "gestor_gerencia_veiculos_empresa" on public.veiculos_empresa
  for all to authenticated
  using (empresa_id in (select g.empresa_id from public.gestores g where g.user_id = auth.uid()))
  with check (empresa_id in (select g.empresa_id from public.gestores g where g.user_id = auth.uid()));

notify pgrst, 'reload schema';
