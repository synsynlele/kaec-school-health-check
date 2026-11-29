-- Store remote baselines to update unchanged profile fields safely, without reviving removed learner links.
alter table public.khpos_family_ksi_links add column source_snapshot jsonb, add column seen_learners uuid[] not null default '{}';
update public.khpos_family_ksi_links k set seen_learners=coalesce((select array_agg(l.learner_id) from public.khpos_family_links l where l.parent_id=k.parent_id),'{}'::uuid[]);
create or replace function public.khpos_import_family_server(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,p_source jsonb,p_target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare scope jsonb; source_id uuid:=(p_source->>'id')::uuid; hinted uuid:=nullif(p_source->>'linkedParentId','')::uuid;
 pid uuid; local_parent public.khpos_family_parents; nm text:=btrim(coalesce(p_source->>'name',''));
 em text:=nullif(lower(btrim(p_source->>'email')),''); ph text:=nullif(regexp_replace(coalesce(p_source->>'phone',''),'[^0-9+]','','g'),'');
 alt text:=nullif(regexp_replace(coalesce(p_source->>'alternatePhone',''),'[^0-9+]','','g'),'');
 channel text:=p_source->>'preferredChannel'; item jsonb; mapped uuid; hint uuid; lid uuid; mapped_links jsonb:='[]'::jsonb; children uuid[]:='{}'; prior jsonb; seen uuid[]:='{}'; incoming jsonb;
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
 incoming:=jsonb_build_object('name',nm,'email',em,'phone',ph,'alternatePhone',alt,'preferredChannel',channel);
 select k.parent_id,k.source_snapshot,k.seen_learners into pid,prior,seen from public.khpos_family_ksi_links k where k.school_id=p_school and k.workspace_id=p_workspace and k.ksi_parent_id=source_id;
 if (pid is not null and hinted is not null and pid<>hinted) or (p_target is not null and coalesce(pid,hinted,p_target)<>p_target) then raise exception 'Conflicting parent links. Review the existing identity.'; end if;
 pid:=coalesce(pid,hinted,p_target); seen:=coalesce(seen,'{}'::uuid[]);
 if pid is not null then
 select * into local_parent from public.khpos_family_parents where id=pid and organisation_id=p_school and campus_id=p_campus and active for update;
 if not found then raise exception 'Existing parent is unavailable in this campus.'; end if;
 if exists(select 1 from public.khpos_family_ksi_links k where k.school_id=p_school and k.workspace_id=p_workspace and k.parent_id=pid and k.ksi_parent_id<>source_id)
 then raise exception 'This parent is already linked to another source identity.'; end if;
 -- Never overwrite independently maintained contact details or relationships.

 -- A remote change may update an unchanged local field; independent edits remain local.
 if prior is not null and (
 (nm is distinct from prior->>'name' and local_parent.display_name is distinct from prior->>'name' and local_parent.display_name is distinct from nm)
 or (em is not null and em is distinct from prior->>'email' and local_parent.email is not null and local_parent.email is distinct from prior->>'email' and local_parent.email is distinct from em)
 or (ph is not null and ph is distinct from prior->>'phone' and local_parent.phone is not null and local_parent.phone is distinct from prior->>'phone' and local_parent.phone is distinct from ph)
 or (alt is not null and alt is distinct from prior->>'alternatePhone' and local_parent.alternate_phone is not null and local_parent.alternate_phone is distinct from prior->>'alternatePhone' and local_parent.alternate_phone is distinct from alt)
 or (channel is distinct from prior->>'preferredChannel' and local_parent.preferred_channel is distinct from prior->>'preferredChannel' and local_parent.preferred_channel is distinct from channel)) then
 raise exception 'Both platforms changed this parent. Review the profile before syncing.'; end if;
 if exists(select 1 from unnest(seen) s(id) where s.id=any(children) and not exists(select 1 from public.khpos_family_links l where l.parent_id=pid and l.learner_id=s.id)) then
 raise exception 'A previously linked learner was removed locally. Review before restoring this relationship.'; end if;
 update public.khpos_family_parents set
 display_name=case when prior is not null and display_name is not distinct from prior->>'name' then nm else display_name end,
 email=case when em is not null and (email is null or prior is not null and email is not distinct from prior->>'email') then em else email end,
 phone=case when ph is not null and (phone is null or prior is not null and phone is not distinct from prior->>'phone') then ph else phone end,
 alternate_phone=case when alt is not null and (alternate_phone is null or prior is not null and alternate_phone is not distinct from prior->>'alternatePhone') then alt else alternate_phone end,
 preferred_channel=case when prior is not null and preferred_channel is not distinct from prior->>'preferredChannel' then channel else preferred_channel end,
 updated_at=now() where id=pid;
 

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
 update public.khpos_family_ksi_links set source_snapshot=incoming,seen_learners=array(select distinct x from unnest(seen||children) x) where school_id=p_school and workspace_id=p_workspace and ksi_parent_id=source_id;
 for item in select value from jsonb_array_elements(mapped_links) loop
 insert into public.khpos_family_links(organisation_id,parent_id,learner_id,relationship,primary_contact,emergency_contact)
 values(p_school,pid,(item->>'learnerId')::uuid,item->>'relationship',coalesce((item->>'primaryContact')::boolean,false),coalesce((item->>'emergencyContact')::boolean,false))
 on conflict(parent_id,learner_id) do nothing;
 end loop;
 return pid;
end $$;
revoke all on function public.khpos_import_family_server(uuid,uuid,uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.khpos_import_family_server(uuid,uuid,uuid,uuid,jsonb,uuid) to service_role;
