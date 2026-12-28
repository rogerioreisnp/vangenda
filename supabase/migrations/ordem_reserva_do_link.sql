-- Ordem dos passageiros que agendaram pelo link publico (rota fixa).
alter table public.corridas_empresa
  add column if not exists ordem integer;

notify pgrst, 'reload schema';
