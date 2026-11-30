-- Distinguish academic sections from general departments. No staff member is
-- automatically assigned to a section, and no historical report is rewritten.
alter table public.khpos_ops_units drop constraint if exists khpos_ops_units_learning_stage_check;
alter table public.khpos_ops_units add constraint khpos_ops_units_learning_stage_check check(learning_stage in ('preschool','primary','lower_primary','upper_primary','junior_secondary','senior_secondary','other'));
update public.khpos_ops_units set learning_stage=case upper(code) when 'JSS' then 'junior_secondary' when 'SSS' then 'senior_secondary' when 'SS' then 'senior_secondary' when 'PRIMARY' then 'primary' end
where unit_type='academic_section' and learning_stage is null and upper(code) in ('JSS','SSS','SS','PRIMARY');
alter table public.khpos_reports add column if not exists section_routed boolean not null default false;

-- Resolve a stream only when it already identifies a section or its standard
-- class label identifies exactly one configured stage in the campus.
create or replace function khpos_private.academic_stream_section(p_school uuid,p_campus uuid,p_unit uuid,p_class text)
returns uuid language sql stable security definer set search_path='' as $$
 with stage as (select case
   when btrim(upper(p_class)) ~ '^(JSS|JS)[[:space:]]*[1-3]([^0-9]|$)' then 'junior_secondary'
   when btrim(upper(p_class)) ~ '^(SSS|SS)[[:space:]]*[1-3]([^0-9]|$)' then 'senior_secondary'
   when btrim(upper(p_class)) ~ '^PRIMARY[[:space:]]*[1-6]([^0-9]|$)' then 'primary'
   else null end code),
 eligible as (select u.id from public.khpos_ops_units u,stage where u.organisation_id=p_school and u.campus_id=p_campus and u.unit_type='academic_section' and u.status='active'
 and (u.learning_stage=stage.code or (stage.code='primary' and ((u.learning_stage='lower_primary' and btrim(upper(p_class)) ~ '^PRIMARY[[:space:]]*[1-3]([^0-9]|$)') or (u.learning_stage='upper_primary' and btrim(upper(p_class)) ~ '^PRIMARY[[:space:]]*[4-6]([^0-9]|$)')))))
 select coalesce((select u.id from public.khpos_ops_units u where u.id=p_unit and u.organisation_id=p_school and u.campus_id=p_campus and u.unit_type='academic_section' and u.status='active'),(select (array_agg(id))[1] from eligible having count(*)=1));
$$;
revoke all on function khpos_private.academic_stream_section(uuid,uuid,uuid,text) from public,anon,authenticated;

create or replace function khpos_private.teacher_section_units(p_school uuid,p_assignment uuid,p_start date default null,p_end date default null)
returns table(campus_id uuid,unit_id uuid) language sql stable security definer set search_path='' as $$
 with teacher as (select a.*,r.code from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where a.id=p_assignment and r.organisation_id=p_school and r.code='TEACHER' and khpos_private.report_assignment_active(a.id,p_school)),
 explicit_unit as (select u.campus_id,u.id from teacher a join public.khpos_ops_units u on u.id=a.unit_id where u.organisation_id=p_school and u.campus_id=a.campus_id and u.unit_type='academic_section' and u.status='active'),
 stream_units as (
  select s.campus_id,khpos_private.academic_stream_section(p_school,s.campus_id,s.unit_id,s.class_label) id
  from teacher a join public.khpos_ops_academic_delivery_streams s on s.teacher_assignment_id=a.id and s.organisation_id=p_school
  join public.khpos_ops_academic_terms t on t.id=s.term_id and t.organisation_id=p_school
  where s.status in ('approved','active') and (a.campus_id is null or a.campus_id=s.campus_id)
  and (p_start is null or t.end_date>=p_start) and (p_end is null or t.start_date<=p_end)
  and not exists(select 1 from explicit_unit)
 )
 select e.campus_id,e.id from explicit_unit e
 union select s.campus_id,s.id from stream_units s where s.id is not null;
$$;
revoke all on function khpos_private.teacher_section_units(uuid,uuid,date,date) from public,anon,authenticated;


-- Use current teaching responsibilities as section coverage without forcing
-- a teacher who teaches several sections to hold several duplicate accounts.
create or replace function khpos_private.report_assignment_in_scope(p_school uuid,p_assignment uuid,p_campus uuid,p_unit uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
 where a.id=p_assignment and r.organisation_id=p_school and khpos_private.report_assignment_active(a.id,p_school)
 and (((p_campus is null or a.campus_id=p_campus) and (p_unit is null or a.unit_id=p_unit))
  or (r.code='TEACHER' and exists(select 1 from khpos_private.teacher_section_units(p_school,a.id,null,null) s
    where (p_campus is null or s.campus_id=p_campus) and (p_unit is null or s.unit_id=p_unit or exists(select 1 from public.khpos_ops_units u where u.id=p_unit and u.organisation_id=p_school and u.campus_id=s.campus_id and u.unit_type='academic_function' and u.status='active'))))));
$$;
revoke all on function khpos_private.report_assignment_in_scope(uuid,uuid,uuid,uuid) from public,anon,authenticated;
create or replace function khpos_private.report_audience(p_type uuid,p_assignment uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_report_types t join public.khpos_ops_role_assignments a on a.id=p_assignment
 where t.id=p_type and a.role_id=t.owner_role_id and khpos_private.report_assignment_active(a.id,t.school_id) and ((exists(select 1 from public.khpos_ops_roles r where r.id=t.reviewer_role_id and r.code='SECTIONAL_PROMOTER') and khpos_private.report_assignment_in_scope(t.school_id,a.id,t.campus_id,t.unit_id)) or ((t.campus_id is null or a.campus_id=t.campus_id) and (t.unit_id is null or a.unit_id=t.unit_id)))
 and (t.audience_mode='all_role' or a.id=any(t.audience_assignment_ids)));
$$;
revoke all on function khpos_private.report_audience(uuid,uuid) from public,anon,authenticated;

-- Scope check shared by approvals and reports. Sectional Promoters never get
-- wildcard scope, even when an old appointment has a missing section.
create or replace function khpos_private.sectional_authority_covers(p_school uuid,p_assignment uuid,p_campus uuid,p_unit uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
 where a.id=p_assignment and r.organisation_id=p_school and khpos_private.report_assignment_active(a.id,p_school)
 and case when r.code='SECTIONAL_PROMOTER' then
   a.campus_id=p_campus and a.unit_id=p_unit and exists(select 1 from public.khpos_ops_units u where u.id=p_unit and u.organisation_id=p_school and u.campus_id=p_campus and u.unit_type='academic_section' and u.status='active')
 else (a.campus_id is null or a.campus_id=p_campus) and (a.unit_id is null or a.unit_id=p_unit or
   (r.code='ACADEMIC_INSPECTOR' and exists(select 1 from public.khpos_ops_units au where au.id=a.unit_id and au.organisation_id=p_school and au.campus_id=p_campus and au.unit_type='academic_function' and au.status='active') and
    (p_unit is null or exists(select 1 from public.khpos_ops_units su where su.id=p_unit and su.organisation_id=p_school and su.campus_id=p_campus and su.unit_type='academic_section' and su.status='active'))))
 end);
$$;
revoke all on function khpos_private.sectional_authority_covers(uuid,uuid,uuid,uuid) from public,anon,authenticated;

create or replace function khpos_private.report_effective_section(p_report uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select coalesce((select u.id from public.khpos_ops_units u where u.id=n.unit_id and u.organisation_id=n.school_id and u.campus_id=n.campus_id and u.unit_type='academic_section' and u.status='active'),
  case when not n.section_routed then (select (array_agg(s.unit_id))[1] from khpos_private.teacher_section_units(n.school_id,n.owner_assignment_id,n.period_start,n.period_end) s where s.campus_id=n.campus_id having count(*)=1) end)
 from public.khpos_reports n where n.id=p_report;
$$;
revoke all on function khpos_private.report_effective_section(uuid) from public,anon,authenticated;

-- A legacy combined/unclassified academic report must not be sent to an
-- arbitrary promoter. The Academic Inspector is the explicit exception route.
create or replace function khpos_private.report_reviewer_assignment(p_report uuid,p_assignment uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_reports n
 join public.khpos_ops_role_assignments a on a.id=p_assignment
 join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=n.school_id
 join public.khpos_ops_roles expected on expected.id=n.reviewer_role_id and expected.organisation_id=n.school_id
 cross join lateral (select khpos_private.report_effective_section(n.id) section_id) effective
 where n.id=p_report and a.user_id<>n.owner_user_id and khpos_private.report_assignment_active(a.id,n.school_id)
 and case when expected.code='SECTIONAL_PROMOTER' then
   case when effective.section_id is not null then a.role_id=n.reviewer_role_id and khpos_private.sectional_authority_covers(n.school_id,a.id,n.campus_id,effective.section_id)
   else r.code='ACADEMIC_INSPECTOR' and khpos_private.sectional_authority_covers(n.school_id,a.id,n.campus_id,n.unit_id) end
 else a.role_id=n.reviewer_role_id and khpos_private.sectional_authority_covers(n.school_id,a.id,n.campus_id,n.unit_id) end);
$$;
revoke all on function khpos_private.report_reviewer_assignment(uuid,uuid) from public,anon,authenticated;

create or replace function khpos_private.report_review_route(p_actor uuid,p_report uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_ops_role_assignments a where a.user_id=p_actor and khpos_private.report_reviewer_assignment(p_report,a.id));
$$;
create or replace function khpos_private.report_reviewer(p_actor uuid,p_report uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_reports n where n.id=p_report and n.submitted_at is not null and n.status in ('submitted','accepted','withdrawn') and khpos_private.report_review_route(p_actor,n.id));
$$;

-- Existing reports keep their owner, payload, dates and history. Section
-- snapshots generated for a cross-section teacher use their existing assignment.
create or replace function khpos_private.report_owner(p_actor uuid,p_report uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_reports n join public.khpos_ops_role_assignments a on a.id=n.owner_assignment_id join public.khpos_ops_roles r on r.id=a.role_id
 where n.id=p_report and a.user_id=p_actor and n.owner_user_id=p_actor and khpos_private.report_assignment_active(a.id,n.school_id) and khpos_private.report_audience(n.type_id,a.id)
 and ((a.campus_id is not distinct from n.campus_id and a.unit_id is not distinct from n.unit_id)
 or (n.section_routed and r.code='TEACHER' and (a.campus_id is null or a.campus_id=n.campus_id) and (a.unit_id is null or a.unit_id=n.unit_id or exists(select 1 from public.khpos_ops_units u where u.id=a.unit_id and u.organisation_id=n.school_id and u.unit_type='academic_function')))
 or (r.code='SECTIONAL_PROMOTER' and n.unit_id is null and a.campus_id is not distinct from n.campus_id)));
$$;
create or replace function khpos_private.report_read_owner(p_actor uuid,p_report uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_reports n join public.khpos_ops_role_assignments a on a.id=n.owner_assignment_id join public.khpos_ops_roles r on r.id=a.role_id
 where n.id=p_report and a.user_id=p_actor and n.owner_user_id=p_actor and khpos_private.report_assignment_active(a.id,n.school_id)
 and (n.submitted_at is not null or khpos_private.report_audience(n.type_id,a.id))
 and ((a.campus_id is not distinct from n.campus_id and a.unit_id is not distinct from n.unit_id)
 or (n.section_routed and r.code='TEACHER' and (a.campus_id is null or a.campus_id=n.campus_id) and (a.unit_id is null or a.unit_id=n.unit_id or exists(select 1 from public.khpos_ops_units u where u.id=a.unit_id and u.organisation_id=n.school_id and u.unit_type='academic_function')))
 or (r.code='SECTIONAL_PROMOTER' and n.unit_id is null and a.campus_id is not distinct from n.campus_id)));
$$;

-- Return distinct actual teaching sections for a teacher report. With no
-- trustworthy section mapping, keep a single combined report for Inspector.
create or replace function khpos_private.report_delivery_scopes(p_type uuid,p_assignment uuid,p_start date,p_end date)
returns table(campus_id uuid,unit_id uuid,section_routed boolean,section_name text) language sql stable security definer set search_path='' as $$
 with base as (select t.*,a.campus_id as ac,a.unit_id as au,owner_role.code owner_code,review_role.code review_code
 from public.khpos_report_types t join public.khpos_ops_role_assignments a on a.id=p_assignment
 join public.khpos_ops_roles owner_role on owner_role.id=a.role_id join public.khpos_ops_roles review_role on review_role.id=t.reviewer_role_id where t.id=p_type),
 sections as (select s.campus_id,s.unit_id,true routed,u.name from base b cross join lateral khpos_private.teacher_section_units(b.school_id,p_assignment,p_start,p_end) s join public.khpos_ops_units u on u.id=s.unit_id
 where b.owner_code='TEACHER' and b.review_code='SECTIONAL_PROMOTER' and (b.campus_id is null or b.campus_id=s.campus_id) and (b.unit_id is null or b.unit_id=s.unit_id or exists(select 1 from public.khpos_ops_units au where au.id=b.unit_id and au.organisation_id=b.school_id and au.campus_id=s.campus_id and au.unit_type='academic_function' and au.status='active')))
 select * from sections
 union all
 select b.ac,b.au,false,null::text from base b where (b.campus_id is null or b.ac=b.campus_id) and (b.unit_id is null or b.au=b.unit_id) and not exists(select 1 from sections) and not (b.owner_code='TEACHER' and b.review_code='SECTIONAL_PROMOTER' and exists(select 1 from public.khpos_ops_units selected where selected.id=b.unit_id and selected.unit_type='academic_section')) and (b.owner_code<>'SECTIONAL_PROMOTER' or exists(select 1 from public.khpos_ops_units u where u.id=b.au and u.campus_id=b.ac and u.organisation_id=b.school_id and u.unit_type='academic_section' and u.status='active'));
$$;
revoke all on function khpos_private.report_delivery_scopes(uuid,uuid,date,date) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.khpos_reports_sync_server(p_school uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.khpos_report_types%rowtype; d date; e date; last_start date; term_row record; steps integer; today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 for t in select * from public.khpos_report_types where school_id=p_school and status='active' and cadence<>'one_off' and next_date<=today for update loop
  d:=t.next_date; last_start:=d; steps:=0;
  if t.cadence='termly' then
   for term_row in select * from public.khpos_ops_academic_terms at where at.organisation_id=p_school and at.status in ('active','closed') and at.start_date<=today and at.end_date>=t.next_date and (t.end_date is null or at.start_date<=t.end_date) and (at.campus_id is null or at.campus_id=t.campus_id) loop
    insert into public.khpos_reports(school_id,type_id,owner_assignment_id,owner_user_id,campus_id,unit_id,reviewer_role_id,title,instructions,fields,type_version,occurrence_key,period_start,period_end,due_at,section_routed)
    select t.school_id,t.id,a.id,a.user_id,scope.campus_id,scope.unit_id,t.reviewer_role_id,t.title||coalesce(' · '||scope.section_name,''),t.instructions,t.fields,t.version,'term:'||term_row.id||case when scope.section_routed then ':section:'||scope.unit_id else '' end,term_row.start_date,term_row.end_date,((term_row.end_date+t.due_days)+t.due_time) at time zone 'Africa/Lagos',scope.section_routed
    from public.khpos_ops_role_assignments a cross join lateral khpos_private.report_delivery_scopes(t.id,a.id,term_row.start_date,term_row.end_date) scope where a.role_id=t.owner_role_id and khpos_private.report_assignment_active(a.id,p_school) and khpos_private.report_audience(t.id,a.id)
   
    and (a.start_date is null or a.start_date<=term_row.end_date)
    and not exists(select 1 from public.khpos_reports old where old.type_id=t.id and old.owner_assignment_id=a.id and old.occurrence_key='term:'||term_row.id)
    and (scope.section_routed or not exists(select 1 from public.khpos_reports old where old.type_id=t.id and old.owner_assignment_id=a.id and old.period_start=term_row.start_date and old.section_routed))
    on conflict(type_id,owner_assignment_id,occurrence_key) do nothing;
   end loop;
   continue;
  end if;
  while d<=today and (t.end_date is null or d<=t.end_date) and steps<400 loop
   e:=case t.cadence when 'daily' then d when 'weekly' then d+6 when 'monthly' then (date_trunc('month',d)+interval '1 month - 1 day')::date when 'quarterly' then (date_trunc('quarter',d)+interval '3 months - 1 day')::date when 'yearly' then (date_trunc('year',d)+interval '1 year - 1 day')::date else d+t.interval_days-1 end;
   e:=least(e,coalesce(t.end_date,e));
   insert into public.khpos_reports(school_id,type_id,owner_assignment_id,owner_user_id,campus_id,unit_id,reviewer_role_id,title,instructions,fields,type_version,occurrence_key,period_start,period_end,due_at,section_routed)
   select t.school_id,t.id,a.id,a.user_id,scope.campus_id,scope.unit_id,t.reviewer_role_id,t.title||coalesce(' · '||scope.section_name,''),t.instructions,t.fields,t.version,d::text||case when scope.section_routed then ':section:'||scope.unit_id else '' end,d,e,((e+t.due_days)+t.due_time) at time zone 'Africa/Lagos',scope.section_routed
   from public.khpos_ops_role_assignments a cross join lateral khpos_private.report_delivery_scopes(t.id,a.id,d,e) scope where a.role_id=t.owner_role_id and khpos_private.report_assignment_active(a.id,p_school) and khpos_private.report_audience(t.id,a.id)
   and (a.start_date is null or a.start_date<=e)
   and not exists(select 1 from public.khpos_reports old where old.type_id=t.id and old.owner_assignment_id=a.id and old.occurrence_key=d::text)
   and (scope.section_routed or not exists(select 1 from public.khpos_reports old where old.type_id=t.id and old.owner_assignment_id=a.id and old.period_start=d and old.section_routed))
   on conflict(type_id,owner_assignment_id,occurrence_key) do nothing;
   last_start:=d; d:=e+1; steps:=steps+1;
  end loop;
  update public.khpos_report_types set next_date=case when d>today then last_start else d end where id=t.id;
 end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.khpos_reports_workspace_server(p_actor uuid, p_school uuid, p_query text DEFAULT ''::text, p_status text DEFAULT ''::text, p_offset integer DEFAULT 0, p_report uuid DEFAULT NULL::uuid, p_type uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; v_view text:='mine'; v_status text:=coalesce(p_status,'');
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 if v_status like 'mine:%' then v_status:=substr(v_status,6); elsif v_status like 'reviewer:%' then v_view:='reviewer'; v_status:=substr(v_status,10); elsif v_status='review' then v_view:='reviewer'; end if;
 perform public.khpos_reports_sync_server(p_school);
 with visible as (
  select n.*,khpos_private.report_read_owner(p_actor,n.id) as "isMine",khpos_private.report_owner(p_actor,n.id) as "canEdit",khpos_private.report_reviewer(p_actor,n.id) as "canReview",
   (n.status in ('draft','returned') and n.due_at<now()) as overdue,
   coalesce((select min(st.display_name) from public.khpos_ops_staff st where st.user_id=n.owner_user_id and st.organisation_id=p_school),'School leader') as "ownerName",
   (select case when r.code='SECTIONAL_PROMOTER' then case when khpos_private.report_effective_section(n.id) is null then 'Academic Inspector · combined or unclassified report' else r.title||' · '||(select u.name from public.khpos_ops_units u where u.id=khpos_private.report_effective_section(n.id)) end else r.title end from public.khpos_ops_roles r where r.id=n.reviewer_role_id) as "reviewerTitle",
   (select c.name from public.khpos_ops_campuses c where c.id=n.campus_id) as "campusName",
   exists(select 1 from public.khpos_ops_role_assignments ra join public.khpos_ops_roles rr on rr.id=ra.role_id and rr.organisation_id=p_school where khpos_private.report_reviewer_assignment(n.id,ra.id)) as "reviewerAvailable"
  from public.khpos_reports n where n.school_id=p_school and (khpos_private.report_read_owner(p_actor,n.id) or khpos_private.report_reviewer(p_actor,n.id))
 ), filtered as (
  select * from visible n where (p_report is not null or (v_view='mine' and n."isMine") or (v_view='reviewer' and n."canReview")) and (v_status='' or (v_status='reminder' and n.status in ('draft','returned') and (n.status='returned' or n.due_at<=now()+interval '1 day')) or (v_status='overdue' and n.overdue) or (v_status='review' and n."canReview" and n.status='submitted') or n.status=v_status)
  and (p_report is null or n.id=p_report) and (p_type is null or n.type_id=p_type) and (p_from is null or n.period_end>=p_from) and (p_to is null or n.period_start<=p_to) and (coalesce(p_query,'')='' or n.title ilike '%'||left(p_query,160)||'%' or n."ownerName" ilike '%'||left(p_query,160)||'%')
 ), page as (select * from filtered order by case when status='returned' then 0 when status='submitted' and "canReview" then 1 when overdue then 2 when status='draft' then 3 else 4 end,case when status in ('draft','returned','submitted') then due_at end asc,due_at desc,id limit 50 offset greatest(0,least(coalesce(p_offset,0),100000)))
 select jsonb_build_object(
 'items',coalesce((select jsonb_agg(to_jsonb(page)-'reviewed_by') from page),'[]'::jsonb),
 'total',(select count(*) from filtered),
 'summary',jsonb_build_object('open',(select count(*) from visible where "canEdit" and status in ('draft','returned')),'overdue',(select count(*) from visible where "canEdit" and overdue),'review',(select count(*) from visible where "canReview" and status='submitted')),
 'types',coalesce((select jsonb_agg((case when khpos_private.announcements_publish_scope(p_actor,p_school,t.campus_id,t.unit_id) then to_jsonb(t) else to_jsonb(t)-'audience_assignment_ids' end)||jsonb_build_object('scopeLabel',coalesce((select c.name from public.khpos_ops_campuses c where c.id=t.campus_id),'Whole school')||coalesce(' · '||(select u.name from public.khpos_ops_units u where u.id=t.unit_id),''),'canManage',khpos_private.announcements_publish_scope(p_actor,p_school,t.campus_id,t.unit_id),'stats',case when khpos_private.announcements_publish_scope(p_actor,p_school,t.campus_id,t.unit_id) then (select jsonb_build_object('open',count(*) filter(where status in ('draft','returned')),'overdue',count(*) filter(where status in ('draft','returned') and due_at<now()),'submitted',count(*) filter(where status='submitted'),'accepted',count(*) filter(where status='accepted'),'withdrawn',count(*) filter(where status='withdrawn')) from public.khpos_reports where type_id=t.id and (submitted_at is not null or khpos_private.report_audience(t.id,owner_assignment_id))) else null end,'assignments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',r.title||coalesce(' · '||c.name,''),'deliveryScopes',coalesce((select jsonb_agg(jsonb_build_object('unitId',s.unit_id,'name',s.section_name,'sectionRouted',s.section_routed) order by s.section_name) from khpos_private.report_delivery_scopes(t.id,a.id,null,null) s),'[]'::jsonb))) from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id left join public.khpos_ops_campuses c on c.id=a.campus_id where a.user_id=p_actor and a.role_id=t.owner_role_id and khpos_private.report_assignment_active(a.id,p_school) and khpos_private.report_audience(t.id,a.id)),'[]'::jsonb))) from public.khpos_report_types t where t.school_id=p_school and (khpos_private.announcements_publish_scope(p_actor,p_school,t.campus_id,t.unit_id) or (exists(select 1 from public.khpos_ops_role_assignments a where a.user_id=p_actor and a.role_id=t.owner_role_id and khpos_private.report_assignment_active(a.id,p_school) and khpos_private.report_audience(t.id,a.id))))),'[]'::jsonb),
 'scopes',coalesce((select jsonb_agg(x) from (
 select null::uuid as "campusId",null::uuid as "unitId",'Whole school' as label where khpos_private.announcements_publish_scope(p_actor,p_school,null,null)
 union all select c.id,null,c.name from public.khpos_ops_campuses c where c.organisation_id=p_school and c.status='active' and khpos_private.announcements_publish_scope(p_actor,p_school,c.id,null)
 union all select u.campus_id,u.id,c.name||' · '||u.name from public.khpos_ops_units u join public.khpos_ops_campuses c on c.id=u.campus_id where u.organisation_id=p_school and u.status='active' and c.status='active' and khpos_private.announcements_publish_scope(p_actor,p_school,u.campus_id,u.id)) x),'[]'::jsonb),
 'recipients',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'roleId',r.id,'campusId',a.campus_id,'unitId',a.unit_id,'label',coalesce(st.display_name,'School leader')||' — '||r.title||coalesce(' · '||c.name,''),'sectionScopes',coalesce((select jsonb_agg(jsonb_build_object('campusId',s.campus_id,'unitId',s.unit_id)) from khpos_private.teacher_section_units(p_school,a.id,null,null) s where khpos_private.announcements_publish_scope(p_actor,p_school,s.campus_id,s.unit_id)),'[]'::jsonb)))
 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
 left join public.khpos_ops_staff st on st.user_id=a.user_id and st.organisation_id=p_school and st.status='active'
 left join public.khpos_ops_campuses c on c.id=a.campus_id
 where r.organisation_id=p_school and khpos_private.report_assignment_active(a.id,p_school)
 and (khpos_private.announcements_publish_scope(p_actor,p_school,a.campus_id,a.unit_id) or exists(select 1 from khpos_private.teacher_section_units(p_school,a.id,null,null) s where khpos_private.announcements_publish_scope(p_actor,p_school,s.campus_id,s.unit_id)))), '[]'::jsonb),
 'roles',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title)) from public.khpos_ops_roles r where r.organisation_id=p_school and r.status='active'),'[]'::jsonb),
 'history',case when p_report is not null and exists(select 1 from visible where id=p_report) then coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'revision',e.revision,'note',e.note,'at',e.created_at,'payload',e.snapshot->'payload')) from public.khpos_report_events e where e.report_id=p_report and e.action<>'save'),'[]'::jsonb) else '[]'::jsonb end
 ) into result;
 return result;
end $function$;

create or replace function public.khpos_learning_section_action_server(p_actor uuid,p_school uuid,p_input jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u public.khpos_ops_units%rowtype; c uuid:=nullif(p_input->>'campusId','')::uuid; v_id uuid:=nullif(p_input->>'id','')::uuid; title text:=btrim(coalesce(p_input->>'name','')); v_stage text:=p_input->>'stage'; v_status text:=coalesce(p_input->>'status','active'); v_note text:=btrim(coalesce(p_input->>'note',''));
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 if v_id is not null then
  select * into u from public.khpos_ops_units where id=v_id and organisation_id=p_school and unit_type='academic_section' for update;
  if not found then raise exception 'Learning section not found.'; end if;
  if c is distinct from u.campus_id then raise exception 'A section cannot move campus. Create a new section and reassign current work through its normal controls.'; end if;
  if (p_input->>'updatedAt')::timestamptz is distinct from u.updated_at then raise exception 'Section changed. Refresh before editing.'; end if;
  if length(v_note) not between 5 and 2000 then raise exception 'Explain this section change in 5–2,000 characters.'; end if;
 end if;
 if c is null or not exists(select 1 from public.khpos_ops_campuses where id=c and organisation_id=p_school and status='active') or not khpos_private.announcements_publish_scope(p_actor,p_school,c,null) then raise exception 'Your current role cannot manage sections in this campus.'; end if;
 if length(title) not between 3 and 100 or v_stage is null or v_stage not in ('preschool','primary','lower_primary','upper_primary','junior_secondary','senior_secondary','other') or v_status not in ('active','inactive') then raise exception 'Choose a valid section name, learning stage and status.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_school::text||c::text,0));
 if exists(select 1 from public.khpos_ops_units existing where existing.organisation_id=p_school and existing.campus_id=c and existing.unit_type='academic_section' and lower(btrim(existing.name))=lower(title) and (v_id is null or existing.id<>v_id)) then raise exception 'This section name already exists in this campus. Edit or reactivate it instead.'; end if;
 if v_status='inactive' and v_id is not null and (
 exists(select 1 from public.khpos_ops_role_assignments where unit_id=v_id and status='active')
 or exists(select 1 from public.khpos_ops_staff where unit_id=v_id and status in ('active','onboarding'))
 or exists(select 1 from public.khpos_ops_academic_delivery_streams where unit_id=v_id and status in ('draft','approved','active'))
 ) then raise exception 'Reassign active staff, positions and teaching streams before disabling this section.'; end if;
 if v_id is null then
  insert into public.khpos_ops_units(organisation_id,campus_id,code,name,unit_type,learning_stage,status,created_by)
  values(p_school,c,'SEC_'||replace(gen_random_uuid()::text,'-',''),title,'academic_section',v_stage,v_status,p_actor) returning id into v_id;
 else
  update public.khpos_ops_units set name=title,learning_stage=v_stage,status=v_status,updated_at=clock_timestamp() where id=v_id;
 end if;
 insert into public.khpos_ops_audit_events(organisation_id,actor_user_id,event_type,object_type,object_id,metadata)
 values(p_school,p_actor,'learning_section_saved','unit',v_id,jsonb_build_object('before',case when u.id is null then null else to_jsonb(u) end,'name',title,'stage',v_stage,'status',v_status,'reason',v_note));
 return v_id;
end $$;

-- A school leader can correct an already active, unscoped appointment. No new
-- appointment or automatic selection of a staff member is made.
create or replace function public.khpos_assign_section_promoter_server(p_actor uuid,p_school uuid,p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.khpos_ops_role_assignments%rowtype; u public.khpos_ops_units%rowtype; staff_row public.khpos_ops_staff%rowtype; note text:=btrim(coalesce(p_input->>'note',''));
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 select * into u from public.khpos_ops_units where id=(p_input->>'sectionId')::uuid and organisation_id=p_school and unit_type='academic_section' and status='active';
 if not found or not khpos_private.announcements_publish_scope(p_actor,p_school,u.campus_id,null) then raise exception 'Only an authorised campus or school leader may configure section leadership.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_school::text||u.campus_id::text||'section-leadership',0));
 select aa.* into a from public.khpos_ops_role_assignments aa join public.khpos_ops_roles r on r.id=aa.role_id where aa.id=(p_input->>'assignmentId')::uuid and r.organisation_id=p_school and r.code='SECTIONAL_PROMOTER' and r.status='active' for update of aa;
 if not found or not khpos_private.report_assignment_active(a.id,p_school) or a.user_id=p_actor or a.campus_id is distinct from u.campus_id or a.unit_id is not null then raise exception 'Choose an active, unassigned Sectional Promoter in this campus. Another leader must make the correction.'; end if;
 if length(note) not between 5 and 2000 then raise exception 'Record the reason for assigning this section.'; end if;
 if exists(select 1 from public.khpos_ops_role_assignments aa join public.khpos_ops_roles r on r.id=aa.role_id where r.organisation_id=p_school and r.code='SECTIONAL_PROMOTER' and aa.campus_id=u.campus_id and aa.unit_id=u.id and khpos_private.report_assignment_active(aa.id,p_school)) then raise exception 'This section already has an active promoter. Use the existing position handover process to change its leader.'; end if;
 select * into staff_row from public.khpos_ops_staff where organisation_id=p_school and user_id=a.user_id and status='active' for update;
 if not found then raise exception 'Active staff record not found.'; end if;
 update public.khpos_ops_role_assignments set unit_id=u.id,updated_at=now() where id=a.id;
 update public.khpos_ops_staff_role_positions set unit_id=u.id,updated_at=now() where role_assignment_id=a.id and staff_id=staff_row.id;
 update public.khpos_ops_staff set unit_id=u.id,updated_at=now() where id=staff_row.id and role_assignment_id=a.id;
 insert into public.khpos_ops_audit_events(organisation_id,actor_user_id,event_type,object_type,object_id,metadata) values(p_school,p_actor,'section_promoter_scope_corrected','role_assignment',a.id,jsonb_build_object('before',to_jsonb(a),'sectionId',u.id,'reason',note));
 return a.id;
end $$;
revoke all on function public.khpos_assign_section_promoter_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_assign_section_promoter_server(uuid,uuid,jsonb) to service_role;

create or replace function public.khpos_section_leadership_server(p_actor uuid,p_school uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 return jsonb_build_object('promoters',coalesce((select jsonb_agg(jsonb_build_object('assignmentId',a.id,'name',st.display_name,'campusId',a.campus_id,'sectionId',a.unit_id) order by st.display_name)
 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=p_school and r.code='SECTIONAL_PROMOTER'
 join public.khpos_ops_staff st on st.user_id=a.user_id and st.organisation_id=p_school and st.status='active'
 where khpos_private.report_assignment_active(a.id,p_school) and khpos_private.announcements_publish_scope(p_actor,p_school,a.campus_id,null)),'[]'::jsonb));
end $$;
revoke all on function public.khpos_section_leadership_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_section_leadership_server(uuid,uuid) to service_role;

-- Preserve all old functions' grants explicitly.
revoke all on function khpos_private.report_owner(uuid,uuid),khpos_private.report_read_owner(uuid,uuid),khpos_private.report_review_route(uuid,uuid),khpos_private.report_reviewer(uuid,uuid) from public,anon,authenticated;
revoke all on function public.khpos_reports_sync_server(uuid),public.khpos_reports_workspace_server(uuid,uuid,text,text,integer,uuid,uuid,date,date),public.khpos_learning_section_action_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_reports_sync_server(uuid),public.khpos_reports_workspace_server(uuid,uuid,text,text,integer,uuid,uuid,date,date),public.khpos_learning_section_action_server(uuid,uuid,jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.khpos_report_action_server(p_actor uuid, p_school uuid, p_mode text, p_input jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.khpos_report_types%rowtype; n public.khpos_reports%rowtype; a public.khpos_ops_role_assignments%rowtype;
 v_id uuid:=nullif(p_input->>'id','')::uuid; c uuid:=nullif(p_input->>'campusId','')::uuid; u uuid:=nullif(p_input->>'unitId','')::uuid;
 v_note text:=btrim(coalesce(p_input->>'note','')); today date:=(now() at time zone 'Africa/Lagos')::date; v_audience text; v_ids uuid[]; v_scope record; v_scope_count integer; v_section uuid:=nullif(p_input->>'sectionId','')::uuid;
begin
 if p_school is null or not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 if p_mode in ('type_save','type_status') then
  if v_id is not null then
   select * into t from public.khpos_report_types where id=v_id and school_id=p_school for update;
   if not found or not khpos_private.announcements_publish_scope(p_actor,p_school,t.campus_id,t.unit_id) then raise exception 'Report type is outside your management authority.'; end if;
   if nullif(p_input->>'version','')::integer is distinct from t.version then raise exception 'Report type changed. Refresh before editing.'; end if;
  end if;
  if p_mode='type_status' then
   if p_input->>'status'='active' and t.audience_mode='selected' and cardinality(t.audience_assignment_ids)=0 then raise exception 'Select the intended staff in Edit form and audience before activating this report.'; end if;
   if t.id is null or p_input->>'status' not in ('active','paused','archived') or length(v_note)<5 then raise exception 'Choose a status and explain the change.'; end if;
   update public.khpos_report_types set status=p_input->>'status',version=version+1,updated_at=now(),next_date=case when p_input->>'status'='active' and t.status<>'active' and today>t.start_date then case t.cadence when 'daily' then today when 'weekly' then t.start_date+((today-t.start_date)/7)*7 when 'monthly' then greatest(t.start_date,date_trunc('month',today)::date) when 'quarterly' then greatest(t.start_date,date_trunc('quarter',today)::date) when 'yearly' then greatest(t.start_date,date_trunc('year',today)::date) when 'custom_days' then t.start_date+((today-t.start_date)/t.interval_days)*t.interval_days else today end else next_date end where id=t.id returning * into t;
  else
   if not khpos_private.announcements_publish_scope(p_actor,p_school,c,u) then raise exception 'Your active role cannot manage this school/campus/section.'; end if;
   if c is not null and not exists(select 1 from public.khpos_ops_campuses where id=c and organisation_id=p_school and status='active') then raise exception 'Select an active campus in this school.'; end if;
   if u is not null and not exists(select 1 from public.khpos_ops_units where id=u and organisation_id=p_school and campus_id=c and status='active') then raise exception 'Select a section within this campus.'; end if;
   if length(btrim(coalesce(p_input->>'title',''))) not between 3 and 160 or length(coalesce(p_input->>'instructions',''))>6000 then raise exception 'Use a title of 3–160 characters and instructions under 6,000 characters.'; end if;
   if not exists(select 1 from public.khpos_ops_roles where id=(p_input->>'ownerRoleId')::uuid and organisation_id=p_school and status='active') or not exists(select 1 from public.khpos_ops_roles where id=(p_input->>'reviewerRoleId')::uuid and organisation_id=p_school and status='active') then raise exception 'Select active school roles for the owner and reviewer.'; end if;
   v_audience:=coalesce(p_input->>'audienceMode',t.audience_mode,'all_role');
   if v_audience not in ('all_role','selected') then raise exception 'Choose all matching positions or selected staff.'; end if;
   if p_input ? 'audienceAssignmentIds' then
    if jsonb_typeof(p_input->'audienceAssignmentIds') is distinct from 'array' or jsonb_array_length(p_input->'audienceAssignmentIds')>500 then raise exception 'Choose up to 500 valid staff positions.'; end if;
    select coalesce(array_agg(distinct x::uuid),'{}'::uuid[]) into v_ids from jsonb_array_elements_text(p_input->'audienceAssignmentIds') x;
   else v_ids:=coalesce(t.audience_assignment_ids,'{}'::uuid[]); end if;
   if v_audience='selected' then
    if cardinality(v_ids)=0 then raise exception 'Select at least one intended staff position.'; end if;
    if exists(select 1 from unnest(v_ids) chosen where chosen is null or not exists(select 1 from public.khpos_ops_role_assignments aa where aa.id=chosen and aa.role_id=(p_input->>'ownerRoleId')::uuid and khpos_private.report_assignment_active(aa.id,p_school) and (((c is null or aa.campus_id=c) and (u is null or aa.unit_id=u)) or (exists(select 1 from public.khpos_ops_roles rr where rr.id=(p_input->>'reviewerRoleId')::uuid and rr.code='SECTIONAL_PROMOTER') and khpos_private.report_assignment_in_scope(p_school,aa.id,c,u))))) then raise exception 'Selected staff must hold an active submitter position within this school and report scope.'; end if;
   else v_ids:='{}'::uuid[]; end if;
   perform khpos_private.report_validate_fields(p_input->'fields');
   if t.id is not null then
    if length(v_note)<5 then raise exception 'Explain the report type change.'; end if;
    -- Cadence/scope changes are new types: keeps existing deadlines/ownership intelligible.
    if t.cadence is distinct from p_input->>'cadence' or t.campus_id is distinct from c or t.unit_id is distinct from u or t.owner_role_id is distinct from (p_input->>'ownerRoleId')::uuid or t.reviewer_role_id is distinct from (p_input->>'reviewerRoleId')::uuid or t.start_date is distinct from (p_input->>'startDate')::date or t.interval_days is distinct from coalesce((p_input->>'intervalDays')::integer,14) then raise exception 'Create a new report type to change its schedule, role, scope or reviewer. Pause the old type first.'; end if;
    update public.khpos_report_types set audience_mode=v_audience,audience_assignment_ids=v_ids,title=btrim(p_input->>'title'),instructions=coalesce(p_input->>'instructions',''),fields=p_input->'fields',due_days=(p_input->>'dueDays')::integer,due_time=(p_input->>'dueTime')::time,end_date=nullif(p_input->>'endDate','')::date,version=version+1,updated_at=now() where id=t.id returning * into t;
   else
    if (p_input->>'startDate')::date not between today-31 and today+366 then raise exception 'Start within the last 31 days or the next year.'; end if;
    insert into public.khpos_report_types(school_id,campus_id,unit_id,title,instructions,owner_role_id,reviewer_role_id,cadence,interval_days,start_date,next_date,end_date,due_days,due_time,fields,created_by,audience_mode,audience_assignment_ids)
    values(p_school,c,u,btrim(p_input->>'title'),coalesce(p_input->>'instructions',''),(p_input->>'ownerRoleId')::uuid,(p_input->>'reviewerRoleId')::uuid,p_input->>'cadence',coalesce((p_input->>'intervalDays')::integer,14),(p_input->>'startDate')::date,(p_input->>'startDate')::date,nullif(p_input->>'endDate','')::date,(p_input->>'dueDays')::integer,(p_input->>'dueTime')::time,p_input->'fields',p_actor,v_audience,v_ids) returning * into t;
   end if;
  end if;
  insert into public.khpos_report_events(school_id,type_id,actor_id,action,snapshot,note) values(p_school,t.id,p_actor,p_mode,to_jsonb(t),v_note);
  perform public.khpos_reports_sync_server(p_school); return t.id;
 elsif p_mode='create' then
  select * into t from public.khpos_report_types where id=(p_input->>'typeId')::uuid and school_id=p_school and status='active';
  select * into a from public.khpos_ops_role_assignments where id=(p_input->>'assignmentId')::uuid and user_id=p_actor;
  if t.id is null or a.id is null or a.role_id<>t.owner_role_id or not khpos_private.report_audience(t.id,a.id) or not khpos_private.report_assignment_active(a.id,p_school) then raise exception 'This report type is not available to your active position.'; end if;
  if t.cadence<>'one_off' then raise exception 'Recurring reports are generated automatically. Open your assigned period report.'; end if;
  if (p_input->>'periodEnd')::date<(p_input->>'periodStart')::date then raise exception 'Period end cannot precede period start.'; end if;
  select count(*) into v_scope_count from khpos_private.report_delivery_scopes(t.id,a.id,(p_input->>'periodStart')::date,(p_input->>'periodEnd')::date) s where v_section is null or (s.section_routed and s.unit_id=v_section);
  if v_scope_count<>1 then raise exception 'Choose the specific section for this report. If the section is missing, ask your school leader to configure it.'; end if;
  select * into v_scope from khpos_private.report_delivery_scopes(t.id,a.id,(p_input->>'periodStart')::date,(p_input->>'periodEnd')::date) s where v_section is null or (s.section_routed and s.unit_id=v_section);
  insert into public.khpos_reports(school_id,type_id,owner_assignment_id,owner_user_id,campus_id,unit_id,reviewer_role_id,title,instructions,fields,type_version,occurrence_key,period_start,period_end,due_at,section_routed)
  values(p_school,t.id,a.id,a.user_id,v_scope.campus_id,v_scope.unit_id,t.reviewer_role_id,t.title||coalesce(' · '||v_scope.section_name,''),t.instructions,t.fields,t.version,'log:'||gen_random_uuid(),(p_input->>'periodStart')::date,(p_input->>'periodEnd')::date,(((p_input->>'periodEnd')::date+t.due_days)+t.due_time) at time zone 'Africa/Lagos',v_scope.section_routed) returning * into n;
 else
  select * into n from public.khpos_reports where id=v_id and school_id=p_school for update;
  if not found then raise exception 'Report not found.'; end if;
  if nullif(p_input->>'lockVersion','')::integer is distinct from n.lock_version then raise exception 'Report changed. Refresh to avoid overwriting another action.'; end if;
  if p_mode='withdraw' then
   if not (khpos_private.report_review_route(p_actor,n.id) or (n.occurrence_key like 'log:%' and khpos_private.report_owner(p_actor,n.id))) then raise exception 'A recurring report can only be waived by its designated reviewer.'; end if;
   if n.status not in ('draft','returned','submitted') or length(v_note)<5 then raise exception 'Explain why this open report is being withdrawn.'; end if;
   update public.khpos_reports set status='withdrawn',review_note=v_note,lock_version=lock_version+1,updated_at=now() where id=n.id returning * into n;
  elsif p_mode in ('save','submit') then
   if not khpos_private.report_owner(p_actor,n.id) then raise exception 'Only the current report owner can change this report.'; end if;
    if n.status not in ('draft','returned') then raise exception 'Only a draft or returned report can be edited. Ask its reviewer to return a submitted report.'; end if;
    if jsonb_typeof(p_input->'payload') is distinct from 'object' or length((p_input->'payload')::text)>100000 then raise exception 'Report must be an object under 100 KB.'; end if;
    if p_mode='submit' then perform khpos_private.report_validate_fields(n.fields,p_input->'payload'); end if;
    update public.khpos_reports set payload=p_input->'payload',status=case when p_mode='submit' then 'submitted' else n.status end,revision=revision+case when p_mode='submit' then 1 else 0 end,submitted_at=case when p_mode='submit' then now() else submitted_at end,review_note=case when p_mode='submit' then null else review_note end,reviewed_at=case when p_mode='submit' then null else reviewed_at end,reviewed_by=case when p_mode='submit' then null else reviewed_by end,lock_version=lock_version+1,updated_at=now() where id=n.id returning * into n;
  elsif p_mode in ('accept','return') then
   if not khpos_private.report_reviewer(p_actor,n.id) then raise exception 'Only the designated reviewer can review this report; self-review is not permitted.'; end if;
   if n.status<>'submitted' and not (p_mode='return' and n.status='accepted') then raise exception 'Only a submitted report can be reviewed; accepted reports can be returned for correction.'; end if;
   if p_mode='return' and length(v_note)<5 then raise exception 'Explain the correction required.'; end if;
   update public.khpos_reports set status=case when p_mode='accept' then 'accepted' else 'returned' end,review_note=nullif(v_note,''),reviewed_by=p_actor,reviewed_at=now(),lock_version=lock_version+1,updated_at=now() where id=n.id returning * into n;
  else raise exception 'Unsupported report action.';
  end if;
 end if;
 insert into public.khpos_report_events(school_id,report_id,type_id,actor_id,action,revision,snapshot,note) values(p_school,n.id,n.type_id,p_actor,p_mode,n.revision,to_jsonb(n),v_note);
 return n.id;
end $function$;
revoke all on function public.khpos_report_action_server(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_report_action_server(uuid,uuid,text,jsonb) to service_role;

-- New or changed active promoter appointments must identify a real section.
-- Existing malformed appointments can be corrected without removing their history.
create or replace function khpos_private.guard_sectional_promoter_scope()
returns trigger language plpgsql security definer set search_path='' as $$
declare school uuid;
begin
 if new.status<>'active' then return new; end if;
 if tg_op='UPDATE' and new.role_id is not distinct from old.role_id and new.campus_id is not distinct from old.campus_id and new.unit_id is not distinct from old.unit_id and new.status is not distinct from old.status then return new; end if;
 select r.organisation_id into school from public.khpos_ops_roles r where r.id=new.role_id and r.code='SECTIONAL_PROMOTER';
 if school is not null and not exists(select 1 from public.khpos_ops_units u where u.id=new.unit_id and u.organisation_id=school and u.campus_id=new.campus_id and u.unit_type='academic_section' and u.status='active') then
  raise exception 'A Sectional Promoter must be assigned to a specific active section in their campus.';
 end if;
 return new;
end $$;
revoke all on function khpos_private.guard_sectional_promoter_scope() from public,anon,authenticated;
create trigger khpos_guard_sectional_promoter_scope before insert or update of role_id,campus_id,unit_id,status on public.khpos_ops_role_assignments for each row execute function khpos_private.guard_sectional_promoter_scope();

-- Preserve the existing non-sectional approval rules, but remove wildcard
-- sectional authority and apply the same scope check to read and action paths.
create or replace function khpos_private.decision_authority_covers(p_school uuid,p_assignment uuid,p_campus uuid,p_unit uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
 where a.id=p_assignment and r.organisation_id=p_school and a.status='active' and r.status='active'
 and case when r.code in ('SECTIONAL_PROMOTER','ACADEMIC_INSPECTOR') then khpos_private.sectional_authority_covers(p_school,a.id,p_campus,p_unit)
 else (a.campus_id is null or p_campus is null or a.campus_id=p_campus) and (a.unit_id is null or p_unit is null or a.unit_id=p_unit) end);
$$;
revoke all on function khpos_private.decision_authority_covers(uuid,uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.khpos_actor_section_options_server(p_actor uuid,p_school uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'Active school membership is required.'; end if;
 return coalesce((select jsonb_object_agg(a.id,coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name||' · '||c.name) order by u.name,c.name) from (
 select s.campus_id,s.unit_id from khpos_private.teacher_section_units(p_school,a.id,null,null) s
 union select au.campus_id,au.id from public.khpos_ops_units au where au.id=a.unit_id and au.campus_id=a.campus_id and au.organisation_id=p_school and au.unit_type='academic_section' and au.status='active'
 ) ss join public.khpos_ops_units u on u.id=ss.unit_id join public.khpos_ops_campuses c on c.id=ss.campus_id),'[]'::jsonb)) from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id and r.organisation_id=p_school where a.user_id=p_actor and khpos_private.report_assignment_active(a.id,p_school)),'{}'::jsonb);
end $$;
revoke all on function public.khpos_actor_section_options_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_actor_section_options_server(uuid,uuid) to service_role;

do $migration$
declare source text; updated text;
begin
 source:=pg_get_functiondef('public.khpos_ops_get_decisions_server(uuid,uuid)'::regprocedure);
 updated:=replace(source,'aa.role_id=d.authority_role_id)','aa.role_id=d.authority_role_id and khpos_private.decision_authority_covers(p_organisation_id,aa.id,d.campus_id,d.unit_id))');
 updated:=replace(updated,'actor_a.role_id=d.authority_role_id)','actor_a.role_id=d.authority_role_id and khpos_private.decision_authority_covers(p_organisation_id,actor_a.id,d.campus_id,d.unit_id))');
 updated:=replace(updated,'aa.role_id=relevant.authority_role_id)','aa.role_id=relevant.authority_role_id and khpos_private.decision_authority_covers(p_organisation_id,aa.id,relevant.campus_id,relevant.unit_id))');
 if updated=source or position('where aa.role_id=d.authority_role_id)' in updated)>0 or position('where actor_a.role_id=d.authority_role_id)' in updated)>0 or position('where aa.role_id=relevant.authority_role_id)' in updated)>0 then raise exception 'Decision read scope patch did not match.'; end if;
 execute updated;
 source:=pg_get_functiondef('public.khpos_ops_decision_action_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
 updated:=replace(source,$old$and (a.campus_id is null or v_decision.campus_id is null or a.campus_id=v_decision.campus_id)
    and (a.unit_id is null or v_decision.unit_id is null or a.unit_id=v_decision.unit_id)$old$,$new$and khpos_private.decision_authority_covers(p_organisation_id,a.id,v_decision.campus_id,v_decision.unit_id)$new$);
 if updated=source then raise exception 'Decision action scope patch did not match.'; end if;
 execute updated;
 source:=pg_get_functiondef('public.khpos_ops_create_decision_server(uuid,uuid,jsonb)'::regprocedure);
 updated:=replace(source,$old$  select a.id into v_authority_assignment
  from public.khpos_ops_role_assignments a$old$,$new$  -- A section is mandatory when a decision is addressed to a sectional promoter.
  if exists(select 1 from public.khpos_ops_roles r where r.id=v_authority_role and r.organisation_id=p_organisation_id and r.code='SECTIONAL_PROMOTER') then
    if v_mode='request' then
      select case when count(*)=1 then (array_agg(s.unit_id))[1] end into v_unit
      from (
        select ts.campus_id,ts.unit_id from khpos_private.teacher_section_units(p_organisation_id,v_requester_assignment,null,null) ts
        union select u.campus_id,u.id from public.khpos_ops_role_assignments a join public.khpos_ops_units u on u.id=a.unit_id and u.campus_id=a.campus_id and u.organisation_id=p_organisation_id and u.unit_type='academic_section' and u.status='active' where a.id=v_requester_assignment
      ) s where nullif(p_input->>'sectionId','') is null or s.unit_id=(p_input->>'sectionId')::uuid;
      if v_unit is null then raise exception 'Choose a specific assigned teaching section for this approval, or ask the Academic Inspector to handle a combined request.'; end if;
      select campus_id into v_campus from public.khpos_ops_units where id=v_unit and organisation_id=p_organisation_id;
    elsif not khpos_private.sectional_authority_covers(p_organisation_id,v_requester_assignment,v_campus,v_unit) then
      raise exception 'Assign this Sectional Promoter to a section before recording decisions.';
    end if;
  end if;
  select a.id into v_authority_assignment
  from public.khpos_ops_role_assignments a$new$);
 if updated=source then raise exception 'Decision creation section selection patch did not match.'; end if;
 source:=updated;
 updated:=replace(source,$old$and (a.campus_id is null or v_campus is null or a.campus_id=v_campus)
    and (a.unit_id is null or v_unit is null or a.unit_id=v_unit)$old$,$new$and khpos_private.decision_authority_covers(p_organisation_id,a.id,v_campus,v_unit)$new$);
 if updated=source then raise exception 'Decision creation authority scope patch did not match.'; end if;
 source:=updated;
 updated:=replace(source,$old$  limit 1;

  insert into public.khpos_ops_decisions($old$,$new$  limit 1;
  if exists(select 1 from public.khpos_ops_roles r where r.id=v_authority_role and r.code='SECTIONAL_PROMOTER') and v_authority_assignment is null then
    raise exception 'No active Sectional Promoter covers this section. Ask school leadership to assign one.';
  end if;

  insert into public.khpos_ops_decisions($new$);
 if updated=source then raise exception 'Decision recipient availability patch did not match.'; end if;
 execute updated;
end $migration$;
