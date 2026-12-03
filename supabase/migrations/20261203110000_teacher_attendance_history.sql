-- Historical attendance uses daily schedule snapshots and actual school clock-in evidence.
create table public.khpos_teacher_attendance_days (
 school_id uuid not null references public.organisations(id),
 campus_id uuid not null references public.khpos_ops_campuses(id),
 staff_id uuid not null references public.khpos_ops_staff(id),
 school_day date not null,
 staff_name text not null,
 expected boolean not null,
 reporting_at timestamptz not null,
 late_after timestamptz not null,
 captured_at timestamptz not null default now(),
 primary key(school_id,staff_id,school_day)
);
alter table public.khpos_teacher_attendance_days enable row level security;
revoke all on public.khpos_teacher_attendance_days from public,anon,authenticated,service_role;
create index on public.khpos_teacher_attendance_days(school_id,campus_id,school_day);
create table public.khpos_teacher_class_days (
 school_id uuid not null references public.organisations(id), campus_id uuid not null references public.khpos_ops_campuses(id), staff_id uuid not null references public.khpos_ops_staff(id), teacher_user_id uuid not null references auth.users(id), period_id uuid not null references public.khpos_ops_class_periods(id), school_day date not null, staff_name text not null, subject text not null, class_name text not null, starts_at timestamptz not null, ends_at timestamptz not null, captured_at timestamptz not null default now(), primary key(school_id,period_id,school_day)
);
alter table public.khpos_teacher_class_days enable row level security;
revoke all on public.khpos_teacher_class_days from public,anon,authenticated,service_role;
create index on public.khpos_teacher_class_days(school_id,staff_id,school_day);
create or replace function khpos_private.capture_teacher_attendance_day(p_school uuid default null)
returns void language sql security definer set search_path='' as $$
 insert into public.khpos_teacher_attendance_days(school_id,campus_id,staff_id,school_day,staff_name,expected,reporting_at,late_after)
 select s.organisation_id,c.id,s.id,d.capture_day,s.display_name,
   extract(isodow from d.capture_day)::smallint=any(coalesce(o.workdays,p.workdays)),
   (d.capture_day+coalesce(o.reporting_time,p.reporting_time)) at time zone 'Africa/Lagos',
   ((d.capture_day+coalesce(o.reporting_time,p.reporting_time)) at time zone 'Africa/Lagos')+make_interval(mins=>p.grace_minutes)
 from public.khpos_ops_staff s
 join public.khpos_ops_campuses c on c.id=s.campus_id and c.organisation_id=s.organisation_id and c.status='active'
 join public.khpos_teacher_attendance_policies p on p.campus_id=c.id
 left join public.khpos_teacher_attendance_overrides o on o.campus_id=c.id and o.staff_id=s.id
 cross join lateral (select (now() at time zone 'Africa/Lagos')::date as capture_day) d
 where (p_school is null or s.organisation_id=p_school) and s.status in ('ready','active') and s.start_date<=d.capture_day
   and khpos_private.learner_register_role(s.user_id,s.organisation_id,c.id,array['TEACHER'])
 on conflict(school_id,staff_id,school_day) do nothing;
 insert into public.khpos_teacher_class_days(school_id,campus_id,staff_id,teacher_user_id,period_id,school_day,staff_name,subject,class_name,starts_at,ends_at)
 select p.organisation_id,s.campus_id,st.id,a.user_id,p.id,d.capture_day,st.display_name,s.subject_label,s.class_label,(d.capture_day+p.starts_at) at time zone 'Africa/Lagos',(d.capture_day+p.ends_at) at time zone 'Africa/Lagos'
 from public.khpos_ops_class_periods p join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id and s.organisation_id=p.organisation_id
 join public.khpos_ops_academic_terms t on t.id=s.term_id and t.organisation_id=p.organisation_id
 join public.khpos_ops_role_assignments a on a.id=s.teacher_assignment_id and a.status='active'
 join public.khpos_ops_staff st on st.organisation_id=p.organisation_id and st.user_id=a.user_id and st.status in ('ready','active')
 join public.khpos_ops_campuses c on c.id=s.campus_id and c.organisation_id=p.organisation_id and c.status='active'
 cross join lateral (select (now() at time zone 'Africa/Lagos')::date as capture_day) d
 where (p_school is null or p.organisation_id=p_school) and p.is_active and s.status='active' and t.status='active' and d.capture_day between t.start_date and t.end_date
   and extract(isodow from d.capture_day)::integer=p.weekday and a.start_date<=d.capture_day and (a.end_date is null or a.end_date>=d.capture_day) and st.start_date<=d.capture_day
 on conflict(school_id,period_id,school_day) do nothing;
$$;
revoke all on function khpos_private.capture_teacher_attendance_day(uuid) from public,anon,authenticated,service_role;
-- Two captures ensure new staff are included, while the day's original cutoff is retained.
select khpos_private.capture_teacher_attendance_day();
select cron.schedule('khpos-teacher-attendance-history','5 5,22 * * *',$job$select khpos_private.capture_teacher_attendance_day();$job$);

create or replace function public.khpos_teacher_attendance_history_server(p_actor uuid,p_school uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Africa/Lagos')::date;
 from_day date:=(p_input->>'from')::date; to_day date:=(p_input->>'to')::date;
 campus uuid:=nullif(p_input->>'campus','')::uuid;
 v_subject uuid:=nullif(p_input->>'staff','')::uuid;
 leader boolean:=coalesce((p_input->>'leadership')::boolean,false);
 page_offset integer:=greatest(0,least(coalesce((p_input->>'offset')::int,0),100000));
 result jsonb;
begin
 if from_day is null or to_day is null or from_day>to_day or to_day-from_day>30 or from_day>today then
   raise exception 'Choose a date range of up to 31 days.' using errcode='22023';
 end if;
 if not exists(select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id where m.organisation_id=p_school and m.user_id=p_actor and m.status='active' and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)) then
   raise exception 'Active school membership is required.' using errcode='42501';
 end if;
 if leader and not exists(select 1 from public.khpos_ops_campuses c where c.organisation_id=p_school and (campus is null or c.id=campus) and (khpos_private.learner_register_role(p_actor,p_school,c.id,array['SCHOOL_GUARDIAN']) or khpos_private.finance_access(p_actor,p_school,c.id,true))) then
   raise exception 'Leadership attendance access is required.' using errcode='42501';
 end if;
 perform khpos_private.capture_teacher_attendance_day(p_school);
 with class_status as (
 select d.staff_id,d.campus_id,d.school_day,d.staff_name,d.period_id,d.subject,d.class_name,d.starts_at,d.ends_at,
 case when exists(select 1 from public.khpos_ops_class_sessions x where x.organisation_id=p_school and x.period_id=d.period_id and x.teacher_user_id=d.teacher_user_id and x.local_day=d.school_day) then 'checked_in'
 when exists(select 1 from public.khpos_school_plan_entries cal where cal.organisation_id=p_school and (cal.campus_id is null or cal.campus_id=d.campus_id) and cal.kind in ('closure','no_lessons') and cal.published and cal.archived_at is null and cal.deleted_at is null and d.school_day between cal.start_day and cal.end_day) then 'excused'
 when exists(select 1 from public.khpos_ops_staff_availability_cases a where a.organisation_id=p_school and a.staff_id=d.staff_id and a.status in ('approved','active','returned','closed') and a.start_at<d.ends_at and coalesce(least(a.end_at,a.actual_return_at),a.end_at)>d.starts_at and (a.case_type='planned_leave' or a.reason_category='official_duty' or a.coverage_confirmed_at is not null)) then 'excused'
 when now()>d.ends_at+interval '30 minutes' then 'missed_checkin'
 else 'scheduled' end status
 from public.khpos_teacher_class_days d join public.khpos_ops_staff s on s.id=d.staff_id and s.organisation_id=p_school
 where d.school_id=p_school and d.school_day between from_day and least(to_day,today)
 and (campus is null or d.campus_id=campus) and (v_subject is null or d.staff_id=v_subject)
 and ((not leader and s.user_id=p_actor) or (leader and (khpos_private.learner_register_role(p_actor,p_school,d.campus_id,array['SCHOOL_GUARDIAN']) or khpos_private.finance_access(p_actor,p_school,d.campus_id,true))))
 ), evidence as (
   select d.staff_id,d.campus_id,d.school_day,d.staff_name,d.expected,d.reporting_at,d.late_after
   from public.khpos_teacher_attendance_days d where d.school_id=p_school and d.school_day between from_day and least(to_day,today)
   union all
   select p.staff_id,p.campus_id,p.local_day,s.display_name,null::boolean,null::timestamptz,null::timestamptz
   from public.khpos_ops_staff_day_presence p join public.khpos_ops_staff s on s.id=p.staff_id and s.organisation_id=p_school
   where p.organisation_id=p_school and p.local_day between from_day and least(to_day,today)
     and not exists(select 1 from public.khpos_teacher_attendance_days d where d.school_id=p_school and d.staff_id=p.staff_id and d.school_day=p.local_day)
   union all
   select r.staff_id,r.campus_id,r.school_day,s.display_name,null::boolean,null::timestamptz,null::timestamptz
   from public.khpos_teacher_attendance_reviews r join public.khpos_ops_staff s on s.id=r.staff_id and s.organisation_id=p_school
   join public.khpos_ops_campuses c on c.id=r.campus_id and c.organisation_id=p_school
   where r.school_day between from_day and least(to_day,today) and r.outcome in ('present','absent')
     and not exists(select 1 from public.khpos_teacher_attendance_days d where d.school_id=p_school and d.staff_id=r.staff_id and d.school_day=r.school_day)
     and not exists(select 1 from public.khpos_ops_staff_day_presence p where p.organisation_id=p_school and p.staff_id=r.staff_id and p.local_day=r.school_day)
   union all
   select distinct on (d.staff_id,d.school_day) d.staff_id,d.campus_id,d.school_day,d.staff_name,null::boolean,null::timestamptz,null::timestamptz
   from class_status d
   where not exists(select 1 from public.khpos_teacher_attendance_days x where x.school_id=p_school and x.staff_id=d.staff_id and x.school_day=d.school_day)
    and not exists(select 1 from public.khpos_ops_staff_day_presence p where p.organisation_id=p_school and p.staff_id=d.staff_id and p.local_day=d.school_day)
    and not exists(select 1 from public.khpos_teacher_attendance_reviews r where r.campus_id=d.campus_id and r.staff_id=d.staff_id and r.school_day=d.school_day and r.outcome in ('present','absent'))
 ), scoped as (
   select e.*,p.checked_in_at as arrival,p.checked_out_at as departure,r.outcome,
   case
    when e.expected is null then null
    when not e.expected then false
    when exists(select 1 from public.khpos_school_plan_entries cal where cal.organisation_id=p_school and (cal.campus_id is null or cal.campus_id=e.campus_id) and cal.kind='closure' and cal.published and cal.archived_at is null and cal.deleted_at is null and e.school_day between cal.start_day and cal.end_day) then false
    when exists(select 1 from public.khpos_ops_staff_availability_cases a where a.organisation_id=p_school and a.staff_id=e.staff_id and a.status in ('approved','active','returned','closed') and (a.case_type='planned_leave' or a.reason_category='official_duty') and a.start_at<=e.reporting_at and coalesce(least(a.end_at,a.actual_return_at),a.end_at)>e.reporting_at) then false
    else true end as due
   from evidence e join public.khpos_ops_staff s on s.id=e.staff_id and s.organisation_id=p_school
   left join public.khpos_ops_staff_day_presence p on p.organisation_id=p_school and p.staff_id=e.staff_id and p.local_day=e.school_day
   left join public.khpos_teacher_attendance_reviews r on r.campus_id=e.campus_id and r.staff_id=e.staff_id and r.school_day=e.school_day
   where (campus is null or e.campus_id=campus) and (v_subject is null or e.staff_id=v_subject)
     and ((not leader and s.user_id=p_actor) or (leader and (khpos_private.learner_register_role(p_actor,p_school,e.campus_id,array['SCHOOL_GUARDIAN']) or khpos_private.finance_access(p_actor,p_school,e.campus_id,true))))
 ), classified as (
   select *,case
    when arrival is not null and due and date_trunc('minute',arrival)>late_after then 'late'
    when arrival is not null and due then 'punctual'
    when arrival is not null or outcome='present' then 'present_unclassified'
    when due=false then 'excused'
    when outcome='absent' then 'absent'
    when due and school_day<today then 'unresolved'
    when due and now()>late_after then 'unresolved'
    when due then 'expected'
    else 'unclassified' end as status
   from scoped
 ), totals as (
  select staff_id, max(staff_name) as name,
    count(*) filter(where status in ('late','punctual','present_unclassified')) as present,
    count(*) filter(where status='punctual') as punctual,
    count(*) filter(where status='late') as late,
    count(*) filter(where status='absent') as absent,
    count(*) filter(where status='excused') as excused,
    count(*) filter(where status='unresolved') as unresolved,
    count(*) filter(where status='present_unclassified') as unclassified,
    jsonb_agg(jsonb_build_object('day',school_day,'status',status,'arrival',arrival,'departure',departure,'reportingAt',reporting_at,'lateAfter',late_after,'scheduleKnown',expected is not null) order by school_day desc) as days
  from classified group by staff_id order by max(staff_name),staff_id offset page_offset limit 51
 )
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object(
 'classesScheduled',(select count(*) from class_status c where c.staff_id=t.staff_id and c.status<>'excused'),
 'classesCheckedIn',(select count(*) from class_status c where c.staff_id=t.staff_id and c.status='checked_in'),
 'classesMissed',(select count(*) from class_status c where c.staff_id=t.staff_id and c.status='missed_checkin'),
 'missedClasses',coalesce((select jsonb_agg(jsonb_build_object('id',c.period_id,'day',c.school_day,'subject',c.subject,'className',c.class_name,'start',c.starts_at,'end',c.ends_at) order by c.school_day desc,c.starts_at) from class_status c where c.staff_id=t.staff_id and c.status='missed_checkin'),'[]')
 ) order by t.name,t.staff_id),'[]') into result from totals t;
 return result;
end $$;
revoke all on function public.khpos_teacher_attendance_history_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_teacher_attendance_history_server(uuid,uuid,jsonb) to service_role;
