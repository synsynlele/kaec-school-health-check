-- Manual imports only. The existing import and receipt commit within one transaction.
-- No source names, admissions, contacts, relationship text or raw errors are retained.
create table public.khpos_manual_sync_runs (
 id uuid primary key, actor_id uuid not null, school_id uuid not null, campus_id uuid not null,
 workspace_id uuid not null, kind text not null check(kind in ('roster','family')),
 source_class_id uuid, destination_class_id uuid, term_id uuid,
 selection jsonb not null default '[]'::jsonb,
 step integer not null default 0 check(step>=0), next_cursor uuid,
 synced integer not null default 0 check(synced>=0), review integer not null default 0 check(review>=0),
 status text not null default 'pending' check(status in ('pending','partial','interrupted','complete','review','stopped')),
 failure text check(failure in ('source_unavailable','source_denied','destination_failed')),
 started_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check((kind='roster' and source_class_id is not null and destination_class_id is not null and term_id is not null and selection='[]'::jsonb)
    or (kind='family' and source_class_id is null and destination_class_id is null and term_id is null and jsonb_typeof(selection)='array' and jsonb_array_length(selection) between 1 and 50))
);
create index khpos_manual_sync_scope on public.khpos_manual_sync_runs(actor_id,school_id,campus_id,kind,updated_at desc);
create table public.khpos_manual_sync_batches (
 run_id uuid not null references public.khpos_manual_sync_runs(id) on delete cascade,
 step integer not null check(step>=0), source_count integer not null check(source_count between 0 and 50),
 synced integer not null check(synced>=0),review integer not null check(review>=0),
 review_ids uuid[] not null default '{}',next_cursor uuid,committed_at timestamptz not null default now(),
 primary key(run_id,step),check(synced+review=source_count),check(cardinality(review_ids)=review)
);
alter table public.khpos_manual_sync_runs enable row level security;
alter table public.khpos_manual_sync_batches enable row level security;
revoke all on public.khpos_manual_sync_runs,public.khpos_manual_sync_batches from public,anon,authenticated,service_role;

create function khpos_private.manual_sync_workspace(p_actor uuid,p_school uuid,p_campus uuid,p_kind text)
returns uuid language plpgsql security definer set search_path='' as $$
declare w uuid; n integer;
begin
 select count(*) into n from public.khpos_integrations i where i.organisation_id=p_school and i.provider='ksi' and i.status='active';
 if n<>1 then raise exception 'The school pairing is unavailable.' using errcode='42501'; end if;
 if p_kind='family' then
   w:=(public.khpos_family_sync_scope_server(p_actor,p_school,p_campus,null)->>'workspace')::uuid;
 elsif p_kind='roster' then
   perform khpos_private.finance_scope(p_actor,p_school,p_campus);
   select i.external_tenant_id::uuid into w from public.khpos_integrations i where i.organisation_id=p_school and i.provider='ksi' and i.status='active';
 else raise exception 'Choose roster or family.' using errcode='22023'; end if;
 if w is null or not public.khpos_family_pair_server(p_school,w) then raise exception 'The school pairing is unavailable.' using errcode='42501'; end if;
 return w;
end $$;
revoke all on function khpos_private.manual_sync_workspace(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;

create function khpos_private.manual_sync_summary(r public.khpos_manual_sync_runs)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',r.id,'campusId',r.campus_id,'kind',r.kind,'sourceClassId',r.source_class_id,'classId',r.destination_class_id,'termId',r.term_id,
 'selectionCount',jsonb_array_length(r.selection),'step',r.step,'nextCursor',r.next_cursor,'synced',r.synced,'review',r.review,'status',r.status,
 'failure',r.failure,'startedAt',r.started_at,'updatedAt',r.updated_at,'reviewIds',coalesce((select jsonb_agg(l.id) from (
 select x.id from public.khpos_manual_sync_batches b cross join lateral unnest(b.review_ids) x(id) where b.run_id=r.id order by b.step,x.id limit 50) l),'[]'::jsonb))
$$;
revoke all on function khpos_private.manual_sync_summary(public.khpos_manual_sync_runs) from public,anon,authenticated,service_role;

create function public.khpos_manual_sync_server(p_actor uuid,p_school uuid,p_campus uuid,p_kind text,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.khpos_manual_sync_runs; b public.khpos_manual_sync_batches; w uuid; rid uuid;
 src uuid; dest uuid; trm uuid; selected jsonb:='[]'::jsonb; item jsonb; source_id uuid; target_id uuid;
 requested_step integer; rows jsonb; results jsonb; cursor_id uuid; previous_id uuid; status_value text; err text;
 count_rows integer:=0; count_synced integer:=0; count_review integer:=0; reviews uuid[]:='{}'; done boolean:=false;
 details jsonb:='[]'::jsonb; i integer;
begin
 -- Recheck active role and exact pairing before even reporting an existing receipt.
 w:=khpos_private.manual_sync_workspace(p_actor,p_school,p_campus,p_kind);
 if p_action='list' then
   return coalesce((select jsonb_agg(khpos_private.manual_sync_summary(l.run) order by l.priority,l.updated_at desc,l.id) from (select x as run,x.updated_at,x.id,case when x.status in ('pending','partial','interrupted') then 0 else 1 end as priority from public.khpos_manual_sync_runs x
     where x.actor_id=p_actor and x.school_id=p_school and x.campus_id=p_campus and x.workspace_id=w and x.kind=p_kind
     order by priority,x.updated_at desc,x.id limit 12) l),'[]'::jsonb);
 end if;
 rid:=(p_input->>'runId')::uuid;
 if rid is null then raise exception 'Choose a run.' using errcode='22023'; end if;
 if p_action='start' then
   if p_kind='roster' then
     src:=(p_input->>'sourceClass')::uuid; dest:=(p_input->>'classId')::uuid; trm:=(p_input->>'term')::uuid;
     if src is null or not exists(select 1 from public.khpos_class_subject_catalog c where c.id=dest and c.organisation_id=p_school and c.campus_id=p_campus and c.available)
       or not exists(select 1 from public.khpos_ops_academic_terms t where t.id=trm and t.organisation_id=p_school and (t.campus_id is null or t.campus_id=p_campus) and t.status<>'cancelled') then
       raise exception 'Choose a class and term for this campus.' using errcode='22023'; end if;
   else
     if jsonb_typeof(p_input->'items') is distinct from 'array' or jsonb_array_length(p_input->'items') not between 1 and 50 then
       raise exception 'Select up to 50 parents.' using errcode='22023'; end if;
     for item in select value from jsonb_array_elements(p_input->'items') loop
       source_id:=(item->>'parent')::uuid; target_id:=nullif(item->>'target','')::uuid;
       if source_id is null or exists(select 1 from jsonb_array_elements(selected) j where j->>'parent'=source_id::text) then
         raise exception 'Select each parent only once.' using errcode='22023'; end if;
       if target_id is not null and not exists(select 1 from public.khpos_family_parents p where p.id=target_id and p.organisation_id=p_school and p.campus_id=p_campus and p.active) then
         raise exception 'Choose an existing parent in this campus.' using errcode='42501'; end if;
       selected:=selected||jsonb_build_array(jsonb_build_object('parent',source_id,'target',target_id));
     end loop;
   end if;
   -- Serialize starts for this actor/campus; a lost start response may be resumed using the same mapping.
   perform pg_advisory_xact_lock(hashtextextended('manual-sync:'||p_actor::text||':'||p_school::text||':'||p_campus::text||':'||p_kind,0));
   if khpos_private.manual_sync_workspace(p_actor,p_school,p_campus,p_kind) is distinct from w then raise exception 'School connection changed.' using errcode='42501'; end if;
   select * into r from public.khpos_manual_sync_runs where id=rid for update;
   if found then
     if r.actor_id<>p_actor or r.school_id<>p_school or r.campus_id<>p_campus or r.workspace_id<>w or r.kind<>p_kind
       or r.source_class_id is distinct from src or r.destination_class_id is distinct from dest or r.term_id is distinct from trm or r.selection<>selected then
       raise exception 'Run identifier is already in use.' using errcode='42501'; end if;
     return khpos_private.manual_sync_summary(r);
   end if;
   select * into r from public.khpos_manual_sync_runs x where x.actor_id=p_actor and x.school_id=p_school and x.campus_id=p_campus and x.workspace_id=w and x.kind=p_kind
     and x.source_class_id is not distinct from src and x.destination_class_id is not distinct from dest and x.term_id is not distinct from trm and x.selection=selected
     and x.status in ('pending','partial','interrupted') order by x.updated_at desc limit 1 for update;
   if found then return khpos_private.manual_sync_summary(r); end if;
   if (select count(*) from public.khpos_manual_sync_runs x where x.actor_id=p_actor and x.school_id=p_school and x.campus_id=p_campus and x.workspace_id=w and x.kind=p_kind and x.status in ('pending','partial','interrupted'))>=12 then
     raise exception 'Finish a saved run before starting another.' using errcode='22023'; end if;
   insert into public.khpos_manual_sync_runs(id,actor_id,school_id,campus_id,workspace_id,kind,source_class_id,destination_class_id,term_id,selection)
     values(rid,p_actor,p_school,p_campus,w,p_kind,src,dest,trm,selected) returning * into r;
   return khpos_private.manual_sync_summary(r);
 end if;
 select * into r from public.khpos_manual_sync_runs x where x.id=rid and x.actor_id=p_actor and x.school_id=p_school and x.campus_id=p_campus and x.workspace_id=w and x.kind=p_kind for update;
 if not found then raise exception 'The run is unavailable in this campus or pairing.' using errcode='42501'; end if;
 if khpos_private.manual_sync_workspace(p_actor,p_school,p_campus,p_kind) is distinct from w then raise exception 'School connection changed.' using errcode='42501'; end if;
 if p_action='stop' then
   if r.status in ('pending','partial','interrupted') then update public.khpos_manual_sync_runs set status='stopped',failure=null,updated_at=now() where id=r.id returning * into r; end if;
   return khpos_private.manual_sync_summary(r);
 end if;
 requested_step:=(p_input->>'step')::integer;
 if p_action not in ('prepare','commit','fail') or requested_step is null or requested_step<0 or requested_step>r.step then raise exception 'Refresh this run before continuing.' using errcode='22023'; end if;
 if requested_step<r.step or r.status in ('complete','review','stopped') then
   select * into b from public.khpos_manual_sync_batches x where x.run_id=r.id and x.step=requested_step;
   return jsonb_build_object('run',khpos_private.manual_sync_summary(r),'batch',case when found then to_jsonb(b) else null end,'replayed',true);
 end if;
 if p_action='prepare' then
   return jsonb_build_object('run',khpos_private.manual_sync_summary(r),'plan',jsonb_build_object('workspace',w,'sourceClass',r.source_class_id,
     'after',r.next_cursor,'parent',r.selection->requested_step->>'parent','target',r.selection->requested_step->>'target'));
 end if;
 if p_action='fail' then
   err:=p_input->>'failure'; if err not in ('source_unavailable','source_denied','destination_failed') or err is null then raise exception 'Unknown failure.' using errcode='22023'; end if;
   update public.khpos_manual_sync_runs set status='interrupted',failure=err,updated_at=now() where id=r.id returning * into r;
   return jsonb_build_object('run',khpos_private.manual_sync_summary(r));
 end if;
 rows:=p_input->'rows';
 if jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows)>50 then raise exception 'Invalid source page.' using errcode='22023'; end if;
 if p_kind='roster' then
   previous_id:=r.next_cursor;
   for item in select value from jsonb_array_elements(rows) loop
     source_id:=(item->>'id')::uuid;
     if source_id is null or (previous_id is not null and source_id<=previous_id) then raise exception 'Source cursor did not advance.' using errcode='22023'; end if;
     previous_id:=source_id;
   end loop;
   count_rows:=jsonb_array_length(rows);
   results:=public.khpos_import_ksi_roster(p_actor,p_school,p_campus,w,r.destination_class_id,r.term_id,p_input->>'session',rows);
   if jsonb_typeof(results) is distinct from 'array' or jsonb_array_length(results)<>count_rows then raise exception 'Importer response did not match page.'; end if;
   if count_rows>0 then for i in 0..count_rows-1 loop
     case results->i->>'result'
       when 'synced' then count_synced:=count_synced+1;
       when 'review' then count_review:=count_review+1; reviews:=array_append(reviews,(rows->i->>'id')::uuid);
       else raise exception 'Importer response was incomplete.';
     end case;
   end loop; end if;
   details:=results; done:=count_rows<50; cursor_id:=case when done then null else previous_id end;
 else
   item:=r.selection->requested_step; source_id:=(item->>'parent')::uuid; target_id:=(item->>'target')::uuid; count_rows:=1;
   if source_id is null or jsonb_array_length(rows)>1 or (jsonb_array_length(rows)=1 and (rows->0->>'id')::uuid is distinct from source_id) then
     raise exception 'Source parent did not match the selected record.' using errcode='22023'; end if;
   if jsonb_array_length(rows)=0 then count_review:=1; reviews:=array[source_id];
   else
     begin
       perform public.khpos_import_family_server(p_actor,p_school,p_campus,w,rows->0,target_id);
       count_synced:=1;
     exception when raise_exception or unique_violation or invalid_parameter_value or invalid_text_representation then
       -- The subtransaction rolls back that parent; store only the scoped identifier and generic review outcome.
       count_review:=1; reviews:=array[source_id];
     end;
   end if;
   done:=requested_step+1>=jsonb_array_length(r.selection);
   if count_review=1 then details:=jsonb_build_array(jsonb_build_object('sourceId',source_id,'result','review','message','Review the selected parent, learner links or source availability.')); end if;
 end if;
 status_value:=case when done and r.review+count_review>0 then 'review' when done then 'complete' else 'partial' end;
 insert into public.khpos_manual_sync_batches(run_id,step,source_count,synced,review,review_ids,next_cursor)
   values(r.id,requested_step,count_rows,count_synced,count_review,reviews,cursor_id) returning * into b;
 update public.khpos_manual_sync_runs set step=step+1,next_cursor=cursor_id,synced=synced+count_synced,review=review+count_review,
   status=status_value,failure=null,updated_at=now() where id=r.id returning * into r;
 return jsonb_build_object('run',khpos_private.manual_sync_summary(r),'batch',to_jsonb(b),'details',details,'replayed',false);
end $$;
revoke all on function public.khpos_manual_sync_server(uuid,uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_manual_sync_server(uuid,uuid,uuid,text,text,jsonb) to service_role;
