-- Hora em que o motorista tocou em "Passageiro embarcou" (transfer).
-- Opcional: o atendimento pode ser finalizado sem ela.
-- Rodar ANTES de publicar a tela: a lista de corridas passa a ler esta coluna.
alter table public.corridas_empresa add column if not exists embarcado_em timestamptz;

notify pgrst, 'reload schema';
