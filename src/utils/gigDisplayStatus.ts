/** Presentation only: never mutate the canonical gig lifecycle from a client clock. */
export function gigDisplayStatus(gig: { status?: string | null; scheduled_end?: string | null; result_ready_at?: string | null }, now = Date.now()): string {
  const status = gig.status ?? 'scheduled';
  if (status === 'cancelled') return status;
  if (status === 'completed') return gig.result_ready_at ? 'completed' : 'processing_outcome';
  if (status === 'ready_for_completion' || status === 'processing_outcome') return 'processing_outcome';
  const end = Date.parse(gig.scheduled_end ?? '');
  if (status === 'in_progress' && Number.isFinite(end) && now >= end) return 'processing_outcome';
  return status;
}
