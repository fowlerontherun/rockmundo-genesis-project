-- Disposable full-schema verification; rollback all fixture changes.
begin;
do $test$
declare
  u uuid:='a1100000-0000-4000-8000-000000000001';
  p uuid;
  v_book public.skill_books;
  v_cash numeric;
begin
  select id,cash into strict p,v_cash from public.profiles where user_id=u and is_active and deleted_at is null and died_at is null;
  if (select count(*) from public.skill_books where left(skill_slug,7)='animal_' and not is_active)<>6
    or exists(select 1 from public.skill_books where left(skill_slug,7)='animal_' and is_active is distinct from false) then
    raise exception 'animal_book_catalogue_invalid';
  end if;
  select * into strict v_book from public.skill_books where title='Your First Companion' and skill_slug='animal_basic_care';
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  begin
    insert into public.player_book_purchases(user_id,profile_id,book_id,purchase_price)
    values(u,p,v_book.id,0);
    raise exception 'direct_purchase_succeeded';
  exception when insufficient_privilege then null;
  end;
  reset role;
  -- Simulate accidental catalogue activation; the normal purchase transaction
  -- must fail without charging the player.
  update public.skill_books set is_active=true where id=v_book.id;
  update public.profiles set cash=greatest(coalesce(cash,0),1000) where id=p;
  select cash into v_cash from public.profiles where id=p;
  set local role authenticated;
  begin
    perform public.purchase_skill_book(p,v_book.id);
    raise exception 'atomic_purchase_bypassed_release';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_book_release_locked' then raise; end if;
  end;
  reset role;
  begin
    insert into public.player_book_reading_sessions(user_id,profile_id,book_id,purchase_id,scheduled_end_date,auto_read)
    values(u,p,v_book.id,gen_random_uuid(),now()+interval '2 days',false);
    raise exception 'reading_bypassed_release';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_book_release_locked' then raise; end if;
  end;
  begin
    insert into public.player_skill_books(user_id,profile_id,book_id,book_title,skill_focus,xp_reward)
    values(u,p,v_book.id,v_book.title,v_book.skill_slug,10);
    raise exception 'legacy_book_bypassed_release';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_book_release_locked' then raise; end if;
  end;
  if (select cash from public.profiles where id=p) is distinct from v_cash
    or exists(select 1 from public.player_book_purchases where book_id=v_book.id)
    or exists(select 1 from public.player_book_reading_sessions where book_id=v_book.id)
    or exists(select 1 from public.player_skill_books where book_id=v_book.id)
    or exists(select 1 from public.skill_progress where profile_id=p and left(skill_slug::text,7)='animal_') then
    raise exception 'book_release_test_changed_player_state';
  end if;
end $test$;
rollback;
