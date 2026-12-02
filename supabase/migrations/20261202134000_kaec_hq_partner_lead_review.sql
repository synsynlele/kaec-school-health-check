-- Lead Pathfinder reviews existing partner records without gaining agreement authority.
create function public.kaec_hq_partner_lead_allowed(p_actor uuid,p_email text)
returns boolean language sql stable set search_path=public,pg_temp as $$
 select exists(select 1 from public.kaec_hq_members m where m.user_id=p_actor and m.status='active' and lower(m.email)=lower(p_email)
 and (m.role='vision_custodian' or (m.role='team_member' and exists(select 1 from public.kaec_hq_network_leads l where l.network_key='partners' and l.leader_user_id=p_actor))));
$$;
create function public.kaec_hq_partner_lead_snapshot(p_actor uuid,p_email text,p_engagement uuid)
returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare v_id uuid; v_schools jsonb;
begin
 if not public.kaec_hq_partner_lead_allowed(p_actor,p_email) then raise exception 'Partner leadership appointment required.' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',o.name,'pathfinder',m.display_name) order by o.name),'[]'::jsonb)
 into v_schools from public.kaec_hq_school_engagements e join public.organisations o on o.id=e.organisation_id
 left join public.kaec_hq_members m on m.user_id=e.representative_user_id and m.status='active'
 where e.engagement_status='active' and e.contract_verified_at is not null and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 and not exists(select 1 from public.kaec_hq_kns_portfolios p where p.organisation_id=o.id and p.active);
 select (s->>'id')::uuid into v_id from jsonb_array_elements(v_schools) s where p_engagement is null or (s->>'id')::uuid=p_engagement limit 1;
 if p_engagement is not null and v_id is null then raise exception 'Partner agreement outside your portfolio.' using errcode='42501'; end if;
 return jsonb_build_object('schools',v_schools,'selected',v_id,
 'commitments',coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc) from
 (select id,title,agreed_expectation,evidence_expected,status,priority,due_on,progress_note,evidence_reference,updated_at
  from public.kaec_hq_school_commitments where engagement_id=v_id and status in ('blocked','evidence_submitted')
  order by updated_at desc limit 100) x),'[]'::jsonb),
 'visits',coalesce((select jsonb_agg(to_jsonb(x) order by x.scheduled_start_at desc) from
 (select id,title,mode,status,scheduled_start_at,outcome_note,issues_note,resolution_note,evidence_reference,next_action,updated_at,reviewed_at,review_note
  from public.kaec_hq_pathfinder_sessions where engagement_id=v_id and status in ('scheduled','checked_in','completed')
  order by scheduled_start_at desc limit 100) x),'[]'::jsonb),
 'capped',(select count(*)>100 from public.kaec_hq_school_commitments where engagement_id=v_id and status in ('blocked','evidence_submitted'))
 or (select count(*)>100 from public.kaec_hq_pathfinder_sessions where engagement_id=v_id and status in ('scheduled','checked_in','completed')));
end;
$$;

create function public.kaec_hq_partner_lead_review(p_actor uuid,p_email text,p_engagement uuid,p_input jsonb,p_aal text)
returns void language plpgsql set search_path=public,pg_temp as $$
declare v_e public.kaec_hq_school_engagements%rowtype; v_c public.kaec_hq_school_commitments%rowtype; v_s public.kaec_hq_pathfinder_sessions%rowtype;
 v_note text:=btrim(coalesce(p_input->>'note','')); v_action text:=p_input->>'action'; v_id uuid:=(p_input->>'id')::uuid;
begin
 perform 1 from public.kaec_hq_members where user_id=p_actor and status='active' and lower(email)=lower(p_email) for share;
 perform 1 from public.kaec_hq_network_leads where network_key='partners' for share;
 if not public.kaec_hq_partner_lead_allowed(p_actor,p_email) then raise exception 'Partner leadership appointment required.' using errcode='42501'; end if;
 select e.* into v_e from public.kaec_hq_school_engagements e join public.organisations o on o.id=e.organisation_id
 where e.id=p_engagement and e.engagement_status='active' and e.contract_verified_at is not null and o.status='active' and o.partner_status='active'
 and 'khpos_core'=any(o.partner_entitlements) and not exists(select 1 from public.kaec_hq_kns_portfolios p where p.organisation_id=o.id and p.active) for update of e;
 if not found then raise exception 'Partner agreement outside your portfolio.' using errcode='42501'; end if;
 if length(v_note) not between 15 and 1500 then raise exception 'Provide a meaningful independent review reason.'; end if;
 if v_action in ('verify','return') then
   select * into v_c from public.kaec_hq_school_commitments where id=v_id and engagement_id=v_e.id for update;
   if not found then raise exception 'Partner evidence outside your portfolio.' using errcode='42501'; end if;
   if v_c.status<>'evidence_submitted' or v_c.updated_at is distinct from (p_input->>'updatedAt')::timestamptz then raise exception 'Evidence changed; refresh and retry.'; end if;
   if v_c.updated_by=p_actor or v_e.representative_user_id=p_actor then raise exception 'Independent reviewer required.' using errcode='42501'; end if;
   if v_c.priority='critical' and p_aal is distinct from 'aal2' then raise exception 'Verify MFA for critical evidence.' using errcode='42501'; end if;
   update public.kaec_hq_school_commitments set status=case when v_action='verify' then 'verified' else 'in_progress' end,
    progress_note=v_note,verified_by=case when v_action='verify' then p_actor end,verified_at=case when v_action='verify' then now() end,updated_by=p_actor,updated_at=clock_timestamp() where id=v_id;
 elsif v_action='review_visit' then
   select * into v_s from public.kaec_hq_pathfinder_sessions where id=v_id and engagement_id=v_e.id for update;
   if not found then raise exception 'Partner visit outside your portfolio.' using errcode='42501'; end if;
   if v_s.status<>'completed' or v_s.reviewed_at is not null or v_s.updated_at is distinct from (p_input->>'updatedAt')::timestamptz then raise exception 'Visit changed; refresh and retry.'; end if;
   if v_s.representative_user_id=p_actor or v_s.created_by=p_actor or v_s.updated_by=p_actor then raise exception 'Independent reviewer required.' using errcode='42501'; end if;
   update public.kaec_hq_pathfinder_sessions set reviewed_by=p_actor,reviewed_at=now(),review_note=v_note,updated_by=p_actor,updated_at=clock_timestamp() where id=v_id;
 else raise exception 'Unknown partner review action.';
 end if;
end;
$$;
revoke all on function public.kaec_hq_partner_lead_allowed(uuid,text),public.kaec_hq_partner_lead_snapshot(uuid,text,uuid),public.kaec_hq_partner_lead_review(uuid,text,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.kaec_hq_partner_lead_allowed(uuid,text),public.kaec_hq_partner_lead_snapshot(uuid,text,uuid),public.kaec_hq_partner_lead_review(uuid,text,uuid,jsonb,text) to service_role;
