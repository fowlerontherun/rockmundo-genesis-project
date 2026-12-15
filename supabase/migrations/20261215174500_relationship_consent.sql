alter table public.marriages drop constraint if exists marriages_status_check;
alter table public.marriages add constraint marriages_status_check check
  (status in ('proposed','accepted','active','separated','divorced','declined','cancelled'));
update public.marriages set status='declined' where status='divorced' and end_reason='proposal_declined';

create or replace function public.guard_marriage_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a uuid;
  b uuid;
begin
  if auth.uid() is null then return new; end if;
  perform 1 from public.profiles where id in (new.partner_a_id,new.partner_b_id) order by id for update;
  select user_id into a from public.profiles where id=new.partner_a_id;
  select user_id into b from public.profiles where id=new.partner_b_id;
  if a is null or b is null or a=b or auth.uid() not in (a,b) then
    raise exception 'Choose two distinct player accounts';
  end if;
  if tg_op='INSERT' then
    if auth.uid()<>a or new.status is distinct from 'proposed' then raise exception 'Proposal required'; end if;
    if exists (select 1 from public.marriages m where m.status in ('proposed','accepted','active','separated')
      and (m.partner_a_id in (new.partner_a_id,new.partner_b_id) or m.partner_b_id in (new.partner_a_id,new.partner_b_id))) then
      raise exception 'Resolve the existing proposal or marriage first';
    end if;
  else
    if (old.id,old.partner_a_id,old.partner_b_id) is distinct from (new.id,new.partner_a_id,new.partner_b_id) then
      raise exception 'Marriage participants cannot change';
    end if;
    if old.status = new.status then
      if old.wedding_id is distinct from new.wedding_id and not (pg_trigger_depth()=2 and old.status='accepted' and old.wedding_id is null and exists (select 1 from public.weddings where id=new.wedding_id and marriage_id=old.id and status='planned')) then raise exception 'Use the wedding planner'; end if;
      return new;
    end if;
    if old.wedding_id is distinct from new.wedding_id then raise exception 'Cannot change ceremony during transition'; end if;
    if old.status='proposed' and auth.uid()=b and new.status in ('accepted','declined') then return new; end if;
    if new.status='cancelled' and (old.status='accepted' or (old.status='proposed' and auth.uid()=a)) then
      update public.weddings set status='cancelled' where marriage_id=old.id and status='planned';
      return new;
    end if;
    if old.status in ('active','separated') and new.status='divorced' then return new; end if;
    raise exception 'Invalid marriage transition';
  end if;
  return new;
end $$;
drop trigger if exists guard_marriage_consent on public.marriages;
create trigger guard_marriage_consent before insert or update on public.marriages
for each row execute function public.guard_marriage_consent();

-- Lock the marriage before the ceremony, in the same order as cancellation.
create or replace function public.finish_engaged_wedding(p_wedding uuid, p_attendance integer, p_fame integer, p_gifts bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  m public.marriages%rowtype;
begin
  select * into m from public.marriages where id=(select marriage_id from public.weddings where id=p_wedding) for update;
  if not found or m.status <> 'accepted' or m.wedding_id is distinct from p_wedding then return false; end if;
  update public.weddings set status='completed',actual_attendance=p_attendance,fame_gained=p_fame,
    media_buzz=round(p_fame * 0.5),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('total_gift_cents',p_gifts)
    where id=p_wedding and marriage_id=m.id and status='planned' and ceremony_at<=now();
  if not found then return false; end if;
  update public.marriages set status='active',started_at=now(),last_anniversary_at=now() where id=m.id;
  update public.profiles set fame=least(2000000000,coalesce(fame,0)::bigint+p_fame)
    where id in (m.partner_a_id,m.partner_b_id);
  return true;
end $$;
revoke all on function public.finish_engaged_wedding(uuid,integer,integer,bigint) from public, anon, authenticated;
grant execute on function public.finish_engaged_wedding(uuid,integer,integer,bigint) to service_role;

-- Link a plan atomically. Existing wedding insert policies still apply.
create or replace function public.link_engaged_wedding() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.status <> 'planned' then raise exception 'New weddings must be planned'; end if;
  update public.marriages set wedding_id=new.id
    where id=new.marriage_id and status='accepted' and wedding_id is null;
  if not found then raise exception 'An unplanned engagement is required'; end if;
  return new;
end $$;
drop trigger if exists link_engaged_wedding on public.weddings;
create trigger link_engaged_wedding after insert on public.weddings
for each row execute function public.link_engaged_wedding();
