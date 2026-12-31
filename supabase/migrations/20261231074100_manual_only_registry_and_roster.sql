-- Retain schedule metadata and history, but make old worker RPCs incapable of importing.
create or replace function public.run_ksi_roster_sync_page(p_job uuid,p_revision uuid,p_session text,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  raise exception 'Automatic sync is disabled. Import manually.' using errcode='42501';
end;
$$;
revoke execute on function public.run_ksi_roster_sync_page(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;

create or replace function public.khpos_registry_run_page_server(p_job uuid,p_revision uuid,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  raise exception 'Automatic sync is disabled. Import manually.' using errcode='42501';
end;
$$;
revoke execute on function public.khpos_registry_run_page_server(uuid,uuid,jsonb) from public,anon,authenticated,service_role;

-- Allow an authorized campus administrator to pause a legacy flag without overwriting its last run/history.
create or replace function public.khpos_registry_schedule_server(p_actor uuid,p_school uuid,p_campus uuid,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid; ctx jsonb;
begin
  ctx:=public.khpos_family_sync_scope_server(p_actor,p_school,p_campus,null); w:=(ctx->>'workspace')::uuid;
  if p_enabled is true then
    raise exception 'Automatic sync is disabled. Import manually.' using errcode='42501';
  end if;
  if p_enabled is false then
    update public.khpos_registry_jobs set enabled=false,revision=gen_random_uuid()
      where school_id=p_school and workspace_id=w and campus_id=p_campus and enabled;
  end if;
  return coalesce((select jsonb_build_object('enabled',enabled,'lastRun',last_run,'status',last_status,'reviewCount',review_count) from public.khpos_registry_jobs where school_id=p_school and workspace_id=w and campus_id=p_campus),'{"enabled":false,"status":"Not scheduled","reviewCount":0}'::jsonb);
end;
$$;
revoke all on function public.khpos_registry_schedule_server(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.khpos_registry_schedule_server(uuid,uuid,uuid,boolean) to service_role;
