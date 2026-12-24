-- Capacidade (lugares) do veiculo da empresa. Opcional.
alter table public.veiculos_empresa
  add column if not exists capacidade integer check (capacidade between 1 and 100);

notify pgrst, 'reload schema';
