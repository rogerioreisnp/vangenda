-- Fecha a leitura publica de dados de passageiros, clientes e motoristas.
--
-- ATENCAO: rodar SO DEPOIS de publicar o codigo que le vagas e enderecos pelo
-- servidor (/api/agendar/vagas e /api/transfer/enderecos). Antes disso, os
-- links publicos de agendamento param de funcionar.

begin;

-- Agendamentos: qualquer pessoa lia nome, telefone e endereco dos passageiros.
-- O link publico continua gravando (inserir_agendamento_publico).
drop policy if exists "leitura_agendamento_publico" on agendamentos;
drop policy if exists "authenticated_read_agendamentos" on agendamentos;
drop policy if exists "gestor_insere_agendamento" on agendamentos;

-- Enderecos salvos dos clientes: qualquer pessoa lia e alterava.
drop policy if exists "anon_select_enderecos_clientes" on enderecos_clientes;
drop policy if exists "anon_insert_enderecos_clientes" on enderecos_clientes;
drop policy if exists "anon_update_enderecos_clientes" on enderecos_clientes;

-- O cadastro de empresa e feito pelo servidor (/api/empresa/registro).
drop policy if exists "empresas_insert_authenticated" on empresas;
drop policy if exists "usuarios podem criar empresa" on empresas;

-- Sem login, so as colunas que os links publicos mostram.
revoke select on motoristas from anon;
grant select (id, nome, telefone, foto_url, dias_trabalho, capacidade_van,
              pagamento_obrigatorio, pix_chave, pix_tipo) on motoristas to anon;

revoke select on empresas from anon;
grant select (id, slug, nome, descricao, cor_destaque, logo_url, chave_pix,
              tipo_chave_pix, tipo_operacao, telefone, whatsapp_comercial) on empresas to anon;

commit;

notify pgrst, 'reload schema';
