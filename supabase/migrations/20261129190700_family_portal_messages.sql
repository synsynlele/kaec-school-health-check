create function public.khpos_parent_messages_server(p_workspace uuid,p_parent uuid,p_remote jsonb,p_learners jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if jsonb_typeof(p_remote) is distinct from 'array' or jsonb_array_length(p_remote)>30 or jsonb_typeof(p_learners) is distinct from 'array' or jsonb_array_length(p_learners)>30 then raise exception 'Invalid parent relationships.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x."createdAt" desc) from (
 select distinct m.id,m.kind,m.title,m.body,m.meeting_at as "meetingAt",m.created_at as "createdAt"
 from public.khpos_integrations i
 join public.khpos_family_parents p on p.organisation_id=i.organisation_id and p.active
 join public.khpos_family_shares sh on sh.school_id=i.organisation_id and sh.workspace_id=p_workspace and sh.campus_id=p.campus_id and sh.enabled
 join public.khpos_ops_campuses campus on campus.id=p.campus_id and campus.organisation_id=p.organisation_id and campus.status='active'
 join public.organisations o on o.id=p.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 join public.khpos_family_messages m on m.organisation_id=p.organisation_id and m.campus_id=p.campus_id and m.published
 where i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active'
 and (exists(select 1 from public.khpos_family_ksi_links l where l.school_id=i.organisation_id and l.workspace_id=p_workspace and l.ksi_parent_id=p_parent and l.parent_id=p.id)
 or exists(select 1 from jsonb_array_elements(p_remote) r where (r.value->>'school')::uuid=i.organisation_id and (r.value->>'parent')::uuid=p.id))
 and (m.created_at>now()-interval '90 days' or m.meeting_at>=now())
 and (m.audience='parent' and m.parent_id=p.id or m.audience<>'parent' and exists(
 select 1 from public.khpos_family_links l join public.khpos_ops_learner_anchors a on a.id=l.learner_id and a.organisation_id=p.organisation_id and a.campus_id=p.campus_id and a.status='active'
 where l.organisation_id=p.organisation_id and l.parent_id=p.id and (m.audience='campus' or m.audience='class' and a.class_label=m.class_label or m.audience='learner' and a.id=m.learner_id)
 and exists(select 1 from jsonb_array_elements(p_learners) r where ((r.value->>'school')::uuid=i.organisation_id and (r.value->>'learner')::uuid=a.id) or exists(select 1 from public.khpos_ksi_learner_links kl where kl.school_id=i.organisation_id and kl.workspace_id=p_workspace and kl.ksi_learner_id=(r.value->>'id')::uuid and kl.learner_id=a.id))
 ))
 order by "createdAt" desc limit 50) x),'[]'::jsonb);
end $$;
revoke all on function public.khpos_parent_messages_server(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_parent_messages_server(uuid,uuid,jsonb,jsonb) to service_role;
