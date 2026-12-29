-- Comprovante da despesa (foto ou PDF), opcional. So transfer.
-- Rodar ANTES de publicar o Financeiro que le a coluna.
alter table public.despesas_empresa
  add column if not exists comprovantes jsonb;

-- Pasta PRIVADA: o arquivo so abre com link temporario pedido pelo gestor.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes-despesas', 'comprovantes-despesas', false, 5242880, array['image/jpeg', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'application/pdf'];

-- Cada gestor so mexe na pasta da propria empresa: <empresa_id>/arquivo
drop policy if exists "comprovantes-despesas gestor da empresa" on storage.objects;
create policy "comprovantes-despesas gestor da empresa" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'comprovantes-despesas'
    and (storage.foldername(name))[1] in (select g.empresa_id::text from public.gestores g where g.user_id = auth.uid())
  )
  with check (
    bucket_id = 'comprovantes-despesas'
    and (storage.foldername(name))[1] in (select g.empresa_id::text from public.gestores g where g.user_id = auth.uid())
  );

notify pgrst, 'reload schema';
