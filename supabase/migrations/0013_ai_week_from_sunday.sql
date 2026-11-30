-- La semana siguiente se puede armar desde el domingo a las 21:00 (hora del teléfono). Para que esa
-- consulta cuente en el cupo de la semana que viene, y no gaste la que termina, la semana del cupo
-- empieza el domingo a las 12:00 hora de Chile en vez del lunes a las 00:00.
--
-- Por qué a mediodía y no a las 21:00: la app decide con la hora del teléfono y el servidor con la de
-- Chile. Con el corte a mediodía, un teléfono hasta 9 horas adelantado respecto de Chile (por ejemplo,
-- en España) igual cae en la semana nueva. Lo único que cambia de lado es una consulta hecha el
-- domingo entre las 12:00 y las 21:00 (casi imposible: a esa hora solo se podría reajustar el domingo).
--
-- Solo cambia ai_quota (la usa reserve_ai_generation). Las estadísticas del panel siguen por semana
-- de lunes a domingo. Para volver atrás: volver a crear ai_quota como en 0012.

begin;

-- Igual que en 0012, salvo el inicio de la semana: domingo 12:00 en Chile.
create or replace function public.ai_quota()
returns table (used integer, weekly_limit integer, unlimited boolean, resets_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with semana as (
    select ((date_trunc('week', (now() at time zone 'America/Santiago') + interval '12 hours') - interval '12 hours')
            at time zone 'America/Santiago') as inicio
  ),
  plan as (
    select p.weekly_limit, true as asignado from public.ai_plans p where p.user_id = auth.uid()
  )
  select
    (select count(*)::integer from public.ai_generations g, semana
      where g.user_id = auth.uid() and g.created_at >= semana.inicio and not g.failed),
    coalesce(
      (select weekly_limit from plan),
      case when exists (select 1 from plan) then null
           else coalesce((select (value #>> '{}')::integer from public.app_settings where key = 'default_weekly_limit'), 1)
      end),
    exists (select 1 from plan where weekly_limit is null),
    (select inicio + interval '7 days' from semana);
$$;

commit;
