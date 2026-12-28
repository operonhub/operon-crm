-- Operon Reservas: destino y temporada de cada alojamiento, para contactar
-- primero a los que están en temporada alta. Migración sólo aditiva: no
-- reemplaza funciones existentes ni invalida borradores pendientes (no toca
-- reservas_prospects.updated_at, que forma parte de context_version).

create table public.reservas_destinations (
  id text primary key,
  sort_order integer not null,
  name text not null,
  province text not null,
  region text not null,
  peak_months int[] not null check (peak_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]),
  shoulder_months int[] not null check (shoulder_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]),
  area_codes text[] not null default '{}',
  localities text[] not null default '{}',
  -- Homónimos (Merlo, Colón, Miramar): exigen provincia o teléfono de la zona.
  needs_province boolean not null default false,
  check (not peak_months && shoulder_months)
);
alter table public.reservas_destinations enable row level security;
create policy reservas_destinations_read on public.reservas_destinations
  for select to authenticated using (public.is_internal_member());
revoke all on public.reservas_destinations from anon;
grant select on public.reservas_destinations to authenticated;

-- Mismo contenido que scripts/prospeccion/destinos.json (lo verifica un test).
insert into public.reservas_destinations
  (sort_order,id,name,province,region,peak_months,shoulder_months,area_codes,localities,needs_province) values
  (0,'pinamar','Pinamar','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2254']::text[],array['Cariló','Ostende','Valeria del Mar','Costa Esmeralda']::text[],false),
  (1,'villa-gesell','Villa Gesell','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2255']::text[],array['Mar de las Pampas','Las Gaviotas','Mar Azul']::text[],false),
  (2,'mar-del-plata','Mar del Plata','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[7,12]::int[],array['223']::text[],array['Santa Clara del Mar','Chapadmalal','Sierra de los Padres']::text[],false),
  (3,'san-bernardo','San Bernardo del Tuyú','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2257']::text[],array['San Bernardo','Mar de Ajó','La Lucila del Mar','Costa Azul','Nueva Atlantis']::text[],false),
  (4,'santa-teresita','Santa Teresita','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2246']::text[],array['Mar del Tuyú','Costa del Este','Aguas Verdes','Las Toninas']::text[],false),
  (5,'san-clemente','San Clemente del Tuyú','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2252']::text[],array['San Clemente']::text[],false),
  (6,'miramar','Miramar','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2291']::text[],array['Mar del Sud']::text[],true),
  (7,'necochea','Necochea','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2262']::text[],array['Quequén']::text[],false),
  (8,'claromeco','Claromecó','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2982']::text[],array['Reta','Orense']::text[],false),
  (9,'monte-hermoso','Monte Hermoso','Buenos Aires','Costa Atlántica',array[1,2,3]::int[],array[12]::int[],array['2921']::text[],array['Pehuen Co']::text[],false),
  (10,'las-grutas','Las Grutas','Río Negro','Patagonia atlántica',array[1,2,3]::int[],array[12]::int[],array['2934']::text[],array['San Antonio Oeste','Playas Doradas']::text[],false),
  (11,'puerto-madryn','Puerto Madryn','Chubut','Patagonia atlántica',array[1,2,9,10,11]::int[],array[3,7,8,12]::int[],array['280']::text[],array['Puerto Pirámides']::text[],false),
  (12,'carlos-paz','Villa Carlos Paz','Córdoba','Sierras de Córdoba',array[1,2,3]::int[],array[4,7,12]::int[],array['3541']::text[],array['Carlos Paz','Tanti','Cosquín','Bialet Massé','Villa Icho Cruz']::text[],false),
  (13,'calamuchita','Villa General Belgrano','Córdoba','Sierras de Córdoba',array[1,2,3]::int[],array[4,7,10,12]::int[],array['3546']::text[],array['Villa Gral. Belgrano','Santa Rosa de Calamuchita','La Cumbrecita','Los Reartes','Villa Yacanto']::text[],false),
  (14,'traslasierra','Mina Clavero','Córdoba','Sierras de Córdoba',array[1,2,3]::int[],array[4,7,12]::int[],array['3544']::text[],array['Nono','Villa Cura Brochero','Las Rabonas','Los Hornillos','Arroyo de los Patos']::text[],false),
  (15,'punilla-norte','La Falda','Córdoba','Sierras de Córdoba',array[1,2,3]::int[],array[4,7,12]::int[],array['3548']::text[],array['La Cumbre','Villa Giardino','Capilla del Monte','Huerta Grande','Los Cocos']::text[],false),
  (16,'merlo','Merlo','San Luis','Sierras de San Luis',array[1,2,3]::int[],array[4,7,12]::int[],array['2656']::text[],array['Villa de Merlo','Carpintería','Cortaderas']::text[],true),
  (17,'potrero-de-los-funes','Potrero de los Funes','San Luis','Sierras de San Luis',array[1,2,3]::int[],array[4,7,12]::int[],array['266']::text[],array['El Volcán','Juana Koslay']::text[],false),
  (18,'gualeguaychu','Gualeguaychú','Entre Ríos','Litoral',array[1,2,3]::int[],array[4,7,12]::int[],array['3446']::text[],array['Pueblo Belgrano','Pueblo General Belgrano','Pueblo Gral. Belgrano']::text[],false),
  (19,'colon-er','Colón','Entre Ríos','Litoral',array[1,2,3]::int[],array[4,7,12]::int[],array['3447']::text[],array['Villa Elisa','San José','Pueblo Liebig']::text[],true),
  (20,'federacion','Federación','Entre Ríos','Litoral',array[1,2,7]::int[],array[3,4,8,12]::int[],array['3456']::text[],array['Chajarí']::text[],false),
  (21,'concordia','Concordia','Entre Ríos','Litoral',array[1,2,7]::int[],array[3,4,12]::int[],array['345']::text[],'{}'::text[],false),
  (22,'concepcion-del-uruguay','Concepción del Uruguay','Entre Ríos','Litoral',array[1,2]::int[],array[3,7,12]::int[],array['3442']::text[],'{}'::text[],false),
  (23,'iguazu','Puerto Iguazú','Misiones','Litoral',array[1,7]::int[],array[2,3,4,8,10]::int[],array['3757']::text[],array['Iguazú']::text[],false),
  (24,'ibera','Colonia Carlos Pellegrini','Corrientes','Litoral',array[7]::int[],array[4,8,9,10]::int[],array['3773']::text[],array['Esteros del Iberá']::text[],false),
  (25,'bariloche','San Carlos de Bariloche','Río Negro','Patagonia andina',array[1,2,7,8]::int[],array[3,9,12]::int[],array['2944']::text[],array['Bariloche','Dina Huapi','Villa Mascardi']::text[],false),
  (26,'villa-la-angostura','Villa La Angostura','Neuquén','Patagonia andina',array[1,2,7,8]::int[],array[3,9,12]::int[],array['2944']::text[],array['Villa Traful']::text[],false),
  (27,'el-bolson','El Bolsón','Río Negro','Patagonia andina',array[1,2]::int[],array[3,7,12]::int[],array['2944']::text[],array['Lago Puelo','El Hoyo','Epuyén']::text[],false),
  (28,'san-martin-de-los-andes','San Martín de los Andes','Neuquén','Patagonia andina',array[1,2,7,8]::int[],array[3,9,12]::int[],array['2972']::text[],array['Junín de los Andes']::text[],false),
  (29,'villa-pehuenia','Villa Pehuenia','Neuquén','Patagonia andina',array[1,2,7]::int[],array[3,8,12]::int[],array['2942']::text[],array['Moquehue']::text[],false),
  (30,'esquel','Esquel','Chubut','Patagonia andina',array[1,2]::int[],array[3,7,8,10,12]::int[],array['2945']::text[],array['Trevelin','Cholila']::text[],false),
  (31,'el-calafate','El Calafate','Santa Cruz','Patagonia austral',array[1,2,3,11,12]::int[],array[4,10]::int[],array['2902']::text[],array['Calafate']::text[],false),
  (32,'el-chalten','El Chaltén','Santa Cruz','Patagonia austral',array[1,2,3,11,12]::int[],array[4,10]::int[],array['2962']::text[],array['Chaltén']::text[],false),
  (33,'ushuaia','Ushuaia','Tierra del Fuego','Patagonia austral',array[1,2,3,12]::int[],array[7,8,11]::int[],array['2901']::text[],array['Tolhuin']::text[],false),
  (34,'san-rafael','San Rafael','Mendoza','Cuyo',array[1,2]::int[],array[3,4,7,12]::int[],array['260']::text[],array['Valle Grande','El Nihuil']::text[],false),
  (35,'malargue','Malargüe','Mendoza','Cuyo',array[7,8]::int[],array[1,2,9]::int[],array['260']::text[],array['Las Leñas']::text[],false),
  (36,'mendoza','Mendoza','Mendoza','Cuyo',array[3,7]::int[],array[1,2,4,10,11]::int[],array['261']::text[],array['Chacras de Coria','Luján de Cuyo','Potrerillos','Maipú']::text[],false),
  (37,'valle-de-uco','Tunuyán','Mendoza','Cuyo',array[3]::int[],array[1,2,4,7,10,11]::int[],array['2622']::text[],array['Tupungato','San Carlos','Manzano Histórico']::text[],true),
  (38,'uspallata','Uspallata','Mendoza','Cuyo',array[7]::int[],array[1,2,8]::int[],array['2624']::text[],array['Las Cuevas','Puente del Inca']::text[],false),
  (39,'tafi-del-valle','Tafí del Valle','Tucumán','Norte',array[1,2,7]::int[],array[3,12]::int[],array['3867']::text[],array['El Mollar']::text[],false),
  (40,'quebrada','Tilcara','Jujuy','Norte',array[2,7]::int[],array[1,4,8,9,10]::int[],array['3884','3885','3887']::text[],array['Purmamarca','Humahuaca','San Salvador de Jujuy']::text[],false),
  (41,'salta','Salta','Salta','Norte',array[7]::int[],array[1,2,4,8,9,10]::int[],array['3874','3875']::text[],array['San Lorenzo','Cachi']::text[],true),
  (42,'cafayate','Cafayate','Salta','Norte',array[7]::int[],array[1,2,3,4,8,9,10]::int[],array['3868']::text[],'{}'::text[],false),
  (43,'tandil','Tandil','Buenos Aires','Escapadas bonaerenses',array[4,7]::int[],array[1,2,10]::int[],array['249']::text[],'{}'::text[],false),
  (44,'sierra-de-la-ventana','Sierra de la Ventana','Buenos Aires','Escapadas bonaerenses',array[4,7]::int[],array[1,2,10,11]::int[],'{}'::text[],array['Villa Ventana','Tornquist']::text[],false),
  (45,'delta-tigre','Tigre','Buenos Aires','Escapadas bonaerenses',array[1,2]::int[],array[3,11,12]::int[],'{}'::text[],array['Delta del Tigre','San Fernando']::text[],false);

alter table public.reservas_prospects
  add column locality text check (length(locality) <= 120),
  add column province text check (length(province) <= 120),
  add column destination_id text references public.reservas_destinations(id),
  add column destination_source text check (destination_source in ('localidad','telefono'));
create index reservas_prospects_destination_idx on public.reservas_prospects(destination_id);

create function public.reservas_place_key(p_value text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(translate(lower(coalesce(p_value,'')),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g'))
$$;

-- Localidad informada > característica telefónica. Con una localidad que no
-- está en el catálogo no se adivina por teléfono: queda sin destino.
create function public.reservas_resolve_destination(p_locality text,p_province text,p_phone text)
returns table(destination_id text,destination_source text)
language plpgsql stable security definer set search_path = public as $$
declare v_place text:=public.reservas_place_key(p_locality);
  v_province text:=public.reservas_place_key(p_province);
  v_national text:=case when p_phone like '+54%' then regexp_replace(p_phone,'^\+549?','') end;
begin
  if v_place<>'' then
    return query select d.id,'localidad'::text from public.reservas_destinations d
      where (public.reservas_place_key(d.name)=v_place
          or exists(select 1 from unnest(d.localities) l where public.reservas_place_key(l)=v_place))
        and case when v_province<>'' then v_province like public.reservas_place_key(d.province)||'%'
              or v_province='provincia de '||public.reservas_place_key(d.province)
            when d.needs_province then exists(select 1 from unnest(d.area_codes) c where v_national like c||'%')
            else true end
      order by d.sort_order limit 1;
    return;
  end if;
  return query select d.id,'telefono'::text from public.reservas_destinations d
    cross join lateral unnest(d.area_codes) c
    where v_national like c||'%' order by length(c) desc,d.sort_order limit 1;
end;
$$;
revoke all on function public.reservas_resolve_destination(text,text,text) from public,anon,authenticated;

create function public.reservas_assign_destination()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select r.destination_id,r.destination_source into new.destination_id,new.destination_source
    from public.reservas_resolve_destination(new.locality,new.province,new.phone_e164) r;
  return new;
end;
$$;
revoke all on function public.reservas_assign_destination() from public,anon,authenticated;
create trigger reservas_prospects_destination
  before insert or update of locality,province,phone_e164 on public.reservas_prospects
  for each row execute function public.reservas_assign_destination();
-- Alojamientos ya cargados: estimación por característica telefónica.
update public.reservas_prospects set locality=locality;

-- Se mira 15 días adelante: lo que se contacta hoy se conversa en las semanas
-- siguientes, así que a fines de diciembre ya cuenta enero.
create function public.reservas_season_month()
returns int language sql stable set search_path = public as $$
  select extract(month from (now() at time zone 'America/Argentina/Buenos_Aires')+interval '15 days')::int
$$;
create function public.reservas_season(p_peak int[],p_shoulder int[],p_month int)
returns text language sql immutable set search_path = public as $$
  select case when p_peak is null then 'sin_zona' when p_month=any(p_peak) then 'alta'
    when p_month=any(p_shoulder) then 'media' else 'baja' end
$$;
-- Orden de contacto: alta, media, sin zona, baja.
create function public.reservas_season_rank(p_season text)
returns int language sql immutable set search_path = public as $$
  select case p_season when 'alta' then 0 when 'media' then 1 when 'sin_zona' then 2 else 3 end
$$;

create view public.reservas_prospect_season with (security_invoker = true) as
select p.id as prospect_id,p.locality,p.province,p.destination_id,p.destination_source,
  d.name as destination_name,d.region,
  public.reservas_season(d.peak_months,d.shoulder_months,public.reservas_season_month()) as season,
  public.reservas_season_rank(public.reservas_season(d.peak_months,d.shoulder_months,public.reservas_season_month())) as season_rank,
  p.phone_e164 like '+549%' as is_mobile
from public.reservas_prospects p left join public.reservas_destinations d on d.id=p.destination_id;
revoke all on public.reservas_prospect_season from public,anon;
grant select on public.reservas_prospect_season to authenticated;

-- Dato de ubicación para n8n. Separado del alta para no reemplazar
-- ingest_reservas_prospect: idempotente y sin efecto sobre updated_at.
create function public.set_reservas_prospect_place(p_secret text,p_prospect_id uuid,p_locality text,p_province text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_row public.reservas_prospects%rowtype;
begin
  if not exists(select 1 from public.ingest_config where id=1 and secret=p_secret) then
    return jsonb_build_object('ok',false,'error','unauthorized');
  end if;
  if length(btrim(coalesce(p_locality,''))) not between 1 and 120 or length(coalesce(p_province,''))>120 then
    return jsonb_build_object('ok',false,'error','invalid_place');
  end if;
  update public.reservas_prospects set locality=btrim(p_locality),province=nullif(btrim(p_province),'')
    where id=p_prospect_id returning * into v_row;
  if not found then return jsonb_build_object('ok',false,'error','not_found'); end if;
  return jsonb_build_object('ok',true,'destination_id',v_row.destination_id);
end;
$$;
revoke all on function public.set_reservas_prospect_place(text,uuid,text,text) from public;
grant execute on function public.set_reservas_prospect_place(text,uuid,text,text) to anon,authenticated;

-- Cobertura por destino y próximos alojamientos a contactar, en orden.
create function public.get_reservas_season_panel()
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_result jsonb;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode='42501'; end if;
  with rows as materialized (
    select s.*,r.organization_name as name,r.phone_e164,r.lead_id,r.created_at,
      r.first_outbound_at is not null as contacted,r.responded,
      not r.do_not_contact and r.first_outbound_at is null and r.stage='new' as available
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
      from rows where available order by season_rank,is_mobile desc,(destination_source='localidad') desc nulls last,created_at,prospect_id
      limit 40) x),'[]')) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_reservas_season_panel() from public,anon;
grant execute on function public.get_reservas_season_panel() to authenticated;

-- Bandeja de respuestas: una entrada por alojamiento, con su última decisión.
-- El panel anterior listaba ejecuciones sueltas y cortaba en 20, así que un
-- pendiente viejo quedaba invisible.
create function public.reservas_review_latest()
returns table(prospect_id uuid,run_id uuid,bucket text,stale boolean,older_pending bigint,run_created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with latest as (
    select distinct on (r.prospect_id) r.* from public.reservas_agent_runs r
    order by r.prospect_id,r.created_at desc,r.id desc
  ), checked as (
    -- Misma comparación que hace review_reservas_agent al aprobar.
    select l.*,case when l.status='review' and l.approval='pending'
        and l.result->>'action' in ('draft_message','follow_up','book_meeting')
      then l.context_version is distinct from public.reservas_agent_context(l.prospect_id)->>'context_version'
      else false end as is_stale
    from latest l
  )
  select c.prospect_id,c.id,
    case when p.do_not_contact then 'done'
      when c.status in ('queued','running') then 'working'
      when c.status='failed' or (c.status='blocked' and c.error_code='context_changed') then 'attention'
      when c.status<>'review' or c.approval='rejected' then 'done'
      when c.approval='pending' then case
        when c.is_stale then 'attention'
        when c.result->>'action' in ('draft_message','follow_up','book_meeting') then 'approve'
        when c.result->>'action'='request_human' then 'attention' else 'done' end
      when c.result->>'action'='book_meeting' then case when c.appointment_id is null then 'attention' else 'done' end
      when c.delivery_state in ('none','transferring','blocked') then 'attention'
      else 'done' end,
    c.is_stale,
    (select count(*) from public.reservas_agent_runs o where o.prospect_id=c.prospect_id and o.id<>c.id
      and o.status='review' and o.approval='pending'),
    c.created_at
  from checked c join public.reservas_prospects p on p.id=c.prospect_id
$$;
revoke all on function public.reservas_review_latest() from public,anon,authenticated;

create function public.get_reservas_review_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode='42501'; end if;
  return (select jsonb_build_object('approve',count(*) filter(where bucket='approve'),
    'attention',count(*) filter(where bucket='attention'),'working',count(*) filter(where bucket='working'),
    'done',count(*) filter(where bucket='done')) from public.reservas_review_latest());
end;
$$;
revoke all on function public.get_reservas_review_summary() from public,anon;
grant execute on function public.get_reservas_review_summary() to authenticated;

create function public.get_reservas_review_inbox(p_bucket text default 'approve')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_result jsonb;
begin
  if not public.is_internal_member() then raise exception 'not authorized' using errcode='42501'; end if;
  if p_bucket not in ('approve','attention','working','done') then raise exception 'invalid bucket' using errcode='22023'; end if;
  with latest as materialized (select * from public.reservas_review_latest()),
  picked as (
    select l.*,s.locality,s.destination_name,s.region,s.destination_source,s.season,s.season_rank
    from latest l join public.reservas_prospect_season s on s.prospect_id=l.prospect_id
    where l.bucket=p_bucket
    order by case when p_bucket='done' then 0 else s.season_rank end,
      case when p_bucket='done' then null else l.run_created_at end,l.run_created_at desc,l.prospect_id limit 100
  )
  select jsonb_build_object('bucket',p_bucket,'limit',100,
    'counts',(select jsonb_build_object('approve',count(*) filter(where bucket='approve'),
      'attention',count(*) filter(where bucket='attention'),'working',count(*) filter(where bucket='working'),
      'done',count(*) filter(where bucket='done')) from latest),
    'items',coalesce((select jsonb_agg(jsonb_build_object(
      'prospect_id',k.prospect_id,'lead_id',p.lead_id,'name',coalesce(o.name,'Alojamiento'),'phone_e164',p.phone_e164,
      'do_not_contact',p.do_not_contact,'locality',k.locality,'destination_name',k.destination_name,'region',k.region,
      'destination_source',k.destination_source,'season',k.season,'stale',k.stale,'older_pending',k.older_pending,
      'conversation_id',(select c.id from public.social_conversations c where c.lead_id=p.lead_id and c.platform='whatsapp'
        order by (c.status<>'archived') desc,c.last_message_at desc nulls last,c.id limit 1),
      'run',jsonb_build_object('id',r.id,'status',r.status,'approval',r.approval,'result',r.result,'error_code',r.error_code,
        'approved_message',r.approved_message,'appointment_id',r.appointment_id,'delivery_state',r.delivery_state,'created_at',r.created_at),
      'messages',coalesce((select jsonb_agg(to_jsonb(m) order by m.sent_at,m.id) from (
        select m.id,m.direction,left(m.body,3000) as body,m.sent_at,t.transcript,
          jsonb_typeof(m.attachments)='array' and jsonb_array_length(m.attachments)>0 as has_attachment
        from public.social_messages m join public.social_conversations c on c.id=m.conversation_id
        left join public.reservas_audio_transcripts t on t.message_id=m.id
        where c.lead_id=p.lead_id and c.platform='whatsapp' and m.deleted_at is null
          and m.delivery_status in ('sent','delivered','read')
        order by m.sent_at desc,m.id desc limit 12) m),'[]')
      ) order by case when p_bucket='done' then 0 else k.season_rank end,
        case when p_bucket='done' then null else k.run_created_at end,k.run_created_at desc,k.prospect_id)
      from picked k join public.reservas_prospects p on p.id=k.prospect_id
      join public.reservas_agent_runs r on r.id=k.run_id
      join public.leads l on l.id=p.lead_id left join public.organizations o on o.id=l.organization_id),'[]')) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_reservas_review_inbox(text) from public,anon;
grant execute on function public.get_reservas_review_inbox(text) to authenticated;

notify pgrst,'reload schema';
