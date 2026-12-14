LOCK TABLE public.gig_song_performances IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE IF NOT EXISTS public.gig_song_performance_duplicate_archive (
 original_id uuid PRIMARY KEY, canonical_id uuid NOT NULL, gig_outcome_id uuid NOT NULL, position integer NOT NULL, row_snapshot jsonb NOT NULL, archived_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gig_song_performance_duplicate_archive ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_song_performance_duplicate_archive FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.gig_song_performance_duplicate_archive TO service_role;
WITH ranked AS (
 SELECT s.*,row_number() OVER (PARTITION BY gig_outcome_id,position ORDER BY created_at ASC NULLS LAST,id) rn,first_value(id) OVER (PARTITION BY gig_outcome_id,position ORDER BY created_at ASC NULLS LAST,id) canonical_id
 FROM public.gig_song_performances s
)
INSERT INTO public.gig_song_performance_duplicate_archive(original_id,canonical_id,gig_outcome_id,position,row_snapshot)
SELECT r.id,r.canonical_id,r.gig_outcome_id,r.position,to_jsonb(s) FROM ranked r JOIN public.gig_song_performances s ON s.id=r.id WHERE r.rn>1
ON CONFLICT(original_id) DO NOTHING;
DELETE FROM public.gig_song_performances s USING public.gig_song_performance_duplicate_archive a WHERE s.id=a.original_id AND EXISTS(SELECT 1 FROM public.gig_song_performances c WHERE c.id=a.canonical_id AND c.gig_outcome_id=s.gig_outcome_id AND c.position=s.position);
CREATE UNIQUE INDEX IF NOT EXISTS gig_song_performances_outcome_position_unique ON public.gig_song_performances(gig_outcome_id,position);
