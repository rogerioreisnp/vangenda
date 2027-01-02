-- Opcao por empresa: mostrar o solicitante (responsavel) ao motorista, na ficha
-- do WhatsApp, no voucher do motorista e no aplicativo. So transfer.
--
-- Nasce DESLIGADA: por sigilo (2026-08-12) o motorista nao ve quem contratou.
-- Execute ANTES de publicar o codigo: as telas leem esta coluna ao carregar.

alter table public.empresas
  add column if not exists mostrar_responsavel_motorista boolean not null default false;

notify pgrst, 'reload schema';
