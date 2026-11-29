-- Care & Family communications use registry recipients rather than free-text contact lists.
create table public.khpos_family_messages (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id),
 campus_id uuid not null references public.khpos_ops_campuses(id),
 kind text not null check(kind in ('announcement','meeting')),
 title text not null check(length(title) between 1 and 180),
 body text not null check(length(body) between 1 and 2000),
 audience text not null check(audience in ('campus','class','learner','parent')),
 class_label text, learner_id uuid references public.khpos_ops_learner_anchors(id),
 parent_id uuid references public.khpos_family_parents(id), meeting_at timestamptz,
 published boolean not null default true, created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 check(kind<>'meeting' or (audience='parent' and meeting_at is not null)),
 check((audience='campus' and class_label is null and learner_id is null and parent_id is null) or
 (audience='class' and class_label is not null and learner_id is null and parent_id is null) or
 (audience='learner' and learner_id is not null and class_label is null and parent_id is null) or
 (audience='parent' and parent_id is not null and class_label is null and learner_id is null))
);
create index khpos_family_messages_campus on public.khpos_family_messages(organisation_id,campus_id,created_at desc);
alter table public.khpos_family_messages enable row level security;
revoke all on public.khpos_family_messages from public,anon,authenticated,service_role;
create function public.khpos_family_messages_server(p_actor uuid,p_school uuid,p_campus uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare audience text:=p_input->>'audience'; kind text:=p_input->>'kind'; title text:=btrim(coalesce(p_input->>'title','')); body text:=btrim(coalesce(p_input->>'body','')); selected_class text:=nullif(btrim(p_input->>'classLabel'),''); learner uuid:=nullif(p_input->>'learnerId','')::uuid; parent uuid:=nullif(p_input->>'parentId','')::uuid; meeting timestamptz:=nullif(p_input->>'meetingAt','')::timestamptz;
begin
 if not khpos_private.family_campus_access(p_actor,p_school,p_campus,true) or not exists(select 1 from public.khpos_ops_campuses c where c.id=p_campus and c.organisation_id=p_school and c.status='active') then raise exception 'Campus family management access required.' using errcode='42501'; end if;
 if p_action='publish' then
 if coalesce(audience,'') not in ('campus','class','learner','parent') or coalesce(kind,'') not in ('announcement','meeting') or length(title) not between 1 and 180 or length(body) not between 1 and 2000 then raise exception 'Choose a message, audience and title.'; end if;
 if kind='meeting' and (audience<>'parent' or meeting is null or meeting<now()) then raise exception 'Choose a parent and future meeting time.'; end if;
 if audience='class' and not exists(select 1 from public.khpos_ops_learner_anchors a where a.organisation_id=p_school and a.campus_id=p_campus and a.status='active' and a.class_label=selected_class) then raise exception 'Choose an active class.'; end if;
 if audience='learner' and not exists(select 1 from public.khpos_ops_learner_anchors a where a.id=learner and a.organisation_id=p_school and a.campus_id=p_campus and a.status='active') then raise exception 'Choose an active learner.'; end if;
 if audience='parent' and not exists(select 1 from public.khpos_family_parents p where p.id=parent and p.organisation_id=p_school and p.campus_id=p_campus and p.active) then raise exception 'Choose an active parent.'; end if;
 insert into public.khpos_family_messages(organisation_id,campus_id,kind,title,body,audience,class_label,learner_id,parent_id,meeting_at,created_by)
 values(p_school,p_campus,kind,title,body,audience,case when audience='class' then selected_class end,case when audience='learner' then learner end,case when audience='parent' then parent end,case when kind='meeting' then meeting end,p_actor);
 elsif p_action='withdraw' then
 update public.khpos_family_messages m set published=false where m.id=(p_input->>'id')::uuid and m.organisation_id=p_school and m.campus_id=p_campus;
 elsif p_action<>'list' then raise exception 'Unknown communication action.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'kind',m.kind,'title',m.title,'body',m.body,'audience',m.audience,'classLabel',m.class_label,'learnerId',m.learner_id,'parentId',m.parent_id,'meetingAt',m.meeting_at,'published',m.published,'createdAt',m.created_at,
 'recipients',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'phone',p.phone,'email',p.email) order by p.display_name)
 from public.khpos_family_parents p where p.organisation_id=p_school and p.campus_id=p_campus and p.active and (m.audience='parent' and p.id=m.parent_id or m.audience<>'parent' and exists(
 select 1 from public.khpos_family_links l join public.khpos_ops_learner_anchors a on a.id=l.learner_id and a.organisation_id=p_school and a.campus_id=p_campus and a.status='active'
 where l.organisation_id=p_school and l.parent_id=p.id and (m.audience='campus' or m.audience='class' and a.class_label=m.class_label or m.audience='learner' and a.id=m.learner_id)))),'[]'::jsonb))
 order by m.created_at desc) from (select * from public.khpos_family_messages where organisation_id=p_school and campus_id=p_campus order by created_at desc limit 50) m),'[]'::jsonb);
end $$;
revoke all on function public.khpos_family_messages_server(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_family_messages_server(uuid,uuid,uuid,text,jsonb) to service_role;
