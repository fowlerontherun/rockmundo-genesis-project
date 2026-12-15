create table public.frinder_members (
  id uuid primary key references public.profiles(id) on delete cascade,
  interest text not null check (interest in ('Gigs','Quiet nights','Travel')),
  joined_at timestamptz not null default now()
);
create table public.frinder_choices (
  actor uuid references public.frinder_members(id) on delete cascade,
  target uuid references public.frinder_members(id) on delete cascade,
  choice text not null check (choice in ('like','pass','hide')),
  outing text check (outing in ('Coffee','Live gig','Walk')),
  primary key(actor,target), check (actor<>target)
);
create index frinder_choices_target on public.frinder_choices(target);
alter table public.frinder_members enable row level security;
alter table public.frinder_choices enable row level security;
revoke all on public.frinder_members, public.frinder_choices from public, anon, authenticated;

create function public.frinder_session(p_actor uuid, p_action text default 'read',
 p_target uuid default null, p_value text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  member text;
  mine text;
  theirs text;
  cards jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid())
    then raise exception 'Character unavailable'; end if;
  if p_action='leave' then
    delete from public.frinder_members where id=p_actor;
    return '{"joined":false}';
  end if;
  if not exists(select 1 from public.profiles where id=p_actor and age>=18 and is_active and deleted_at is null)
    then return '{"unavailable":true}'; end if;
  if p_action='join_adult' then
    insert into public.frinder_members(id,interest) values(p_actor,p_value)
      on conflict(id) do update set interest=excluded.interest;
  end if;
  select interest into member from public.frinder_members where id=p_actor;
  if member is null then return '{"joined":false}'; end if;

  if p_action in ('like','pass','hide','withdraw','date','cancel_date') then
    perform 1 from public.frinder_members where id in (p_actor,p_target) order by id for update;
    if not exists(select 1 from public.frinder_members m join public.profiles p on p.id=m.id
      where p.id=p_target and p.user_id<>auth.uid() and p.age>=18 and p.is_active and p.deleted_at is null)
      or exists(select 1 from public.player_blocks where removed_at is null and
        (blocker_id,blocked_id) in ((p_actor,p_target),(p_target,p_actor)))
      then raise exception 'Profile unavailable'; end if;
    select choice into mine from public.frinder_choices where actor=p_actor and target=p_target;
    select choice into theirs from public.frinder_choices where actor=p_target and target=p_actor;
    if mine='hide' or theirs='hide' then raise exception 'Profile unavailable'; end if;
    if p_action in ('date','cancel_date') then
      if mine is distinct from 'like' or theirs is distinct from 'like' then raise exception 'Match required'; end if;
      update public.frinder_choices set outing=case when p_action='date' then p_value end
        where actor=p_actor and target=p_target;
    elsif p_action='withdraw' then
      delete from public.frinder_choices where actor=p_actor and target=p_target;
      update public.frinder_choices set outing=null where actor=p_target and target=p_actor;
    else
      if p_action='hide' then
        delete from public.frinder_choices where actor=p_target and target=p_actor;
      elsif mine='like' and theirs='like' then raise exception 'End the match first';
      end if;
      insert into public.frinder_choices(actor,target,choice) values(p_actor,p_target,p_action)
        on conflict(actor,target) do update set choice=excluded.choice,outing=null;
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',coalesce(nullif(p.display_name,''),'Musician'),'age',p.age,
    'interest',m.interest,'choice',a.choice,'matched',coalesce(a.choice='like' and b.choice='like',false),
    'mine',a.outing,'theirs',case when a.choice='like' and b.choice='like' then b.outing end)
    order by (m.interest=member) desc,m.joined_at,p.id),'[]'::jsonb) into cards
  from public.frinder_members m join public.profiles p on p.id=m.id
  left join public.frinder_choices a on a.actor=p_actor and a.target=p.id
  left join public.frinder_choices b on b.actor=p.id and b.target=p_actor
  where p.user_id<>auth.uid() and p.age>=18 and p.is_active and p.deleted_at is null
    and a.choice is distinct from 'hide' and b.choice is distinct from 'hide'
    and not exists(select 1 from public.player_blocks where removed_at is null and
       (blocker_id,blocked_id) in ((p_actor,p.id),(p.id,p_actor)));
  return jsonb_build_object('joined',true,'interest',member,'cards',cards);
end $$;
revoke all on function public.frinder_session(uuid,text,uuid,text) from public,anon;
grant execute on function public.frinder_session(uuid,text,uuid,text) to authenticated;
