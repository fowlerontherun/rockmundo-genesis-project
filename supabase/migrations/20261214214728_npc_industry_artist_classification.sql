alter table public.npc_industry_artists
 add column activity_classification text not null default 'unreviewed' check(activity_classification in ('unreviewed','active','hiatus','retired','disbanded','deceased')),
 add column classification_reviewed_at timestamptz,
 add column classification_source text,
 add constraint npc_industry_classification_review check(activity_classification='unreviewed' or (classification_reviewed_at is not null and classification_source is not null and length(trim(classification_source))>0)),
 add constraint npc_industry_real_activation_review check(not enabled or identity_type<>'real' or activity_classification='active');
-- Historical, established facts only; no inference about current touring activity for other identities.
update public.npc_industry_artists set activity_classification='deceased',classification_reviewed_at=statement_timestamp(),classification_source='Established historical fact: Michael Jackson died in 2009; Mac Miller died in 2018.'
where identity_type='real' and not enabled and activity_classification='unreviewed' and artist_key in ('spotify:3fMbdgg4jU18AjLCKBhRSm','spotify:4LLpKhyESsyAXpc4laK94U');
comment on column public.npc_industry_artists.activity_classification is 'Real-world identity review, separate from simulated career state and retirement. Real artists require active classification AND approved rights before enabling. Fictional artists are unaffected.';
