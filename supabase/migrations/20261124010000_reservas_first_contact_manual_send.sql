-- Operon Reservas: tandas de primer contacto con envío manual desde el CRM.
-- Cada ítem es un borrador editable; el equipo lo envía de a uno (Evolution, desde el servidor
-- del CRM). Las tandas anteriores quedan 'scheduled' y las sigue despachando el VPS como antes;
-- el despachador nunca toca una tanda manual.

alter table public.reservas_first_contact_batches
  add column send_mode text not null default 'scheduled' check (send_mode in ('scheduled', 'manual'));
alter table public.reservas_first_contact_batches alter column send_mode set default 'manual';
alter table public.reservas_first_contact_items add column sent_by uuid references auth.users(id);

drop function public.prepare_reservas_first_contact_batch(integer);
create function public.prepare_reservas_first_contact_batch(p_count integer, p_mode text default 'manual')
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
    where public.reservas_first_contact_eligible(p.id)
      and not exists (select 1 from public.reservas_first_contact_items i
        where i.prospect_id = p.id and i.status <> 'skipped')
    order by p.created_at, p.id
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
revoke all on function public.prepare_reservas_first_contact_batch(integer, text) from public;
grant execute on function public.prepare_reservas_first_contact_batch(integer, text) to authenticated;

-- El despachador del VPS sólo ve tandas programadas. El bloqueo por un envío sin resolver
-- sigue siendo global: nunca hay dos mensajes en vuelo, vengan del VPS o del CRM.
create or replace function public.claim_reservas_first_contact(p_secret text)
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
  update public.reservas_first_contact_items i set status = 'skipped', error = 'expired'
    from public.reservas_first_contact_batches b
    where b.id = i.batch_id and b.send_mode = 'scheduled'
      and i.status = 'pending' and i.planned_at < public.reservas_clock() - interval '2 hours';
  get diagnostics v_expired = row_count;
  if exists (select 1 from public.reservas_first_contact_items where status = 'sending') then
    return jsonb_build_object('ok', true, 'item', null, 'reason', 'previous_send_unresolved', 'expired', v_expired);
  end if;
  if v_local < time '09:30' or v_local > time '20:30' then
    return jsonb_build_object('ok', true, 'item', null, 'reason', 'outside_window', 'expired', v_expired);
  end if;
  select i.* into v_item from public.reservas_first_contact_items i
    join public.reservas_first_contact_batches b on b.id = i.batch_id
    where b.status = 'approved' and b.send_mode = 'scheduled' and i.status = 'pending' and i.planned_at <= public.reservas_clock()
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

-- complete_* del VPS tampoco puede cerrar un envío manual.
create or replace function public.complete_reservas_first_contact(p_secret text, p_item_id uuid, p_status text,
  p_provider_message_id text default null, p_error text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.ingest_config where id = 1 and secret = p_secret) then
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if p_status not in ('sent', 'failed', 'skipped') or (p_status = 'sent' and nullif(btrim(p_provider_message_id), '') is null) then
    return jsonb_build_object('ok', false, 'error', 'invalid_status');
  end if;
  update public.reservas_first_contact_items i set status = p_status,
    sent_at = case when p_status = 'sent' then public.reservas_clock() end,
    provider_message_id = left(nullif(btrim(p_provider_message_id), ''), 200),
    error = left(nullif(btrim(p_error), ''), 300)
  from public.reservas_first_contact_batches b
  where i.id = p_item_id and i.status = 'sending' and b.id = i.batch_id and b.send_mode = 'scheduled';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_sending'); end if;
  if p_status = 'sent' then
    insert into public.reservas_first_contact_exclusions(phone_e164, reason)
    select phone_e164_snapshot, 'primer_contacto_tanda' from public.reservas_first_contact_items where id = p_item_id
    on conflict (phone_e164) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---- Envío manual desde el CRM (miembros del equipo) ----

create function public.update_reservas_first_contact_draft(p_item_id uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_body text := btrim(coalesce(p_body, ''));
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  if length(v_body) < 1 or length(v_body) > 1000 then return jsonb_build_object('ok', false, 'error', 'invalid_body'); end if;
  update public.reservas_first_contact_items i set message_body = v_body
    from public.reservas_first_contact_batches b
    where i.id = p_item_id and b.id = i.batch_id and b.send_mode = 'manual' and b.status = 'approved' and i.status = 'pending';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_editable'); end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.update_reservas_first_contact_draft(uuid, text) from public;
grant execute on function public.update_reservas_first_contact_draft(uuid, text) to authenticated;

-- Reserva un único borrador para enviar. Mismo lock que el despachador del VPS.
create function public.claim_reservas_first_contact_manual(p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  tz constant text := 'America/Argentina/Buenos_Aires';
  v_now timestamptz := public.reservas_clock();
  v_local time := (v_now at time zone tz)::time;
  v_item public.reservas_first_contact_items%rowtype;
  v_batch public.reservas_first_contact_batches%rowtype;
  v_last timestamptz;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('reservas:first-contact:dispatch', 0));
  select * into v_item from public.reservas_first_contact_items where id = p_item_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into v_batch from public.reservas_first_contact_batches where id = v_item.batch_id;
  if v_batch.send_mode <> 'manual' or v_batch.status <> 'approved' then
    return jsonb_build_object('ok', false, 'error', 'batch_not_sendable');
  end if;
  if v_item.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'not_pending', 'status', v_item.status); end if;
  if exists (select 1 from public.reservas_first_contact_items where status = 'sending') then
    return jsonb_build_object('ok', false, 'error', 'previous_send_unresolved');
  end if;
  if v_local < time '09:30' or v_local > time '20:30' then
    return jsonb_build_object('ok', false, 'error', 'outside_window');
  end if;
  -- Pausa mínima entre primeros contactos, para cuidar el número.
  select max(sent_at) into v_last from public.reservas_first_contact_items where status = 'sent';
  if v_last is not null and v_last > v_now - interval '2 minutes' then
    return jsonb_build_object('ok', false, 'error', 'too_soon',
      'wait_seconds', ceil(extract(epoch from (v_last + interval '2 minutes' - v_now)))::int);
  end if;
  if not public.reservas_first_contact_eligible(v_item.prospect_id)
     or not exists (select 1 from public.reservas_prospects p where p.id = v_item.prospect_id and p.phone_e164 = v_item.phone_e164_snapshot) then
    update public.reservas_first_contact_items set status = 'skipped', error = 'no_longer_eligible' where id = v_item.id;
    return jsonb_build_object('ok', false, 'error', 'no_longer_eligible');
  end if;
  update public.reservas_first_contact_items set status = 'sending', claimed_at = v_now, sent_by = auth.uid() where id = v_item.id;
  return jsonb_build_object('ok', true, 'item', jsonb_build_object(
    'id', v_item.id, 'phone_e164', v_item.phone_e164_snapshot, 'message', v_item.message_body));
end;
$$;
revoke all on function public.claim_reservas_first_contact_manual(uuid) from public;
grant execute on function public.claim_reservas_first_contact_manual(uuid) to authenticated;

-- Cierra un envío manual. 'sent' puede no traer id del proveedor cuando una persona confirma
-- a mano que el mensaje salió (respuesta de Evolution perdida por timeout).
create function public.complete_reservas_first_contact_manual(p_item_id uuid, p_status text,
  p_provider_message_id text default null, p_error text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('sent', 'failed') then
    return jsonb_build_object('ok', false, 'error', 'invalid_status');
  end if;
  update public.reservas_first_contact_items i set status = p_status,
    sent_at = case when p_status = 'sent' then public.reservas_clock() end,
    provider_message_id = left(nullif(btrim(p_provider_message_id), ''), 200),
    error = left(nullif(btrim(p_error), ''), 300)
  from public.reservas_first_contact_batches b
  where i.id = p_item_id and i.status = 'sending' and b.id = i.batch_id and b.send_mode = 'manual';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_sending'); end if;
  if p_status = 'sent' then
    insert into public.reservas_first_contact_exclusions(phone_e164, reason)
    select phone_e164_snapshot, 'primer_contacto_tanda' from public.reservas_first_contact_items where id = p_item_id
    on conflict (phone_e164) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.complete_reservas_first_contact_manual(uuid, text, text, text) from public;
grant execute on function public.complete_reservas_first_contact_manual(uuid, text, text, text) to authenticated;

create or replace function public.get_reservas_first_contact_batches()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb; v_last timestamptz;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode = '42501'; end if;
  select max(sent_at) into v_last from public.reservas_first_contact_items where status = 'sent';
  select jsonb_build_object(
    'today', (public.reservas_clock() at time zone 'America/Argentina/Buenos_Aires')::date,
    'now', public.reservas_clock(),
    'next_send_at', case when v_last is null then null else v_last + interval '2 minutes' end,
    'sending', exists (select 1 from public.reservas_first_contact_items where status = 'sending'),
    'eligible', (select count(*) from public.reservas_prospects p where public.reservas_first_contact_eligible(p.id)
      and not exists (select 1 from public.reservas_first_contact_items i where i.prospect_id = p.id and i.status <> 'skipped')),
    'excluded', (select count(*) from public.reservas_first_contact_exclusions),
    'exclusions_synced_at', (select max(synced_at) from public.reservas_first_contact_exclusions),
    'batches', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object(
      'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'prospect_id', i.prospect_id,
          'accommodation_name', i.accommodation_name, 'message_body', i.message_body, 'planned_at', i.planned_at,
          'phone_e164', i.phone_e164_snapshot, 'status', i.status, 'sent_at', i.sent_at, 'error', i.error) order by i.planned_at)
        from public.reservas_first_contact_items i where i.batch_id = b.id), '[]'::jsonb)
    ) order by b.prepared_at desc, b.id desc) from (
      select * from public.reservas_first_contact_batches order by prepared_at desc, id desc limit 10
    ) b), '[]'::jsonb)) into v_result;
  return v_result;
end;
$$;
notify pgrst, 'reload schema';
