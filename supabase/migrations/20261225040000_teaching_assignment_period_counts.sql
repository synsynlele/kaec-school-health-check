-- Read-only display field on the existing authorised workspace stream projection.
-- The index khpos_periods_stream(stream_id,is_active) covers the count.
do $migration$
declare src text; revised text;
begin
 src:=pg_get_functiondef('public.khpos_ops_get_academic_delivery_server(uuid,uuid)'::regprocedure);
 if (length(src)-length(replace(src,$old$'schedulePrepared',khpos_private.is_schedule_prepared(s.id),$old$,'')))/length($old$'schedulePrepared',khpos_private.is_schedule_prepared(s.id),$old$)<>1 then raise exception 'Teaching workspace projection hook changed';end if;
 revised:=replace(src,$old$'schedulePrepared',khpos_private.is_schedule_prepared(s.id),$old$,
 $new$'schedulePrepared',khpos_private.is_schedule_prepared(s.id),
    'activePeriodCount',(select count(*) from public.khpos_ops_class_periods period where period.stream_id=s.id and period.organisation_id=s.organisation_id and period.is_active),$new$);
 execute revised;
end $migration$;
