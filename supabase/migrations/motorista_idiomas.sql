-- Idiomas que o motorista fala.
--
-- Julimar 2026-12-08 (a pedido de cliente): "incluir no cadastro do
-- motorista se ele e bilingue, com opcao de colocar quais idiomas".
-- Serve pra transfer aeroporto / hotel com estrangeiros — o gestor
-- decide qual motorista atribuir baseado no idioma do passageiro.
--
-- Guardado como TEXT[] de codigos ISO 639-1 ('en', 'es', 'fr', ...)
-- em motoristas_empresa (empresa) e motoristas (individual).
-- NULL / array vazio = nao informou nenhum. Portugues e implicito.
--
-- Idempotente. Execute no SQL Editor do Vangenda.

ALTER TABLE motoristas_empresa
  ADD COLUMN IF NOT EXISTS idiomas TEXT[];

ALTER TABLE motoristas
  ADD COLUMN IF NOT EXISTS idiomas TEXT[];

NOTIFY pgrst, 'reload schema';
