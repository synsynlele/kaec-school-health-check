-- Scoped network appointments and campus supervision; no implicit ownership or school-data access.
create table public.kaec_hq_network_leads (
  id uuid primary key default gen_random_uuid(),
  network_key text not null unique check(network_key in ('kns','partners')),
  leader_user_id uuid references public.kaec_hq_members(user_id) on delete restrict,
  authority_reference text not null default '' check(char_length(authority_reference)<=240),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  check(leader_user_id is null or (length(trim(authority_reference))>=6 and updated_by is not null))
);
insert into public.kaec_hq_network_leads(network_key) values ('kns'),('partners');
create table public.kaec_hq_kns_portfolios (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete restrict,
  campus_id uuid not null unique references public.khpos_ops_campuses(id) on delete restrict,
  authority_reference text not null check(length(trim(authority_reference)) between 6 and 240),
  representative_user_id uuid references public.kaec_hq_members(user_id) on delete restrict,
  active boolean not null default true,
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);
create index on public.kaec_hq_kns_portfolios(organisation_id);
create index on public.kaec_hq_kns_portfolios(representative_user_id);
create index on public.kaec_hq_network_leads(leader_user_id);
alter table public.kaec_hq_network_leads enable row level security;
alter table public.kaec_hq_kns_portfolios enable row level security;
revoke all on public.kaec_hq_network_leads,public.kaec_hq_kns_portfolios from public,anon,authenticated;
grant select,insert,update on public.kaec_hq_network_leads,public.kaec_hq_kns_portfolios to service_role;
create trigger kaec_hq_audit_network_lead after update on public.kaec_hq_network_leads
 for each row execute function public.kaec_hq_audit_school_execution();
create trigger kaec_hq_audit_kns_portfolio after insert or update on public.kaec_hq_kns_portfolios
 for each row execute function public.kaec_hq_audit_school_execution();

-- Keep the two ownership/contract classifications distinct even under concurrent setup.
create function public.kaec_hq_guard_partner_network_boundary() returns trigger
 language plpgsql set search_path=public,pg_temp as $$
begin
 perform 1 from public.organisations where id=new.organisation_id for update;
 if exists(select 1 from public.kaec_hq_kns_portfolios where organisation_id=new.organisation_id and active) then
   raise exception 'KNS campus organisations cannot be registered as independent partner schools.';
 end if;
 return new;
end;
$$;
create trigger kaec_hq_partner_network_boundary before insert or update of organisation_id on public.kaec_hq_school_engagements
 for each row execute function public.kaec_hq_guard_partner_network_boundary();
revoke all on function public.kaec_hq_guard_partner_network_boundary() from public,anon,authenticated;

create function public.kaec_hq_network_snapshot(p_actor uuid,p_email text) returns jsonb
 language plpgsql stable set search_path=public,pg_temp as $$
declare v_role text; v_vision boolean; v_kns boolean; v_partners boolean;
begin
 select role into v_role from public.kaec_hq_members where user_id=p_actor and status='active' and lower(email)=lower(p_email);
 v_vision:=coalesce(v_role='vision_custodian',false);
 v_kns:=v_vision or (coalesce(v_role='team_member',false) and exists(select 1 from public.kaec_hq_network_leads where network_key='kns' and leader_user_id=p_actor));
 v_partners:=v_vision or (coalesce(v_role='team_member',false) and exists(select 1 from public.kaec_hq_network_leads where network_key='partners' and leader_user_id=p_actor));
 if not (v_kns or v_partners or coalesce(v_role='school_pathfinder',false)) then
   raise exception 'No active network appointment.' using errcode='42501';
 end if;
 return jsonb_build_object(
  'viewer',jsonb_build_object('role',v_role),'vision',v_vision,'knsLead',v_kns,'partnerLead',v_partners,
  'leads',coalesce((select jsonb_agg(jsonb_build_object('network',l.network_key,'leaderId',m.user_id,'leaderName',m.display_name,'reference',case when v_vision then l.authority_reference else '' end))
    from public.kaec_hq_network_leads l left join public.kaec_hq_members m on m.user_id=l.leader_user_id and m.status='active' and m.role='team_member'
    where (l.network_key='kns' and v_kns) or (l.network_key='partners' and v_partners)),'[]'::jsonb),
  'kns',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'school',o.name,'campus',c.name,'active',p.active,'pathfinderId',m.user_id,'pathfinderName',m.display_name,'updatedAt',p.updated_at) order by o.name,c.name)
    from public.kaec_hq_kns_portfolios p join public.organisations o on o.id=p.organisation_id
    join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=o.id
    left join public.kaec_hq_members m on m.user_id=p.representative_user_id and m.status='active' and m.role='school_pathfinder'
    where v_vision or (p.active and c.status='active' and o.status='active' and (v_kns or (v_role='school_pathfinder' and m.user_id=p_actor)))),'[]'::jsonb),
  'partners',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'school',o.name,'pathfinderId',m.user_id,'pathfinderName',m.display_name,'updatedAt',e.updated_at,
    'open', (select count(*) from public.kaec_hq_school_commitments k where k.engagement_id=e.id and k.status not in ('verified','cancelled')),
    'blocked',(select count(*) from public.kaec_hq_school_commitments k where k.engagement_id=e.id and k.status='blocked'),
    'awaitingReview',(select count(*) from public.kaec_hq_school_commitments k where k.engagement_id=e.id and k.status='evidence_submitted')) order by o.name)
    from public.kaec_hq_school_engagements e join public.organisations o on o.id=e.organisation_id
    left join public.kaec_hq_members m on m.user_id=e.representative_user_id and m.status='active'
    where e.engagement_status='active' and e.contract_verified_at is not null and o.status='active' and o.partner_status='active'
      and 'khpos_core'=any(o.partner_entitlements)
      and not exists(select 1 from public.kaec_hq_kns_portfolios p where p.organisation_id=o.id and p.active)
      and (v_partners or (v_role='school_pathfinder' and m.user_id=p_actor))),'[]'::jsonb),
  'people',case when v_kns or v_partners then coalesce((select jsonb_agg(jsonb_build_object('id',user_id,'name',display_name,'role',role) order by display_name)
      from public.kaec_hq_members where status='active' and (role='school_pathfinder' or (v_vision and role='team_member'))),'[]'::jsonb) else '[]'::jsonb end,
  'campuses',case when v_vision then coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'school',o.name) order by o.name,c.name)
    from public.khpos_ops_campuses c join public.organisations o on o.id=c.organisation_id
    where c.status='active' and o.status='active' and not exists(select 1 from public.kaec_hq_school_engagements e where e.organisation_id=o.id)
    and not exists(select 1 from public.kaec_hq_kns_portfolios p where p.campus_id=c.id and p.active)),'[]'::jsonb) else '[]'::jsonb end
 );
end;
$$;

create function public.kaec_hq_network_action(p_actor uuid,p_email text,p_input jsonb) returns void
 language plpgsql set search_path=public,pg_temp as $$
declare v_role text; v_action text:=p_input->>'action'; v_network text; v_person uuid; v_id uuid; v_org uuid;
 v_ref text:=trim(coalesce(p_input->>'reference','')); v_expected timestamptz; v_count int;
begin
 select role into v_role from public.kaec_hq_members where user_id=p_actor and status='active' and lower(email)=lower(p_email) for share;
 if v_role is null then raise exception 'No active corporate appointment.' using errcode='42501'; end if;
 if v_action in ('set_leader','link_campus','deactivate_campus') then
   if v_role<>'vision_custodian' then raise exception 'Only the Vision Custodian may establish network authority.' using errcode='42501'; end if;
 end if;
 if v_action='set_leader' then
   v_network:=p_input->>'network';
   v_person:=nullif(p_input->>'personId','')::uuid;
   if v_network is null or v_network not in ('kns','partners') then raise exception 'Invalid network.'; end if;
   if v_person is not null then
     if not exists(select 1 from public.kaec_hq_members where user_id=v_person and status='active' and role='team_member') then
       raise exception 'Select an active scoped Team Member, not a broad corporate role.';
     end if;
     if length(v_ref)<6 or length(v_ref)>240 then raise exception 'An appointment authority reference is required.'; end if;
     if exists(select 1 from public.kaec_hq_network_leads where network_key<>v_network and leader_user_id=v_person) then
       raise exception 'Appoint distinct network leaders to preserve the boundary.';
     end if;
   end if;
   -- Serialize the two appointments to avoid cross-network double appointment races.
   lock table public.kaec_hq_network_leads in share row exclusive mode;
   if v_person is not null and exists(select 1 from public.kaec_hq_network_leads where network_key<>v_network and leader_user_id=v_person) then
     raise exception 'Appoint distinct network leaders.';
   end if;
   update public.kaec_hq_network_leads set leader_user_id=v_person,authority_reference=case when v_person is null then '' else v_ref end,updated_by=p_actor,updated_at=now() where network_key=v_network;
 elsif v_action='link_campus' then
   v_id:=(p_input->>'campusId')::uuid;
   if length(v_ref)<6 or length(v_ref)>240 then raise exception 'A documented KNS authority reference is required.'; end if;
   select organisation_id into v_org from public.khpos_ops_campuses where id=v_id and status='active' for share;
   if v_org is null then raise exception 'Select an active registered campus.'; end if;
   perform 1 from public.organisations where id=v_org and status='active' for update;
   if not found then raise exception 'School is not active.'; end if;
   if exists(select 1 from public.kaec_hq_school_engagements where organisation_id=v_org) then raise exception 'Existing partner engagement prevents KNS classification.'; end if;
   insert into public.kaec_hq_kns_portfolios(organisation_id,campus_id,authority_reference,updated_by)
     values(v_org,v_id,v_ref,p_actor)
     on conflict(campus_id) do update set active=true,authority_reference=excluded.authority_reference,representative_user_id=null,updated_by=p_actor,updated_at=now()
     where not kaec_hq_kns_portfolios.active;
   if not found then raise exception 'Campus is already linked.'; end if;
 elsif v_action='deactivate_campus' then
   v_id:=(p_input->>'id')::uuid; v_expected:=(p_input->>'updatedAt')::timestamptz;
   update public.kaec_hq_kns_portfolios set active=false,representative_user_id=null,updated_by=p_actor,updated_at=now()
     where id=v_id and active and updated_at=v_expected;
   if not found then raise exception 'Campus changed; refresh and retry.'; end if;
 elsif v_action in ('assign_kns','assign_partner') then
   v_network:=case when v_action='assign_kns' then 'kns' else 'partners' end;
   if v_role<>'vision_custodian' then
     if v_role<>'team_member' then raise exception 'Assignment outside your network.' using errcode='42501'; end if;
     perform 1 from public.kaec_hq_network_leads where network_key=v_network and leader_user_id=p_actor for share;
     if not found then raise exception 'Assignment outside your network.' using errcode='42501'; end if;
   end if;
   v_person:=nullif(p_input->>'personId','')::uuid;
   if v_person is not null then
     perform 1 from public.kaec_hq_members where user_id=v_person and status='active' and role='school_pathfinder' for share;
     if not found then raise exception 'Select an active School Pathfinder.'; end if;
   end if;
   v_id:=(p_input->>'id')::uuid; v_expected:=(p_input->>'updatedAt')::timestamptz;
   if v_network='kns' then
     update public.kaec_hq_kns_portfolios p set representative_user_id=v_person,updated_by=p_actor,updated_at=now()
       where p.id=v_id and p.active and p.updated_at=v_expected and exists(select 1 from public.khpos_ops_campuses c join public.organisations o on o.id=c.organisation_id where c.id=p.campus_id and c.organisation_id=p.organisation_id and c.status='active' and o.status='active');
   else
     if v_person is null then raise exception 'An active partner agreement must retain an appointed representative.'; end if;
     update public.kaec_hq_school_engagements e set representative_user_id=v_person,updated_by=p_actor,updated_at=now()
       where e.id=v_id and e.engagement_status='active' and e.contract_verified_at is not null and e.updated_at=v_expected
       and exists(select 1 from public.organisations o where o.id=e.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements))
       and not exists(select 1 from public.kaec_hq_kns_portfolios p where p.organisation_id=e.organisation_id and p.active);
   end if;
   get diagnostics v_count=row_count;
   if v_count<>1 then raise exception 'Assignment unavailable or changed; refresh and retry.'; end if;
 else raise exception 'Unknown network action.';
 end if;
end;
$$;
revoke all on function public.kaec_hq_network_snapshot(uuid,text),public.kaec_hq_network_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.kaec_hq_network_snapshot(uuid,text),public.kaec_hq_network_action(uuid,text,jsonb) to service_role;
