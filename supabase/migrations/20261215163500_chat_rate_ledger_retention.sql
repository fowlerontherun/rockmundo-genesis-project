-- Only chat rate counters are pruned; unrelated social surfaces retain their existing history.
create index if not exists mention_delivery_created_idx on chat_internal.mention_delivery(created_at);
select cron.schedule('chat-rate-ledger-retention','17 * * * *',$job$
 delete from chat_internal.mention_delivery where created_at < now()-interval '7 days';
 delete from public.social_rate_limit_events
 where surface in ('chat_message','direct_message','chat_reaction') and created_at < now()-interval '7 days';
$job$);
