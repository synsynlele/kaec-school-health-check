-- Parent attendance history is read-only, limited to active paired learners in explicitly shared campuses.
alter table public.khpos_learner_attendance_events drop constraint khpos_learner_attendance_events_check;
alter table public.khpos_learner_attendance_events add constraint khpos_learner_attendance_events_check check (
 (phase='morning' and mark in ('present','late','absent','excused')) or
 (phase='closing' and mark in ('present','unaccounted')) or
 (phase='release' and mark in ('released','left_early'))
);
create index if not exists khpos_learner_attendance_parent_history_idx
 on public.khpos_learner_attendance_events(organisation_id,campus_id,learner_id,school_day,phase,id desc);
create function public.khpos_parent_attendance_history_server(p_workspace uuid,p_learners jsonb,p_period text,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare local_now timestamp:=now() at time zone 'Africa/Lagos'; today date:=local_now::date; anchor date:=coalesce(p_day,today);
begin
 if jsonb_typeof(p_learners) is distinct from 'array' or jsonb_array_length(p_learners)>30
 or p_period is null or p_period not in ('day','week','month','term')
 or anchor>today or anchor<today-730 then raise exception 'Invalid attendance range.' using errcode='22023'; end if;
 return jsonb_build_object('today',today,'anchor',anchor,'learners',coalesce((
 with candidates as (
  select distinct (input.value->>'id')::uuid as id,a.id as learner_id,a.organisation_id,a.campus_id,st.closes_at,f.admitted_on
  from jsonb_array_elements(p_learners) input
  join public.khpos_integrations i on i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active'
  join public.khpos_ops_learner_anchors a on a.organisation_id=i.organisation_id and a.status='active'
  join public.khpos_family_shares sh on sh.school_id=i.organisation_id and sh.workspace_id=p_workspace and sh.campus_id=a.campus_id and sh.enabled
  join public.organisations o on o.id=i.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
  join public.khpos_ops_campuses c on c.id=a.campus_id and c.organisation_id=i.organisation_id and c.status='active'
  left join public.khpos_learner_attendance_settings st on st.campus_id=a.campus_id
  left join public.khpos_finance_learners f on f.learner_id=a.id and f.school_id=a.organisation_id
  where ((input.value->>'school')::uuid=i.organisation_id and (input.value->>'learner')::uuid=a.id or exists(
   select 1 from public.khpos_ksi_learner_links l where l.school_id=i.organisation_id and l.workspace_id=p_workspace and l.ksi_learner_id=(input.value->>'id')::uuid and l.learner_id=a.id))
 ), eligible as (
  select * from candidates c where (select count(*) from candidates x where x.id=c.id)=1
 ), periods as (
  select a.*,t.id term_id,t.term_name,t.session_label,
   greatest(case p_period when 'day' then anchor when 'week' then anchor-(extract(isodow from anchor)::int-1)
    when 'month' then date_trunc('month',anchor::timestamp)::date else coalesce(t.start_date,anchor-29) end,
    case when p_period='term' then anchor-365 else anchor-365 end) range_start,
   least(today,case p_period when 'day' then anchor when 'week' then anchor+(7-extract(isodow from anchor)::int)
    when 'month' then (date_trunc('month',anchor::timestamp)+interval '1 month - 1 day')::date else coalesce(t.end_date,anchor) end) range_end
  from eligible a left join lateral (
   select t.id,t.term_name,t.session_label,t.start_date,t.end_date from public.khpos_ops_academic_terms t
   where t.organisation_id=a.organisation_id and (t.campus_id is null or t.campus_id=a.campus_id)
     and t.status in ('active','closed') and t.removed_at is null and anchor between t.start_date and t.end_date
   order by (t.campus_id is not null) desc,t.start_date desc,t.id limit 1
  ) t on true
 ), days as (
  select p.id,p.learner_id,p.organisation_id,p.campus_id,p.closes_at,p.range_start+g.offset_day as day
  from periods p cross join lateral generate_series(0,p.range_end-p.range_start) g(offset_day)
  where extract(isodow from p.range_start+g.offset_day) between 1 and 5
  and (p.admitted_on is null or p.range_start+g.offset_day>=p.admitted_on)
  and not khpos_private.school_plan_blocks(p.organisation_id,p.campus_id,p.range_start+g.offset_day,false)
 ), classified as (
  select d.id,d.day,case
   when m.mark='late' then 'late'
   when m.mark='present' or c.mark='present' or r.mark is not null then 'present'
   when m.mark='excused' then 'excused'
   when m.mark='absent' and (d.day<today or (d.closes_at is not null and local_now::time>=d.closes_at)) then 'absent'
   when m.mark='absent' then 'pending'
   else 'unrecorded' end as status
  from days d
  left join lateral (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=d.organisation_id and e.campus_id=d.campus_id and e.learner_id=d.learner_id and e.school_day=d.day and e.phase='morning' order by e.id desc limit 1) m on true
  left join lateral (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=d.organisation_id and e.campus_id=d.campus_id and e.learner_id=d.learner_id and e.school_day=d.day and e.phase='closing' order by e.id desc limit 1) c on true
  left join lateral (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=d.organisation_id and e.campus_id=d.campus_id and e.learner_id=d.learner_id and e.school_day=d.day and e.phase='release' order by e.id desc limit 1) r on true
 )
 select jsonb_agg(jsonb_build_object('id',p.id,'from',p.range_start,'to',p.range_end,
 'term',case when p_period='term' and p.term_id is not null then jsonb_build_object('name',p.term_name,'session',p.session_label) else null end,
 'fallback',p_period='term' and p.term_id is null,
 'days',coalesce((select jsonb_agg(jsonb_build_object('day',c.day,'status',c.status) order by c.day desc) from classified c where c.id=p.id),'[]'::jsonb)) order by p.id)
 from periods p
 ),'[]'::jsonb));
end $$;
revoke all on function public.khpos_parent_attendance_history_server(uuid,jsonb,text,date) from public,anon,authenticated;
grant execute on function public.khpos_parent_attendance_history_server(uuid,jsonb,text,date) to service_role;
-- Only shared campuses and paired school learner mappings can expose attendance to KSI.
create or replace function public.khpos_parent_attendance_server(p_workspace uuid,p_learners jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 if jsonb_typeof(p_learners) is distinct from 'array' or jsonb_array_length(p_learners)>30 then raise exception 'Invalid learner links.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.day desc,x.id) from (
 select distinct (input.value->>'id')::uuid id,e.school_day as day,'absent'::text as status
 from jsonb_array_elements(p_learners) input
 join public.khpos_integrations i on i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active'
 join public.khpos_ops_learner_anchors a on a.organisation_id=i.organisation_id and a.status='active'
 join public.khpos_family_shares sh on sh.school_id=i.organisation_id and sh.workspace_id=p_workspace and sh.campus_id=a.campus_id and sh.enabled
 join public.organisations o on o.id=i.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 join public.khpos_ops_campuses campus on campus.id=a.campus_id and campus.organisation_id=i.organisation_id and campus.status='active'
 join public.khpos_learner_attendance_settings st on st.campus_id=a.campus_id
 join public.khpos_learner_attendance_events e on e.organisation_id=i.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.phase='morning' and e.mark='absent' and e.school_day between today-6 and today
 where extract(isodow from e.school_day) between 1 and 5
 and not khpos_private.school_plan_blocks(a.organisation_id,a.campus_id,e.school_day,false)
 and ((input.value->>'school')::uuid=i.organisation_id and (input.value->>'learner')::uuid=a.id or exists(
 select 1 from public.khpos_ksi_learner_links l where l.school_id=i.organisation_id and l.workspace_id=p_workspace and l.ksi_learner_id=(input.value->>'id')::uuid and l.learner_id=a.id))
 and (e.school_day<today or (now() at time zone 'Africa/Lagos')::time>=st.closes_at)
 and e.id=(select max(m.id) from public.khpos_learner_attendance_events m where m.organisation_id=i.organisation_id and m.campus_id=a.campus_id and m.learner_id=a.id and m.school_day=e.school_day and m.phase='morning')
 and (select m.mark from public.khpos_learner_attendance_events m where m.organisation_id=i.organisation_id and m.campus_id=a.campus_id and m.learner_id=a.id and m.school_day=e.school_day and m.phase='closing' order by m.id desc limit 1) is distinct from 'present'
 and not exists(select 1 from public.khpos_learner_attendance_events m where m.organisation_id=i.organisation_id and m.campus_id=a.campus_id and m.learner_id=a.id and m.school_day=e.school_day and m.phase='release')
 ) x),'[]'::jsonb);
end $$;
revoke all on function public.khpos_parent_attendance_server(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_parent_attendance_server(uuid,jsonb) to service_role;

create or replace function public.khpos_learner_register_history_server(actor uuid, school uuid, input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  campus uuid := (input->>'campus')::uuid;
  from_day date := (input->>'from')::date;
  to_day date := (input->>'to')::date;
  today date := (now() at time zone 'Africa/Lagos')::date;
  page_size integer := coalesce((input->>'size')::integer,20);
  requested_page integer := coalesce((input->>'page')::integer,1);
  search_text text := lower(btrim(coalesce(input->>'search','')));
  sort_order text := coalesce(input->>'sort','name');
  guardian boolean;
  office boolean;
begin
  if from_day is null or to_day is null or from_day>to_day or to_day>today or to_day-from_day>92
    or page_size not in (10,20,50) or requested_page<1 or requested_page>100000 or length(search_text)>120
    or coalesce(length(input->>'class'),0) not between 1 and 200
    or sort_order not in ('name','name_desc','absent','late','attended') then
    raise exception 'Choose a valid class and a date range of up to 93 days.' using errcode='22023';
  end if;
  if not exists (select 1 from public.khpos_ops_campuses c where c.id=campus and c.organisation_id=school and c.status='active') then
    raise exception 'Access denied.' using errcode='42501';
  end if;
  guardian := khpos_private.learner_register_role(actor,school,campus,array['SCHOOL_GUARDIAN']);
  office := khpos_private.learner_register_role(actor,school,campus,array['SCHOOL_CARE_OPERATIONS_OFFICER','FINANCE_ADMIN_OFFICER']);

  return (
    with learners as materialized (
      select a.id,a.display_name name from public.khpos_ops_learner_anchors a
      where a.organisation_id=school and a.campus_id=campus and a.status='active'
        and lower(a.class_label)=lower(input->>'class')
        and lower(coalesce(a.section_label,''))=lower(coalesce(input->>'section',''))
        and (guardian or office or khpos_private.learner_register_class(actor,a))
        and strpos(lower(a.display_name),search_text)>0
    ), latest as (
      select distinct on (e.learner_id,e.school_day,e.phase) e.learner_id,e.school_day,e.phase,e.mark
      from public.khpos_learner_attendance_events e join learners l on l.id=e.learner_id
      where e.organisation_id=school and e.campus_id=campus and e.school_day between from_day and to_day
        and extract(isodow from e.school_day) between 1 and 5
        and not khpos_private.school_plan_blocks(school,campus,e.school_day,false)
      order by e.learner_id,e.school_day,e.phase,e.id desc
    ), daily as (
      select learner_id,school_day,
        max(mark) filter (where phase='morning') morning,
        max(mark) filter (where phase='closing') closing,
        max(mark) filter (where phase='release') release
      from latest group by learner_id,school_day
    ), classified as (
      select *,case
        when morning='late' then 'late'
        when morning='present' or closing='present' or release is not null then 'present'
        when morning='excused' then 'excused'
        when morning='absent' then 'absent'
      end mark from daily
    ), summary as (
      select l.id,l.name,
        count(*) filter (where d.mark in ('present','late')) attended,
        count(*) filter (where d.mark='late') late,
        count(*) filter (where d.mark='absent') absent,
        count(*) filter (where d.mark='excused') excused,
        count(*) filter (where d.release='left_early') left_early,
        count(*) filter (where d.closing='unaccounted' and d.release is null) unaccounted,
        coalesce(jsonb_object_agg(d.school_day::text,jsonb_build_object(
          'mark',d.mark,'closing',d.closing,'release',d.release))
          filter (where d.school_day is not null),'{}'::jsonb) days
      from learners l left join classified d on d.learner_id=l.id group by l.id,l.name
    ), ranked as (
      select *,row_number() over (order by
        case when sort_order='absent' then absent end desc,
        case when sort_order='late' then late end desc,
        case when sort_order='attended' then attended end desc,
        case when sort_order='name_desc' then lower(name) end desc,
        lower(name),id) sequence
      from summary
    )
    select jsonb_build_object('total',(select count(*) from ranked),'rows',coalesce((
      select jsonb_agg(to_jsonb(r)-'sequence' order by r.sequence) from ranked r
      where r.sequence between ((requested_page-1)*page_size+1) and requested_page*page_size
    ),'[]'::jsonb))
  );
end
$$;

revoke all on function public.khpos_learner_register_history_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_learner_register_history_server(uuid,uuid,jsonb) to service_role;

create or replace function public.khpos_claim_family_absence_emails_server(p_limit integer default 20)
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
 where extract(isodow from local_now::date) between 1 and 5
 and not khpos_private.school_plan_blocks(a.organisation_id,a.campus_id,local_now::date,false)
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=local_now::date and e.phase='morning' order by e.id desc limit 1)='absent'
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=local_now::date and e.phase='closing' order by e.id desc limit 1) is distinct from 'present'
 and not exists(select 1 from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=local_now::date and e.phase='release')
 on conflict(organisation_id,parent_id,learner_id,school_day) do nothing;
 -- Cancel pending items if the parent withdraws consent, attendance is corrected, or the day passes.
 update public.khpos_family_attendance_delivery d set status='cancelled',updated_at=now()
 where d.status in ('pending','failed','sending') and (d.school_day<local_now::date or extract(isodow from d.school_day) not between 1 and 5 or not exists(
 select 1 from public.khpos_family_attendance_consent c join public.khpos_family_parents p on p.id=c.parent_id and p.organisation_id=c.organisation_id and p.active and p.email=c.email
 join public.khpos_ops_learner_anchors a on a.id=c.learner_id and a.organisation_id=c.organisation_id and a.campus_id=p.campus_id and a.status='active'
 join public.khpos_ops_campuses campus on campus.id=a.campus_id and campus.organisation_id=a.organisation_id and campus.status='active'
 join public.organisations o on o.id=a.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 where c.organisation_id=d.organisation_id and c.parent_id=d.parent_id and c.learner_id=d.learner_id and c.email=d.email
 and not khpos_private.school_plan_blocks(a.organisation_id,a.campus_id,d.school_day,false)
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=d.school_day and e.phase='morning' order by e.id desc limit 1)='absent'
 and (select e.mark from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=d.school_day and e.phase='closing' order by e.id desc limit 1) is distinct from 'present'
 and not exists(select 1 from public.khpos_learner_attendance_events e where e.organisation_id=a.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.school_day=d.school_day and e.phase='release')));
 with candidates as (select d.id from public.khpos_family_attendance_delivery d where d.school_day=local_now::date and extract(isodow from d.school_day) between 1 and 5 and d.status in ('pending','failed','sending') and d.next_attempt<=now() and d.attempts<4 order by d.id limit greatest(0,least(p_limit,50)) for update skip locked),
 claimed as (update public.khpos_family_attendance_delivery d set status='sending',attempts=attempts+1,next_attempt=now()+interval '30 minutes',updated_at=now() from candidates c where d.id=c.id returning d.*)
 select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'email',d.email,'school',o.name,'day',d.school_day)), '[]'::jsonb) into result
 from claimed d join public.organisations o on o.id=d.organisation_id;
 return result;
end $$;
