ALTER TABLE public.national_record_certifications ADD COLUMN notification_processed_at timestamptz;
UPDATE public.national_record_certifications SET notification_processed_at=now();
CREATE OR REPLACE FUNCTION public.notify_national_record_certifications()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE n integer;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('rockmundo:national-certification-notifications'));
 WITH pending AS (
 UPDATE public.national_record_certifications SET notification_processed_at=now() WHERE notification_processed_at IS NULL RETURNING *
 ), best AS (
 SELECT DISTINCT ON (release_id,country) release_id,country,tier,threshold FROM pending ORDER BY release_id,country,threshold DESC
 ), summaries AS (
 SELECT b.release_id,count(*) markets,string_agg(b.country||' ('||replace(replace(b.tier,'_',' '),'x ','× ')||')',', ' ORDER BY b.threshold DESC,b.country) FILTER (WHERE b.pos<=5) examples
 FROM (SELECT best.*,row_number() OVER(PARTITION BY release_id ORDER BY threshold DESC,country) pos FROM best) b GROUP BY b.release_id
 ), recipients AS (
 SELECT DISTINCT s.release_id,p.id profile_id,p.user_id FROM summaries s JOIN public.releases r ON r.id=s.release_id
 JOIN public.band_members bm ON bm.band_id=r.band_id JOIN public.profiles p ON p.id=bm.profile_id
 WHERE coalesce(bm.member_status,'active')='active' AND NOT coalesce(bm.is_touring_member,false) AND p.user_id IS NOT NULL
 UNION
 SELECT s.release_id,p.id,p.user_id FROM summaries s JOIN public.releases r ON r.id=s.release_id JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active=true WHERE r.band_id IS NULL
 )
 INSERT INTO public.notifications(user_id,profile_id,category,type,title,message,action_path,metadata)
 SELECT rec.user_id,rec.profile_id,'achievement','success','New national record certification',
 r.title||' earned new certifications in '||s.markets||' market(s): '||s.examples||CASE WHEN s.markets>5 THEN ' and '||(s.markets-5)||' more.' ELSE '.' END,
 '/release/'||r.id,pg_catalog.jsonb_build_object('source','national_record_certification','release_id',r.id,'markets',s.markets)
 FROM recipients rec JOIN summaries s ON s.release_id=rec.release_id JOIN public.releases r ON r.id=rec.release_id;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.notify_national_record_certifications() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.notify_national_record_certifications() TO service_role;
SELECT cron.schedule('notify-national-record-certifications','55 6 * * *','SELECT public.notify_national_record_certifications();');
