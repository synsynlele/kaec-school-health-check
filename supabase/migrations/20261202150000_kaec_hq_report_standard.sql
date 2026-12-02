-- Versioned, curated report standard. No source-school data or permissions are cloned.
create table public.kaec_hq_report_standard (
 id uuid primary key default gen_random_uuid(),
 version int not null unique check(version=1),
 status text not null default 'draft' check(status in ('draft','approved','withdrawn')),
 authority_reference text not null default '',
 approved_by uuid references auth.users(id),
 approved_at timestamptz,
 updated_by uuid references auth.users(id),
 updated_at timestamptz not null default now(),
 check(status<>'approved' or (approved_by is not null and approved_at is not null and length(btrim(authority_reference)) between 6 and 240))
);
insert into public.kaec_hq_report_standard(version) values(1);
create table public.kaec_hq_report_standard_adoptions (
 id uuid primary key default gen_random_uuid(),
 standard_id uuid not null references public.kaec_hq_report_standard(id),
 portfolio_id uuid not null references public.kaec_hq_kns_portfolios(id),
 template_code text not null,
 report_type_id uuid references public.khpos_report_types(id) on delete set null,
 adopted_by uuid not null references auth.users(id),
 adopted_at timestamptz not null default now(),
 unique(standard_id,portfolio_id,template_code)
);
create index on public.kaec_hq_report_standard_adoptions(report_type_id);
create index on public.kaec_hq_report_standard_adoptions(portfolio_id);
alter table public.kaec_hq_report_standard enable row level security;
alter table public.kaec_hq_report_standard_adoptions enable row level security;
revoke all on public.kaec_hq_report_standard,public.kaec_hq_report_standard_adoptions from public,anon,authenticated;
grant select,update on public.kaec_hq_report_standard to service_role;
grant select,insert on public.kaec_hq_report_standard_adoptions to service_role;
create trigger kaec_hq_audit_report_standard after update on public.kaec_hq_report_standard for each row execute function public.kaec_hq_audit_school_execution();

create function public.kaec_hq_report_standard_templates()
returns table(code text,title text,owner_code text,reviewer_code text,instructions text,fields jsonb)
language sql immutable set search_path=public,pg_temp as $$
 values
 ('academic_weekly','KNS Weekly Academic Exception Review','ACADEMIC_INSPECTOR','SCHOOL_GUARDIAN',
 'Review existing academic records and identify only material exceptions and decisions. Do not duplicate attendance, marks or lesson records; use authorised references and anonymised summaries.',
 '[{"key":"exceptions","label":"Academic exceptions and underlying causes (or none)","type":"textarea","required":true},{"key":"recovery","label":"Recovery actions, owners and deadlines","type":"textarea","required":true},{"key":"support","label":"Leadership decision or support required","type":"textarea","required":false},{"key":"evidence","label":"Existing record references","type":"text","required":false}]'::jsonb),
 ('skills_weekly','KNS Weekly Skills & Builder Exception Review','SKILL_INSPECTOR','SCHOOL_GUARDIAN',
 'Review existing skills and Builder evidence; report meaningful deviations, corrective actions and support needed. Do not enter individual learner records here.',
 '[{"key":"exceptions","label":"Skills or Builder development exceptions (or none)","type":"textarea","required":true},{"key":"recovery","label":"Actions, owners and deadlines","type":"textarea","required":true},{"key":"support","label":"Resources or leadership decisions required","type":"textarea","required":false},{"key":"evidence","label":"Existing record references","type":"text","required":false}]'::jsonb),
 ('guardian_weekly','KNS Weekly Campus Leadership Exception Review','SCHOOL_GUARDIAN','SCHOOL_CUSTODIAN',
 'Summarise exceptions and reserved decisions based on existing school systems. Never duplicate financial transactions, safeguarding files or identifiable learner data. Use the immediate safeguarding route for urgent incidents.',
 '[{"key":"exceptions","label":"Critical operational exceptions (or none)","type":"textarea","required":true},{"key":"recovery","label":"Actions, owners and deadlines","type":"textarea","required":true},{"key":"decisions","label":"Decisions beyond delegated campus authority","type":"textarea","required":false},{"key":"evidence","label":"Existing record references","type":"text","required":false}]'::jsonb)
$$;

create function public.kaec_hq_report_standard_snapshot(p_actor uuid,p_email text,p_org uuid)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare v_standard public.kaec_hq_report_standard%rowtype; v_hq boolean; v_campuses jsonb; v_institutional jsonb;
begin
 select * into v_standard from public.kaec_hq_report_standard where version=1;
 if p_org is null then
   select coalesce((select a.network_lead from public.kaec_hq_launch_scope(p_actor,p_email) a),false) into v_hq;
   if not v_hq then raise exception 'KNS network leadership required.' using errcode='42501'; end if;
   v_campuses:='[]'::jsonb;
 else
   v_hq:=false;
   select coalesce(jsonb_agg(jsonb_build_object('id',a.portfolio_id,'name',a.campus_name,
    'adoptions',coalesce((select jsonb_agg(jsonb_build_object('code',d.template_code,'reportTypeId',d.report_type_id,'status',t.status)) from public.kaec_hq_report_standard_adoptions d left join public.khpos_report_types t on t.id=d.report_type_id where d.standard_id=v_standard.id and d.portfolio_id=a.portfolio_id),'[]'::jsonb)) order by a.campus_name),'[]'::jsonb)
   into v_campuses from public.kaec_hq_kns_access(p_actor,p_email,p_org) a where a.school_guardian;
 end if;
 -- Institutional controls already have a versioned standard and governed adoption path.
 -- Show real release and installation metadata, not a new replica or implied approval.
 select coalesce(jsonb_agg(jsonb_build_object('schoolId',sc.organisation_id,'school',sc.school_name,
 'release',case when rel.id is null then null else jsonb_build_object('code',rel.code,'version',rel.version,'name',rel.name) end,
 'installation',case when i.id is null then null else jsonb_build_object('status',i.status,'adoptedAt',i.adopted_at) end,
 'sourceSchool',rel.source_organisation_id=sc.organisation_id
 ) order by sc.school_name),'[]'::jsonb) into v_institutional
 from (select distinct a.organisation_id,a.school_name from public.kaec_hq_kns_access(p_actor,p_email,p_org) a
 where (p_org is null and v_hq and a.network_lead) or (p_org is not null and a.school_guardian)) sc
 left join public.khpos_standard_releases rel on rel.status='active'
 left join public.khpos_standard_installations i on i.release_id=rel.id and i.organisation_id=sc.organisation_id;
 return jsonb_build_object('institutionalStandards',v_institutional,'standard',jsonb_build_object('version',v_standard.version,'status',v_standard.status,'updatedAt',v_standard.updated_at,
 'reference',case when v_hq then v_standard.authority_reference else '' end),
 'canApprove',v_hq and exists(select 1 from public.kaec_hq_launch_scope(p_actor,p_email) a where a.vision),
 'campuses',v_campuses,'templates',case when v_hq or jsonb_array_length(v_campuses)>0 then (select jsonb_agg(to_jsonb(t) order by t.code) from public.kaec_hq_report_standard_templates() t) else '[]'::jsonb end);
end;
$$;

create function public.kaec_hq_report_standard_action(p_actor uuid,p_email text,p_org uuid,p_input jsonb,p_aal text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare s public.kaec_hq_report_standard%rowtype; a record; t record; v_action text:=p_input->>'action'; v_ref text:=btrim(coalesce(p_input->>'reference',''));
 v_portfolio uuid; v_owner uuid; v_reviewer uuid; v_report uuid; v_date date;
begin
 select * into s from public.kaec_hq_report_standard where version=1 for update;
 if v_action in ('approve','withdraw') then
   if p_org is not null or p_aal is distinct from 'aal2' or not exists(select 1 from public.kaec_hq_launch_scope(p_actor,p_email) x where x.vision) then raise exception 'Vision Custodian with MFA required.' using errcode='42501'; end if;
   if s.updated_at is distinct from (p_input->>'updatedAt')::timestamptz then raise exception 'Standard changed; refresh and retry.'; end if;
   if length(v_ref) not between 6 and 240 then raise exception 'Document the approval or withdrawal decision.'; end if;
   update public.kaec_hq_report_standard set status=case when v_action='approve' then 'approved' else 'withdrawn' end,authority_reference=v_ref,
   approved_by=case when v_action='approve' then p_actor else approved_by end,approved_at=case when v_action='approve' then now() else approved_at end,updated_by=p_actor,updated_at=clock_timestamp() where id=s.id;
 elsif v_action='adopt' then
   if p_org is null or s.status<>'approved' then raise exception 'A school-scoped adoption of an approved standard is required.' using errcode='42501'; end if;
   v_portfolio:=(p_input->>'portfolioId')::uuid;
   perform 1 from public.kaec_hq_kns_portfolios where id=v_portfolio and active for update;
   select * into a from public.kaec_hq_kns_access(p_actor,p_email,p_org) x where x.portfolio_id=v_portfolio and x.school_guardian;
   if not found then raise exception 'Only an active School Guardian can adopt for their own campus.' using errcode='42501'; end if;
   select * into t from public.kaec_hq_report_standard_templates() x where x.code=p_input->>'templateCode';
   if not found then raise exception 'Unknown standard template.'; end if;
   if exists(select 1 from public.kaec_hq_report_standard_adoptions d where d.standard_id=s.id and d.portfolio_id=v_portfolio and d.template_code=t.code) then raise exception 'This template was already adopted. Manage its existing schedule in School Reports.'; end if;
   select r.id into v_owner from public.khpos_ops_roles r where r.organisation_id=p_org and r.code=t.owner_code and r.status='active';
   select r.id into v_reviewer from public.khpos_ops_roles r where r.organisation_id=p_org and r.code=t.reviewer_code and r.status='active';
   if v_owner is null or v_reviewer is null then raise exception 'Required local roles are missing. Configure them through the existing People workspace first.'; end if;
   if not exists(select 1 from public.khpos_ops_role_assignments o where o.role_id=v_owner and o.campus_id=a.campus_id and khpos_private.report_assignment_active(o.id,p_org)) or exists(select 1 from public.khpos_ops_role_assignments o where o.role_id=v_owner and o.campus_id=a.campus_id and khpos_private.report_assignment_active(o.id,p_org) and not exists(select 1 from public.khpos_ops_role_assignments r where r.role_id=v_reviewer and r.user_id<>o.user_id and (r.campus_id is null or r.campus_id=a.campus_id) and (r.unit_id is null or r.unit_id=o.unit_id) and khpos_private.report_assignment_active(r.id,p_org))) then raise exception 'Each active campus submitter needs an independent reviewer before adoption.'; end if;
   if exists(select 1 from public.khpos_report_types r where r.school_id=p_org and (r.campus_id=a.campus_id or r.campus_id is null) and lower(btrim(r.title))=lower(t.title) and r.status in ('active','paused')) then raise exception 'A matching schedule already exists. Review it rather than duplicate it.'; end if;
   v_date:=(p_input->>'startDate')::date;
   if v_date is null or v_date<=(now() at time zone 'Africa/Lagos')::date or v_date>(now() at time zone 'Africa/Lagos')::date+366 then raise exception 'Choose a future start date within one year.'; end if;
   -- Existing school reporting permission, audience validation, audit and recurrence engine remain authoritative.
   v_report:=public.khpos_report_action_server(p_actor,p_org,'type_save',jsonb_build_object('campusId',a.campus_id,'title',t.title,'instructions',t.instructions,
      'ownerRoleId',v_owner,'reviewerRoleId',v_reviewer,'cadence','weekly','intervalDays',14,'startDate',v_date,'dueDays',1,'dueTime','17:00','fields',t.fields,'audienceMode','all_role','note','KNS report standard v1 adoption'));
   insert into public.kaec_hq_report_standard_adoptions(standard_id,portfolio_id,template_code,report_type_id,adopted_by) values(s.id,v_portfolio,t.code,v_report,p_actor);
 else raise exception 'Unknown standard action.';
 end if;
end;
$$;
revoke all on function public.kaec_hq_report_standard_templates(),public.kaec_hq_report_standard_snapshot(uuid,text,uuid),public.kaec_hq_report_standard_action(uuid,text,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.kaec_hq_report_standard_templates(),public.kaec_hq_report_standard_snapshot(uuid,text,uuid),public.kaec_hq_report_standard_action(uuid,text,uuid,jsonb,text) to service_role;

-- Server-only invoker checks reuse the existing report assignment eligibility predicate.
grant usage on schema khpos_private to service_role;
grant execute on function khpos_private.report_assignment_active(uuid,uuid) to service_role;
