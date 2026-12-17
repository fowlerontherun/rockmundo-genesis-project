create function public.frinder_family_overview(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid()) then
 raise exception 'Character unavailable'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
 'id',r.id,'npc_name',r.partner_b_name,'stage',r.stage,'active',r.is_active,
 'commitment',r.commitment_score,'tension',r.tension_score,
 'occupation_group',case when r.partner_b_name in ('Maya','June','Alex') then 'Music' else 'Outside music' end,
 'married_at',m.completed_at,'divorced_at',m.divorced_at,'ceremony_at',w.ceremony_at)
 order by r.updated_at desc)
 from public.romantic_relationships r
 left join public.frinder_npc_marriage_receipts m on m.romance_id=r.id and m.profile_id=p_actor
 left join public.frinder_npc_wedding_plans w on w.romance_id=r.id
 where r.partner_a_id=p_actor and r.partner_a_type='player' and r.partner_b_type='npc'
 and r.metadata->>'source'='frinder' and ((r.is_active and r.stage='engaged') or m.romance_id is not null)), '[]'::jsonb);
end $$;
revoke all on function public.frinder_family_overview(uuid) from public,anon;
grant execute on function public.frinder_family_overview(uuid) to authenticated;
