CREATE OR REPLACE FUNCTION public.moderate_player_report(p_report_id uuid, p_status text DEFAULT NULL::text, p_priority text DEFAULT NULL::text, p_resolution_summary text DEFAULT NULL::text, p_note text DEFAULT NULL::text, p_assign_to_self boolean DEFAULT false, p_duplicate_of_report_id uuid DEFAULT NULL::uuid)
 RETURNS player_reports
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_before public.player_reports;
  v_after public.player_reports;
  v_actor_profile uuid := public.current_profile_id();
  v_action text := 'moderation_update';
  v_terminal boolean;
begin
  if auth.uid() is null or not (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    or public.has_role(auth.uid(), 'moderator'::public.app_role)
  ) then raise exception 'Not authorised'; end if;

  if p_status is not null and p_status not in ('submitted','triage','under_review','awaiting_information','action_taken','no_action','duplicate','closed') then
    raise exception 'Invalid report status';
  end if;
  if p_priority is not null and p_priority not in ('low','normal','high','urgent') then
    raise exception 'Invalid report priority';
  end if;
  if p_duplicate_of_report_id is not null and p_duplicate_of_report_id = p_report_id then
    raise exception 'A report cannot duplicate itself';
  end if;

  select * into v_before from public.player_reports where id = p_report_id for update;
  if not found then raise exception 'Report not found'; end if;

  if p_status in ('action_taken','no_action','closed') and nullif(trim(coalesce(p_resolution_summary,v_before.resolution_summary,'')),'') is null then raise exception 'A resolution summary is required'; end if;
  if p_status='duplicate' and (p_duplicate_of_report_id is null or not exists(select 1 from public.player_reports where id=p_duplicate_of_report_id and duplicate_of_report_id is null and status<>'duplicate')) then raise exception 'Select a valid original report'; end if;
  v_terminal := coalesce(p_status, v_before.status) in ('action_taken','no_action','duplicate','closed');

  update public.player_reports
  set status = coalesce(p_status, status),
      priority = coalesce(p_priority, priority),
      resolution_summary = case when p_resolution_summary is null then resolution_summary else nullif(left(trim(p_resolution_summary), 2000), '') end,
      assigned_moderator_id = case when p_assign_to_self then v_actor_profile else assigned_moderator_id end,
      duplicate_of_report_id = case when p_status = 'duplicate' then p_duplicate_of_report_id when p_status is not null then null else duplicate_of_report_id end,
      reviewed_at = case when coalesce(p_status, status) <> 'submitted' then coalesce(reviewed_at, now()) else reviewed_at end,
      resolved_at = case when v_terminal then coalesce(resolved_at, now()) when p_status is not null then null else resolved_at end,
      updated_at = now()
  where id = p_report_id
  returning * into v_after;

  if p_status is not null and p_status is distinct from v_before.status then v_action := 'status_changed';
  elsif p_priority is not null and p_priority is distinct from v_before.priority then v_action := 'priority_changed';
  elsif p_assign_to_self then v_action := 'assigned';
  end if;

  insert into public.player_report_moderation_audit(
    report_id, actor_user_id, actor_profile_id, action, before_state, after_state, note
  ) values (
    p_report_id,
    auth.uid(),
    v_actor_profile,
    v_action,
    to_jsonb(v_before) - 'evidence' - 'context',
    to_jsonb(v_after) - 'evidence' - 'context',
    nullif(left(trim(coalesce(p_note, '')), 1000), '')
  );

  return v_after;
end;
$function$;
revoke execute on function public.moderate_player_report(uuid,text,text,text,text,boolean,uuid),public.get_moderation_report_queue(text,integer) from public,anon;
grant execute on function public.moderate_player_report(uuid,text,text,text,text,boolean,uuid),public.get_moderation_report_queue(text,integer) to authenticated;
revoke insert,update,delete,truncate on public.player_reports,public.player_report_moderation_audit from authenticated,anon,public;
