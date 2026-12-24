-- Term-specific governance only. The previous functions remain private and
-- callable solely through these guarded wrappers; existing records are untouched.
create function khpos_private.term_scope_allowed(actor uuid,school uuid,campus uuid,codes text[],allow_executive boolean,legacy_orgwide boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select khpos_private.ops_academic_has_membership(actor,school)
 and (campus is null or exists(select 1 from public.khpos_ops_campuses c where c.id=campus and c.organisation_id=school and c.status='active'))
 and ((allow_executive and coalesce(khpos_private.ops_academic_member_role(actor,school)='executive',false)) or exists(
  select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
  where a.user_id=actor and r.organisation_id=school and a.status='active' and r.status='active'
  and r.code=any(codes) and a.unit_id is null
  and a.start_date<=(now() at time zone 'Africa/Lagos')::date and (a.end_date is null or a.end_date>=(now() at time zone 'Africa/Lagos')::date)
  and (a.campus_id is null or a.campus_id=campus or (campus is null and legacy_orgwide
    and (select count(*) from public.khpos_ops_campuses c where c.organisation_id=school and c.status='active')=1
    and exists(select 1 from public.khpos_ops_campuses c where c.id=a.campus_id and c.organisation_id=school and c.status='active')))
 ))
$$;
create function khpos_private.term_require_scope(actor uuid,school uuid,campus uuid,codes text[],allow_executive boolean,legacy_orgwide boolean)
returns void language plpgsql set search_path='' as $$
begin
 if not coalesce(khpos_private.term_scope_allowed(actor,school,campus,codes,allow_executive,legacy_orgwide),false) then
  raise exception 'Your current appointment does not permit academic term management for this campus.' using errcode='42501';
 end if;
end $$;
create function khpos_private.term_scope_record(actor uuid,school uuid,term uuid,codes text[],allow_executive boolean)
returns public.khpos_ops_academic_terms language plpgsql set search_path='' as $$
declare t public.khpos_ops_academic_terms;
begin
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||school::text,0));
 select * into t from public.khpos_ops_academic_terms where id=term and organisation_id=school for update;
 if not found then raise exception 'Academic term is unavailable in this school.' using errcode='42501'; end if;
 perform khpos_private.term_require_scope(actor,school,t.campus_id,codes,allow_executive,true);
 return t;
end $$;
create function khpos_private.term_require_no_active_overlap(school uuid,campus uuid,term uuid)
returns void language plpgsql set search_path='' as $$
begin
 -- Several consumers interpret status=active without a date filter. Never
 -- activate a second effective term for the same campus, even with later dates.
 if exists(select 1 from public.khpos_ops_academic_terms t where t.organisation_id=school and t.id is distinct from term
  and t.status='active' and (campus is null or t.campus_id is null or t.campus_id=campus)) then
  raise exception 'Another effective academic term is still active. Close it through Academic Assurance before activating the next term.' using errcode='22023';
 end if;
end $$;
create function khpos_private.term_check_edit(actor uuid,school uuid,t public.khpos_ops_academic_terms,input jsonb)
returns void language plpgsql set search_path='' as $$
declare campus uuid:=nullif(input->>'campusId','')::uuid;
begin
 perform khpos_private.term_require_scope(actor,school,campus,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,campus is not distinct from t.campus_id);
 if exists(select 1 from public.khpos_finance_periods f where f.term_id=t.id)
  and (campus,btrim(input->>'sessionLabel'),btrim(input->>'termCode'),btrim(input->>'termName'),(input->>'startDate')::date,(input->>'endDate')::date)
  is distinct from (t.campus_id,t.session_label,t.term_code,t.term_name,t.start_date,t.end_date) then
  raise exception 'This term has linked finance records. Keep its identity and dates; create a separate next term.' using errcode='22023';
 end if;
 if t.status='active' then perform khpos_private.term_require_no_active_overlap(school,campus,t.id); end if;
end $$;
create function public.khpos_ops_academic_term_permissions_server(p_actor_user_id uuid,p_organisation_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('campusIds',coalesce((
  select jsonb_agg(c.id order by c.id) from public.khpos_ops_campuses c where c.organisation_id=p_organisation_id and c.status='active'
  and khpos_private.term_scope_allowed(p_actor_user_id,p_organisation_id,c.id,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,false)
 ),'[]'::jsonb),'organisationWide',khpos_private.term_scope_allowed(p_actor_user_id,p_organisation_id,null,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,false),
 'legacyOrganisationWide',khpos_private.term_scope_allowed(p_actor_user_id,p_organisation_id,null,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,true))
$$;
revoke all on function khpos_private.term_scope_allowed(uuid,uuid,uuid,text[],boolean,boolean),khpos_private.term_require_scope(uuid,uuid,uuid,text[],boolean,boolean),
 khpos_private.term_scope_record(uuid,uuid,uuid,text[],boolean),khpos_private.term_require_no_active_overlap(uuid,uuid,uuid),
 khpos_private.term_check_edit(uuid,uuid,public.khpos_ops_academic_terms,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.khpos_ops_academic_term_permissions_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_ops_academic_term_permissions_server(uuid,uuid) to service_role;

alter function public.khpos_ops_create_academic_term_server(uuid,uuid,uuid,text,text,text,date,date) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_create_academic_term_server(uuid,uuid,uuid,text,text,text,date,date) from public,anon,authenticated,service_role;
create function public.khpos_ops_create_academic_term_server(p_actor_user_id uuid,p_organisation_id uuid,p_campus_id uuid,p_session_label text,p_term_code text,p_term_name text,p_start_date date,p_end_date date)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('academic-term:'||p_organisation_id::text,0));
 perform khpos_private.term_require_scope(p_actor_user_id,p_organisation_id,p_campus_id,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true,false);

 return khpos_private.khpos_ops_create_academic_term_server(p_actor_user_id,p_organisation_id,p_campus_id,p_session_label,p_term_code,p_term_name,p_start_date,p_end_date);
end $$;
revoke all on function public.khpos_ops_create_academic_term_server(uuid,uuid,uuid,text,text,text,date,date) from public,anon,authenticated;
grant execute on function public.khpos_ops_create_academic_term_server(uuid,uuid,uuid,text,text,text,date,date) to service_role;

alter function public.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;
create function public.khpos_ops_academic_term_action_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_action text,p_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true);
 if p_action='activate' then perform khpos_private.term_require_no_active_overlap(p_organisation_id,t.campus_id,t.id); end if;

 perform khpos_private.khpos_ops_academic_term_action_server(p_actor_user_id,p_organisation_id,p_term_id,p_action,p_note);
end $$;
revoke all on function public.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.khpos_ops_academic_term_action_server(uuid,uuid,uuid,text,text) to service_role;

alter function public.khpos_ops_manage_academic_term_server(uuid,uuid,uuid,text,text,jsonb) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_manage_academic_term_server(uuid,uuid,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
create function public.khpos_ops_manage_academic_term_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_action text,p_reason text,p_input jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true);
 if p_action='edit' then perform khpos_private.term_check_edit(p_actor_user_id,p_organisation_id,t,p_input); end if;
 if p_action='restore' and t.status_before_archive='active' then
  perform khpos_private.term_require_no_active_overlap(p_organisation_id,t.campus_id,t.id);
 end if;
 if p_action in ('archive','remove') and exists(select 1 from public.khpos_finance_periods f where f.term_id=t.id) then
  raise exception 'Linked finance history must remain available. Close this term, do not archive or remove it.' using errcode='22023';
 end if;

 perform khpos_private.khpos_ops_manage_academic_term_server(p_actor_user_id,p_organisation_id,p_term_id,p_action,p_reason,p_input);
end $$;
revoke all on function public.khpos_ops_manage_academic_term_server(uuid,uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_ops_manage_academic_term_server(uuid,uuid,uuid,text,text,jsonb) to service_role;

alter function public.khpos_ops_update_academic_draft_term_server(uuid,uuid,uuid,jsonb) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_update_academic_draft_term_server(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
create function public.khpos_ops_update_academic_draft_term_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_input jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR'],true);
 perform khpos_private.term_check_edit(p_actor_user_id,p_organisation_id,t,p_input);

 perform khpos_private.khpos_ops_update_academic_draft_term_server(p_actor_user_id,p_organisation_id,p_term_id,p_input);
end $$;
revoke all on function public.khpos_ops_update_academic_draft_term_server(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_ops_update_academic_draft_term_server(uuid,uuid,uuid,jsonb) to service_role;

alter function public.khpos_ops_create_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_create_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
create function public.khpos_ops_create_academic_closeout_server(p_actor_user_id uuid,p_organisation_id uuid,p_term_id uuid,p_curriculum_summary text,p_assessment_summary text,p_learner_support_summary text,p_integrity_summary text,p_external_exam_summary text,p_lessons_summary text,p_carryover_reference text,p_evidence_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,p_term_id,array['ACADEMIC_INSPECTOR'],false);
 return khpos_private.khpos_ops_create_academic_closeout_server(p_actor_user_id,p_organisation_id,p_term_id,p_curriculum_summary,p_assessment_summary,p_learner_support_summary,p_integrity_summary,p_external_exam_summary,p_lessons_summary,p_carryover_reference,p_evidence_reference);
end $$;
revoke all on function public.khpos_ops_create_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.khpos_ops_create_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) to service_role;

alter function public.khpos_ops_update_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_update_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated,service_role;
create function public.khpos_ops_update_academic_closeout_server(p_actor_user_id uuid,p_organisation_id uuid,p_closeout_id uuid,p_curriculum_summary text,p_assessment_summary text,p_learner_support_summary text,p_integrity_summary text,p_external_exam_summary text,p_lessons_summary text,p_carryover_reference text,p_evidence_reference text)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 select c.term_id into term from public.khpos_ops_academic_closeouts c where c.id=p_closeout_id and c.organisation_id=p_organisation_id;
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,term,array['ACADEMIC_INSPECTOR'],false);
 perform khpos_private.khpos_ops_update_academic_closeout_server(p_actor_user_id,p_organisation_id,p_closeout_id,p_curriculum_summary,p_assessment_summary,p_learner_support_summary,p_integrity_summary,p_external_exam_summary,p_lessons_summary,p_carryover_reference,p_evidence_reference);
end $$;
revoke all on function public.khpos_ops_update_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.khpos_ops_update_academic_closeout_server(uuid,uuid,uuid,text,text,text,text,text,text,text,text) to service_role;

alter function public.khpos_ops_academic_closeout_action_server(uuid,uuid,uuid,text,text) set schema khpos_private;
revoke all on function khpos_private.khpos_ops_academic_closeout_action_server(uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;
create function public.khpos_ops_academic_closeout_action_server(p_actor_user_id uuid,p_organisation_id uuid,p_closeout_id uuid,p_action text,p_note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare t public.khpos_ops_academic_terms; term uuid;
begin
 select c.term_id into term from public.khpos_ops_academic_closeouts c where c.id=p_closeout_id and c.organisation_id=p_organisation_id;
 t:=khpos_private.term_scope_record(p_actor_user_id,p_organisation_id,term,
  case when p_action='submit' then array['ACADEMIC_INSPECTOR'] when p_action='cancel' then array['ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN'] else array['SCHOOL_GUARDIAN'] end,false);

 perform khpos_private.khpos_ops_academic_closeout_action_server(p_actor_user_id,p_organisation_id,p_closeout_id,p_action,p_note);
end $$;
revoke all on function public.khpos_ops_academic_closeout_action_server(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.khpos_ops_academic_closeout_action_server(uuid,uuid,uuid,text,text) to service_role;
