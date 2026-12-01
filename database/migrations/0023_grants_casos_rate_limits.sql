-- Grants para service_role nas tabelas criadas sem privilegios
-- (casos - migration 0007, rate_limits - migration 0008).
-- Sem isso o PostgREST responde 42501 permission denied e o card de caso
-- do /api/caso nao persiste nem retorna estado (achado no ensaio de 01/12/2026).

grant select, insert, update, delete on public.casos to service_role;
grant select, insert, update, delete on public.rate_limits to service_role;
