-- Read-only, privileged audit. Pending entries are not instructions to replay.
SELECT c.name,p.company_id,p.source_type,p.pending_reason,count(*) AS pending_events,
       sum(p.amount_minor)/100.0 AS signed_total_game_dollars,
       min(p.created_at) AS first_pending,max(p.created_at) AS last_pending
FROM public.company_scheduled_finance_postings p
LEFT JOIN public.companies c ON c.id=p.company_id
WHERE p.posting_status='pending'
GROUP BY c.name,p.company_id,p.source_type,p.pending_reason
ORDER BY c.name,p.source_type,p.pending_reason;

SELECT c.name,p.source_type,p.source_id,p.amount_minor,p.ledger_transaction_id,
       coalesce(sum(CASE WHEN e.entry_direction='credit' THEN e.amount_minor
                        WHEN e.entry_direction='debit' THEN -e.amount_minor END),0) AS actual_company_delta_minor
FROM public.company_scheduled_finance_postings p
LEFT JOIN public.companies c ON c.id=p.company_id
LEFT JOIN public.financial_accounts a ON a.owner_type='company' AND a.owner_id=p.company_id AND a.is_primary
LEFT JOIN public.financial_ledger_entries e ON e.account_id=a.id AND e.transaction_id=p.ledger_transaction_id
WHERE p.posting_status='posted'
GROUP BY c.name,p.source_type,p.source_id,p.amount_minor,p.ledger_transaction_id
HAVING coalesce(sum(CASE WHEN e.entry_direction='credit' THEN e.amount_minor
                        WHEN e.entry_direction='debit' THEN -e.amount_minor END),0)<>p.amount_minor;

SELECT c.name,c.balance AS recorded_balance,a.current_balance_minor/100.0 AS ledger_balance,
       round(c.balance-a.current_balance_minor/100.0,2) AS gap
FROM public.companies c LEFT JOIN public.financial_accounts a
  ON a.owner_type='company' AND a.owner_id=c.id AND a.is_primary
ORDER BY c.name;
