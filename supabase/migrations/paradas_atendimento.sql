-- Paradas intermediarias de um atendimento Transfer.
--
-- Alexandre (cliente novo, 2026-12-08): atende laboratorios e precisa
-- cadastrar uma rota tipo "origem -> parada 1 (buscar paciente) -> parada
-- 2 (buscar outro) -> destino (aeroporto)". O campo `trajetos` ja existe,
-- mas e texto livre adicionado pelo motorista durante o servico (diaria/
-- city tour). Aqui o GESTOR planeja no cadastro: endereco, horario e
-- descricao de cada parada.
--
--   paradas_atendimento JSONB: [
--     { "descricao": "Casa Sr. João", "rua": "...", "numero": "100",
--       "bairro": "...", "municipio": "...", "horario": "08:30" },
--     ...
--   ]
--
-- NULL por padrao. Codigo e tolerante (usa select('*') no motorista; a
-- tela do gestor pede explicito mas filtra undefined). Idempotente.

ALTER TABLE corridas_empresa
  ADD COLUMN IF NOT EXISTS paradas_atendimento JSONB;

NOTIFY pgrst, 'reload schema';
