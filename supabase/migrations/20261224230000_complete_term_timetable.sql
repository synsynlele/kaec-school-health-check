-- Restore the whole approved prior timetable in one reviewed operation, including
-- exact previously verified parallel groups and real combined-class teaching.
-- Canonical labels resolve only against current campus catalogue; no catalogue
-- records, publication, academic approval, attendance, grades or old rows change.
create function khpos_private.reuse_class_mapping(p_school uuid,p_campus uuid,p_class text,p_section text)
returns jsonb language plpgsql stable set search_path='' as $$
declare n int; c text; s text; m text[]; parts text[]; start_n int; end_n int; j int; x jsonb;
begin
 select count(*),min(label),min(section) into n,c,s from public.khpos_class_subject_catalog
 where organisation_id=p_school and campus_id=p_campus and available
   and lower(btrim(label))=lower(btrim(p_class)) and lower(btrim(section))=lower(btrim(coalesce(p_section,'')));
 if n=1 then return jsonb_build_object('class',c,'section',s,'keys',jsonb_build_array(lower(btrim(c))||':'||lower(btrim(s)))); end if;
 if n>1 then return null; end if;
 -- A unique current class can replace a retired section name. The preview
 -- shows the canonical destination, and the Guardian confirms reuse.
 select count(*),min(label),min(section) into n,c,s from public.khpos_class_subject_catalog
 where organisation_id=p_school and campus_id=p_campus and available and lower(btrim(label))=lower(btrim(p_class));
 if n=1 then return jsonb_build_object('class',c,'section',s,'keys',jsonb_build_array(lower(btrim(c))||':'||lower(btrim(s)))); end if;
 if n>1 then return null; end if;
 -- Combined range such as JSS1-3 is an operational group, not a new learner
 -- class. Every constituent must be a unique real class in the same section.
 m:=regexp_match(upper(regexp_replace(btrim(p_class),'[[:space:]]+','','g')),'^(JSS|SS)([1-3])-(?:JSS|SS)?([1-3])$');
 if m is null then return null; end if;
 start_n:=m[2]::int;end_n:=m[3]::int;
 if end_n<=start_n then return null; end if;
 -- Do not accept a mismatched explicit prefix (JSS1-SS3).
 if regexp_replace(upper(btrim(p_class)),'[[:space:]]+','','g') ~ (case when m[1]='JSS' then '-SS' else '-JSS' end) then return null; end if;
 parts:=array[]::text[];
 for j in start_n..end_n loop
  select count(*),min(label),min(section) into n,c,s from public.khpos_class_subject_catalog
   where organisation_id=p_school and campus_id=p_campus and available
    and lower(btrim(label))=lower(m[1]||j::text) and lower(btrim(section))=lower(btrim(coalesce(p_section,'')));
  if n<>1 then return null; end if;
  parts:=array_append(parts,lower(btrim(c))||':'||lower(btrim(s)));
 end loop;
 return jsonb_build_object('class',m[1]||start_n::text||'-'||end_n::text,'section',s,'keys',to_jsonb(parts));
end $$;
revoke all on function khpos_private.reuse_class_mapping(uuid,uuid,text,text) from public,anon,authenticated,service_role;

create function khpos_private.reuse_subject_mapping(p_school uuid,p_subject text)
returns text language plpgsql stable set search_path='' as $$
declare n int; result text;
begin
 select count(*),min(label) into n,result from public.khpos_class_subject_catalog where organisation_id=p_school and campus_id is null and available and lower(btrim(label))=lower(btrim(p_subject));
 if n=1 then return result; end if;
 if n=0 and lower(btrim(p_subject))='english' then
  select count(*),min(label) into n,result from public.khpos_class_subject_catalog where organisation_id=p_school and campus_id is null and available and lower(btrim(label))='english language';
  if n=1 then return result; end if;
 end if;
 return null;
end $$;
revoke all on function khpos_private.reuse_subject_mapping(uuid,text) from public,anon,authenticated,service_role;

-- Existing operational markers still require exact bound stream identity and
-- current teacher scope. Allow only a canonical combined group with all
-- constituent classes present (not an invented catalogue class).
do $migration$
declare src text; revised text;
begin
 src:=pg_get_functiondef('khpos_private.is_schedule_prepared(uuid)'::regprocedure);
 revised:=replace(src,$old$and exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=s.organisation_id and c.campus_id=s.campus_id and c.available and lower(c.label)=lower(s.class_label) and lower(c.section)=lower(coalesce(s.section_label,'')))$old$,
 $new$and (exists(select 1 from public.khpos_class_subject_catalog c where c.organisation_id=s.organisation_id and c.campus_id=s.campus_id and c.available and lower(c.label)=lower(s.class_label) and lower(c.section)=lower(coalesce(s.section_label,'')))
    or (jsonb_array_length(khpos_private.reuse_class_mapping(s.organisation_id,s.campus_id,s.class_label,s.section_label)->'keys')>1
     and khpos_private.reuse_class_mapping(s.organisation_id,s.campus_id,s.class_label,s.section_label)->>'class'=s.class_label
     and khpos_private.reuse_class_mapping(s.organisation_id,s.campus_id,s.class_label,s.section_label)->>'section'=s.section_label))$new$);
 if revised=src then raise exception 'Operational class mapping hook changed'; end if;
 execute revised;
end $migration$;

create function khpos_private.reuse_parallel_ok(av boolean,ak text,ag text,ab text,bv boolean,bk text,bg text,bb text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(av and bv and ak in ('department','elective','custom') and bk in ('department','elective','custom')
 and nullif(lower(btrim(ab)),'')=nullif(lower(btrim(bb)),'')
 and nullif(lower(btrim(ag)),'') is not null and nullif(lower(btrim(bg)),'') is not null
 and regexp_replace(lower(btrim(ag)),'^arts$','art')<>regexp_replace(lower(btrim(bg)),'^arts$','art'),false)
$$;
revoke all on function khpos_private.reuse_parallel_ok(boolean,text,text,text,boolean,text,text,text) from public,anon,authenticated,service_role;

create function public.khpos_complete_term_timetable_preview(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare source_term public.khpos_ops_academic_terms; target_term public.khpos_ops_academic_terms; rows jsonb; preview jsonb;
begin
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then raise exception 'Academic planning authority required.' using errcode='42501'; end if;
 select * into source_term from public.khpos_ops_academic_terms where id=p_source;
 select * into target_term from public.khpos_ops_academic_terms where id=p_target;
 if target_term.status='active' and (now() at time zone 'Africa/Lagos')::date>=target_term.start_date then raise exception 'Use the regular timetable editor once the active term has begun.' using errcode='22023'; end if;
 with candidates as (
  select p.id,p.weekday,p.starts_at,p.ends_at,p.room_label,p.teaching_group_kind,p.teaching_group_label,p.parallel_block_label,p.parallel_verified,
    s.id source_stream,s.class_label old_class,s.section_label old_section,s.subject_label old_subject,s.subject_code,s.unit_id,s.teacher_assignment_id,s.status stream_status,
    a.user_id teacher_user,cl.mapping->>'class' class_label,cl.mapping->>'section' section_label,cl.mapping->'keys' keys,
    su.subject,coalesce((select st.display_name from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=a.user_id and st.status='active' limit 1),'Assigned teacher') teacher,
    d.n target_count,d.id target_stream,
    (a.status='active' and r.status='active' and r.code='TEACHER' and r.organisation_id=p_school
      and (a.campus_id is null or a.campus_id=p_campus) and (a.unit_id is null or a.unit_id=s.unit_id)
      and a.start_date<=least(target_term.start_date,(now() at time zone 'Africa/Lagos')::date)
      and (a.end_date is null or a.end_date>=greatest(target_term.end_date,(now() at time zone 'Africa/Lagos')::date))
      and khpos_private.ops_academic_has_membership(a.user_id,p_school)
      and exists(select 1 from public.khpos_ops_staff st where st.organisation_id=p_school and st.user_id=a.user_id and st.status='active')
      and (s.unit_id is null or exists(select 1 from public.khpos_ops_units u where u.id=s.unit_id and u.organisation_id=p_school and u.campus_id=p_campus and u.status='active'))) teacher_ok
  from public.khpos_ops_class_periods p
   join public.khpos_ops_academic_delivery_streams s on s.id=p.stream_id and s.organisation_id=p_school and s.campus_id=p_campus and s.term_id=p_source
   join public.khpos_ops_role_assignments a on a.id=s.teacher_assignment_id join public.khpos_ops_roles r on r.id=a.role_id
   cross join lateral (select khpos_private.reuse_class_mapping(p_school,p_campus,s.class_label,s.section_label) mapping) cl
   cross join lateral (select khpos_private.reuse_subject_mapping(p_school,s.subject_label) subject) su
   cross join lateral (select count(*) n,(array_agg(t.id order by t.id))[1] id from public.khpos_ops_academic_delivery_streams t
      where t.organisation_id=p_school and t.campus_id=p_campus and t.term_id=p_target
      and lower(t.class_label)=lower(cl.mapping->>'class') and lower(coalesce(t.section_label,''))=lower(cl.mapping->>'section') and lower(t.subject_label)=lower(su.subject)) d
  where p.organisation_id=p_school and p.is_active
 ), reviewed as (
 select x.*,case
  when stream_status not in ('active','approved','closed') and not khpos_private.is_schedule_prepared(source_stream) then 'Prior assignment was not approved'
  when not coalesce(teacher_ok,false) then 'Teacher appointment needs review'
  when keys is null or subject is null then 'Class, section or subject needs review'
  when target_count>1 then 'Multiple destination assignments'
  when target_stream is not null and not exists(select 1 from public.khpos_ops_academic_delivery_streams d where d.id=x.target_stream
    and d.status in ('draft','approved','active') and (d.teacher_assignment_id,d.unit_id,d.subject_code) is not distinct from (x.teacher_assignment_id,x.unit_id,x.subject_code)
    and (d.status<>'draft' or khpos_private.is_schedule_prepared(d.id) or not exists(select 1 from khpos_private.prepared_term_streams m where m.stream_id=d.id)))
    then 'Destination assignment changed'
  when exists(select 1 from candidates y where y.source_stream<>x.source_stream and y.class_label=x.class_label and y.section_label=x.section_label and y.subject=x.subject)
    then 'Prior assignments map to the same destination; review'
  when (parallel_verified or parallel_block_label is not null) and not coalesce(parallel_verified and teaching_group_kind in ('department','elective','custom') and nullif(btrim(teaching_group_label),'') is not null and nullif(btrim(parallel_block_label),'') is not null,false)
    then 'Prior parallel group was not verified'
  when exists(select 1 from public.khpos_ops_class_periods e where e.organisation_id=p_school and e.stream_id=x.target_stream and e.is_active and e.weekday=x.weekday and e.starts_at=x.starts_at
   and (e.ends_at,e.room_label,e.teaching_group_kind,e.teaching_group_label,e.parallel_block_label,e.parallel_verified) is not distinct from (x.ends_at,x.room_label,x.teaching_group_kind,x.teaching_group_label,x.parallel_block_label,x.parallel_verified))
    then case when exists(select 1 from public.khpos_ops_academic_delivery_streams d where d.id=x.target_stream and (d.status in ('approved','active') or khpos_private.is_schedule_prepared(d.id))) then 'Already scheduled' else 'Existing period needs operational assignment review' end
  when exists(select 1 from candidates y where y.id<>x.id and y.weekday=x.weekday and y.starts_at<x.ends_at and y.ends_at>x.starts_at
   and (y.teacher_user=x.teacher_user or nullif(lower(btrim(y.room_label)),'')=nullif(lower(btrim(x.room_label)),'')
    or (exists(select 1 from jsonb_array_elements_text(x.keys) as a(key) join jsonb_array_elements_text(y.keys) as b(key) using(key))
     and not khpos_private.reuse_parallel_ok(x.parallel_verified,x.teaching_group_kind,x.teaching_group_label,x.parallel_block_label,y.parallel_verified,y.teaching_group_kind,y.teaching_group_label,y.parallel_block_label))))
    then 'Conflicting prior timetable periods'
  when exists(select 1 from public.khpos_ops_class_periods e join public.khpos_ops_academic_delivery_streams s on s.id=e.stream_id and s.organisation_id=p_school
    join public.khpos_ops_academic_terms t on t.id=s.term_id and t.organisation_id=p_school join public.khpos_ops_role_assignments a on a.id=s.teacher_assignment_id
    where e.organisation_id=p_school and e.is_active and t.status in ('draft','active')
    and (s.status in ('active','approved') or (s.status='draft' and khpos_private.is_schedule_prepared(s.id)))
    and e.weekday=x.weekday and e.starts_at<x.ends_at and e.ends_at>x.starts_at and khpos_private.weekly_term_dates_overlap(t.start_date,t.end_date,target_term.start_date,target_term.end_date,e.weekday)
    and (a.user_id=x.teacher_user or (s.campus_id=p_campus and (nullif(lower(btrim(e.room_label)),'')=nullif(lower(btrim(x.room_label)),'')
      or (exists(select 1 from jsonb_array_elements_text(x.keys) as aa(key) join jsonb_array_elements_text(khpos_private.reuse_class_mapping(p_school,p_campus,s.class_label,s.section_label)->'keys') as bb(key) using(key))
       and not khpos_private.reuse_parallel_ok(x.parallel_verified,x.teaching_group_kind,x.teaching_group_label,x.parallel_block_label,e.parallel_verified,e.teaching_group_kind,e.teaching_group_label,e.parallel_block_label))))))
    then 'Destination timetable conflict'
  else 'Ready to copy' end reason from candidates x
 )
 select coalesce(jsonb_agg(jsonb_build_object('sourceId',id,'sourceStream',source_stream,'targetStream',target_stream,'class',class_label,'section',section_label,'subject',subject,
 'oldClass',old_class,'oldSection',old_section,'oldSubject',old_subject,'teacher',teacher,'teacherAssignmentId',teacher_assignment_id,'unitId',unit_id,'subjectCode',subject_code,
 'weekday',weekday,'start',starts_at,'end',ends_at,'room',room_label,'groupKind',teaching_group_kind,'groupLabel',teaching_group_label,'parallelBlock',parallel_block_label,'parallelVerified',parallel_verified,
 'reason',reason,'status',case reason when 'Ready to copy' then 'ready' when 'Already scheduled' then 'already' else 'review' end)
 order by weekday,starts_at,old_class,old_subject,id),'[]') into rows from reviewed;
 if jsonb_array_length(rows)>500 then raise exception 'Use smaller reviewed timetable planning.' using errcode='22023'; end if;
 preview:=jsonb_build_object('source',jsonb_build_object('name',source_term.term_name,'id',source_term.id,'status',source_term.status,'start',source_term.start_date,'end',source_term.end_date),
 'target',jsonb_build_object('name',target_term.term_name,'id',target_term.id,'status',target_term.status,'start',target_term.start_date,'end',target_term.end_date),
 'rows',rows,'sourceSlots',jsonb_array_length(rows),'ready',(select count(*) from jsonb_array_elements(rows) r where r->>'status'='ready'),
 'already',(select count(*) from jsonb_array_elements(rows) r where r->>'status'='already'),'review',(select count(*) from jsonb_array_elements(rows) r where r->>'status'='review'));
 return preview||jsonb_build_object('token',md5(preview::text));
end $$;

-- Entire exact preview is confirmed by the logged-in leader, not inferred as
-- a new approval from old timestamps. Existing slot rows are never changed.
create function public.khpos_complete_term_timetable_apply(p_actor uuid,p_school uuid,p_campus uuid,p_source uuid,p_target uuid,p_request uuid,p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior khpos_private.simple_term_setup_receipts; preview jsonb; result jsonb; entry jsonb; old public.khpos_ops_academic_delivery_streams; dest public.khpos_ops_academic_delivery_streams; period public.khpos_ops_class_periods; target_id uuid; created int:=0; copied int:=0; weeks int;
begin
 if p_request is null or p_token is null or p_token !~ '^[0-9a-f]{32}$' then raise exception 'Review the exact timetable first.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_school::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-teaching-assignment-rollover:'||p_school::text,0));
 perform pg_advisory_xact_lock(hashtextextended('khpos-weekly-timetable:'||p_school::text,0));
 perform khpos_private.timetable_rollover_scope(p_actor,p_school,p_campus,p_source,p_target);
 if not khpos_private.ops_academic_can_plan(p_actor,p_school) then raise exception 'Academic planning authority required.' using errcode='42501'; end if;
 select * into prior from khpos_private.simple_term_setup_receipts where school_id=p_school and request_id=p_request;
 if found then
  if (prior.actor_id,prior.campus_id,prior.source_term,prior.target_term,prior.preview_token) is distinct from (p_actor,p_campus,p_source,p_target,p_token) or prior.result->>'kind' is distinct from 'complete_timetable' then raise exception 'Request already used.' using errcode='22023'; end if;
  return prior.result;
 end if;
 perform 1 from public.khpos_ops_academic_delivery_streams s where s.organisation_id=p_school and s.term_id in (p_source,p_target) for update;
 perform 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id where r.organisation_id=p_school for share of a,r;
 perform 1 from public.organisation_memberships m where m.organisation_id=p_school for share;
 perform 1 from public.khpos_ops_staff st where st.organisation_id=p_school for share;
 perform 1 from public.khpos_ops_units u where u.organisation_id=p_school for share;
 perform 1 from public.khpos_class_subject_catalog c where c.organisation_id=p_school for share;
 perform 1 from public.khpos_ops_class_periods p where p.organisation_id=p_school for share;
 preview:=public.khpos_complete_term_timetable_preview(p_actor,p_school,p_campus,p_source,p_target);
 if preview->>'token' is distinct from p_token then raise exception 'Timetable changed. Refresh the preview.' using errcode='22023'; end if;
 select greatest(1,least(24,ceil((end_date-start_date+1)/7.0)::int)) into weeks from public.khpos_ops_academic_terms where id=p_target;
 for entry in select r from jsonb_array_elements(preview->'rows') r where r->>'status'='ready' loop
  select * into old from public.khpos_ops_academic_delivery_streams where id=(entry->>'sourceStream')::uuid and organisation_id=p_school and campus_id=p_campus and term_id=p_source;
  select * into period from public.khpos_ops_class_periods where id=(entry->>'sourceId')::uuid and stream_id=old.id and organisation_id=p_school and is_active;
  if period.id is null then raise exception 'Source changed.' using errcode='22023'; end if;
  select * into dest from public.khpos_ops_academic_delivery_streams where organisation_id=p_school and campus_id=p_campus and term_id=p_target
   and lower(class_label)=lower(entry->>'class') and lower(coalesce(section_label,''))=lower(entry->>'section') and lower(subject_label)=lower(entry->>'subject');
  if dest.id is null then
   target_id:=public.khpos_ops_create_academic_stream_server(p_actor,p_school,p_target,p_campus,old.unit_id,entry->>'class',entry->>'section',entry->>'subject',old.subject_code,old.teacher_assignment_id,'manual','[Pending approved new-term scheme]',null,'Operational timetable reused; not published',weeks);
   created:=created+1;
   select * into dest from public.khpos_ops_academic_delivery_streams where id=target_id;
  end if;
  if (dest.teacher_assignment_id,dest.unit_id,dest.subject_code) is distinct from (old.teacher_assignment_id,old.unit_id,old.subject_code) then raise exception 'Destination assignment changed.' using errcode='22023'; end if;
  if dest.status='draft' and not khpos_private.is_schedule_prepared(dest.id) then
   insert into khpos_private.prepared_term_streams(stream_id,school_id,campus_id,term_id,source_stream_id,teacher_assignment_id,unit_id,class_label,section_label,subject_label,subject_code,prepared_by)
   values(dest.id,p_school,p_campus,p_target,old.id,dest.teacher_assignment_id,dest.unit_id,dest.class_label,dest.section_label,dest.subject_label,dest.subject_code,p_actor);
   if not khpos_private.is_schedule_prepared(dest.id) then raise exception 'Destination operational assignment unavailable.' using errcode='22023'; end if;
  end if;
  insert into public.khpos_ops_class_periods(organisation_id,stream_id,weekday,starts_at,ends_at,room_label,created_by,teaching_group_kind,teaching_group_label,parallel_block_label,parallel_verified,parallel_verified_by,parallel_verified_at)
  values(p_school,dest.id,period.weekday,period.starts_at,period.ends_at,period.room_label,p_actor,period.teaching_group_kind,period.teaching_group_label,period.parallel_block_label,period.parallel_verified,
   case when period.parallel_verified then p_actor else null end,case when period.parallel_verified then clock_timestamp() else null end);
  copied:=copied+1;
 end loop;
 result:=public.khpos_complete_term_timetable_preview(p_actor,p_school,p_campus,p_source,p_target)
   ||jsonb_build_object('kind','complete_timetable','copiedSlots',copied,'createdAssignments',created,'requestId',p_request);
 if (result->>'already')::int < (preview->>'already')::int+copied then raise exception 'Timetable was not completely carried forward.' using errcode='22023'; end if;
 insert into khpos_private.simple_term_setup_receipts(school_id,campus_id,source_term,target_term,request_id,actor_id,preview_token,result)
 values(p_school,p_campus,p_source,p_target,p_request,p_actor,p_token,result);
 return result;
end $$;
revoke all on function public.khpos_complete_term_timetable_preview(uuid,uuid,uuid,uuid,uuid),public.khpos_complete_term_timetable_apply(uuid,uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.khpos_complete_term_timetable_preview(uuid,uuid,uuid,uuid,uuid),public.khpos_complete_term_timetable_apply(uuid,uuid,uuid,uuid,uuid,uuid,text) to service_role;
