-- Explicit school-confirmed consent for each linked learner and email address.
create table public.khpos_family_attendance_consent (
 organisation_id uuid not null, parent_id uuid not null, learner_id uuid not null, email text not null,
 confirmed_by uuid not null references auth.users(id), confirmed_at timestamptz not null default now(),
 primary key(parent_id,learner_id),
 foreign key(parent_id,learner_id) references public.khpos_family_links(parent_id,learner_id) on delete cascade
);
create table public.khpos_family_attendance_delivery (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null, parent_id uuid not null,
 learner_id uuid not null, school_day date not null, email text not null,
 status text not null default 'pending' check(status in ('pending','sending','sent','failed','cancelled')),
 next_attempt timestamptz not null default now(), attempts integer not null default 0, updated_at timestamptz not null default now(),
 unique(organisation_id,parent_id,learner_id,school_day)
);
alter table public.khpos_family_attendance_consent enable row level security;
alter table public.khpos_family_attendance_delivery enable row level security;
revoke all on public.khpos_family_attendance_consent,public.khpos_family_attendance_delivery from public,anon,authenticated,service_role;

create function public.khpos_family_attendance_consent_server(p_actor uuid,p_school uuid,p_parent uuid,p_learner uuid,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare p public.khpos_family_parents;
begin
 select * into p from public.khpos_family_parents where id=p_parent and organisation_id=p_school;
 if not found or not khpos_private.family_campus_access(p_actor,p_school,p.campus_id,true) then raise exception 'Family management access required.' using errcode='42501'; end if;
 if p_enabled then
 if not p.active or p.email is null or p.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or not exists(
 select 1 from public.khpos_family_links l join public.khpos_ops_learner_anchors a on a.id=l.learner_id
 where l.organisation_id=p_school and l.parent_id=p_parent and l.learner_id=p_learner and a.organisation_id=p_school and a.campus_id=p.campus_id and a.status='active') then raise exception 'Confirm an active linked learner and valid parent email.'; end if;
 insert into public.khpos_family_attendance_consent(organisation_id,parent_id,learner_id,email,confirmed_by) values(p_school,p_parent,p_learner,p.email,p_actor)
 on conflict(parent_id,learner_id) do update set email=excluded.email,confirmed_by=excluded.confirmed_by,confirmed_at=now();
 elsif p_enabled=false then
 delete from public.khpos_family_attendance_consent where organisation_id=p_school and parent_id=p_parent and learner_id=p_learner;
 end if;
 return exists(select 1 from public.khpos_family_attendance_consent c where c.organisation_id=p_school and c.parent_id=p_parent and c.learner_id=p_learner and c.email=p.email);
end $$;
revoke all on function public.khpos_family_attendance_consent_server(uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.khpos_family_attendance_consent_server(uuid,uuid,uuid,uuid,boolean) to service_role;

create function public.khpos_claim_family_absence_emails_server(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path='' as $$
declare local_now timestamp:=clock_timestamp() at time zone 'Africa/Lagos'; result jsonb;
begin
 -- Only the final recorded absence after the campus closes, with no later presence or release.
 insert into public.khpos_family_attendance_delivery(organisation_id,parent_id,learner_id,school_day,email)
 select c.organisation_id,c.parent_id,c.learner_id,local_now::date,c.email
 from public.khpos_family_attendance_consent c
 join public.khpos_family_parents p on p.id=c.parent_id and p.organisation_id=c.organisation_id and p.active and p.email=c.email
 join public.khpos_ops_learner_anchors a on a.id=c.learner_id and a.organisation_id=c.organisation_id and a.campus_id=p.campus_id and a.status='active'
 join public.khpos_ops_campuses campus on campus.id=a.campus_id and campus.organisation_id=a.organisation_id and campus.status='active'
 join public.organisations o on o.id=a.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 join public.khpos_learner_attendance_settings s on s.campus_id=a.campus_id and local_now::time>=s.closes_at
 where (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=local_now::date and e.phase='morning' order by e.id desc limit 1)='absent'
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=local_now::date and e.phase='closing' order by e.id desc limit 1) is distinct from 'present'
 and not exists(select 1 from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=local_now::date and e.phase='release')
 on conflict(organisation_id,parent_id,learner_id,school_day) do nothing;
 -- Cancel pending items if the parent withdraws consent, attendance is corrected, or the day passes.
 update public.khpos_family_attendance_delivery d set status='cancelled',updated_at=now()
 where d.status in ('pending','failed','sending') and (d.school_day<local_now::date or not exists(
 select 1 from public.khpos_family_attendance_consent c join public.khpos_family_parents p on p.id=c.parent_id and p.organisation_id=c.organisation_id and p.active and p.email=c.email
 join public.khpos_ops_learner_anchors a on a.id=c.learner_id and a.organisation_id=c.organisation_id and a.campus_id=p.campus_id and a.status='active'
 join public.khpos_ops_campuses campus on campus.id=a.campus_id and campus.organisation_id=a.organisation_id and campus.status='active'
 join public.organisations o on o.id=a.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 where c.organisation_id=d.organisation_id and c.parent_id=d.parent_id and c.learner_id=d.learner_id and c.email=d.email
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=d.school_day and e.phase='morning' order by e.id desc limit 1)='absent'
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=d.school_day and e.phase='closing' order by e.id desc limit 1) is distinct from 'present'
 and not exists(select 1 from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=d.school_day and e.phase='release')));
 with candidates as (select d.id from public.khpos_family_attendance_delivery d where d.school_day=local_now::date and d.status in ('pending','failed','sending') and d.next_attempt<=now() and d.attempts<4 order by d.id limit greatest(0,least(p_limit,50)) for update skip locked),
 claimed as (update public.khpos_family_attendance_delivery d set status='sending',attempts=attempts+1,next_attempt=now()+interval '30 minutes',updated_at=now() from candidates c where d.id=c.id returning d.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'email',d.email,'school',o.name,'day',d.school_day)), '[]'::jsonb) into result
 from claimed d join public.organisations o on o.id=d.organisation_id;
 return result;
end $$;
create function public.khpos_finish_family_absence_email_server(p_id uuid,p_sent boolean)
returns void language sql security definer set search_path='' as $$
 update public.khpos_family_attendance_delivery set status=case when p_sent then 'sent' else 'failed' end,updated_at=now() where id=p_id and status='sending'
$$;
revoke all on function public.khpos_claim_family_absence_emails_server(integer),public.khpos_finish_family_absence_email_server(uuid,boolean) from public,anon,authenticated;
grant execute on function public.khpos_claim_family_absence_emails_server(integer),public.khpos_finish_family_absence_email_server(uuid,boolean) to service_role;
