-- Network operating indicators. Exact campus scoping; aggregate only, no individual names or report answers.
create function public.kaec_hq_operational_indicators(p_actor uuid,p_email text)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare d date:=(now() at time zone 'Africa/Lagos')::date; v_campuses jsonb;
begin
 if not exists(select 1 from public.kaec_hq_launch_scope(p_actor,p_email) a where a.network_lead) then
   raise exception 'KNS network leadership required.' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('portfolioId',a.portfolio_id,'schoolId',a.organisation_id,'school',a.school_name,'campus',a.campus_name,
 'staff',jsonb_build_object('checkedInToday',s.in_today,'checkedOutToday',s.out_today,'presenceRecords7d',s.seven_days),
 'lessons',jsonb_build_object('recorded',l.recorded,'completed',l.completed,'partial',l.partial,'notHeld',l.not_held,'other',l.other),
 'targets',jsonb_build_object('due',t.due,'verifiedDelivered',t.verified_delivered,'recovery',t.recovery),
 'hqls',jsonb_build_object('full',h.full_count,'walkthroughs',h.walk_count),
 'reports',jsonb_build_object('due7d',r.due_count,'accepted7d',r.accepted,'awaitingReview',r.awaiting_review,'overdue',r.overdue)
 ) order by a.school_name,a.campus_name),'[]'::jsonb)
 into v_campuses from public.kaec_hq_kns_access(p_actor,p_email,null) a
 cross join lateral (
  select count(*) filter(where x.local_day=d) in_today,count(*) filter(where x.local_day=d and x.checked_out_at is not null) out_today,count(*) seven_days
  from public.khpos_ops_staff_day_presence x where x.organisation_id=a.organisation_id and x.campus_id=a.campus_id and x.local_day between d-6 and d
 ) s
 cross join lateral (
  select count(*) recorded,count(*) filter(where x.outcome='completed') completed,count(*) filter(where x.outcome='partial') partial,
   count(*) filter(where x.outcome='not_held') not_held,count(*) filter(where x.outcome is null or x.outcome not in ('completed','partial','not_held')) other
  from public.khpos_ops_class_sessions x join public.khpos_ops_academic_delivery_streams y on y.id=x.stream_id and y.organisation_id=x.organisation_id
  where x.organisation_id=a.organisation_id and y.campus_id=a.campus_id and x.local_day between d-6 and d
 ) l
 cross join lateral (
  select count(*) due,count(*) filter(where x.verification_state='verified' and x.state in ('delivered','recovered','closed')) verified_delivered,
  count(*) filter(where x.state in ('missed','partial','recovery_required')) recovery
  from public.khpos_ops_academic_weekly_targets x join public.khpos_ops_academic_delivery_streams y on y.id=x.stream_id and y.organisation_id=x.organisation_id
  where x.organisation_id=a.organisation_id and y.campus_id=a.campus_id and y.status not in ('cancelled','draft') and x.planned_end_date between d-6 and d
 ) t
 cross join lateral (
  select count(*) filter(where x.observation_mode='full') full_count,count(*) filter(where x.observation_mode='walk') walk_count
  from public.khpos_ops_hqls_fidelity_observations x join public.khpos_ops_academic_delivery_streams y on y.id=x.stream_id and y.organisation_id=x.organisation_id
  where x.organisation_id=a.organisation_id and y.campus_id=a.campus_id and (x.observed_at at time zone 'Africa/Lagos')::date between d-6 and d
 ) h
 cross join lateral (
  select count(*) filter(where (x.due_at at time zone 'Africa/Lagos')::date between d-6 and d and x.status<>'withdrawn') due_count,
   count(*) filter(where (x.due_at at time zone 'Africa/Lagos')::date between d-6 and d and x.status='accepted') accepted,
   count(*) filter(where x.status='submitted') awaiting_review,count(*) filter(where x.status in ('draft','returned') and x.due_at<now()) overdue
  from public.khpos_reports x where x.school_id=a.organisation_id and x.campus_id=a.campus_id
 ) r where a.network_lead;
 return jsonb_build_object('from',d-6,'to',d,'campuses',v_campuses);
end;
$$;
revoke all on function public.kaec_hq_operational_indicators(uuid,text) from public,anon,authenticated;
grant execute on function public.kaec_hq_operational_indicators(uuid,text) to service_role;
