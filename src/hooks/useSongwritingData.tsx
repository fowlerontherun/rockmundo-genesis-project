import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { logGameActivity } from "@/hooks/useGameActivityLog";
import logger from "@/lib/logger";
import { loadSongwritingProjectsResilient } from "@/lib/songwritingResilientLoader";

export interface SongTheme {
  id: string;
  name: string;
  description: string | null;
  mood: string | null;
}

export interface ChordProgression {
  id: string;
  name: string;
  progression: string;
  difficulty: number;
}

export interface SongwritingProject {
  id: string;
  user_id: string;
  title: string;
  theme_id: string | null;
  chord_progression_id: string | null;
  initial_lyrics: string | null;
  lyrics: string | null;
  music_progress: number;
  lyrics_progress: number;
  total_sessions: number;
  sessions_completed: number;
  estimated_sessions: number;
  quality_score: number;
  song_rating: number | null;
  arrangement_progress?: number | null;
  polish_progress?: number | null;
  consistency_score?: number | null;
  songwriting_breakdown?: any;
  calculation_version?: string | null;
  completed_at?: string | null;
  writing_completed_at?: string | null;
  writing_quality_score?: number | null;
  completion_quality_breakdown?: any;
  completion_notified_at?: string | null;
  polish_success_chance?: number | null;
  polish_attempted?: boolean;
  polish_skipped?: boolean;
  polish_succeeded?: boolean | null;
  polish_resolved_at?: string | null;
  polish_session_id?: string | null;
  status: string;
  is_locked: boolean;
  locked_until: string | null;
  song_id: string | null;
  creative_brief: any;
  genres: string[] | null;
  purpose: string | null;
  mode: string | null;
  created_at: string;
  updated_at: string;
  song_themes?: SongTheme;
  chord_progressions?: ChordProgression;
  songwriting_sessions?: SongwritingSession[];
  estimated_completion_sessions?: number;
  effort_hours?: number;
}

export interface SongwritingSession {
  id: string;
  project_id: string;
  user_id: string;
  session_start: string;
  session_end: string | null;
  started_at?: string;
  completed_at?: string | null;
  locked_until?: string | null;
  music_progress_gained: number;
  lyrics_progress_gained: number;
  xp_earned: number;
  notes: string | null;
  progress_breakdown?: any;
  session_type?: string | null;
  effort_hours?: number;
  polish_gained?: number | null;
  consistency_gained?: number | null;
}

type CreateProjectInput = {
  title: string;
  theme_id?: string | null;
  chord_progression_id?: string | null;
  initial_lyrics?: string;
  creative_brief?: any;
  genres?: string[];
  purpose?: string;
  mode?: string;
  instruments?: string[];
};

type UpdateProjectInput = {
  id: string;
  instruments?: string[];
  genres?: string[];
  title?: string;
  theme_id?: string | null;
  chord_progression_id?: string | null;
  initial_lyrics?: string | null;
  lyrics?: string | null;
  quality_score?: number;
  status?: string;
  song_rating?: number | null;
  creative_brief?: any;
};

type StartSessionInput = {
  projectId: string;
  effortHours?: number;
  sessionType?: "balanced" | "music" | "lyrics" | "arrangement" | "polish";
};

type PostgrestErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

const getPostgrestErrorContext = (error: unknown) => {
  if (!error || typeof error !== "object") {
    return null;
  }

  const candidate = error as PostgrestErrorLike;
  return {
    code: typeof candidate.code === "string" ? candidate.code : null,
    message: typeof candidate.message === "string" ? candidate.message : null,
  };
};

export const getSongQualityDescriptor = (score: number) => {
  const normalized = Math.max(0, Math.min(1000, Math.round(score)));
  if (normalized < 300) return { min: 0, max: 299, label: "Amateur", hint: "Keep working", score: normalized };
  if (normalized < 550) return { min: 300, max: 549, label: "Rising", hint: "Getting better", score: normalized };
  if (normalized < 750) return { min: 550, max: 749, label: "Professional", hint: "Great work", score: normalized };
  if (normalized < 901) return { min: 750, max: 900, label: "Hit Potential", hint: "Almost there!", score: normalized };
  return { min: 901, max: 1000, label: "Masterpiece", hint: "Perfection!", score: normalized };
};

export const SONG_RATING_RANGE = { min: 0, max: 1000 } as const;

export const useSongwritingData = (profileId?: string | null, userId?: string | null) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch themes
  const { data: songThemes = [], isLoading: isLoadingThemes, error: themesError, refetch: refetchThemes } = useQuery({
    queryKey: ['song-themes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('song_themes')
        .select('id, name, description, mood')
        .order('name');
      
      if (error) throw error;
      return data as SongTheme[];
    }
  });

  // Fetch chord progressions
  const { data: chordProgressions = [], isLoading: isLoadingChordProgressions, error: chordProgressionsError, refetch: refetchChordProgressions } = useQuery({
    queryKey: ['chord-progressions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('chord_progressions')
        .select('id, name, progression, difficulty')
        .order('name');
      
      if (error) throw error;
      return data as ChordProgression[];
    }
  });

  // Fetch projects with sessions and auto-unlock expired locks
  const { data: projects = [], isLoading: isLoadingProjects, error: projectsError, refetch: refetchProjects } = useQuery({
    queryKey: ['songwriting-projects', profileId, userId],
    enabled: !!profileId || !!userId,
    // Recheck pending session locks; authoritative background jobs resolve them.
    refetchInterval: (query) => {
      const items = query.state.data as SongwritingProject[] | undefined;
      return items?.some((item) => item.is_locked) ? 30_000 : false;
    },
    retry: (failureCount, error) => {
      const context = getPostgrestErrorContext(error);
      const nonRetryableCodes = new Set(["PGRST200", "PGRST204", "42703", "42P01"]);
      if (context?.code && nonRetryableCodes.has(context.code)) {
        return false;
      }
      return failureCount < 2;
    },
    queryFn: async () => {
      if (!profileId && !userId) return [];

      logger.info("Loading songwriting projects", {
        endpoint: "songwriting_projects",
        profileId,
        userId,
      });

      const { projects: loadedProjects, failures } = await loadSongwritingProjectsResilient(supabase, profileId, userId);

      logger.info("Songwriting core projects query succeeded", {
        endpoint: "songwriting_projects",
        profileId,
        userId,
        responseCode: 200,
        count: loadedProjects.length,
        nonCriticalFailureCount: failures.length,
      });

      // Server-side session completion is authoritative. An elapsed clock
      // alone does not prove a writing/polish session has settled, so a read
      // must NEVER clear is_locked or locked_until in the browser.
      return loadedProjects as SongwritingProject[];
    }
  });

  // Create project
  const createProject = useMutation({
    mutationFn: async (projectData: CreateProjectInput) => {
      if (!profileId) throw new Error("Profile ID required");
      
      // Get the auth user for user_id field
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      
      const { data, error } = await supabase
        .from('songwriting_projects')
        .insert({
          user_id: user.id,
          profile_id: profileId,
          title: projectData.title.trim(),
          theme_id: projectData.theme_id || null,
          chord_progression_id: projectData.chord_progression_id || null,
          initial_lyrics: projectData.initial_lyrics || null,
          // Keep canonical lyrics in sync from first save so convertToSong
          // uses player-entered lyrics instead of falling back to AI generation.
          lyrics: projectData.initial_lyrics || null,
          creative_brief: projectData.creative_brief || null,
          genres: projectData.genres || [],
          purpose: projectData.purpose || null,
          mode: projectData.mode || null,
          instruments: projectData.instruments || [],
          quality_score: 0,
          song_rating: null,
          status: 'draft',
          music_progress: 0,
          lyrics_progress: 0,
          total_sessions: 0,
          sessions_completed: 0,
          estimated_sessions: 3,
          is_locked: false,
          locked_until: null,
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['songwriting-projects', profileId, userId] });
      toast({ title: "Project Created", description: "New songwriting project started!" });
    },
    onError: (error) => {
      toast({ title: "Error", description: "Failed to create project", variant: "destructive" });
      console.error("Create project error:", error);
    }
  });

  // Update project
  const updateProject = useMutation({
    mutationFn: async ({ id, ...updates }: UpdateProjectInput) => {
      if (!profileId) throw new Error("Select an active character before editing a song.");
      const { data, error } = await supabase
        .from('songwriting_projects')
        .update(updates)
        .eq('id', id)
        .eq('profile_id', profileId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error("Songwriting project was not found for the active character.");
      return data.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['songwriting-projects', profileId, userId] });
      toast({ title: "Project Updated" });
    },
    onError: (error) => {
      toast({ title: "Error", description: error instanceof Error ? error.message : "Failed to update project", variant: "destructive" });
      console.error("Update project error:", error);
    }
  });

  // Delete project
  const deleteProject = useMutation({
    mutationFn: async (projectId: string) => {
      if (!profileId) throw new Error("Select an active character before deleting a song.");
      const { data, error } = await supabase
        .from('songwriting_projects')
        .delete()
        .eq('id', projectId)
        .eq('profile_id', profileId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error("Songwriting project was not found for the active character.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['songwriting-projects', profileId, userId] });
      toast({ title: "Project Deleted" });
    },
    onError: (error) => {
      toast({ title: "Error", description: error instanceof Error ? error.message : "Failed to delete project", variant: "destructive" });
    }
  });

  // Start session through server-authoritative RPC with validated duration and activity blocking
  const startSession = useMutation({
    mutationFn: async ({ projectId, effortHours = 1, sessionType = "balanced" }: StartSessionInput) => {
      if (!profileId) throw new Error("Profile ID required");
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");
      
      const { data, error } = await (supabase as any).rpc('start_songwriting_session', {
        p_profile_id: profileId,
        p_project_id: projectId,
        p_effort_hours: effortHours,
        p_session_type: sessionType,
        p_idempotency_key: `start-${profileId}-${projectId}-${Date.now()}`,
      });
      if (error) {
        const err = error as any;
        const detail = {
          rpc: 'start_songwriting_session',
          code: err.code ?? null,
          httpStatus: err.status ?? null,
          message: err.message ?? null,
          details: err.details ?? null,
          hint: err.hint ?? null,
          params: { p_profile_id: profileId, p_project_id: projectId, p_effort_hours: effortHours },
        };
        logger.error('Songwriting start RPC failed', {
          action: 'start_songwriting_session',
          ...detail,
          userId: user.id,
          postgrestCode: err.code,
          domainError: err.message,
        });
        const enriched = new Error(err.message || 'Failed to start session');
        (enriched as any).detail = detail;
        throw enriched;
      }

      logGameActivity({
        userId: user.id,
        activityType: 'songwriting_session_started',
        activityCategory: 'songwriting',
        description: `Started ${effortHours}-hour songwriting session`,
        metadata: { projectId, sessionId: data?.session_id, lockedUntil: data?.locked_until, balanceVersion: data?.balance_version }
      });

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['songwriting-projects', profileId, userId] });
      queryClient.invalidateQueries({ queryKey: ['scheduled-activities'] });
      queryClient.invalidateQueries({ queryKey: ['activity-status'] });
      queryClient.invalidateQueries({ queryKey: ['first-song-starter-rewards', profileId] });
      queryClient.invalidateQueries({ queryKey: ['getting-started'] });
      toast({ title: "Session Started", description: "Songwriting session in progress" });
    },
    onError: (error: Error) => {
      const detail = (error as any).detail as
        | { rpc: string; code: string | null; httpStatus: number | null; message: string | null; details: string | null; hint: string | null }
        | undefined;
      const lines = detail
        ? [
            error.message,
            `RPC: public.${detail.rpc}`,
            detail.httpStatus != null ? `HTTP ${detail.httpStatus}` : null,
            detail.code ? `Code: ${detail.code}` : null,
            detail.details ? `Details: ${detail.details}` : null,
            detail.hint ? `Hint: ${detail.hint}` : null,
          ].filter(Boolean).join('\n')
        : error.message;
      console.error('[start_songwriting_session] failed', { error, detail });
      toast({ title: "Could not start session", description: lines, variant: "destructive" });
    }
  });


  // Complete session using server-authoritative skill, attribute, genre, collaboration and wellness calculation
  const completeSession = useMutation({
    mutationFn: async ({ sessionId, notes }: { sessionId: string; notes?: string; effortHours?: number; skillLevels?: Record<string, number>; attributes?: { creative_insight: number; musical_ability: number; technical_mastery: number }; }) => {
      if (!profileId) throw new Error("Profile ID required");
      const { data, error } = await (supabase as any).rpc('complete_songwriting_session', {
        p_profile_id: profileId,
        p_session_id: sessionId,
        p_notes: notes || null,
      });
      if (error) throw error;

      logGameActivity({
        userId: userId ?? profileId,
        activityType: 'songwriting_session_completed',
        activityCategory: 'songwriting',
        description: `Completed songwriting session with +${data?.music_progress_gained ?? 0} music, +${data?.lyrics_progress_gained ?? 0} lyrics progress`,
        metadata: { sessionId, breakdown: data?.breakdown, xpAwards: data?.xp_awards },
        amount: data?.xp_earned ?? 0
      });

      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['songwriting-projects', profileId, userId] });
      if (data?.project_completed) {
        toast({
          title: "Songwriting complete!",
          description: "Your quality result and one final polish chance are ready to review.",
        });
      } else {
        toast({ title: "Session Completed", description: "Progress saved!" });
      }
    },
    onError: (error) => {
      toast({ title: "Error", description: "Failed to complete session", variant: "destructive" });
      console.error("Complete session error:", error);
    }
  });

  const startPolish = useMutation({
    mutationFn: async ({ projectId }: { projectId: string }) => {
      if (!profileId) throw new Error("Profile ID required");
      const { data, error } = await (supabase as any).rpc(
        "start_songwriting_polish_session",
        {
          p_profile_id: profileId,
          p_project_id: projectId,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["songwriting-projects", profileId, userId] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-activities"] });
      queryClient.invalidateQueries({ queryKey: ["activity-status"] });
      toast({
        title: "Final polish started",
        description: `One final 1-hour writing session is underway. Success chance: ${data?.success_chance ?? "?"}%.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Could not start final polish",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    },
  });

  const skipPolish = useMutation({
    mutationFn: async ({ projectId }: { projectId: string }) => {
      if (!profileId) throw new Error("Profile ID required");
      const { data, error } = await (supabase as any).rpc(
        "skip_songwriting_polish",
        {
          p_profile_id: profileId,
          p_project_id: projectId,
        },
      );
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["songwriting-projects", profileId, userId] });
      toast({
        title: "Song kept as-is",
        description: "The final polish option has been resolved.",
      });
    },
    onError: (error) => {
      toast({
        title: "Could not keep song as-is",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    },
  });

  // Convert to song using the server-authoritative final quality calculator.
  const convertToSong = useMutation({
    mutationFn: async ({ projectId, catalogStatus = 'private', bandId }: { projectId: string; quality?: any; catalogStatus?: string; bandId?: string; }) => {
      if (!profileId) throw new Error("Profile ID required");
      const { data, error } = await (supabase as any).rpc('complete_songwriting_project_with_instruments', {
        p_profile_id: profileId,
        p_project_id: projectId,
        p_catalog_status: catalogStatus,
        p_band_id: bandId || null,
      });
      if (error) throw error;

      logGameActivity({
        userId: userId ?? profileId,
        bandId,
        activityType: 'song_created',
        activityCategory: 'songwriting',
        description: `Created new song from songwriting project`,
        metadata: {
          songId: data?.song_id,
          projectId,
          qualityScore: data?.final_score,
          catalogStatus,
          breakdown: data?.breakdown,
        }
      });

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['songwriting-projects', profileId, userId] });
      queryClient.invalidateQueries({ queryKey: ['first-song-starter-rewards', profileId] });
      queryClient.invalidateQueries({ queryKey: ['getting-started'] });
      queryClient.invalidateQueries({ queryKey: ['recordable-songs'] });
      toast({ title: "Song Created!", description: "Added to your catalog" });
    },
    onError: (error) => {
      toast({ title: "Error", description: "Failed to create song", variant: "destructive" });
      console.error("Convert to song error:", error);
    }
  });

  // Pause session
  const pauseSession = useMutation({ 
    mutationFn: async ({ sessionId }: { sessionId: string }) => {
      if (!profileId) throw new Error("Select a character before pausing");
      const { data, error } = await (supabase as any).rpc("pause_songwriting_session_atomic", {
        p_profile_id: profileId,
        p_session_id: sessionId,
      });
      if (error) throw error;
      if (data?.status !== "paused") throw new Error("Session pause was not confirmed");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["songwriting-projects", profileId, userId] });
      toast({ title: "Session paused successfully" });
    },
    onError: (error) => {
      toast({ 
        title: "Failed to pause session",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive"
      });
    }
  });

  return {
    themes: songThemes,
    songThemes,
    chordProgressions,
    projects,
    isLoadingProjects,
    isLoadingThemes,
    isLoadingChordProgressions,
    createProject,
    updateProject,
    deleteProject,
    startSession,
    pauseSession,
    completeSession,
    startPolish,
    skipPolish,
    convertToSong,
    refetchProjects,
    projectsError,
    themesError,
    chordProgressionsError,
    refetchThemes,
    refetchChordProgressions,
  };
};
