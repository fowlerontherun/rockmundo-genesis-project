-- Restore the two existing canonical moderation columns if production drift omitted them.
do $$ begin create type public.message_moderation_state as enum ('visible','quarantined','removed'); exception when duplicate_object then null; end $$;
alter table public.direct_messages add column if not exists deleted_at timestamptz, add column if not exists moderation_state public.message_moderation_state not null default 'visible';
create or replace function public.mobile_push_delivery_allowed(p_job_id uuid,p_endpoint text)
returns boolean language plpgsql security definer set search_path='' as $$
declare j record; m record; n record; v_conversation uuid; v_authoritative boolean;
begin
 select o.*,s.profile_id,s.messages,s.activities,s.learning,s.quiet_hours,s.quiet_start,s.quiet_end,s.timezone,d.user_id into j
 from public.mobile_push_outbox o join public.mobile_push_subscriptions s on s.id=o.subscription_id
 join public.mobile_push_devices d on d.id=s.device_id
 where o.id=p_job_id and o.status='sending' and o.lease_until>now() and s.enabled and d.endpoint=p_endpoint;
 if not found then return false; end if;
 if j.profile_id is distinct from (select p.id from public.profiles p where p.user_id=j.user_id and p.died_at is null order by coalesce(p.is_active,false) desc,p.updated_at desc nulls last,p.created_at desc,p.id limit 1) then return false; end if;
 if j.quiet_hours and public.mobile_push_is_quiet((now() at time zone j.timezone)::time,j.quiet_start,j.quiet_end) then return false; end if;
 if j.kind='activity' then return j.activities; end if;
 if j.kind='course' then return j.learning; end if;
 if j.kind<>'message' or not j.messages then return false; end if;
 if j.source_key like 'legacy:%' then
 select dm.* into m from public.direct_messages dm where dm.id::text=substring(j.source_key from 8) and dm.conversation_id is null and dm.recipient_profile_id=j.profile_id;
 else
 select nn.* into n from public.notifications nn where nn.id::text=j.source_key and nn.user_id=j.user_id and nn.profile_id=j.profile_id and nn.type='direct_message' and nn.read_at is null;
 if not found then return false; end if;
 select dm.* into m from public.direct_messages dm where dm.id::text=n.metadata->>'message_id' and dm.conversation_id::text=n.metadata->>'conversation_id';
 end if;
 if not found or m.deleted_at is not null or m.moderation_state<>'visible' or public.are_profiles_blocked(j.profile_id,m.sender_profile_id) or public.is_profile_muted(j.profile_id,m.sender_profile_id) then return false; end if;
 if m.recipient_profile_id is not null then
 if m.recipient_profile_id<>j.profile_id or m.read_at is not null then return false; end if;
 end if;
 if m.conversation_id is null then return m.recipient_profile_id=j.profile_id; end if;
 v_conversation:=m.conversation_id;
 select c.membership_source='authoritative' into v_authoritative from public.conversations c where c.id=v_conversation and not c.is_closed;
 if not found then return false; end if;
 if v_authoritative then perform public._sync_authoritative_conversation_members(v_conversation); end if;
 return exists(select 1 from public.conversation_participants cp where cp.conversation_id=v_conversation and cp.profile_id=j.profile_id and cp.left_at is null and (cp.muted_until is null or cp.muted_until<=now()) and (cp.last_read_at is null or cp.last_read_at<m.created_at));
end $$;
revoke all on function public.mobile_push_delivery_allowed(uuid,text) from public,anon,authenticated;
grant execute on function public.mobile_push_delivery_allowed(uuid,text) to service_role;
