-- Valor por km (2026-12-30), opcional: o gestor informa em Configuracoes e a
-- ficha faz a conta. Vazio (null) = nao usa, e nada muda para a empresa.
-- Rodar ANTES de publicar as telas que leem as colunas.
alter table public.empresas
  add column if not exists valor_por_km numeric(10,2) check (valor_por_km > 0),
  add column if not exists valor_minimo_corrida numeric(10,2) check (valor_minimo_corrida > 0);

notify pgrst, 'reload schema';
