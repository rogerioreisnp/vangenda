-- Rodado em producao em 2026-12-22. Qualquer pessoa conseguia se gravar como
-- gestor de qualquer empresa. So o servidor (/api/empresa/registro) grava aqui.
drop policy if exists "gestores_insert_anon" on gestores;
drop policy if exists "gestores_insert_authenticated" on gestores;
drop policy if exists "usuarios podem se tornar gestor" on gestores;
drop policy if exists "empresas_insert_anon" on empresas;
drop policy if exists "gestor_ve_proprios_dados" on gestores;
create policy "gestor_ve_proprios_dados" on gestores
  for select using (user_id = auth.uid());
