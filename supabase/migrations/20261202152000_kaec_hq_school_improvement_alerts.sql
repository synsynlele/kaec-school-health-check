-- School-side attention feed. Existing school user ID is verified by the calling server.
-- No free-text evidence or case details are included in notifications.
create function public.kaec_hq_school_improvement_alerts(p_actor uuid,p_org uuid)
returns jsonb language sql stable set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'status',x.status,'priority',x.priority,'dueAt',((x.due_on+time '17:00') at time zone 'Africa/Lagos'),'updatedAt',x.updated_at) order by x.due_on,x.id),'[]'::jsonb)
 from (
 select r.id,r.status,r.priority,r.due_on,r.updated_at
 from public.kaec_hq_kns_access(p_actor,'',p_org) a
 join public.kaec_hq_kns_supervision r on r.portfolio_id=a.portfolio_id
 where p_org is not null and a.school_guardian and r.kind='improvement' and r.status in ('open','returned')
 and (r.status='returned' or r.priority='critical' or r.due_on<=(now() at time zone 'Africa/Lagos')::date+7)
 order by case when r.priority='critical' then 0 else 1 end,r.due_on,r.id limit 100
 ) x
$$;
revoke all on function public.kaec_hq_school_improvement_alerts(uuid,uuid) from public,anon,authenticated;
grant execute on function public.kaec_hq_school_improvement_alerts(uuid,uuid) to service_role;
