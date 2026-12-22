-- Fecha tres brechas de quem TEM conta no sistema:
--   1. cliente esticar a validade da propria assinatura direto pelo banco;
--   2. qualquer conta logada ler o cadastro de todos os motoristas individuais;
--   3. gestor ligar ao proprio cadastro um motorista de fora e ler os
--      agendamentos dele.
--
-- Rodar DEPOIS de publicar o ajuste em app/agendar/[slug]/page.tsx.
-- Pagamento (Kiwify) e cadastros usam o servidor e nao sao afetados.

begin;

-- Recebe a lista de colunas que so o servidor pode mudar.
create or replace function public.bloquear_colunas_do_servidor()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  coluna text;
begin
  -- Precisa ser SECURITY INVOKER: current_user e o papel de quem chamou.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  foreach coluna in array tg_argv loop
    if to_jsonb(new) -> coluna is distinct from to_jsonb(old) -> coluna then
      raise exception 'O campo % so pode ser alterado pelo sistema', coluna
        using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists zz_proteger_assinatura on public.empresas;
create trigger zz_proteger_assinatura before update on public.empresas
  for each row execute function public.bloquear_colunas_do_servidor(
    'id', 'status', 'plano', 'periodo', 'trial_inicio', 'trial_fim', 'kiwify_subscription_id');

drop trigger if exists zz_proteger_assinatura on public.motoristas;
create trigger zz_proteger_assinatura before update on public.motoristas
  for each row execute function public.bloquear_colunas_do_servidor(
    'id', 'assinatura_status', 'assinatura_expira', 'trial_inicio', 'criado_em',
    'kiwify_subscription_id', 'afid');

drop trigger if exists zz_proteger_vinculo on public.motoristas_empresa;
create trigger zz_proteger_vinculo before update on public.motoristas_empresa
  for each row execute function public.bloquear_colunas_do_servidor(
    'id', 'user_id', 'empresa_id');

-- Criar esses cadastros e tarefa do servidor; as telas so editam.
revoke insert, delete on public.empresas from anon, authenticated;
revoke insert, delete on public.motoristas from anon, authenticated;
revoke insert on public.motoristas_empresa from anon, authenticated;

-- Visitante continua lendo so as colunas do link; quem tem conta, so o seu.
drop policy if exists "leitura_publica_motoristas" on public.motoristas;
create policy "leitura_publica_motoristas" on public.motoristas
  for select to anon using (true);
drop policy if exists "motorista_ve_proprio_cadastro" on public.motoristas;
create policy "motorista_ve_proprio_cadastro" on public.motoristas
  for select to authenticated using (id = auth.uid());

commit;

notify pgrst, 'reload schema';
