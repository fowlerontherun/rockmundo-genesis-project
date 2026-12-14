-- Award verified tour career experience when trusted completion writes arrive.
CREATE OR REPLACE FUNCTION private.capture_tour_career_settlement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='tour_completion_reports' THEN
   PERFORM public.settle_tour_career_xp(NEW.tour_id);
 ELSIF NEW.status='completed' THEN
   PERFORM public.settle_tour_career_xp(NEW.id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_tour_career_settlement() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_tour_career_report ON public.tour_completion_reports;
CREATE TRIGGER capture_tour_career_report AFTER INSERT OR UPDATE ON public.tour_completion_reports
FOR EACH ROW EXECUTE FUNCTION private.capture_tour_career_settlement();
DROP TRIGGER IF EXISTS capture_tour_career_status ON public.tours;
CREATE TRIGGER capture_tour_career_status AFTER UPDATE OF status ON public.tours
FOR EACH ROW WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed')
EXECUTE FUNCTION private.capture_tour_career_settlement();
