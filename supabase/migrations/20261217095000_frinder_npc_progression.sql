create or replace function public.frinder_npc(p_actor uuid,p_name text,p_interest text,p_action text default 'read',p_date text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  npc uuid;
  favourite text;
  disliked text;
  score int;
  bond public.romantic_relationships%rowtype;
  gain int;
  trait text;
  grace int;
  relief int;
  last_contact timestamptz;
  missed int:=0;
  required_commitment int;
  eligible boolean:=false;
  next_stage text;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid()
      and age>=18 and is_active and deleted_at is null) then raise exception 'An active adult character is required'; end if;
  select pref,avoid,personality,days,comfort into favourite,disliked,trait,grace,relief from (values
    ('Maya','Live gig','Coffee','Independent',7,5),('Eli','Coffee','Live gig','Home-loving',3,9),
    ('June','Walk','Coffee','Adventurous',6,6),('Sam','Walk','Live gig','Family-oriented',3,10),
    ('Alex','Live gig','Walk','Romantic',4,8),('Nia','Coffee','Walk','Free-spirited',8,4)
  ) as cast_list(person,pref,avoid,personality,days,comfort) where person=p_name;
  if not found or p_interest is null or p_interest not in ('Coffee','Walk','Live gig') then raise exception 'Unknown preference'; end if;
  npc:=md5('rockmundo:frinder:v1:'||p_name)::uuid;
  score:=case p_interest when favourite then 90 when disliked then 40 else 65 end;
  if p_action<>'read' then perform 1 from public.profiles where id=p_actor for update; end if;
  select * into bond from public.romantic_relationships
    where partner_a_id=p_actor and partner_b_id=npc and partner_b_type='npc';
  if bond.id is not null and coalesce(bond.metadata->>'source','') <> 'frinder' then raise exception 'Relationship unavailable'; end if;
  if bond.id is not null then
    last_contact:=greatest(bond.created_at,bond.last_date_at,(bond.metadata->>'frinder_call')::timestamptz);
    missed:=least(15,greatest(0,floor(extract(epoch from now()-last_contact)/86400)::int-grace));
  end if;
  next_stage:=case bond.stage when 'dating' then 'exclusive' when 'exclusive' then 'engaged' end;
  required_commitment:=case next_stage when 'exclusive' then case when trait in ('Independent','Free-spirited') then 65 else 50 end when 'engaged' then case when trait in ('Home-loving','Family-oriented') then 75 else 85 end end;
  eligible:=coalesce(bond.is_active and required_commitment is not null and bond.commitment_score>=required_commitment
    and bond.compatibility_score>=65 and bond.passion_score>=55 and least(100,bond.tension_score+missed*2)<=25
    and bond.last_date_at between now()-interval '48 hours' and now(),false);
  if p_action='progress' then
    if not eligible then raise exception 'Partner is not ready'; end if;
    if exists(select 1 from public.romantic_relationships r where r.id<>bond.id and r.is_active
      and r.stage in ('exclusive','public_relationship','engaged','married')
      and ((r.partner_a_type='player' and r.partner_a_id=p_actor) or (r.partner_b_type='player' and r.partner_b_id=p_actor)))
      then raise exception 'Resolve existing commitments first'; end if;
    update public.romantic_relationships set stage=next_stage,stage_changed_at=now(),updated_at=now()
      where id=bond.id returning * into bond;
    insert into public.romantic_events(romance_id,event_type,old_stage,new_stage,description)
      values(bond.id,'stage_advance',case next_stage when 'exclusive' then 'dating' else 'exclusive' end,next_stage,'NPC accepted the relationship proposal.');
  elsif p_action='like' then
    if bond.id is not null then raise exception 'Already connected or ended'; end if;
    if score<60 then return jsonb_build_object('score',score,'declined',true,'trait',trait,'grace',grace,'relief',relief); end if;
    insert into public.romantic_relationships(partner_a_id,partner_b_id,partner_b_type,partner_b_name,
      initiated_by,compatibility_score,attraction_score,metadata)
    values(p_actor,npc,'npc',p_name,p_actor,score,score,jsonb_build_object('source','frinder','interest',p_interest))
    returning * into bond;
  elsif p_action in ('date','end','call') then
    if bond.is_active is not true or bond.stage not in ('flirting','dating','exclusive','engaged') then
      raise exception 'No current Frinder match'; end if;
    if p_action='end' then
      update public.romantic_relationships set is_active=false,stage='separated',ended_by=p_actor,
        end_reason='breakup',stage_changed_at=now(),updated_at=now() where id=bond.id returning * into bond;
    elsif p_action='call' then
      if last_contact>now()-interval '24 hours' then raise exception 'Call unavailable'; end if;
      update public.romantic_relationships set
        tension_score=greatest(0,least(100,tension_score+missed*2)-relief),
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('frinder_call',now()),
        updated_at=now()
      where id=bond.id and is_active and stage in ('flirting','dating','exclusive','engaged') returning * into bond;
      if not found then raise exception 'Call unavailable'; end if;
    else
      if p_date is null or p_date not in ('Coffee','Walk','Live gig') then raise exception 'Choose a date'; end if;
      gain:=case p_date when favourite then 20 when disliked then 5 else 10 end;
      update public.romantic_relationships set
        tension_score=greatest(0,least(100,tension_score+missed*2)-gain/2),
        commitment_score=least(100,commitment_score+gain),
        passion_score=least(100,passion_score+gain/5),
        stage_changed_at=case when stage='flirting' then now() else stage_changed_at end,
        stage=case when stage='flirting' then 'dating' else stage end,
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('frinder_date',p_date,'frinder_gain',least(gain,100-commitment_score)),
        last_date_at=now(),updated_at=now()
      where id=bond.id and is_active and stage in ('flirting','dating','exclusive','engaged')
        and (last_date_at is null or last_date_at<=now()-interval '24 hours') returning * into bond;
      if not found then raise exception 'Date unavailable'; end if;
    end if;
  elsif p_action is distinct from 'read' then raise exception 'Unknown action';
  end if;
  if p_action in ('date','call','like') then
    missed:=0;
    last_contact:=now();
  end if;
  next_stage:=case bond.stage when 'dating' then 'exclusive' when 'exclusive' then 'engaged' end;
  required_commitment:=case next_stage when 'exclusive' then case when trait in ('Independent','Free-spirited') then 65 else 50 end when 'engaged' then case when trait in ('Home-loving','Family-oriented') then 75 else 85 end end;
  eligible:=coalesce(bond.is_active and required_commitment is not null and bond.commitment_score>=required_commitment
    and bond.compatibility_score>=65 and bond.passion_score>=55 and least(100,bond.tension_score+missed*2)<=25
    and bond.last_date_at between now()-interval '48 hours' and now(),false);
  return jsonb_build_object('next_stage',next_stage,'required_commitment',required_commitment,'eligible',eligible,'passion',bond.passion_score,'trait',trait,'grace',grace,'relief',relief,
    'missed',missed,'tension',least(100,bond.tension_score+missed*2),
    'can_call',last_contact<=now()-interval '24 hours',
    'call_at',last_contact+interval '24 hours',
    'score',coalesce(bond.compatibility_score,score),'stage',case when bond.is_active=false then 'ended' else bond.stage end,
    'commitment',bond.commitment_score,'last',bond.metadata->>'frinder_date','gain',bond.metadata->>'frinder_gain',
    'ready',bond.last_date_at is null or bond.last_date_at<=now()-interval '24 hours',
    'next',bond.last_date_at+interval '24 hours');
end $$;
revoke all on function public.frinder_npc(uuid,text,text,text,text) from public,anon;
grant execute on function public.frinder_npc(uuid,text,text,text,text) to authenticated;
