-- Apply as an explicit coordinated release gate. Do not allow rollback
-- to the proofless signature; a temporary unavailable fee portal is safer.
revoke all on function public.khpos_parent_fee_totals(uuid,jsonb) from public,anon,authenticated,service_role;
