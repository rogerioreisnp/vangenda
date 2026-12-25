-- Data em que entrou o sinal (Junior, 2026-12-25): sem ela, o dinheiro pago
-- adiantado so aparecia na receita quando o atendimento era quitado.
-- sinal_valor continua gravado depois da quitacao, para o sinal ficar no mes
-- em que entrou e so o restante contar no mes da quitacao.
alter table public.corridas_empresa
  add column if not exists sinal_valor numeric(10,2),
  add column if not exists sinal_data date;

-- Sinais ja registrados: usa a data do pagamento ou, sem ela, a do cadastro.
update public.corridas_empresa
   set sinal_valor = valor_recebido,
       sinal_data = coalesce(data_pagamento, (created_at at time zone 'America/Sao_Paulo')::date)
 where status_pagamento = 'parcial'
   and valor_recebido > 0
   and sinal_data is null;

notify pgrst, 'reload schema';
