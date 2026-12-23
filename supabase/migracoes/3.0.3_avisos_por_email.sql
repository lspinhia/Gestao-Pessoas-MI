-- =====================================================================
-- Gestão de Pessoas MI · Atualização 3.0.3
-- Avisos por e-mail: permite à função «notificar» voltar a enviar um aviso que falhou.
-- Correr uma vez no SQL Editor do Supabase. Pode ser repetido sem prejuízo. Não altera nenhum registo.
-- =====================================================================
grant select, delete on public.absence_notifications to service_role; -- v3.0.3: a função «notificar» retira o registo de um aviso que não chegou a seguir

select 'Atualização 3.0.3 aplicada' as resultado,
       has_table_privilege('service_role', 'public.absence_notifications', 'select, delete') as permissao_deve_ser_true;
