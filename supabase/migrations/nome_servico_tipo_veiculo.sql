-- Nome do servico no atendimento e tipo de veiculo no cadastro (transfer, 2027-01-01).
-- So acrescenta colunas opcionais: nada que ja existe muda.

-- Nome que o gestor da ao servico ("Show da banda em Recife").
alter table public.corridas_empresa add column if not exists nome_servico text;
-- O que vai ser levado, quando o veiculo e de carga (som, instrumentos, malas).
alter table public.corridas_empresa add column if not exists carga_descricao text;

-- Van, Van cargo (furgao), Micro-onibus... Texto livre: a lista fica na tela.
alter table public.veiculos_empresa  add column if not exists tipo text;
alter table public.veiculos_motorista add column if not exists tipo text;

notify pgrst, 'reload schema';
