import { useQuery } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";
import type { MobileBandRelease, MobileRecordingSession, MobileWritingProject } from "./musicProgress";

/** A character-scoped read-only view. Band material is included only through current active memberships. */
export function useMobileMusicProgress() {
  const { profileId, isLoading: isProfileLoading, error: profileError } = useActiveProfile();

  const membership = useQuery({
    queryKey: ["mobile-music-memberships", profileId],
    enabled: Boolean(profileId),
    staleTime: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.from("band_members")
        .select("band_id,bands:bands!band_members_band_id_fkey(status)")
        .eq("profile_id", profileId!).eq("member_status", "active");
      if (error) throw error;
      return [...new Set((data ?? [])
        .filter((membership) => membership.bands && membership.bands.status !== "disbanded")
        .map((membership) => membership.band_id))].sort();
    },
  });
  const bandIds = membership.data ?? [];

  const projects = useQuery({
    queryKey: ["mobile-music-projects", profileId],
    enabled: Boolean(profileId),
    staleTime: 60_000,
    queryFn: async (): Promise<MobileWritingProject[]> => {
      // Never fall back to user_id: one account can own several characters.
      const { data, error } = await supabase.from("songwriting_projects")
        .select("id,title,status,updated_at,music_progress,lyrics_progress,sessions_completed,estimated_sessions,is_locked,song_id,lyrics,initial_lyrics")
        .eq("profile_id", profileId!).order("updated_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as MobileWritingProject[];
    },
  });

  const personalRecordings = useQuery({
    queryKey: ["mobile-music-personal-recordings", profileId],
    enabled: Boolean(profileId),
    staleTime: 60_000,
    queryFn: async (): Promise<MobileRecordingSession[]> => {
      const { data, error } = await supabase.from("recording_sessions")
        .select("id,status,band_id,profile_id,scheduled_start,scheduled_end,completed_at,songs:songs!recording_sessions_song_id_fkey(title)")
        .eq("profile_id", profileId!).order("scheduled_start", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []) as MobileRecordingSession[];
    },
  });

  const bandRecordings = useQuery({
    queryKey: ["mobile-music-band-recordings", profileId, bandIds],
    enabled: Boolean(profileId && bandIds.length),
    staleTime: 60_000,
    queryFn: async (): Promise<MobileRecordingSession[]> => {
      const { data, error } = await supabase.from("recording_sessions")
        .select("id,status,band_id,profile_id,scheduled_start,scheduled_end,completed_at,songs:songs!recording_sessions_song_id_fkey(title)")
        .in("band_id", bandIds).order("scheduled_start", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []) as MobileRecordingSession[];
    },
  });

  const releases = useQuery({
    queryKey: ["mobile-music-band-releases", profileId, bandIds],
    enabled: Boolean(profileId && bandIds.length),
    staleTime: 60_000,
    queryFn: async (): Promise<MobileBandRelease[]> => {
      // Releases have a user_id but no profile_id. Only current bands can be attributed safely.
      const { data, error } = await supabase.from("releases")
        .select("id,title,artist_name,release_type,release_status,scheduled_release_date,manufacturing_complete_at,created_at")
        .in("band_id", bandIds).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []) as MobileBandRelease[];
    },
  });

  const refresh = async () => {
    const pending: Promise<unknown>[] = [membership.refetch(), projects.refetch(), personalRecordings.refetch()];
    if (bandIds.length) pending.push(bandRecordings.refetch(), releases.refetch());
    await Promise.all(pending);
  };

  return { profileId, isProfileLoading, profileError, membership, bandIds, projects,
    personalRecordings, bandRecordings, releases, refresh };
}
