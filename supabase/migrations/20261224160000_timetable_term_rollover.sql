-- Weekly slot conflicts are scoped to actual intersecting term dates, not
-- retained historical timetable rows. No old slot is closed or rewritten.
create function khpos_private.weekly_term_dates_overlap(a_start date,a_end date,b_start date,b_end date,weekday integer)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(greatest(a_start,b_start)+(weekday-extract(isodow from greatest(a_start,b_start))::int+7)%7<=least(a_end,b_end),false)
$$;
revoke all on function khpos_private.weekly_term_dates_overlap(date,date,date,date,integer) from public,anon,authenticated,service_role;

do $migration$
declare original text; changed text;
begin
 original:=pg_get_functiondef('public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure);
 changed:=replace(original,$old$      join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id
      where p.organisation_id=p_org and p.is_active
        and p.id is distinct from v_period.id$old$,$new$      join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id
      join public.khpos_ops_academic_terms old_term on old_term.id=s.term_id and old_term.organisation_id=p_org
      join public.khpos_ops_academic_terms new_term on new_term.id=v_stream.term_id and new_term.organisation_id=p_org
      where p.organisation_id=p_org and p.is_active
        and s.status in ('approved','active') and old_term.status in ('draft','active')
        and khpos_private.weekly_term_dates_overlap(old_term.start_date,old_term.end_date,new_term.start_date,new_term.end_date,p.weekday)
        and p.id is distinct from v_period.id$new$);
 if changed=original then raise exception 'Timetable overlap hook missing; stop migration'; end if;
 original:=changed;
 changed:=replace(original,$old$    if v_stream.status not in ('approved','active') then raise exception 'Approve the Academic Delivery stream first.'; end if;$old$,$new$    if v_stream.status not in ('approved','active') then raise exception 'Approve the Academic Delivery stream first.'; end if;
    if not exists(select 1 from public.khpos_ops_academic_terms t where t.id=v_stream.term_id and t.organisation_id=p_org
      and t.status in ('draft','active') and (t.campus_id is null or t.campus_id=v_stream.campus_id)) then
      raise exception 'Choose a draft or active academic term for this campus.';
    end if;$new$);
 if changed=original then raise exception 'Timetable term validation hook missing; stop migration'; end if;
 original:=changed;
 changed:=replace(original,$old$  elsif p_mode='period_disable' then$old$,$new$  elsif p_mode='period_disable' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('khpos-weekly-timetable:' || p_org::text, 0));$new$);
 if changed=original then raise exception 'Timetable disable lock hook missing; stop migration'; end if;
 execute changed;
 original:=pg_get_functiondef('public.khpos_ops_presence_workspace_server(uuid,uuid)'::regprocedure);
 changed:=replace(original,$old$'termActive',t.status='active' and s.status='active',$old$,$new$'termActive',t.status='active' and s.status='active','termStartDate',t.start_date,'termEndDate',t.end_date,$new$);
 if changed=original then raise exception 'Timetable date metadata hook missing; stop migration'; end if;
 execute changed;
end $migration$;

-- Explicit campus + two term identifiers. This does not approve streams or
-- create any curriculum, exam, attendance or learner records.
create function khpos_private.timetable_rollover_scope(actor uuid,school uuid,campus uuid,source_term uuid,target_term uuid)
returns void language plpgsql stable set search_path='' as $$
begin
 if campus is null then raise exception 'Choose one campus.' using errcode='22023'; end if;
 perform khpos_private.term_require_scope(actor,school,campus,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false,false);
 if not coalesce((select enabled from public.khpos_ops_teaching_pilot_settings where organisation_id=school),false) then
  raise exception 'School Attendance pilot is disabled.' using errcode='42501'; end if;
 if not exists(
  select 1 from public.khpos_ops_academic_terms s join public.khpos_ops_academic_terms t on t.id=target_term
  where s.id=source_term and s.organisation_id=school and t.organisation_id=school and s.id<>t.id
   and (s.campus_id is null or s.campus_id=campus) and (t.campus_id is null or t.campus_id=campus)
   and s.status in ('active','closed') and t.status in ('draft','active')
   and s.session_label=t.session_label and s.end_date<t.start_date
 ) then raise exception 'Choose two successive, non-overlapping terms in the same session and campus.' using errcode='22023'; end if;
end $$;

create function public.khpos_timetable_rollover_options(p_actor uuid,p_school uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'terms',(
   select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.term_name,'session',t.session_label,'status',t.status,
     'start',t.start_date,'end',t.end_date,'organisationWide',t.campus_id is null) order by t.start_date desc,t.id),'[]')
   from public.khpos_ops_academic_terms t where t.organisation_id=p_school
     and (t.campus_id is null or t.campus_id=c.id) and t.status in ('draft','active','closed')
 )) order by c.name),'[]')
 from public.khpos_ops_campuses c where c.organisation_id=p_school and c.status='active'
  and coalesce((select enabled from public.khpos_ops_teaching_pilot_settings where organisation_id=p_school),false)
  and khpos_private.term_scope_allowed(p_actor,p_school,c.id,array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],false,false)
$$;

create function public.khpos_timetable_rollover_preview(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb; source_info jsonb; target_info jsonb; d_start date; d_end date;
begin
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 select jsonb_build_object('id',id,'name',term_name,'session',session_label,'start',start_date,'end',end_date,'status',status)
 into source_info from public.khpos_ops_academic_terms where id=p_source;
 select jsonb_build_object('id',id,'name',term_name,'session',session_label,'start',start_date,'end',end_date,'status',status),start_date,end_date
 into target_info,d_start,d_end from public.khpos_ops_academic_terms where id=p_target;
 if (select count(*) from public.khpos_ops_class_periods p join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id
  where p.organisation_id=p_school and s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source and p.is_active and s.status in ('active','approved','closed'))>500 then
  raise exception 'This campus has over 500 source slots; use smaller controlled schedule planning.' using errcode='22023';
 end if;
 with candidates as (
  select p.id,p.weekday,p.starts_at,p.ends_at,p.room_label,p.teaching_group_kind,p.teaching_group_label,p.parallel_block_label,p.parallel_verified,
   old.class_label,old.section_label,old.subject_label,old.subject_code,old.unit_id,sa.user_id teacher_user,
   coalesce((select st.display_name from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=sa.user_id and st.status='active' limit 1),'Assigned teacher') teacher,
   mapping.n,mapping.target_id,ds.status target_status,ds.unit_id target_unit,ds.subject_code target_code,da.user_id target_teacher,
   da.status assignment_status,da.start_date,da.end_date,da.campus_id assignment_campus,dr.status role_status,dr.organisation_id role_school
  from public.khpos_ops_class_periods p
  join public.khpos_ops_academic_delivery_streams old on old.id=p.stream_id and old.organisation_id=p_school and old.campus_id=p_campus and old.term_id=p_source
  join public.khpos_ops_role_assignments sa on sa.id=old.teacher_assignment_id
  cross join lateral (
    select count(*) n,(array_agg(s.id order by s.id))[1] target_id
    from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_target
     and lower(s.class_label)=lower(old.class_label) and lower(coalesce(s.section_label,''))=lower(coalesce(old.section_label,''))
     and lower(s.subject_label)=lower(old.subject_label)
  ) mapping
  left join public.khpos_ops_academic_delivery_streams ds on ds.id=mapping.target_id
  left join public.khpos_ops_role_assignments da on da.id=ds.teacher_assignment_id
  left join public.khpos_ops_roles dr on dr.id=da.role_id
  where p.organisation_id=p_school and p.is_active and old.status in ('active','approved','closed')
 ), reviewed as (
  select x.*,
   case
    when n<>1 then 'Missing or ambiguous destination stream'
    when target_status not in ('approved','active') then 'Approve destination teaching stream first'
    when target_teacher is distinct from teacher_user or target_unit is distinct from unit_id or target_code is distinct from subject_code then 'Teacher, section or subject mapping changed'
    when assignment_status is distinct from 'active' or role_status is distinct from 'active' or role_school is distinct from p_school
     or (assignment_campus is not null and assignment_campus<>p_campus)
     or start_date is null or start_date>d_start or start_date>(now() at time zone 'Africa/Lagos')::date
     or (end_date is not null and (end_date<d_end or end_date<(now() at time zone 'Africa/Lagos')::date))
     or not khpos_private.ops_academic_has_membership(target_teacher,p_school)
     or not exists(select 1 from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=target_teacher and st.status='active')
      then 'Teacher appointment or staff access needs checking'
    when not exists(select 1 from public.khpos_class_subject_catalog cl where cl.organisation_id=p_school and cl.campus_id=p_campus and cl.available
      and lower(cl.label)=lower(x.class_label) and lower(cl.section)=lower(coalesce(x.section_label,'')))
     or not exists(select 1 from public.khpos_class_subject_catalog su where su.organisation_id=p_school and su.campus_id is null and su.available and lower(su.label)=lower(x.subject_label))
      then 'Class or subject catalogue mapping needs checking'
    when exists(select 1 from public.khpos_ops_class_periods e where e.organisation_id=p_school and e.stream_id=x.target_id and e.is_active and e.weekday=x.weekday and e.starts_at=x.starts_at
      and (e.ends_at,e.room_label,e.teaching_group_kind,e.teaching_group_label,e.parallel_block_label) is not distinct from
          (x.ends_at,x.room_label,x.teaching_group_kind,x.teaching_group_label,x.parallel_block_label)) then 'Already scheduled'
    when parallel_verified or parallel_block_label is not null then 'Reconfirm parallel learner groups for the new term'
    when exists(select 1 from candidates y where y.id<>x.id and y.weekday=x.weekday and y.starts_at<x.ends_at and y.ends_at>x.starts_at
     and (y.teacher_user=x.teacher_user or (nullif(lower(btrim(y.room_label)),'')=nullif(lower(btrim(x.room_label)),'')) or
     (lower(y.class_label)=lower(x.class_label) and lower(coalesce(y.section_label,''))=lower(coalesce(x.section_label,'')))))
      then 'Review overlapping source slots, rooms or learner groups'
    when exists(select 1 from public.khpos_ops_class_periods e
     join public.khpos_ops_academic_delivery_streams s on s.id=e.stream_id and s.organisation_id=p_school
     join public.khpos_ops_academic_terms t on t.id=s.term_id and t.organisation_id=p_school
     join public.khpos_ops_role_assignments a on a.id=s.teacher_assignment_id
     where e.organisation_id=p_school and e.is_active and s.status in ('approved','active') and t.status in ('draft','active')
      and e.weekday=x.weekday and e.starts_at<x.ends_at and e.ends_at>x.starts_at
      and khpos_private.weekly_term_dates_overlap(t.start_date,t.end_date,d_start,d_end,e.weekday)
      and (a.user_id=x.target_teacher or (s.campus_id=p_campus and
        (nullif(lower(btrim(e.room_label)),'')=nullif(lower(btrim(x.room_label)), '') or
        (lower(s.class_label)=lower(x.class_label) and lower(coalesce(s.section_label,''))=lower(coalesce(x.section_label,'')))))))
      then 'Destination teacher, room or class conflict'
    else 'Ready to copy' end reason
  from candidates x
 )
 select coalesce(jsonb_agg(jsonb_build_object('sourceId',id,'targetStream',target_id,'weekday',weekday,'start',starts_at,'end',ends_at,
  'room',room_label,'class',class_label,'section',section_label,'subject',subject_label,'teacher',teacher,'teacherUserId',teacher_user,
  'groupKind',teaching_group_kind,'groupLabel',teaching_group_label,'parallelBlock',parallel_block_label,
  'status',case reason when 'Ready to copy' then 'ready' when 'Already scheduled' then 'already' else 'review' end,'reason',reason)
  order by weekday,starts_at,class_label,subject_label,id),'[]') into rows from reviewed;
 return jsonb_build_object('source',source_info,'target',target_info,'rows',rows,
  'token',md5(jsonb_build_object('campus',p_campus,'source',source_info,'target',target_info,'rows',rows)::text));
end $$;

create table khpos_private.timetable_rollover_receipts(
 school_id uuid not null,campus_id uuid not null,source_term uuid not null,target_term uuid not null,request_id uuid not null,actor_id uuid not null,
 preview_token text not null,source_ids uuid[] not null,result jsonb not null,created_at timestamptz not null default clock_timestamp(),
 primary key(school_id,request_id)
);
alter table khpos_private.timetable_rollover_receipts enable row level security;
revoke all on khpos_private.timetable_rollover_receipts from public,anon,authenticated,service_role;

create function public.khpos_timetable_rollover_apply(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid,p_request uuid,p_token text,p_ids uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior khpos_private.timetable_rollover_receipts; selection uuid[]; preview jsonb; copied integer; copied_ids uuid[]; result jsonb;
begin
 if p_request is null or p_token is null or p_token !~ '^[0-9a-f]{32}$' or p_ids is null or cardinality(p_ids) not between 1 and 25 or array_position(p_ids,null::uuid) is not null
  then raise exception 'Choose a valid reviewed batch of up to 25 slots.' using errcode='22023'; end if;
 select array_agg(distinct id order by id) into selection from unnest(p_ids) id;
 if cardinality(selection)<>cardinality(p_ids) then raise exception 'Duplicate selected slot.' using errcode='22023'; end if;
 -- Same lock as manual timetable add/edit/disable; term governance locks
 -- are taken first to keep dates/status and selected destination consistent.
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_school::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-weekly-timetable:'||p_school::text,0));
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 select * into prior from khpos_private.timetable_rollover_receipts r where school_id=p_school and request_id=p_request;
 if found then
  if (prior.actor_id,prior.campus_id,prior.source_term,prior.target_term,prior.preview_token,prior.source_ids) is distinct from
    (p_actor,p_campus,p_source,p_target,p_token,selection) then raise exception 'Copy request already used for another selection.' using errcode='22023'; end if;
  return prior.result;
 end if;
 -- Lock source/target teaching assignments against concurrent reassignment,
 -- then recompute the complete preview and verify the exact selected rows.
 perform 1 from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target) for share;
 perform 1 from public.khpos_ops_role_assignments a where (a.user_id=p_actor and exists(select 1 from public.khpos_ops_roles r where r.id=a.role_id and r.organisation_id=p_school)) or a.id in (
  select s.teacher_assignment_id from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target)) for share;
 perform 1 from public.organisation_memberships m where m.organisation_id=p_school and (m.user_id=p_actor or m.user_id in (
  select a.user_id from public.khpos_ops_role_assignments a join public.khpos_ops_academic_delivery_streams s on s.teacher_assignment_id=a.id
  where s.organisation_id=p_school and s.campus_id=p_campus and s.term_id in (p_source,p_target))) for share;
 preview:=public.khpos_timetable_rollover_preview(p_actor,p_school,p_campus,p_source,p_target);
 if preview->>'token' is distinct from p_token then raise exception 'Timetable changed. Refresh the preview before copying.' using errcode='22023'; end if;
 if (select count(*) from jsonb_to_recordset(preview->'rows') as r("sourceId" uuid,status text) where r."sourceId"=any(selection) and r.status='ready')<>cardinality(selection)
  then raise exception 'Only ready slots from this exact preview can be copied.' using errcode='22023'; end if;
 with inserted as (insert into public.khpos_ops_class_periods(organisation_id,stream_id,weekday,starts_at,ends_at,room_label,created_by,teaching_group_kind,teaching_group_label,parallel_block_label)
 select p_school,r."targetStream",p.weekday,p.starts_at,p.ends_at,p.room_label,p_actor,p.teaching_group_kind,p.teaching_group_label,p.parallel_block_label
 from jsonb_to_recordset(preview->'rows') as r("sourceId" uuid,"targetStream" uuid,status text)
 join public.khpos_ops_class_periods p on p.id=r."sourceId" and p.organisation_id=p_school and p.is_active
 where r."sourceId"=any(selection) and r.status='ready' returning id)
 select count(*)::integer,array_agg(id order by id) into copied,copied_ids from inserted;
 if copied<>cardinality(selection) then raise exception 'Copy did not match the reviewed selection.' using errcode='22023'; end if;
 result:=jsonb_build_object('copied',copied,'copiedIds',copied_ids,'requestId',p_request);
 insert into khpos_private.timetable_rollover_receipts(school_id,campus_id,source_term,target_term,request_id,actor_id,preview_token,source_ids,result)
 values(p_school,p_campus,p_source,p_target,p_request,p_actor,p_token,selection,result);
 return result;
end $$;

revoke all on function khpos_private.timetable_rollover_scope(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.khpos_timetable_rollover_options(uuid,uuid),public.khpos_timetable_rollover_preview(uuid,uuid,uuid,uuid,uuid),
 public.khpos_timetable_rollover_apply(uuid,uuid,uuid,uuid,uuid,uuid,text,uuid[]) from public,anon,authenticated;
grant execute on function public.khpos_timetable_rollover_options(uuid,uuid),public.khpos_timetable_rollover_preview(uuid,uuid,uuid,uuid,uuid),
 public.khpos_timetable_rollover_apply(uuid,uuid,uuid,uuid,uuid,uuid,text,uuid[]) to service_role;
