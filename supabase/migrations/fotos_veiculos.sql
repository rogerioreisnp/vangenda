-- Fotos do veiculo da empresa (por fora e por dentro). Opcionais.
-- Saem na lista de veiculos, na ficha e no voucher.
alter table public.veiculos_empresa
  add column if not exists foto_externa_url text,
  add column if not exists foto_interna_url text;

-- Pasta publica para leitura (a foto vai no voucher). So aceita JPEG de ate 2 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-veiculos', 'fotos-veiculos', true, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'];

-- Cada gestor so mexe na pasta da propria empresa: <empresa_id>/arquivo.jpg
drop policy if exists "fotos-veiculos gestor da empresa" on storage.objects;
create policy "fotos-veiculos gestor da empresa" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'fotos-veiculos'
    and (storage.foldername(name))[1] in (select g.empresa_id::text from public.gestores g where g.user_id = auth.uid())
  )
  with check (
    bucket_id = 'fotos-veiculos'
    and (storage.foldername(name))[1] in (select g.empresa_id::text from public.gestores g where g.user_id = auth.uid())
  );

notify pgrst, 'reload schema';
