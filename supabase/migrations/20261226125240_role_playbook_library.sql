-- Role resources are separate from approved policies, role charters and SOPs.
-- The existing network appointment stays the source of cross-campus authority.
do $$
declare patch record; source text;
begin
 for patch in select * from (values
 ('public.kaec_hq_network_snapshot(uuid,text)', $a$coalesce(v_role='team_member',false)$a$, $a$(v_role is not null and v_role<>'vision_custodian')$a$),
 ('public.kaec_hq_network_snapshot(uuid,text)', $a$ and m.role='team_member'$a$, $a$ and m.role<>'vision_custodian'$a$),
 ('public.kaec_hq_network_action(uuid,text,jsonb)', $a$and role='team_member')$a$, $a$and role<>'vision_custodian')$a$),
 ('public.kaec_hq_network_action(uuid,text,jsonb)', $a$Select an active scoped Team Member, not a broad corporate role.$a$, $a$Select an active HQ member other than the Vision Custodian.$a$),
 ('public.kaec_hq_network_action(uuid,text,jsonb)', $a$     if v_role<>'team_member' then raise exception 'Assignment outside your network.' using errcode='42501'; end if;$a$, $a$     -- An explicit appointment, rather than primary HQ title, authorises this action.$a$),
 ('public.kaec_hq_kns_access(uuid,text,uuid)', $a$exists(select 1 from actor where role='team_member')$a$, $a$exists(select 1 from actor where role<>'vision_custodian')$a$),
 ('public.kaec_hq_launch_scope(uuid,text)', $a$m.role='team_member'$a$, $a$m.role<>'vision_custodian'$a$),
 ('public.kaec_hq_partner_lead_allowed(uuid,text)', $a$m.role='team_member'$a$, $a$m.role<>'vision_custodian'$a$)
 ) as p(signature, old_text, new_text)
 loop
   source:=pg_get_functiondef(patch.signature::regprocedure);
   if strpos(source,patch.old_text)=0 then raise exception 'Network appointment scope changed: %',patch.signature; end if;
   execute replace(source,patch.old_text,patch.new_text);
 end loop;
end $$;

create table public.khpos_role_playbook_organisations(
 organisation_id uuid primary key references public.organisations(id) on delete restrict,
 authority_reference text not null check(length(trim(authority_reference)) between 6 and 500),
 created_at timestamptz not null default now()
);
create table public.khpos_role_playbook_versions(
 id uuid primary key default gen_random_uuid(),
 code text not null check(code in ('NETWORK_GUARDIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR','SKILL_INSPECTOR','SECTIONAL_PROMOTER','TEACHER')),
 title text not null check(length(title) between 3 and 180),
 version text not null check(version ~ '^[0-9]{1,4}\.[0-9]{1,4}(\.[0-9]{1,4})?$'),
 status text not null check(status in ('published','superseded')),
 review_status text not null check(review_status in ('reference_draft','approved')),
 reading_text text not null check(length(reading_text) between 1 and 100000),
 pdf_name text not null check(length(pdf_name) between 1 and 180),
 word_name text not null check(length(word_name) between 1 and 180),
 published_by uuid references auth.users(id),
 published_at timestamptz not null default now(),
 unique(code,version)
);
create unique index khpos_role_playbook_one_current on public.khpos_role_playbook_versions(code) where status='published';
create table public.khpos_role_playbook_files(
 version_id uuid not null references public.khpos_role_playbook_versions(id) on delete restrict,
 format text not null check(format in ('pdf','docx')),
 data_base64 text not null check(length(data_base64) between 8 and 1800000),
 primary key(version_id,format)
);
create table public.khpos_role_playbook_acknowledgements(
 version_id uuid not null references public.khpos_role_playbook_versions(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete restrict,
 organisation_id uuid references public.organisations(id) on delete restrict,
 acknowledged_at timestamptz not null default now(),
 primary key(version_id,user_id)
);
alter table public.khpos_role_playbook_organisations enable row level security;
alter table public.khpos_role_playbook_versions enable row level security;
alter table public.khpos_role_playbook_files enable row level security;
alter table public.khpos_role_playbook_acknowledgements enable row level security;
revoke all on public.khpos_role_playbook_organisations, public.khpos_role_playbook_versions, public.khpos_role_playbook_files, public.khpos_role_playbook_acknowledgements from public,anon,authenticated;
grant select,insert,update on public.khpos_role_playbook_organisations, public.khpos_role_playbook_versions to service_role;
grant select,insert on public.khpos_role_playbook_files,public.khpos_role_playbook_acknowledgements to service_role;
-- User IDs and email are provided only by the token-verifying server.
create function public.khpos_role_playbook_scope(p_actor uuid,p_email text,p_org uuid)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare role_codes text[]:='{}'; hq_role text; manage boolean:=false; kns boolean:=false;
begin
 if p_actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if p_org is null then
  select role into hq_role from public.kaec_hq_members where user_id=p_actor and lower(email)=lower(p_email) and status='active';
  manage:=coalesce(hq_role='vision_custodian',false);
  if not (manage or (hq_role is not null and exists(select 1 from public.kaec_hq_network_leads where network_key='kns' and leader_user_id=p_actor))) then
   raise exception 'KNS network leadership appointment required' using errcode='42501';
  end if;
  role_codes:=array['NETWORK_GUARDIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR','SKILL_INSPECTOR','SECTIONAL_PROMOTER','TEACHER'];
 else
  if not exists(select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id
   where m.user_id=p_actor and m.organisation_id=p_org and m.status='active' and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)) then
   raise exception 'Active KHP-OS school membership required' using errcode='42501';
  end if;
  kns:=exists(select 1 from public.khpos_role_playbook_organisations where organisation_id=p_org)
       or exists(select 1 from public.kaec_hq_kns_portfolios where organisation_id=p_org and active);
  if kns then
   select coalesce(array_agg(distinct r.code),'{}'::text[]) into role_codes
   from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
   where a.user_id=p_actor and r.organisation_id=p_org and r.status='active' and a.status='active'
     and a.start_date<=current_date and (a.end_date is null or a.end_date>=current_date);
   if role_codes && array['SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','VISION_CUSTODIAN'] then
    role_codes:=array['SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR','SKILL_INSPECTOR','SECTIONAL_PROMOTER','TEACHER'];
   elsif 'ACADEMIC_INSPECTOR'=any(role_codes) then role_codes:=role_codes||array['SECTIONAL_PROMOTER','TEACHER'];
   elsif 'SECTIONAL_PROMOTER'=any(role_codes) then role_codes:=role_codes||array['TEACHER'];
   end if;
   role_codes:=array(select distinct c from unnest(role_codes) c where c in ('SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR','SKILL_INSPECTOR','SECTIONAL_PROMOTER','TEACHER'));
  end if;
 end if;
 return jsonb_build_object('codes',role_codes,'canManage',manage);
end $$;
create function public.khpos_role_playbook_ack(p_actor uuid,p_email text,p_org uuid,p_version uuid)
returns void language plpgsql set search_path=public,pg_temp as $$
declare scope jsonb; code_value text;
begin
 scope:=public.khpos_role_playbook_scope(p_actor,p_email,p_org);
 select code into code_value from public.khpos_role_playbook_versions where id=p_version and status='published' for share;
 if code_value is null or not (scope->'codes' ? code_value) then raise exception 'Playbook unavailable for this role' using errcode='42501'; end if;
 insert into public.khpos_role_playbook_acknowledgements(version_id,user_id,organisation_id) values(p_version,p_actor,p_org) on conflict do nothing;
end $$;
-- Atomic version promotion; previous editions and acknowledgements are retained.
create function public.khpos_role_playbook_publish(p_actor uuid,p_email text,p_aal text,p_code text,p_title text,p_version text,p_review text,p_reading text,p_pdf_name text,p_word_name text,p_pdf text,p_word text)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare new_id uuid;
begin
 if p_aal is distinct from 'aal2' or not (public.khpos_role_playbook_scope(p_actor,p_email,null)->>'canManage')::boolean then raise exception 'Vision Custodian with MFA required' using errcode='42501'; end if;
 lock table public.khpos_role_playbook_versions in share row exclusive mode;
 update public.khpos_role_playbook_versions set status='superseded' where code=p_code and status='published';
 insert into public.khpos_role_playbook_versions(code,title,version,status,review_status,reading_text,pdf_name,word_name,published_by)
 values(p_code,p_title,p_version,'published',p_review,p_reading,p_pdf_name,p_word_name,p_actor) returning id into new_id;
 insert into public.khpos_role_playbook_files values(new_id,'pdf',p_pdf),(new_id,'docx',p_word);
 return new_id;
end $$;
revoke all on function public.khpos_role_playbook_scope(uuid,text,uuid),public.khpos_role_playbook_ack(uuid,text,uuid,uuid),public.khpos_role_playbook_publish(uuid,text,text,text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.khpos_role_playbook_scope(uuid,text,uuid),public.khpos_role_playbook_ack(uuid,text,uuid,uuid),public.khpos_role_playbook_publish(uuid,text,text,text,text,text,text,text,text,text,text,text) to service_role;
