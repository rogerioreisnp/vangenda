-- Guarda quando a empresa pediu para nao receber os e-mails do teste gratis.
-- Rodar ANTES de publicar app/api/cron/emails-teste.
alter table public.empresas add column if not exists emails_cancelados_em timestamptz;

notify pgrst, 'reload schema';
