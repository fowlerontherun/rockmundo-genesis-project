ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance'));

CREATE OR REPLACE FUNCTION private.is_musical_learning_skill(p_slug text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(p_slug ~ '^(instruments_|songwriting_|performance_|production_|music_|vocals_|dj_|guitar$|bass$|drums$|vocals$|performance$|basic_keyboard$|basic_rapping$|basic_dj_)',false)
$$;
REVOKE ALL ON FUNCTION private.is_musical_learning_skill(text) FROM PUBLIC,anon,authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.player_mentor_sessions,public.player_book_reading_attendance,public.dj_settlement_ledger FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capture_mentor_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.xp_earned>0 AND EXISTS (
 SELECT 1 FROM public.education_mentors m JOIN public.profiles p ON p.id=NEW.profile_id
 WHERE m.id=NEW.mentor_id AND p.user_id=NEW.user_id AND private.is_musical_learning_skill(m.focus_skill)
 ) THEN
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 VALUES(NEW.profile_id,'mentor_session',NEW.id,greatest(100,least(300,NEW.xp_earned)),coalesce(NEW.session_date,now()))
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_mentor_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_mentor_career_xp AFTER INSERT ON public.player_mentor_sessions
FOR EACH ROW EXECUTE FUNCTION private.capture_mentor_career_xp();

CREATE OR REPLACE FUNCTION private.capture_book_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.was_locked_out IS DISTINCT FROM false OR NEW.skill_xp_earned<=0 THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT s.profile_id,'book_reading',NEW.id,greatest(50,least(200,NEW.skill_xp_earned)),now()
 FROM public.player_book_reading_sessions s JOIN public.skill_books b ON b.id=s.book_id
 JOIN public.profiles p ON p.id=s.profile_id AND p.user_id=s.user_id
 WHERE s.id=NEW.reading_session_id AND s.status='reading' AND private.is_musical_learning_skill(b.skill_slug)
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_book_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_book_career_xp AFTER INSERT ON public.player_book_reading_attendance
FOR EACH ROW EXECUTE FUNCTION private.capture_book_career_xp();

CREATE OR REPLACE FUNCTION private.capture_dj_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT NEW.profile_id,'dj_performance',NEW.session_id,150+6*greatest(0,least(100,NEW.score)),NEW.settled_at
 FROM public.dj_performance_sessions s JOIN public.profiles p ON p.id=s.profile_id
 WHERE s.id=NEW.session_id AND s.booking_id=NEW.booking_id AND s.profile_id=NEW.profile_id
 AND s.user_id=NEW.user_id AND p.user_id=NEW.user_id
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_dj_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_dj_career_xp AFTER INSERT ON public.dj_settlement_ledger
FOR EACH ROW EXECUTE FUNCTION private.capture_dj_career_xp();
