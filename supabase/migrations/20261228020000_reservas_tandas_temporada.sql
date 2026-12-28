-- Operon Reservas: las tandas de primer contacto eligen por temporada.
-- Requiere 20261124010000 (envío manual) y 20261228010000 (temporada). Sólo
-- redefine dos funciones: no toca tablas, datos ni tandas, y no abre permisos.

-- Igual a la versión de 20261124010000, salvo el join y el orden de la selección.
create or replace function public.prepare_reservas_first_contact_batch(p_count integer, p_mode text default 'manual')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  tz constant text := 'America/Argentina/Buenos_Aires';
  v_now timestamptz := public.reservas_clock();
  v_day date := (v_now at time zone tz)::date;
  v_start timestamptz;
  v_end timestamptz;
  v_batch uuid;
  v_count integer := 0;
  v_p record;
  v_gap interval;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  if p_count is null or p_count not in (5,10,15,20) then
    return jsonb_build_object('ok', false, 'error', 'invalid_size');
  end if;
  if p_mode is null or p_mode not in ('manual', 'scheduled') then
    return jsonb_build_object('ok', false, 'error', 'invalid_mode');
  end if;
  if p_mode = 'scheduled' then
    v_gap := interval '12 minutes';
    v_start := greatest(date_trunc('minute', v_now) + interval '10 minutes', (v_day + time '10:00') at time zone tz);
    v_end := (v_day + time '20:00') at time zone tz;
    if v_start + (p_count - 1) * v_gap > v_end then
      return jsonb_build_object('ok', false, 'error', 'window_closed');
    end if;
  else
    -- Manual: planned_at sólo ordena la lista; el horario lo decide quien envía.
    v_gap := interval '1 second';
    v_start := date_trunc('second', v_now);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reservas:first-contact:' || v_day::text, 0));
  if exists (select 1 from public.reservas_first_contact_batches where planned_date = v_day and status <> 'cancelled') then
    return jsonb_build_object('ok', false, 'error', 'daily_batch_exists');
  end if;
  for v_p in
    select p.id, p.phone_e164, btrim(o.name) as accommodation_name
    from public.reservas_prospects p
    join public.leads l on l.id = p.lead_id
    join public.organizations o on o.id = l.organization_id
    join public.reservas_prospect_season s on s.prospect_id = p.id
    where public.reservas_first_contact_eligible(p.id)
      and not exists (select 1 from public.reservas_first_contact_items i
        where i.prospect_id = p.id and i.status <> 'skipped')
    order by s.season_rank, s.is_mobile desc, p.created_at, p.id
    limit p_count
  loop
    if v_batch is null then
      -- Una tanda manual no pasa por "Aprobar": cada "Enviar" es la aprobación de ese mensaje.
      insert into public.reservas_first_contact_batches(planned_date, requested_count, prepared_by, send_mode, status, approved_by, approved_at)
      values (v_day, p_count, auth.uid(), p_mode,
        case when p_mode = 'manual' then 'approved' else 'preview' end,
        case when p_mode = 'manual' then auth.uid() end,
        case when p_mode = 'manual' then v_now end)
      returning id into v_batch;
    end if;
    insert into public.reservas_first_contact_items
      (batch_id, prospect_id, accommodation_name, message_body, planned_at, phone_e164_snapshot)
    values (v_batch, v_p.id, v_p.accommodation_name, public.reservas_first_contact_copy(v_p.accommodation_name),
      v_start + v_count * v_gap, v_p.phone_e164);
    v_count := v_count + 1;
  end loop;
  if v_count <> p_count then
    raise exception 'insufficient eligible candidates' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true, 'batch_id', v_batch, 'count', v_count, 'send_mode', p_mode,
    'status', case when p_mode = 'manual' then 'approved' else 'preview' end);
exception when sqlstate 'P0002' then
  return jsonb_build_object('ok', false, 'error', 'no_eligible_contacts');
end;
$$;

-- "Disponible" es lo mismo que puede entrar en una tanda, y "próximos" sigue su
-- orden. Pasa a security definer para usar reservas_first_contact_eligible sin
-- habilitársela a authenticated; el control de integrante sigue siendo lo primero.
create or replace function public.get_reservas_season_panel()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode='42501'; end if;
  with rows as materialized (
    select s.*,r.organization_name as name,r.phone_e164,r.lead_id,r.created_at,
      r.first_outbound_at is not null as contacted,r.responded,
      public.reservas_first_contact_eligible(s.prospect_id)
        and not exists(select 1 from public.reservas_first_contact_items i
          where i.prospect_id=s.prospect_id and i.status<>'skipped') as available
    from public.reservas_prospect_season s join public.reservas_sales_projection r on r.id=s.prospect_id
  )
  select jsonb_build_object('month',public.reservas_season_month(),
    'seasons',coalesce((select jsonb_agg(to_jsonb(x) order by x.season_rank) from (
      select season,season_rank,count(*) as total,count(*) filter(where available) as available,
        count(*) filter(where contacted) as contacted,count(*) filter(where contacted and responded) as responded
      from rows group by season,season_rank) x),'[]'),
    'destinations',(select jsonb_agg(to_jsonb(x) order by public.reservas_season_rank(x.season),x.available desc,x.sort_order) from (
      select d.id,d.sort_order,d.name,d.province,d.region,d.peak_months,
        public.reservas_season(d.peak_months,d.shoulder_months,public.reservas_season_month()) as season,
        count(r.prospect_id) as total,count(*) filter(where r.available) as available,
        count(*) filter(where r.contacted) as contacted,count(*) filter(where r.contacted and r.responded) as responded,
        count(*) filter(where r.destination_source='telefono') as estimated
      from public.reservas_destinations d left join rows r on r.destination_id=d.id group by d.id) x),
    'next',coalesce((select jsonb_agg(to_jsonb(x)) from (
      select prospect_id,lead_id,name,phone_e164,destination_name,region,destination_source,season,is_mobile
      from rows where available order by season_rank,is_mobile desc,created_at,prospect_id
      limit 40) x),'[]')) into v_result;
  return v_result;
end;
$$;

notify pgrst,'reload schema';
