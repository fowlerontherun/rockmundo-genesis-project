CREATE TABLE public.gig_equipment_wear_receipts (
 gig_id uuid PRIMARY KEY REFERENCES public.gigs(id),
 band_id uuid NOT NULL REFERENCES public.bands(id),
 selection_mode text NOT NULL,
 changes jsonb NOT NULL DEFAULT '[]',
 recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gig_equipment_wear_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_equipment_wear_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.gig_equipment_wear_receipts TO service_role;
CREATE OR REPLACE FUNCTION public.apply_band_equipment_wear_on_gig_completion()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE mode text; ids uuid[]; changes jsonb;
BEGIN
 IF OLD.status='completed' OR NEW.status<>'completed' OR NEW.band_id IS NULL THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.gig_equipment_wear_receipts WHERE gig_id=NEW.id) THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.gig_equipment_loadouts WHERE gig_id=NEW.id) THEN
  mode:='recorded_loadout';
  SELECT array_agg(DISTINCT l.band_stage_equipment_id) INTO ids FROM public.gig_equipment_loadouts l JOIN public.band_stage_equipment e ON e.id=l.band_stage_equipment_id AND e.band_id=NEW.band_id WHERE l.gig_id=NEW.id AND l.is_primary IS TRUE AND l.is_spare IS NOT TRUE;
 ELSIF EXISTS(SELECT 1 FROM public.band_stage_equipment WHERE band_id=NEW.band_id AND is_active IS TRUE) THEN
  mode:='manual_fallback';
  SELECT array_agg(id) INTO ids FROM public.band_stage_equipment WHERE band_id=NEW.band_id AND is_active IS TRUE;
 ELSE
  mode:='automatic_fallback';
  SELECT array_agg(id) INTO ids FROM (SELECT DISTINCT ON (coalesce(nullif(lower(equipment_type),''),id::text)) id FROM public.band_stage_equipment WHERE band_id=NEW.band_id ORDER BY coalesce(nullif(lower(equipment_type),''),id::text),round(coalesce(quality_rating,40)*0.75+coalesce(condition_rating,70)*0.25) DESC,id) ranked;
 END IF;
 WITH locked AS (SELECT id,greatest(0,least(100,coalesce(condition_rating,70))) AS old_rating FROM public.band_stage_equipment WHERE band_id=NEW.band_id AND id=ANY(coalesce(ids,ARRAY[]::uuid[])) ORDER BY id FOR UPDATE),
 updated AS (UPDATE public.band_stage_equipment e SET condition_rating=greatest(0,l.old_rating-1),condition=CASE WHEN l.old_rating-1>=80 THEN 'excellent' WHEN l.old_rating-1>=65 THEN 'good' WHEN l.old_rating-1>=45 THEN 'fair' ELSE 'poor' END,updated_at=now() FROM locked l WHERE e.id=l.id RETURNING e.id,l.old_rating,e.condition_rating)
 SELECT coalesce(jsonb_agg(jsonb_build_object('equipment_id',id,'before',old_rating,'after',condition_rating)),'[]'::jsonb) INTO changes FROM updated;
 INSERT INTO public.gig_equipment_wear_receipts(gig_id,band_id,selection_mode,changes) VALUES(NEW.id,NEW.band_id,mode,changes);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.apply_band_equipment_wear_on_gig_completion() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_band_equipment_wear_on_gig_completion() TO service_role;
