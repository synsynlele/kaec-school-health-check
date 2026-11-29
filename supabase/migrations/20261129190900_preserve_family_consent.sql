create or replace function public.khpos_family_save_server(p_actor uuid,p_org uuid,p_input jsonb)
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
 and exists(select 1 from public.khpos_ops_learner_anchors a where a.id=l.learner_id and a.status='active')
 and not exists(select 1 from jsonb_array_elements(links) x where (x->>'learnerId')::uuid=l.learner_id);
 for item in select value from jsonb_array_elements(links) loop
 insert into public.khpos_family_links(organisation_id,parent_id,learner_id,relationship,primary_contact,emergency_contact)
 values(p_org,pid,(item->>'learnerId')::uuid,item->>'relationship',coalesce((item->>'primaryContact')::boolean,false),coalesce((item->>'emergencyContact')::boolean,false))
 on conflict(parent_id,learner_id) do update set relationship=excluded.relationship,primary_contact=excluded.primary_contact,emergency_contact=excluded.emergency_contact;
 end loop;
 return public.khpos_family_directory_server(p_actor,p_org);
end $$;
revoke all on function public.khpos_family_save_server(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_family_save_server(uuid,uuid,jsonb) to service_role;


-- A changed email or archived parent must be reconfirmed before external notices.
create function khpos_private.invalidate_family_attendance_consent() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email is distinct from old.email or (old.active and not new.active) then
 delete from public.khpos_family_attendance_consent c where c.organisation_id=new.organisation_id and c.parent_id=new.id;
 end if;
 return new;
end $$;
revoke all on function khpos_private.invalidate_family_attendance_consent() from public,anon,authenticated;
create trigger invalidate_family_attendance_consent after update of email,active on public.khpos_family_parents for each row execute function khpos_private.invalidate_family_attendance_consent();
