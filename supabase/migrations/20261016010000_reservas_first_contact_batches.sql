-- Operon Reservas: tandas diarias de primer contacto (5/10/15/20) con el copy aprobado.
-- Preparar no envía. Aprobar habilita el despacho espaciado por el despachador del VPS
-- (Evolution, número de prospección), que reclama de a un mensaje con secreto.
-- Las colas anteriores de n8n no leen ni escriben estas tablas.

-- Teléfonos que nunca deben recibir un primer contacto nuevo: historial de envíos
-- anteriores y lista de exclusión, sincronizados por el despachador.
create table public.reservas_first_contact_exclusions (
  phone_e164 text primary key check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  reason text not null check (length(btrim(reason)) between 1 and 80),
  synced_at timestamptz not null default now()
);
alter table public.reservas_first_contact_exclusions enable row level security;
create policy reservas_first_contact_exclusions_read on public.reservas_first_contact_exclusions
  for select to authenticated using (public.is_internal_member());

create table public.reservas_first_contact_batches (
  id uuid primary key default gen_random_uuid(),
  planned_date date not null,
  requested_count integer not null check (requested_count in (5,10,15,20)),
  status text not null default 'preview' check (status in ('preview', 'approved', 'cancelled')),
  prepared_by uuid not null references auth.users(id),
  prepared_at timestamptz not null default now(),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancelled_at timestamptz,
  check (status <> 'approved' or approved_at is not null),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
-- Una tanda activa por día.
create unique index reservas_first_contact_batches_one_per_day
  on public.reservas_first_contact_batches(planned_date) where status <> 'cancelled';
alter table public.reservas_first_contact_batches enable row level security;
create policy reservas_first_contact_batches_read on public.reservas_first_contact_batches
  for select to authenticated using (public.is_internal_member());

create table public.reservas_first_contact_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.reservas_first_contact_batches(id) on delete restrict,
  prospect_id uuid not null references public.reservas_prospects(id) on delete restrict,
  accommodation_name text not null,
  message_body text not null,
  planned_at timestamptz not null,
  phone_e164_snapshot text not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed', 'skipped')),
  claimed_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  error text,
  unique (batch_id, planned_at)
);
-- Un alojamiento nunca entra en dos tandas vivas (los omitidos pueden volver a elegirse).
create unique index reservas_first_contact_items_one_live_per_prospect
  on public.reservas_first_contact_items(prospect_id) where status <> 'skipped';
create index reservas_first_contact_items_due_idx
  on public.reservas_first_contact_items(status, planned_at);
alter table public.reservas_first_contact_items enable row level security;
create policy reservas_first_contact_items_read on public.reservas_first_contact_items
  for select to authenticated using (public.is_internal_member());

-- Reloj único de las tandas (las pruebas lo reemplazan para fijar la hora).
create function public.reservas_clock() returns timestamptz language sql stable as $$ select now() $$;
revoke all on function public.reservas_clock() from public;

-- Copy aprobado, idéntico al usado en los envíos anteriores. Sólo cambia el nombre.
create function public.reservas_first_contact_copy(p_name text)
returns text language sql immutable set search_path = public as $$
  select replace(E'Hola, ¿cómo estás?\n\nSoy Santiago, del equipo de Operon. Ayudamos a alojamientos y cabañas a ordenar las consultas que reciben y convertir más de ellas en reservas directas.\n\nEstuve mirando [nombre del alojamiento] y preparé una demo breve con una idea concreta para ustedes.\n\n¿Te la paso?',
    '[nombre del alojamiento]', btrim(p_name));
$$;
revoke all on function public.reservas_first_contact_copy(text) from public;

-- Elegible = nunca contactado por ningún canal registrado, sin bloqueo y con teléfono único.
create function public.reservas_first_contact_eligible(p_prospect_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.reservas_prospects p
    join public.leads l on l.id = p.lead_id
    join public.organizations o on o.id = l.organization_id
    where p.id = p_prospect_id and not p.do_not_contact
      and length(btrim(o.name)) between 2 and 160 and o.name <> 'Alojamiento sin nombre'
      and not exists (select 1 from public.reservas_first_contact_exclusions x where x.phone_e164 = p.phone_e164)
      and not exists (select 1 from public.social_conversations c where c.lead_id = p.lead_id)
      and not exists (select 1 from public.reservas_prospect_events e
        where e.prospect_id = p.id and e.event_type <> 'prospect_imported')
      and (select count(*) from public.reservas_prospects other where other.phone_e164 = p.phone_e164) = 1
  );
$$;
revoke all on function public.reservas_first_contact_eligible(uuid) from public;

create function public.prepare_reservas_first_contact_batch(p_count integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  tz constant text := 'America/Argentina/Buenos_Aires';
  v_day date := (public.reservas_clock() at time zone tz)::date;
  v_start timestamptz;
  v_end timestamptz;
  v_batch uuid;
  v_count integer := 0;
  v_p record;
  v_gap constant interval := interval '12 minutes';
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  if p_count is null or p_count not in (5,10,15,20) then
    return jsonb_build_object('ok', false, 'error', 'invalid_size');
  end if;
  v_start := greatest(date_trunc('minute', public.reservas_clock()) + interval '10 minutes', (v_day + time '10:00') at time zone tz);
  v_end := (v_day + time '20:00') at time zone tz;
  if v_start + (p_count - 1) * v_gap > v_end then
    return jsonb_build_object('ok', false, 'error', 'window_closed');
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
    where public.reservas_first_contact_eligible(p.id)
      and not exists (select 1 from public.reservas_first_contact_items i
        where i.prospect_id = p.id and i.status <> 'skipped')
    order by p.created_at, p.id
    limit p_count
  loop
    if v_batch is null then
      insert into public.reservas_first_contact_batches(planned_date, requested_count, prepared_by)
      values (v_day, p_count, auth.uid()) returning id into v_batch;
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
  return jsonb_build_object('ok', true, 'batch_id', v_batch, 'count', v_count, 'status', 'preview');
exception when sqlstate 'P0002' then
  return jsonb_build_object('ok', false, 'error', 'no_eligible_contacts');
end;
$$;
revoke all on function public.prepare_reservas_first_contact_batch(integer) from public;
grant execute on function public.prepare_reservas_first_contact_batch(integer) to authenticated;

create function public.approve_reservas_first_contact_batch(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_batch public.reservas_first_contact_batches%rowtype;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  select * into v_batch from public.reservas_first_contact_batches where id = p_batch_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_batch.status = 'approved' then return jsonb_build_object('ok', true, 'status', 'approved'); end if;
  if v_batch.status <> 'preview' then return jsonb_build_object('ok', false, 'error', 'not_preview'); end if;
  if v_batch.planned_date <> (public.reservas_clock() at time zone 'America/Argentina/Buenos_Aires')::date then
    return jsonb_build_object('ok', false, 'error', 'preview_stale');
  end if;
  -- Falla cerrado si cambió algo desde la vista previa.
  if exists (
    select 1 from public.reservas_first_contact_items i
    join public.reservas_prospects p on p.id = i.prospect_id
    join public.leads l on l.id = p.lead_id
    left join public.organizations o on o.id = l.organization_id
    where i.batch_id = p_batch_id and (
      p.phone_e164 <> i.phone_e164_snapshot or btrim(o.name) is distinct from i.accommodation_name
      or not public.reservas_first_contact_eligible(p.id))
  ) then return jsonb_build_object('ok', false, 'error', 'preview_stale'); end if;
  update public.reservas_first_contact_batches set status = 'approved', approved_by = auth.uid(), approved_at = public.reservas_clock()
    where id = p_batch_id;
  return jsonb_build_object('ok', true, 'status', 'approved');
end;
$$;
revoke all on function public.approve_reservas_first_contact_batch(uuid) from public;
grant execute on function public.approve_reservas_first_contact_batch(uuid) to authenticated;

-- Frena lo que falta de una tanda. Lo ya enviado queda registrado.
create function public.cancel_reservas_first_contact_batch(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_skipped integer;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  update public.reservas_first_contact_batches set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = public.reservas_clock()
    where id = p_batch_id and status <> 'cancelled';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found_or_cancelled'); end if;
  update public.reservas_first_contact_items set status = 'skipped', error = 'cancelled'
    where batch_id = p_batch_id and status = 'pending';
  get diagnostics v_skipped = row_count;
  return jsonb_build_object('ok', true, 'skipped', v_skipped);
end;
$$;
revoke all on function public.cancel_reservas_first_contact_batch(uuid) from public;
grant execute on function public.cancel_reservas_first_contact_batch(uuid) to authenticated;

create function public.get_reservas_first_contact_batches()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  select jsonb_build_object(
    'today', (public.reservas_clock() at time zone 'America/Argentina/Buenos_Aires')::date,
    'eligible', (select count(*) from public.reservas_prospects p where public.reservas_first_contact_eligible(p.id)
      and not exists (select 1 from public.reservas_first_contact_items i where i.prospect_id = p.id and i.status <> 'skipped')),
    'excluded', (select count(*) from public.reservas_first_contact_exclusions),
    'exclusions_synced_at', (select max(synced_at) from public.reservas_first_contact_exclusions),
    'batches', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'prospect_id', i.prospect_id,
          'accommodation_name', i.accommodation_name, 'message_body', i.message_body, 'planned_at', i.planned_at,
          'status', i.status, 'sent_at', i.sent_at, 'error', i.error) order by i.planned_at)
        from public.reservas_first_contact_items i where i.batch_id = b.id), '[]'::jsonb)
    ) order by b.prepared_at desc, b.id desc) from (
      select * from public.reservas_first_contact_batches order by prepared_at desc, id desc limit 10
    ) b), '[]'::jsonb)) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_reservas_first_contact_batches() from public;
grant execute on function public.get_reservas_first_contact_batches() to authenticated;

-- ---- Despachador del VPS (secreto de ingesta) ----

create function public.sync_reservas_first_contact_exclusions(p_secret text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  if not exists (select 1 from public.ingest_config where id = 1 and secret = p_secret) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 20000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_rows');
  end if;
  insert into public.reservas_first_contact_exclusions(phone_e164, reason)
  select distinct on (r->>'phone_e164') r->>'phone_e164', left(coalesce(nullif(btrim(r->>'reason'), ''), 'excluido'), 80)
  from jsonb_array_elements(p_rows) r
  where coalesce(r->>'phone_e164', '') ~ '^\+[1-9][0-9]{7,14}$'
  on conflict (phone_e164) do update set synced_at = public.reservas_clock();
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'upserted', v_count);
end;
$$;
revoke all on function public.sync_reservas_first_contact_exclusions(text, jsonb) from public;
grant execute on function public.sync_reservas_first_contact_exclusions(text, jsonb) to anon, authenticated;

-- Reclama como máximo un mensaje vencido de una tanda aprobada. Nunca reenvía:
-- un mensaje 'sending' que no se completó queda para revisión y frena el resto.
create function public.claim_reservas_first_contact(p_secret text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  tz constant text := 'America/Argentina/Buenos_Aires';
  v_local time := (public.reservas_clock() at time zone tz)::time;
  v_item public.reservas_first_contact_items%rowtype;
  v_expired integer;
begin
  if not exists (select 1 from public.ingest_config where id = 1 and secret = p_secret) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reservas:first-contact:dispatch', 0));
  -- Un atraso grande no se recupera en ráfaga.
  update public.reservas_first_contact_items set status = 'skipped', error = 'expired'
    where status = 'pending' and planned_at < public.reservas_clock() - interval '2 hours';
  get diagnostics v_expired = row_count;
  if exists (select 1 from public.reservas_first_contact_items where status = 'sending') then
    return jsonb_build_object('ok', true, 'item', null, 'reason', 'previous_send_unresolved', 'expired', v_expired);
  end if;
  if v_local < time '09:30' or v_local > time '20:30' then
    return jsonb_build_object('ok', true, 'item', null, 'reason', 'outside_window', 'expired', v_expired);
  end if;
  select i.* into v_item from public.reservas_first_contact_items i
    join public.reservas_first_contact_batches b on b.id = i.batch_id
    where b.status = 'approved' and i.status = 'pending' and i.planned_at <= public.reservas_clock()
    order by i.planned_at, i.id limit 1 for update of i skip locked;
  if not found then return jsonb_build_object('ok', true, 'item', null, 'expired', v_expired); end if;
  if not public.reservas_first_contact_eligible(v_item.prospect_id)
     or not exists (select 1 from public.reservas_prospects p where p.id = v_item.prospect_id and p.phone_e164 = v_item.phone_e164_snapshot) then
    update public.reservas_first_contact_items set status = 'skipped', error = 'no_longer_eligible' where id = v_item.id;
    return jsonb_build_object('ok', true, 'item', null, 'reason', 'skipped_ineligible', 'expired', v_expired);
  end if;
  update public.reservas_first_contact_items set status = 'sending', claimed_at = public.reservas_clock() where id = v_item.id;
  return jsonb_build_object('ok', true, 'expired', v_expired, 'item', jsonb_build_object(
    'id', v_item.id, 'phone_e164', v_item.phone_e164_snapshot, 'message', v_item.message_body));
end;
$$;
revoke all on function public.claim_reservas_first_contact(text) from public;
grant execute on function public.claim_reservas_first_contact(text) to anon, authenticated;

create function public.complete_reservas_first_contact(p_secret text, p_item_id uuid, p_status text,
  p_provider_message_id text default null, p_error text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.ingest_config where id = 1 and secret = p_secret) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if p_status not in ('sent', 'failed', 'skipped') or (p_status = 'sent' and nullif(btrim(p_provider_message_id), '') is null) then
    return jsonb_build_object('ok', false, 'error', 'invalid_status');
  end if;
  update public.reservas_first_contact_items set status = p_status,
    sent_at = case when p_status = 'sent' then public.reservas_clock() end,
    provider_message_id = left(nullif(btrim(p_provider_message_id), ''), 200),
    error = left(nullif(btrim(p_error), ''), 300)
  where id = p_item_id and status = 'sending';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_sending'); end if;
  if p_status = 'sent' then
    insert into public.reservas_first_contact_exclusions(phone_e164, reason)
    select phone_e164_snapshot, 'primer_contacto_tanda' from public.reservas_first_contact_items where id = p_item_id
    on conflict (phone_e164) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.complete_reservas_first_contact(text, uuid, text, text, text) from public;
grant execute on function public.complete_reservas_first_contact(text, uuid, text, text, text) to anon, authenticated;
notify pgrst, 'reload schema';
