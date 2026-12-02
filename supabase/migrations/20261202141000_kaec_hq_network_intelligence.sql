-- Exception intelligence derives from actual scoped records; no synthetic school health scores.
create function public.kaec_hq_network_intelligence(p_actor uuid,p_email text)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare s jsonb; v_kns jsonb; v_partners jsonb; v_launch jsonb;
begin
 s:=public.kaec_hq_network_snapshot(p_actor,p_email);
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',x->>'id','name',x->>'campus','school',x->>'school','pathfinder',x->>'pathfinderName',
  'open',n.open_count,'overdue',n.overdue_count,'critical',n.critical_count,'awaitingReview',n.review_count,
  'escalations',n.escalation_count,'lastActivity',n.last_activity
 ) order by n.critical_count desc,n.overdue_count desc,x->>'campus'),'[]'::jsonb)
 into v_kns
 from jsonb_array_elements(s->'kns') x
 join public.kaec_hq_kns_portfolios p on p.id=(x->>'id')::uuid
 join public.organisations o on o.id=p.organisation_id
 join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=o.id
 cross join lateral (
 select count(*) filter(where r.status in ('open','returned')) as open_count,
 count(*) filter(where r.status in ('open','returned') and r.due_on<current_date) as overdue_count,
 count(*) filter(where r.status<>'verified' and r.priority='critical') as critical_count,
 count(*) filter(where r.status='submitted') as review_count,
 count(*) filter(where r.kind='escalation' and r.status<>'verified') as escalation_count,
 max(r.updated_at) as last_activity
 from public.kaec_hq_kns_supervision r where r.portfolio_id=p.id
 ) n where p.active and c.status='active' and o.status='active';

 select coalesce(jsonb_agg(jsonb_build_object(
 'id',x->>'id','name',x->>'school','pathfinder',x->>'pathfinderName',
 'open',n.open_count,'overdue',n.overdue_count,'critical',n.critical_count,'awaitingReview',n.review_count,
 'blocked',n.blocked_count,'unreviewedVisits',v.unreviewed,'pastDueVisits',v.past_due,'lastActivity',greatest(n.last_activity,v.last_activity)
 ) order by n.critical_count desc,n.overdue_count desc,x->>'school'),'[]'::jsonb)
 into v_partners from jsonb_array_elements(s->'partners') x
 cross join lateral (
 select count(*) filter(where k.status not in ('verified','cancelled')) as open_count,
 count(*) filter(where k.status in ('planned','in_progress','blocked') and k.due_on<current_date) as overdue_count,
 count(*) filter(where k.status not in ('verified','cancelled') and k.priority='critical') as critical_count,
 count(*) filter(where k.status='evidence_submitted') as review_count,
 count(*) filter(where k.status='blocked') as blocked_count,
 max(k.updated_at) as last_activity
 from public.kaec_hq_school_commitments k where k.engagement_id=(x->>'id')::uuid
 ) n cross join lateral (
 select count(*) filter(where t.status='completed' and t.reviewed_at is null) as unreviewed,
 count(*) filter(where t.status in ('scheduled','checked_in') and coalesce(t.scheduled_end_at,t.scheduled_start_at)<now()) as past_due,
 max(t.updated_at) as last_activity
 from public.kaec_hq_pathfinder_sessions t where t.engagement_id=(x->>'id')::uuid
 ) v;

 if coalesce((s->>'knsLead')::boolean,false) or s->'viewer'->>'role'='school_pathfinder' then
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'status',p.status,'targetDate',p.target_open_on,
 'verified',n.verified,'total',n.total,'overdue',n.overdue,'awaitingReview',n.awaiting_review,
 'effectiveReady',p.status='certified' and exists(select 1 from public.kaec_hq_kns_portfolios k join public.organisations o on o.id=k.organisation_id join public.khpos_ops_campuses c on c.id=k.campus_id and c.organisation_id=o.id where k.id=p.portfolio_id and k.active and o.status='active' and c.status='active')
 ) order by p.target_open_on,p.name),'[]'::jsonb)
 into v_launch from public.kaec_hq_launch_projects p cross join lateral (
 select count(*) filter(where g.status='verified') as verified,count(*) as total,
 count(*) filter(where g.status in ('pending','returned') and g.due_on<current_date) as overdue,
 count(*) filter(where g.status='submitted') as awaiting_review
 from public.kaec_hq_launch_gates g where g.project_id=p.id
 ) n where coalesce((s->>'knsLead')::boolean,false) or p.pathfinder_user_id=p_actor;
 else v_launch:='[]'::jsonb; end if;
 return jsonb_build_object('kns',v_kns,'partners',v_partners,'launches',v_launch,'asOf',now());
end;
$$;
revoke all on function public.kaec_hq_network_intelligence(uuid,text) from public,anon,authenticated;
grant execute on function public.kaec_hq_network_intelligence(uuid,text) to service_role;
