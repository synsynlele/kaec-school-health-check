-- Bidirectional, opt-in family data exchange. Never transfers account access.
create table public.khpos_family_shares (
 school_id uuid not null references public.organisations(id),
 workspace_id uuid not null,
 campus_id uuid not null references public.khpos_ops_campuses(id),
 enabled boolean not null default false,
 primary key(school_id,workspace_id,campus_id)
);
create table public.khpos_family_ksi_links (
 school_id uuid not null,
 workspace_id uuid not null,
 ksi_parent_id uuid not null,
 parent_id uuid not null,
 primary key(school_id,workspace_id,ksi_parent_id),
 unique(school_id,workspace_id,parent_id),
 foreign key(school_id,parent_id) references public.khpos_family_parents(organisation_id,id)
);
alter table public.khpos_family_shares enable row level security;
alter table public.khpos_family_ksi_links enable row level security;
revoke all on public.khpos_family_shares,public.khpos_family_ksi_links from public,anon,authenticated,service_role;

create function public.khpos_family_pair_server(p_school uuid,p_workspace uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.khpos_integrations i where i.organisation_id=p_school and i.provider='ksi' and i.status='active' and i.external_tenant_id=p_workspace::text)
$$;
revoke all on function public.khpos_family_pair_server(uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_family_pair_server(uuid,uuid) to service_role;

-- Cross-platform previews expose school-wide family data. Require management
-- access to every active campus, not merely a teacher or one campus manager.
create function public.khpos_family_sync_scope_server(p_actor uuid,p_school uuid,p_campus uuid,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid; enabled boolean;
begin
 if not khpos_private.family_campus_access(p_actor,p_school,p_campus,true)
 or not exists(select 1 from public.khpos_ops_campuses c where c.id=p_campus and c.organisation_id=p_school and c.status='active')
 or exists(select 1 from public.khpos_ops_campuses c where c.organisation_id=p_school and c.status='active'
 and not khpos_private.family_campus_access(p_actor,p_school,c.id,true)) then
 raise exception 'School-wide family management access required.' using errcode='42501'; end if;
 select i.external_tenant_id::uuid into w from public.khpos_integrations i where i.organisation_id=p_school and i.provider='ksi' and i.status='active';
 if w is null then raise exception 'Pair this school with KSI first.' using errcode='42501'; end if;
 if p_enabled is not null then
 insert into public.khpos_family_shares(school_id,workspace_id,campus_id,enabled) values(p_school,w,p_campus,p_enabled)
 on conflict(school_id,workspace_id,campus_id) do update set enabled=excluded.enabled;
 end if;
 select s.enabled into enabled from public.khpos_family_shares s where s.school_id=p_school and s.workspace_id=w and s.campus_id=p_campus;
 return jsonb_build_object('workspace',w,'enabled',coalesce(enabled,false));
end $$;
revoke all on function public.khpos_family_sync_scope_server(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.khpos_family_sync_scope_server(uuid,uuid,uuid,boolean) to service_role;

create function public.khpos_export_family_server(p_school uuid,p_workspace uuid,p_after uuid,p_parent uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.khpos_family_pair_server(p_school,p_workspace) or not exists(select 1 from public.khpos_family_shares s where s.school_id=p_school and s.workspace_id=p_workspace and s.enabled) then
 raise exception 'Family sharing is not approved.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(rowdata) order by rowdata.id) from (
 select p.id,p.display_name as name,p.email,p.phone,p.alternate_phone as "alternatePhone",p.preferred_channel as "preferredChannel",
 k.ksi_parent_id as "linkedParentId",
 coalesce((select jsonb_agg(jsonb_build_object('learnerId',l.learner_id,'linkedLearnerId',m.ksi_learner_id,'relationship',l.relationship,
 'primaryContact',l.primary_contact,'emergencyContact',l.emergency_contact))
 from public.khpos_family_links l join public.khpos_ops_learner_anchors a on a.id=l.learner_id and a.organisation_id=p_school and a.campus_id=p.campus_id and a.status='active'
 left join public.khpos_ksi_learner_links m on m.school_id=p_school and m.workspace_id=p_workspace and m.learner_id=l.learner_id
 where l.organisation_id=p_school and l.parent_id=p.id),'[]'::jsonb) as links
 from public.khpos_family_parents p join public.khpos_family_shares s on s.school_id=p.organisation_id and s.workspace_id=p_workspace and s.campus_id=p.campus_id and s.enabled
 join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=p_school and c.status='active'
 left join public.khpos_family_ksi_links k on k.school_id=p_school and k.workspace_id=p_workspace and k.parent_id=p.id
 where p.organisation_id=p_school and p.active and (p_after is null or p.id>p_after) and (p_parent is null or p.id=p_parent)
 order by p.id limit 50
 ) rowdata),'[]'::jsonb);
end $$;
revoke all on function public.khpos_export_family_server(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_export_family_server(uuid,uuid,uuid,uuid) to service_role;

create function public.khpos_import_family_server(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,p_source jsonb,p_target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare scope jsonb; source_id uuid:=(p_source->>'id')::uuid; hinted uuid:=nullif(p_source->>'linkedParentId','')::uuid;
 pid uuid; local_parent public.khpos_family_parents; nm text:=btrim(coalesce(p_source->>'name',''));
 em text:=nullif(lower(btrim(p_source->>'email')),''); ph text:=nullif(regexp_replace(coalesce(p_source->>'phone',''),'[^0-9+]','','g'),'');
 alt text:=nullif(regexp_replace(coalesce(p_source->>'alternatePhone',''),'[^0-9+]','','g'),'');
 channel text:=p_source->>'preferredChannel'; item jsonb; mapped uuid; hint uuid; lid uuid; mapped_links jsonb:='[]'::jsonb; children uuid[]:='{}';
begin
 scope:=public.khpos_family_sync_scope_server(p_actor,p_school,p_campus,null);
 if (scope->>'workspace')::uuid is distinct from p_workspace then raise exception 'School connection changed.' using errcode='42501'; end if;
 if source_id is null or length(nm) not between 1 and 120 or coalesce(length(em),0)>254 or coalesce(length(ph),0)>32 or coalesce(length(alt),0)>32
 or coalesce(channel,'') not in ('phone','whatsapp','email','in_person') or jsonb_typeof(p_source->'links') is distinct from 'array'
 or jsonb_array_length(p_source->'links') not between 1 and 50 then raise exception 'Parent requires at least one valid linked learner.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('family:'||p_school::text,0));
 for item in select value from jsonb_array_elements(p_source->'links') loop
 select m.learner_id into mapped from public.khpos_ksi_learner_links m where m.school_id=p_school and m.workspace_id=p_workspace and m.ksi_learner_id=(item->>'learnerId')::uuid;
 hint:=nullif(item->>'linkedLearnerId','')::uuid;
 if mapped is not null and hint is not null and mapped<>hint then raise exception 'Conflicting learner links. Review the learner roster.'; end if;
 lid:=coalesce(mapped,hint);
 if not exists(select 1 from public.khpos_ops_learner_anchors a where a.id=lid and a.organisation_id=p_school and a.campus_id=p_campus and a.status='active')
 or coalesce(item->>'relationship','') not in ('mother','father','guardian','other') then raise exception 'Sync every linked learner into the selected campus first.'; end if;
 children:=array_append(children,lid);
 mapped_links:=mapped_links||jsonb_build_array(item||jsonb_build_object('learnerId',lid));
 end loop;
 select k.parent_id into pid from public.khpos_family_ksi_links k where k.school_id=p_school and k.workspace_id=p_workspace and k.ksi_parent_id=source_id;
 if (pid is not null and hinted is not null and pid<>hinted) or (p_target is not null and coalesce(pid,hinted,p_target)<>p_target) then raise exception 'Conflicting parent links. Review the existing identity.'; end if;
 pid:=coalesce(pid,hinted,p_target);
 if pid is not null then
 select * into local_parent from public.khpos_family_parents where id=pid and organisation_id=p_school and campus_id=p_campus and active for update;
 if not found then raise exception 'Existing parent is unavailable in this campus.'; end if;
 if exists(select 1 from public.khpos_family_ksi_links k where k.school_id=p_school and k.workspace_id=p_workspace and k.parent_id=pid and k.ksi_parent_id<>source_id)
 then raise exception 'This parent is already linked to another source identity.'; end if;
 -- Never overwrite independently maintained contact details or relationships.
 update public.khpos_family_parents set email=coalesce(email,em),phone=coalesce(phone,ph),alternate_phone=coalesce(alternate_phone,alt),updated_at=now() where id=pid;
 else
 if exists(select 1 from public.khpos_family_parents p where p.organisation_id=p_school and (
 (em is not null and p.email=em) or (ph is not null and p.phone=ph) or
 (lower(p.display_name)=lower(nm) and exists(select 1 from public.khpos_family_links l where l.parent_id=p.id and l.learner_id=any(children)))))
 then raise exception 'Possible duplicate. Select the existing parent after review.'; end if;
 insert into public.khpos_family_parents(organisation_id,campus_id,display_name,email,phone,alternate_phone,preferred_channel,created_by)
 values(p_school,p_campus,nm,em,ph,alt,channel,p_actor) returning id into pid;
 end if;
 insert into public.khpos_family_ksi_links(school_id,workspace_id,ksi_parent_id,parent_id) values(p_school,p_workspace,source_id,pid)
 on conflict(school_id,workspace_id,ksi_parent_id) do nothing;
 for item in select value from jsonb_array_elements(mapped_links) loop
 insert into public.khpos_family_links(organisation_id,parent_id,learner_id,relationship,primary_contact,emergency_contact)
 values(p_school,pid,(item->>'learnerId')::uuid,item->>'relationship',coalesce((item->>'primaryContact')::boolean,false),coalesce((item->>'emergencyContact')::boolean,false))
 on conflict(parent_id,learner_id) do nothing;
 end loop;
 return pid;
end $$;
revoke all on function public.khpos_import_family_server(uuid,uuid,uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.khpos_import_family_server(uuid,uuid,uuid,uuid,jsonb,uuid) to service_role;
