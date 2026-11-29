-- First release: independent, school-scoped family directory. No authentication
-- accounts, secrets, or access privileges are created by registering a parent.
create table public.khpos_family_parents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id),
  campus_id uuid not null references public.khpos_ops_campuses(id),
  display_name text not null check(length(btrim(display_name)) between 1 and 120),
  email text check(length(email)<=254),
  phone text check(length(phone)<=32),
  alternate_phone text check(length(alternate_phone)<=32),
  preferred_channel text not null default 'phone' check(preferred_channel in ('phone','whatsapp','email','in_person')),
  active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organisation_id,id)
);
create table public.khpos_family_links (
  organisation_id uuid not null,
  parent_id uuid not null,
  learner_id uuid not null references public.khpos_ops_learner_anchors(id),
  relationship text not null check(relationship in ('mother','father','guardian','other')),
  primary_contact boolean not null default false,
  emergency_contact boolean not null default false,
  primary key(parent_id,learner_id),
  foreign key(organisation_id,parent_id) references public.khpos_family_parents(organisation_id,id)
);
create index khpos_family_parent_org on public.khpos_family_parents(organisation_id,active);
create index khpos_family_learner_lookup on public.khpos_family_links(organisation_id,learner_id);
alter table public.khpos_family_parents enable row level security;
alter table public.khpos_family_links enable row level security;
revoke all on public.khpos_family_parents,public.khpos_family_links from public,anon,authenticated;

create function khpos_private.family_campus_access(p_actor uuid,p_org uuid,p_campus uuid,p_manage boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select khpos_private.ops_hpd_has_membership(p_actor,p_org) and (
 khpos_private.ops_hpd_actor_has_role(p_actor,p_org,array['VISION_CUSTODIAN']::text[])
 or khpos_private.ops_culture_campus_access(p_actor,p_org,p_campus,p_manage))
$$;
revoke all on function khpos_private.family_campus_access(uuid,uuid,uuid,boolean) from public,anon,authenticated;
create function public.khpos_family_directory_server(p_actor uuid,p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_org) then raise exception 'Active school membership required.'; end if;
 return jsonb_build_object(
 'campuses',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'canManage',khpos_private.family_campus_access(p_actor,p_org,c.id,true)) order by c.name)
 from public.khpos_ops_campuses c where c.organisation_id=p_org and c.status='active' and khpos_private.family_campus_access(p_actor,p_org,c.id,false)),'[]'::jsonb),
 'learners',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.display_name,'campusId',l.campus_id,'classLabel',l.class_label) order by l.display_name)
 from public.khpos_ops_learner_anchors l where l.organisation_id=p_org and l.status='active' and khpos_private.family_campus_access(p_actor,p_org,l.campus_id,false)),'[]'::jsonb),
 'parents',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'campusId',p.campus_id,'active',p.active,
 'email',case when khpos_private.family_campus_access(p_actor,p_org,p.campus_id,true) then p.email end,
 'phone',case when khpos_private.family_campus_access(p_actor,p_org,p.campus_id,true) then p.phone end,
 'alternatePhone',case when khpos_private.family_campus_access(p_actor,p_org,p.campus_id,true) then p.alternate_phone end,
 'preferredChannel',p.preferred_channel,
 'canManage',khpos_private.family_campus_access(p_actor,p_org,p.campus_id,true),
 'links',coalesce((select jsonb_agg(jsonb_build_object('learnerId',l.learner_id,'relationship',l.relationship,'primaryContact',l.primary_contact,'emergencyContact',l.emergency_contact))
 from public.khpos_family_links l join public.khpos_ops_learner_anchors a on a.id=l.learner_id
 where l.parent_id=p.id and l.organisation_id=p_org and a.organisation_id=p_org and khpos_private.family_campus_access(p_actor,p_org,a.campus_id,false)),'[]'::jsonb))
 order by p.display_name,p.id) from public.khpos_family_parents p
 where p.organisation_id=p_org and khpos_private.family_campus_access(p_actor,p_org,p.campus_id,false)
 and (p.active or khpos_private.family_campus_access(p_actor,p_org,p.campus_id,true))),'[]'::jsonb));
end $$;
revoke all on function public.khpos_family_directory_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_family_directory_server(uuid,uuid) to service_role;

create function public.khpos_family_save_server(p_actor uuid,p_org uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid:=nullif(p_input->>'id','')::uuid; cid uuid:=(p_input->>'campusId')::uuid;
 nm text:=btrim(coalesce(p_input->>'name','')); em text:=nullif(lower(btrim(p_input->>'email')),'');
 ph text:=nullif(regexp_replace(coalesce(p_input->>'phone',''),'[^0-9+]','','g'),'');
 alt text:=nullif(regexp_replace(coalesce(p_input->>'alternatePhone',''),'[^0-9+]','','g'),'');
 channel text:=coalesce(p_input->>'preferredChannel','phone');
 links jsonb:=p_input->'links'; item jsonb; lid uuid; rel text; existing public.khpos_family_parents;
begin
 if not exists(select 1 from public.khpos_ops_campuses where id=cid and organisation_id=p_org and status='active')
 or not khpos_private.family_campus_access(p_actor,p_org,cid,true) then raise exception 'Campus management access required.'; end if;
 if length(nm) not between 1 and 120 or coalesce(length(em),0)>254 or (em is not null and em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
 or coalesce(length(ph),0)>32 or coalesce(length(alt),0)>32 or channel not in ('phone','whatsapp','email','in_person')
 or jsonb_typeof(links) is distinct from 'array' or jsonb_array_length(links)>50 then raise exception 'Check parent details and learner links.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('family:'||p_org::text,0));
 if pid is not null then
 select * into existing from public.khpos_family_parents where id=pid and organisation_id=p_org for update;
 if not found or existing.campus_id<>cid then raise exception 'Parent unavailable in this campus.'; end if;
 end if;
 if exists(select 1 from public.khpos_family_parents p where p.organisation_id=p_org and p.id is distinct from pid
 and lower(p.display_name)=lower(nm) and ((em is not null and p.email=em) or (ph is not null and p.phone=ph))) then
 raise exception 'A matching parent already exists. Ask leadership to review the existing family record.'; end if;
 for item in select value from jsonb_array_elements(links) loop
 lid:=(item->>'learnerId')::uuid; rel:=item->>'relationship';
 if rel is null or rel not in ('mother','father','guardian','other') or not exists(select 1 from public.khpos_ops_learner_anchors where id=lid and organisation_id=p_org and campus_id=cid and status='active')
 then raise exception 'Choose active learners from the selected campus.'; end if;
 end loop;
 if pid is null then
 insert into public.khpos_family_parents(organisation_id,campus_id,display_name,email,phone,alternate_phone,preferred_channel,created_by)
 values(p_org,cid,nm,em,ph,alt,channel,p_actor) returning id into pid;
 else
 update public.khpos_family_parents set display_name=nm,email=em,phone=ph,alternate_phone=alt,preferred_channel=channel,
 active=coalesce((p_input->>'active')::boolean,active),updated_at=now() where id=pid;
 end if;
 -- Preserve archived learner relationships for historical records.
 delete from public.khpos_family_links l where l.parent_id=pid and l.organisation_id=p_org
 and exists(select 1 from public.khpos_ops_learner_anchors a where a.id=l.learner_id and a.status='active');
 for item in select value from jsonb_array_elements(links) loop
 insert into public.khpos_family_links(organisation_id,parent_id,learner_id,relationship,primary_contact,emergency_contact)
 values(p_org,pid,(item->>'learnerId')::uuid,item->>'relationship',coalesce((item->>'primaryContact')::boolean,false),coalesce((item->>'emergencyContact')::boolean,false))
 on conflict(parent_id,learner_id) do update set relationship=excluded.relationship,primary_contact=excluded.primary_contact,emergency_contact=excluded.emergency_contact;
 end loop;
 return public.khpos_family_directory_server(p_actor,p_org);
end $$;
revoke all on function public.khpos_family_save_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_family_save_server(uuid,uuid,jsonb) to service_role;

-- Store a durable reference while keeping the original display name snapshot.
alter table public.khpos_ops_parent_cases add column parent_id uuid references public.khpos_family_parents(id);
create index khpos_parent_case_parent on public.khpos_ops_parent_cases(parent_id);
create function khpos_private.attach_family_parent_case() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.khpos_family_parents;
begin
 if new.parent_reference like 'registry:%' then
 select * into p from public.khpos_family_parents where id=substring(new.parent_reference from 10)::uuid
 and organisation_id=new.organisation_id and campus_id=new.campus_id and active;
 if not found then raise exception 'Choose an active parent from this campus.'; end if;
 if new.learner_id is not null and not exists(select 1 from public.khpos_family_links l where l.organisation_id=new.organisation_id and l.parent_id=p.id and l.learner_id=new.learner_id)
 then raise exception 'Parent is not linked to this learner.'; end if;
 new.parent_id:=p.id; new.parent_reference:=p.display_name;
 end if;
 return new;
end $$;
revoke all on function khpos_private.attach_family_parent_case() from public,anon,authenticated;
create trigger attach_family_parent_case before insert on public.khpos_ops_parent_cases for each row execute function khpos_private.attach_family_parent_case();
