-- Versioned campus-launch checklist. A project is not a school account or approval to operate.
create table public.kaec_hq_launch_projects (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 4 and 160),
 target_open_on date not null,
 authority_reference text not null check(length(btrim(authority_reference)) between 6 and 240),
 template_version int not null default 1 check(template_version=1),
 pathfinder_user_id uuid references public.kaec_hq_members(user_id) on delete restrict,
 portfolio_id uuid unique references public.kaec_hq_kns_portfolios(id) on delete restrict,
 status text not null default 'preparing' check(status in ('preparing','certified','paused')),
 certification_note text not null default '',
 certified_by uuid references auth.users(id),
 certified_at timestamptz,
 created_by uuid not null references auth.users(id),
 updated_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(status<>'certified' or (certified_by is not null and certified_at is not null and portfolio_id is not null and length(btrim(certification_note))>=15))
);
create unique index kaec_hq_launch_project_name on public.kaec_hq_launch_projects(lower(btrim(name)));
create index on public.kaec_hq_launch_projects(pathfinder_user_id);
create table public.kaec_hq_launch_gates (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.kaec_hq_launch_projects(id) on delete restrict,
 gate_code text not null,
 sequence_no int not null,
 title text not null,
 requirement text not null,
 stage text not null,
 status text not null default 'pending' check(status in ('pending','submitted','returned','verified')),
 due_on date,
 evidence_reference text not null default '' check(length(evidence_reference)<=500),
 evidence_note text not null default '' check(length(evidence_note)<=2000),
 submitted_by uuid references auth.users(id),
 submitted_at timestamptz,
 review_note text not null default '' check(length(review_note)<=1500),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),
 unique(project_id,gate_code),
 unique(project_id,sequence_no),
 check(status='pending' or (submitted_by is not null and submitted_at is not null and length(btrim(evidence_reference))>=6)),
 check(status not in ('returned','verified') or (reviewed_by is not null and reviewed_at is not null and reviewed_by<>submitted_by))
);
create index on public.kaec_hq_launch_gates(project_id,status);
alter table public.kaec_hq_launch_projects enable row level security;
alter table public.kaec_hq_launch_gates enable row level security;
revoke all on public.kaec_hq_launch_projects,public.kaec_hq_launch_gates from public,anon,authenticated;
grant select,insert,update on public.kaec_hq_launch_projects,public.kaec_hq_launch_gates to service_role;
create trigger kaec_hq_audit_launch_project after insert or update on public.kaec_hq_launch_projects for each row execute function public.kaec_hq_audit_school_execution();
create trigger kaec_hq_audit_launch_gate after insert or update on public.kaec_hq_launch_gates for each row execute function public.kaec_hq_audit_school_execution();

create function public.kaec_hq_launch_scope(p_actor uuid,p_email text)
returns table(vision boolean,network_lead boolean,pathfinder boolean)
language sql stable set search_path=public,pg_temp as $$
 select m.role='vision_custodian',
 (m.role='vision_custodian' or (m.role='team_member' and exists(select 1 from public.kaec_hq_network_leads l where l.network_key='kns' and l.leader_user_id=p_actor))),
 m.role='school_pathfinder'
 from public.kaec_hq_members m where m.user_id=p_actor and m.status='active' and lower(m.email)=lower(p_email)
$$;

create function public.kaec_hq_launch_snapshot(p_actor uuid,p_email text,p_project uuid)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare a record; v_project uuid; v_projects jsonb;
begin
 select * into a from public.kaec_hq_launch_scope(p_actor,p_email);
 if not found or not (a.network_lead or a.pathfinder) then raise exception 'KNS launch appointment required.' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'target_open_on',p.target_open_on,'status',p.status,'template_version',p.template_version,'pathfinder_user_id',p.pathfinder_user_id,
 'portfolio_id',p.portfolio_id,'updated_at',p.updated_at,'certification_note',p.certification_note,'certified_at',p.certified_at,
 'verified',(select count(*) from public.kaec_hq_launch_gates g where g.project_id=p.id and g.status='verified'),
 'total',(select count(*) from public.kaec_hq_launch_gates g where g.project_id=p.id)) order by p.target_open_on,p.name),'[]'::jsonb)
 into v_projects from public.kaec_hq_launch_projects p where a.network_lead or (a.pathfinder and p.pathfinder_user_id=p_actor);
 select (x->>'id')::uuid into v_project from jsonb_array_elements(v_projects) x where p_project is null or (x->>'id')::uuid=p_project limit 1;
 if p_project is not null and v_project is null then raise exception 'Launch project outside your assignment.' using errcode='42501'; end if;
 return jsonb_build_object('vision',a.vision,'networkLead',a.network_lead,'projects',v_projects,'selected',v_project,
 'gates',coalesce((select jsonb_agg(to_jsonb(g) order by g.sequence_no) from public.kaec_hq_launch_gates g where g.project_id=v_project),'[]'::jsonb),
 'pathfinders',case when a.network_lead then coalesce((select jsonb_agg(jsonb_build_object('id',user_id,'name',display_name) order by display_name) from public.kaec_hq_members where status='active' and role='school_pathfinder'),'[]'::jsonb) else '[]'::jsonb end,
 'campuses',case when a.vision then coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',o.name||' — '||c.name) order by o.name,c.name) from public.kaec_hq_kns_portfolios p join public.organisations o on o.id=p.organisation_id join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=o.id where p.active and o.status='active' and c.status='active' and not exists(select 1 from public.kaec_hq_launch_projects l where l.portfolio_id=p.id and l.id is distinct from v_project)),'[]'::jsonb) else '[]'::jsonb end);
end;
$$;

create function public.kaec_hq_launch_action(p_actor uuid,p_email text,p_input jsonb,p_aal text)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare a record; p public.kaec_hq_launch_projects%rowtype; g public.kaec_hq_launch_gates%rowtype;
 v_action text:=p_input->>'action'; v_project uuid; v_person uuid; v_portfolio uuid;
 v_note text:=btrim(coalesce(p_input->>'note','')); v_evidence text:=btrim(coalesce(p_input->>'evidence',''));
begin
 perform 1 from public.kaec_hq_members where user_id=p_actor and status='active' and lower(email)=lower(p_email) for share;
 perform 1 from public.kaec_hq_network_leads where network_key='kns' for share;
 select * into a from public.kaec_hq_launch_scope(p_actor,p_email);
 if not found or not (a.network_lead or a.pathfinder) then raise exception 'KNS launch appointment required.' using errcode='42501'; end if;
 if v_action='create' then
   if not a.vision or p_aal is distinct from 'aal2' then raise exception 'Vision Custodian with MFA must establish a launch project.' using errcode='42501'; end if;
   insert into public.kaec_hq_launch_projects(name,target_open_on,authority_reference,created_by,updated_by)
    values(btrim(p_input->>'name'),(p_input->>'targetDate')::date,btrim(p_input->>'reference'),p_actor,p_actor) returning id into v_project;
   insert into public.kaec_hq_launch_gates(project_id,gate_code,sequence_no,title,requirement,stage,updated_by)
    select v_project,x.code,x.seq,x.title,x.requirement,x.stage,p_actor from (values
     ('feasibility',1,'Market and feasibility','Approved demand assessment, local fee assumptions, enrolment projections and break-even budget.','Feasibility'),
     ('lease',2,'Legal and facility agreement','Verified lease/title, agreed access, payment terms and renewal protection.','Feasibility'),
     ('funding',3,'Startup funding and working capital','Approved capital budget, documented funding commitments and cash reserve plan; protect Igando.','Feasibility'),
     ('regulatory',4,'Regulatory and school approvals','Document actual site-specific government approvals and applicable compliance requirements.','Preparation'),
     ('guardian',5,'School Guardian appointment and certification','Document appointment, leadership assessment and handover; confirm successor coverage at source campus.','Leadership'),
     ('staff',6,'Recruitment and staff readiness','Approved staffing plan, verified recruitment and training completion.','Leadership'),
     ('facilities',7,'Facilities and safeguarding','Document facilities inspection, safeguarding, sanitation and emergency readiness.','Preparation'),
     ('admissions',8,'Admissions and enrolment viability','Document confirmed enrolment, parent orientation and viable fees.','Preparation'),
     ('curriculum',9,'HQLS, curriculum and assessment readiness','Verify approved curriculum, HQLS training, assessment standards and learning resources.','System replication'),
     ('systems',10,'KHP-OS and KSI configuration','Verify roles, reporting, policies, approved resources, curriculum, access and end-to-end tests. Never copy another school’s private records.','System replication'),
     ('simulation',11,'Mock school week','Evidence of the five-day school simulation, attendance, lessons, finance, parent communications and incident handling.','Certification'),
     ('igando',12,'Model campus protection','Verify staffing continuity, protected finances and no disruption to the source campus.','Certification')
    ) x(code,seq,title,requirement,stage);
   return v_project;
 end if;
 v_project:=(p_input->>'projectId')::uuid;
 select * into p from public.kaec_hq_launch_projects where id=v_project for update;
 if not found or not (a.network_lead or (a.pathfinder and p.pathfinder_user_id=p_actor)) then raise exception 'Launch project outside your assignment.' using errcode='42501'; end if;
 if v_action in ('assign','link','pause','resume','certify','retarget') then
   if not a.network_lead or p_aal is distinct from 'aal2' then raise exception 'KNS leadership with MFA required.' using errcode='42501'; end if;
   if p.updated_at is distinct from (p_input->>'updatedAt')::timestamptz then raise exception 'Project changed; refresh and retry.'; end if;
   if v_action='pause' then
     if length(v_note)<15 or length(v_note)>1500 then raise exception 'Document why the launch must be paused.'; end if;
     update public.kaec_hq_launch_projects set status='paused',certification_note=v_note,certified_by=null,certified_at=null,updated_by=p_actor,updated_at=clock_timestamp() where id=v_project;
   elsif v_action='resume' then
     if not a.vision or p.status<>'paused' then raise exception 'Vision Custodian must resume paused launch.' using errcode='42501'; end if;
     -- Recheck all gates after a pause; retain prior evidence and audit trail.
     update public.kaec_hq_launch_gates set status=case when status='verified' then 'submitted' else status end,reviewed_by=null,reviewed_at=null,review_note='',updated_by=p_actor,updated_at=clock_timestamp() where project_id=v_project and status='verified';
     update public.kaec_hq_launch_projects set status='preparing',certification_note='',updated_by=p_actor,updated_at=clock_timestamp() where id=v_project;
   else
     if p.status<>'preparing' then raise exception 'Only a preparing project may change.'; end if;
     if v_action='assign' then
       v_person:=nullif(p_input->>'personId','')::uuid;
       if v_person is not null and not exists(select 1 from public.kaec_hq_members where user_id=v_person and status='active' and role='school_pathfinder') then raise exception 'Select an active Pathfinder.'; end if;
       update public.kaec_hq_launch_projects set pathfinder_user_id=v_person,updated_by=p_actor,updated_at=clock_timestamp() where id=v_project;
     elsif v_action='link' then
       if not a.vision then raise exception 'Only Vision Custodian may link an existing KNS campus.' using errcode='42501'; end if;
       v_portfolio:=(p_input->>'portfolioId')::uuid;
       if not exists(select 1 from public.kaec_hq_kns_portfolios k join public.organisations o on o.id=k.organisation_id join public.khpos_ops_campuses c on c.id=k.campus_id and c.organisation_id=o.id where k.id=v_portfolio and k.active and o.status='active' and c.status='active') then raise exception 'Select an active registered KNS campus.'; end if;
       if p.portfolio_id is not null and p.portfolio_id<>v_portfolio then raise exception 'A linked campus cannot be silently replaced.'; end if;
       update public.kaec_hq_launch_projects set portfolio_id=v_portfolio,updated_by=p_actor,updated_at=clock_timestamp() where id=v_project;
     elsif v_action='retarget' then
       update public.kaec_hq_launch_projects set target_open_on=(p_input->>'targetDate')::date,updated_by=p_actor,updated_at=clock_timestamp() where id=v_project;
     elsif v_action='certify' then
       if not a.vision then raise exception 'Only Vision Custodian may certify opening readiness.' using errcode='42501'; end if;
       if length(v_note) not between 15 and 1500 then raise exception 'Document opening decision and authority.'; end if;
       if (select count(*) from public.kaec_hq_launch_gates where project_id=v_project and status='verified')<>12 or (select count(*) from public.kaec_hq_launch_gates where project_id=v_project)<>12 then raise exception 'All 12 gates must be independently verified.'; end if;
       if not exists(select 1 from public.kaec_hq_kns_portfolios k join public.organisations o on o.id=k.organisation_id join public.khpos_ops_campuses c on c.id=k.campus_id and c.organisation_id=o.id where k.id=p.portfolio_id and k.active and o.status='active' and c.status='active') then raise exception 'Link an active registered KNS campus first.'; end if;
       update public.kaec_hq_launch_projects set status='certified',certification_note=v_note,certified_by=p_actor,certified_at=now(),updated_by=p_actor,updated_at=clock_timestamp() where id=v_project;
     end if;
   end if;
 elsif v_action in ('submit','verify','return','set_due') then
   if p.status<>'preparing' then raise exception 'Only preparing projects accept gate changes.'; end if;
   select * into g from public.kaec_hq_launch_gates where id=(p_input->>'gateId')::uuid and project_id=v_project for update;
   if not found then raise exception 'Launch gate outside your assignment.' using errcode='42501'; end if;
   if g.updated_at is distinct from (p_input->>'updatedAt')::timestamptz then raise exception 'Gate changed; refresh and retry.'; end if;
   if v_action='set_due' then
     if not a.network_lead then raise exception 'Only KNS leadership sets milestone deadlines.' using errcode='42501'; end if;
     update public.kaec_hq_launch_gates set due_on=nullif(p_input->>'dueOn','')::date,updated_by=p_actor,updated_at=clock_timestamp() where id=g.id;
   elsif v_action='submit' then
     if g.status not in ('pending','returned') then raise exception 'Only pending or returned gates accept evidence.'; end if;
     if length(v_note) not between 15 and 2000 or length(v_evidence) not between 6 and 500 then raise exception 'Provide evidence reference and a meaningful outcome.'; end if;
     update public.kaec_hq_launch_gates set status='submitted',evidence_reference=v_evidence,evidence_note=v_note,submitted_by=p_actor,submitted_at=now(),review_note='',reviewed_by=null,reviewed_at=null,updated_by=p_actor,updated_at=clock_timestamp() where id=g.id;
   else
     if not a.network_lead or p_aal is distinct from 'aal2' or g.submitted_by=p_actor then raise exception 'Independent KNS leadership with MFA must review evidence.' using errcode='42501'; end if;
     if g.status<>'submitted' then raise exception 'Only submitted evidence can be reviewed.'; end if;
     if length(v_note) not between 15 and 1500 then raise exception 'Provide a meaningful review reason.'; end if;
     update public.kaec_hq_launch_gates set status=case when v_action='verify' then 'verified' else 'returned' end,review_note=v_note,reviewed_by=p_actor,reviewed_at=now(),updated_by=p_actor,updated_at=clock_timestamp() where id=g.id;
   end if;
 else raise exception 'Unknown launch action.';
 end if;
 return v_project;
end;
$$;
revoke all on function public.kaec_hq_launch_scope(uuid,text),public.kaec_hq_launch_snapshot(uuid,text,uuid),public.kaec_hq_launch_action(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.kaec_hq_launch_scope(uuid,text),public.kaec_hq_launch_snapshot(uuid,text,uuid),public.kaec_hq_launch_action(uuid,text,jsonb,text) to service_role;
