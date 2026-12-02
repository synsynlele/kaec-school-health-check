-- Campus-scoped oversight. Partner-school agreements remain unchanged.
create table public.kaec_hq_kns_supervision (
 id uuid primary key default gen_random_uuid(),
 portfolio_id uuid not null references public.kaec_hq_kns_portfolios(id) on delete restrict,
 kind text not null check(kind in ('visit','improvement','escalation')),
 title text not null check(length(btrim(title)) between 4 and 180),
 expectation text not null check(length(btrim(expectation)) between 10 and 2000),
 due_on date not null,
 priority text not null default 'normal' check(priority in ('normal','high','critical')),
 visit_mode text check(visit_mode in ('virtual','onsite')),
 visit_check_in_at timestamptz,
 visit_check_out_at timestamptz,
 visit_attendee uuid references auth.users(id),
 visit_check_in_evidence jsonb,
 visit_check_out_evidence jsonb,
 visit_reset_reason text not null default '' check(length(visit_reset_reason)<=1000),
 status text not null default 'open' check(status in ('open','submitted','returned','verified')),
 response_note text not null default '' check(length(response_note)<=2000),
 evidence_reference text not null default '' check(length(evidence_reference)<=500),
 submitted_by uuid references auth.users(id),
 submitted_at timestamptz,
 review_note text not null default '' check(length(review_note)<=1500),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 created_by uuid not null references auth.users(id),
 updated_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((kind='visit' and visit_mode is not null) or (kind<>'visit' and visit_mode is null)),
 check((visit_check_in_at is null and visit_attendee is null and visit_check_in_evidence is null and visit_check_out_at is null and visit_check_out_evidence is null) or
  (kind='visit' and visit_mode='onsite' and visit_check_in_at is not null and visit_attendee is not null and visit_check_in_evidence is not null and
   ((visit_check_out_at is null and visit_check_out_evidence is null) or (visit_check_out_at>=visit_check_in_at and visit_check_out_evidence is not null)))),
 check(not (kind='visit' and visit_mode='onsite' and status<>'open') or visit_check_out_at is not null),
 check(status not in ('submitted','verified','returned') or (submitted_by is not null and submitted_at is not null and length(btrim(evidence_reference))>=4)),
 check(status not in ('verified','returned') or (reviewed_by is not null and reviewed_at is not null and reviewed_by<>submitted_by))
);
create index on public.kaec_hq_kns_supervision(portfolio_id,status,due_on);
create index on public.kaec_hq_kns_supervision(portfolio_id,updated_at desc,id desc);
create index on public.kaec_hq_kns_supervision(created_by);
create index on public.kaec_hq_kns_supervision(submitted_by);
create index on public.kaec_hq_kns_supervision(reviewed_by);
alter table public.kaec_hq_kns_supervision enable row level security;
revoke all on public.kaec_hq_kns_supervision from public,anon,authenticated;
grant select,insert,update on public.kaec_hq_kns_supervision to service_role;
create trigger kaec_hq_audit_kns_supervision after insert or update on public.kaec_hq_kns_supervision
 for each row execute function public.kaec_hq_audit_school_execution();

create function public.kaec_hq_kns_access(p_actor uuid,p_email text,p_org uuid)
returns table(portfolio_id uuid,organisation_id uuid,campus_id uuid,school_name text,campus_name text,network_lead boolean,pathfinder boolean,school_guardian boolean)
language sql stable set search_path=public,pg_temp as $$
 with actor as (select role from public.kaec_hq_members where user_id=p_actor and status='active' and lower(email)=lower(p_email)),
 scoped as (
 select p.id,p.organisation_id,p.campus_id,o.name as school_name,c.name as campus_name,
   (exists(select 1 from actor where role='vision_custodian') or
    (exists(select 1 from actor where role='team_member') and exists(select 1 from public.kaec_hq_network_leads l where l.network_key='kns' and l.leader_user_id=p_actor))) as network_lead,
   (p.representative_user_id is not distinct from p_actor and exists(select 1 from actor where role='school_pathfinder')) as pathfinder,
   (exists(select 1 from public.organisation_memberships m where m.organisation_id=p.organisation_id and m.user_id=p_actor and m.status='active') and
    exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
      where a.user_id=p_actor and a.campus_id=p.campus_id and a.status='active' and a.start_date<=current_date and (a.end_date is null or a.end_date>=current_date)
      and r.organisation_id=p.organisation_id and r.code='SCHOOL_GUARDIAN' and r.status='active')) as school_guardian
 from public.kaec_hq_kns_portfolios p join public.organisations o on o.id=p.organisation_id
 join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=p.organisation_id
 where p.active and o.status='active' and c.status='active' and (p_org is null or p.organisation_id=p_org)
 )
 select s.id,s.organisation_id,s.campus_id,s.school_name,s.campus_name,s.network_lead,s.pathfinder,s.school_guardian from scoped s
 where (p_org is null and (s.network_lead or s.pathfinder or s.school_guardian)) or (p_org is not null and s.school_guardian)
$$;

create function public.kaec_hq_kns_supervision_snapshot(p_actor uuid,p_email text,p_org uuid,p_portfolio uuid,p_filter text default 'all',p_page int default 1,p_size int default 20)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $page$
declare v_selected uuid; v_total bigint; v_page int; v_size int;
begin
 select a.portfolio_id into v_selected from public.kaec_hq_kns_access(p_actor,p_email,p_org) a
 where p_portfolio is null or a.portfolio_id=p_portfolio order by a.school_name,a.campus_name limit 1;
 if p_portfolio is not null and v_selected is null then
   raise exception 'Campus supervision is outside your assignment.' using errcode='42501';
 end if;
 if p_filter is null or p_filter not in ('all','active','submitted','verified') or p_size is null or p_size not in (20,50,100) or p_page is null or p_page<1 then raise exception 'Invalid supervision page.'; end if;
 v_size:=p_size;
 select count(*) into v_total from public.kaec_hq_kns_supervision r where r.portfolio_id=v_selected and (p_filter='all' or (p_filter='active' and r.status<>'verified') or r.status=p_filter);
 v_page:=least(p_page,greatest(1,ceil(v_total::numeric/v_size)::int));
 return jsonb_build_object('page',v_page,'pageSize',v_size,'total',v_total,
 'campuses',coalesce((select jsonb_agg(to_jsonb(a) order by a.school_name,a.campus_name) from public.kaec_hq_kns_access(p_actor,p_email,p_org) a),'[]'::jsonb),
 'selected',v_selected,
 'records',coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id desc) from
   (select r.* from public.kaec_hq_kns_supervision r where r.portfolio_id=v_selected and (p_filter='all' or (p_filter='active' and r.status<>'verified') or r.status=p_filter) order by r.updated_at desc,r.id desc limit v_size offset ((v_page-1)::bigint*v_size)) x),'[]'::jsonb),
 'counts',jsonb_build_object('open',(select count(*) from public.kaec_hq_kns_supervision where portfolio_id=v_selected and status in ('open','returned')),
 'awaitingReview',(select count(*) from public.kaec_hq_kns_supervision where portfolio_id=v_selected and status='submitted'),
 'overdue',(select count(*) from public.kaec_hq_kns_supervision where portfolio_id=v_selected and status in ('open','returned') and due_on<current_date)),
 'capped',false);
end;
$page$;

create function public.kaec_hq_kns_supervision_action(p_actor uuid,p_email text,p_org uuid,p_input jsonb,p_aal text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare v_access record; v_record public.kaec_hq_kns_supervision%rowtype; v_portfolio uuid; v_action text:=p_input->>'action';
 v_kind text:=p_input->>'kind'; v_priority text:=coalesce(p_input->>'priority','normal');
 v_note text:=btrim(coalesce(p_input->>'note','')); v_evidence text:=btrim(coalesce(p_input->>'evidence','')); v_location jsonb;
begin
 v_portfolio:=(p_input->>'portfolioId')::uuid;
 -- Lock portfolio so a concurrent reassignment cannot authorise a stale write.
 perform 1 from public.kaec_hq_kns_portfolios where id=v_portfolio and active for update;
 if not found then raise exception 'Campus not active.' using errcode='42501'; end if;
 select * into v_access from public.kaec_hq_kns_access(p_actor,p_email,p_org) where portfolio_id=v_portfolio;
 if not found then raise exception 'Campus supervision is outside your assignment.' using errcode='42501'; end if;
 if v_action='create' then
   if v_kind not in ('visit','improvement','escalation') or v_kind is null then raise exception 'Select a supervision record type.'; end if;
   if v_kind='escalation' then
     if not v_access.school_guardian then raise exception 'Only the campus School Guardian may raise a direct escalation.' using errcode='42501'; end if;
   elsif not (v_access.network_lead or v_access.pathfinder) or p_org is not null then
     raise exception 'Only the assigned Pathfinder or KNS network leadership may schedule visits or improvement actions.' using errcode='42501';
   end if;
   if v_priority not in ('normal','high','critical') then raise exception 'Invalid priority.'; end if;
   if v_kind<>'escalation' and v_priority='critical' and p_aal is distinct from 'aal2' then raise exception 'Verify MFA for critical network assignments.' using errcode='42501'; end if;
   if nullif(p_input->>'dueOn','') is null or length(btrim(coalesce(p_input->>'title',''))) not between 4 and 180 or length(btrim(coalesce(p_input->>'expectation',''))) not between 10 and 2000 then
     raise exception 'Provide a title, meaningful details and a due date.';
   end if;
   if v_kind='visit' and coalesce(p_input->>'mode','') not in ('virtual','onsite') then raise exception 'Choose virtual or on-site visit.'; end if;
   insert into public.kaec_hq_kns_supervision(portfolio_id,kind,title,expectation,due_on,priority,visit_mode,created_by,updated_by)
    values(v_portfolio,v_kind,btrim(p_input->>'title'),btrim(p_input->>'expectation'),(p_input->>'dueOn')::date,
     v_priority,case when v_kind='visit' then p_input->>'mode' end,p_actor,p_actor);
 elsif v_action in ('submit','verify','return','check_in','check_out','reset_visit') then
   select * into v_record from public.kaec_hq_kns_supervision where id=(p_input->>'id')::uuid and portfolio_id=v_portfolio for update;
   if not found then raise exception 'Record is unavailable.' using errcode='42501'; end if;
   if v_record.updated_at is distinct from (p_input->>'updatedAt')::timestamptz then raise exception 'Record changed; refresh and retry.'; end if;
   if v_action in ('check_in','check_out','reset_visit') then
     if v_record.kind<>'visit' or v_record.visit_mode<>'onsite' or (v_record.status<>'open' and not (v_action='reset_visit' and v_record.status='returned')) or p_org is not null then raise exception 'Only open on-site visits accept attendance actions.' using errcode='42501'; end if;
     if v_action='reset_visit' then
       if not v_access.network_lead or p_aal is distinct from 'aal2' or length(v_note) not between 15 and 1000 then raise exception 'KNS leadership with MFA must document why attendance is being reset.' using errcode='42501'; end if;
       if (p_input->>'dueOn') is null or (p_input->>'dueOn')::date<(now() at time zone 'Africa/Lagos')::date then raise exception 'Choose today or a future visit date.'; end if;
       update public.kaec_hq_kns_supervision set due_on=(p_input->>'dueOn')::date,status='open',response_note='',evidence_reference='',submitted_by=null,submitted_at=null,review_note='',reviewed_by=null,reviewed_at=null,visit_check_in_at=null,visit_check_out_at=null,visit_attendee=null,visit_check_in_evidence=null,visit_check_out_evidence=null,visit_reset_reason=v_note,updated_by=p_actor,updated_at=clock_timestamp() where id=v_record.id;
     else
       if not v_access.pathfinder then raise exception 'Only the currently assigned Pathfinder may record visit attendance.' using errcode='42501'; end if;
       if v_action='check_in' and (v_record.visit_check_in_at is not null or v_record.due_on<>(now() at time zone 'Africa/Lagos')::date) then raise exception 'Check in once on the scheduled Nigeria school date.'; end if;
       if v_action='check_out' and (v_record.visit_check_in_at is null or v_record.visit_check_out_at is not null or v_record.visit_attendee is distinct from p_actor) then raise exception 'Check out only from your own active visit.'; end if;
       if jsonb_typeof(p_input->'location') is distinct from 'object' then raise exception 'Capture location or provide a location exception reason.'; end if;
       -- Reuse the server-side campus boundary evaluator. Retain only the result and accuracy,
       -- never precise coordinates or campus coordinates. Keep a bounded exception explanation.
       v_location:=public.khpos_attendance_location_evaluate_server(p_input->'location',v_access.campus_id);
       if v_location->>'status' is null or v_location->>'status'='not_recorded' then raise exception 'Capture location evidence first.'; end if;
       v_location:=jsonb_strip_nulls(jsonb_build_object('status',v_location->'status','accuracy',v_location->'accuracy','distance',v_location->'distance','radius',v_location->'radius','receivedAt',v_location->'receivedAt','capturedAt',v_location->'capturedAt','exceptionExplained',coalesce(length(v_location->>'reason')>=5,false),'exceptionReason',case when v_location->>'status' in ('denied','unavailable','timeout','unsupported') then v_location->'reason' end));
       if v_action='check_in' then
         update public.kaec_hq_kns_supervision set visit_check_in_at=clock_timestamp(),visit_attendee=p_actor,visit_check_in_evidence=v_location,updated_by=p_actor,updated_at=clock_timestamp() where id=v_record.id;
       else
         update public.kaec_hq_kns_supervision set visit_check_out_at=clock_timestamp(),visit_check_out_evidence=v_location,updated_by=p_actor,updated_at=clock_timestamp() where id=v_record.id;
       end if;
     end if;
   elsif v_action='submit' then
     if v_record.kind='visit' and v_record.visit_mode='onsite' and (v_record.visit_check_out_at is null or v_record.visit_attendee is distinct from p_actor) then raise exception 'The Pathfinder who checked in and out must submit the on-site visit outcome.' using errcode='42501'; end if;
     if v_record.status not in ('open','returned') then raise exception 'Only open or returned records can receive evidence.'; end if;
     if (v_record.kind='visit' and (not (v_access.pathfinder or v_access.network_lead) or p_org is not null))
       or (v_record.kind='improvement' and not v_access.school_guardian)
       or (v_record.kind='escalation' and (not (v_access.pathfinder or v_access.network_lead) or p_org is not null)) then
       raise exception 'Evidence must be submitted by the accountable role.' using errcode='42501';
     end if;
     if length(v_note) not between 10 and 2000 or length(v_evidence) not between 4 and 500 then raise exception 'Provide a meaningful outcome and evidence reference.'; end if;
     update public.kaec_hq_kns_supervision set status='submitted',response_note=v_note,evidence_reference=v_evidence,
       submitted_by=p_actor,submitted_at=now(),reviewed_by=null,reviewed_at=null,review_note='',updated_by=p_actor,updated_at=clock_timestamp() where id=v_record.id;
   else
     if not v_access.network_lead or v_access.school_guardian or p_org is not null or v_record.submitted_by=p_actor then
       raise exception 'Independent KNS network leadership must review this submission.' using errcode='42501';
     end if;
     if v_record.status<>'submitted' then raise exception 'Only submitted evidence may be reviewed.'; end if;
     if v_record.priority='critical' and p_aal is distinct from 'aal2' then raise exception 'Verify MFA for critical reviews.' using errcode='42501'; end if;
     if length(v_note) not between 10 and 1500 then raise exception 'Provide an independent review reason.'; end if;
     update public.kaec_hq_kns_supervision set status=case when v_action='verify' then 'verified' else 'returned' end,
       review_note=v_note,reviewed_by=p_actor,reviewed_at=now(),updated_by=p_actor,updated_at=clock_timestamp() where id=v_record.id;
   end if;
 else raise exception 'Unknown supervision action.';
 end if;
end;
$$;
revoke all on function public.kaec_hq_kns_access(uuid,text,uuid),public.kaec_hq_kns_supervision_snapshot(uuid,text,uuid,uuid,text,int,int),public.kaec_hq_kns_supervision_action(uuid,text,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.kaec_hq_kns_access(uuid,text,uuid),public.kaec_hq_kns_supervision_snapshot(uuid,text,uuid,uuid,text,int,int),public.kaec_hq_kns_supervision_action(uuid,text,uuid,jsonb,text) to service_role;
