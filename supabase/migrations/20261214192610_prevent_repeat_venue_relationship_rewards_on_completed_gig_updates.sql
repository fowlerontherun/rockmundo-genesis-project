DROP TRIGGER gig_venue_relationship_update ON public.gigs;
CREATE TRIGGER gig_venue_relationship_update AFTER UPDATE OF status ON public.gigs FOR EACH ROW WHEN (NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.update_venue_relationship();
