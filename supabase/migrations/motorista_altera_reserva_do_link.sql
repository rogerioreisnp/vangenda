-- Rota fixa: o motorista da empresa ja altera os passageiros que o gestor
-- cadastra (tabela agendamentos). Os que chegam pelo link publico ficam em
-- corridas_empresa e estavam de fora: a tela fechava como se tivesse salvado.
--
-- Vale so para empresa de rota fixa e motorista ativo. Transfer nao muda.
-- Nao libera apagar. Pode rodar mais de uma vez.

create or replace function public.empresas_rota_fixa_do_motorista_logado()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select me.empresa_id
  from motoristas_empresa me
  join empresas e on e.id = me.empresa_id
  where me.user_id = auth.uid()
    and me.status = 'ativo'
    and e.tipo_operacao = 'rota_fixa';
$$;

revoke all on function public.empresas_rota_fixa_do_motorista_logado() from public, anon;
grant execute on function public.empresas_rota_fixa_do_motorista_logado() to authenticated;

drop policy if exists "funcionario_altera_reserva_rota_fixa" on public.corridas_empresa;
create policy "funcionario_altera_reserva_rota_fixa" on public.corridas_empresa
  for update to authenticated
  using (empresa_id in (select public.empresas_rota_fixa_do_motorista_logado()))
  with check (empresa_id in (select public.empresas_rota_fixa_do_motorista_logado()));

notify pgrst, 'reload schema';
