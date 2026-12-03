-- Preserve prior attendance, prevent multiple open school sessions, and allow an audited self-reported close.
create index if not exists khpos_staff_open_attendance_lookup on public.khpos_ops_staff_day_presence(organisation_id,staff_id,local_day) where checked_out_at is null;
create or replace function khpos_private.require_closed_school_attendance()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.checked_out_at is not null then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('school-attendance:'||new.organisation_id::text||':'||new.staff_id::text,0));
 if exists(select 1 from public.khpos_ops_staff_day_presence p where p.organisation_id=new.organisation_id and p.staff_id=new.staff_id and p.checked_out_at is null and p.local_day<new.local_day) then
   raise exception 'Close your previous school attendance before signing in today.' using errcode='22023';
 end if;
 return new;
end $$;
create trigger khpos_require_closed_school_attendance before insert on public.khpos_ops_staff_day_presence for each row execute function khpos_private.require_closed_school_attendance();

create table public.khpos_school_checkout_corrections(
 presence_id uuid primary key references public.khpos_ops_staff_day_presence(id),
 organisation_id uuid not null references public.organisations(id),
 actor_id uuid not null references auth.users(id),
 reported_departure timestamptz not null,
 reason text not null check(length(reason) between 15 and 500),
 recorded_at timestamptz not null default now()
);
alter table public.khpos_school_checkout_corrections enable row level security;
revoke all on public.khpos_school_checkout_corrections from public,anon,authenticated,service_role;

create or replace function public.khpos_previous_school_attendance_server(p_actor uuid,p_org uuid,p_input jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_staff public.khpos_ops_staff%rowtype; v_presence public.khpos_ops_staff_day_presence%rowtype;
 v_today date:=(now() at time zone 'Africa/Lagos')::date;
 v_departure timestamptz; v_reason text:=btrim(coalesce(p_input->>'reason',''));
begin
 if not khpos_private.ops_academic_has_membership(p_actor,p_org) then raise exception 'Active school membership is required.' using errcode='42501'; end if;
 select * into v_staff from public.khpos_ops_staff s where s.organisation_id=p_org and s.user_id=p_actor and s.status='active' limit 1;
 if v_staff.id is null then
   if p_input ? 'presenceId' then raise exception 'An active staff identity is required.' using errcode='42501'; end if;
   return '[]'::jsonb;
 end if;
 if p_input ? 'presenceId' then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('school-attendance:'||p_org::text||':'||v_staff.id::text,0));
   select * into v_presence from public.khpos_ops_staff_day_presence p where p.id=(p_input->>'presenceId')::uuid and p.organisation_id=p_org and p.staff_id=v_staff.id and p.local_day<v_today and p.checked_out_at is null for update;
   if not found then raise exception 'Select your own unfinished previous school attendance.' using errcode='22023'; end if;
   if length(v_reason) not between 15 and 500 or p_input->>'confirmed' is distinct from 'true' then raise exception 'Confirm the reported departure and explain the missed check-out.' using errcode='22023'; end if;
   if exists(select 1 from public.khpos_ops_class_sessions x where x.organisation_id=p_org and x.teacher_user_id=p_actor and x.checked_out_at is null and x.local_day=v_presence.local_day) then raise exception 'Ask the School Guardian to reconcile the unfinished lesson first.' using errcode='22023'; end if;
   v_departure:=(v_presence.local_day+(p_input->>'departureTime')::time) at time zone 'Africa/Lagos';
   if v_departure is null or v_departure<v_presence.checked_in_at or v_departure>now() or exists(select 1 from public.khpos_ops_class_sessions x where x.organisation_id=p_org and x.teacher_user_id=p_actor and x.local_day=v_presence.local_day and x.checked_out_at>v_departure and x.closed_by is null) then raise exception 'Choose the actual departure time after your arrival and recorded lessons.' using errcode='22023'; end if;
   insert into public.khpos_school_checkout_corrections(presence_id,organisation_id,actor_id,reported_departure,reason) values(v_presence.id,p_org,p_actor,v_departure,v_reason);
   update public.khpos_ops_staff_day_presence set checked_out_at=v_departure,closed_by=p_actor,close_reason='Self-reported missed check-out (not GPS verified): '||v_reason where id=v_presence.id;
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'date',p.local_day,'in',p.checked_in_at) order by p.local_day,p.checked_in_at) from public.khpos_ops_staff_day_presence p where p.organisation_id=p_org and p.staff_id=v_staff.id and p.checked_out_at is null and p.local_day<v_today),'[]'::jsonb);
end $$;
revoke all on function public.khpos_previous_school_attendance_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_previous_school_attendance_server(uuid,uuid,jsonb) to service_role;
