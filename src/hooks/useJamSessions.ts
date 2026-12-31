import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useLayoutEffect, useRef, useState } from "react";

export interface JamSession {
  id: string;
  host_id: string;
  name: string;
  description: string | null;
  genre: string;
  tempo: number;
  max_participants: number;
  current_participants: number;
  skill_requirement: number;
  is_private: boolean;
  access_code: string | null;
  status: string;
  started_at?: string | null;
  completed_at?: string | null;
  total_xp_awarded?: number;
  mood_score?: number;
  synergy_score?: number;
  gifted_song_id?: string | null;
  created_at: string;
  host?: {
    user_id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
  };
  participant_ids?: string[];
}

export interface JamSessionOutcome {
  id: string;
  session_id: string;
  participant_id: string;
  xp_earned: number;
  chemistry_gained: number;
  skill_slug: string | null;
  skill_xp_gained: number;
  gifted_song_id: string | null;
  performance_rating: number;
  created_at: string;
}

export interface NpcCameo {
  name: string;
  description: string;
  genre_affinity: string | null;
  buff_type: string;
  buff_value: number;
  rarity: string;
  avatar_emoji: string;
}

export interface JamSessionResults {
  session_id: string;
  total_xp_awarded: number;
  duration_minutes: number;
  synergy_score: number;
  mood_score: number;
  gifted_song_id: string | null;
  npc_cameo: NpcCameo | null;
  outcomes: {
    participant_id: string;
    xp_earned: number;
    skill_slug: string;
    skill_xp_gained: number;
    chemistry_gained: number;
    performance_rating: number;
    received_song: boolean;
  }[];
}

export const useJamSessions = () => {
  const { profileId } = useActiveProfile();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [lastResults, setLastResults] = useState<JamSessionResults | null>(null);

  // The lobby remounts for each character. Late writes still refresh the cache,
  // but must never open a previous character's report or toast in the new lobby.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const { data: sessions, isLoading, isError, refetch } = useQuery({
    queryKey: ["jam-sessions", profileId],
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jam_sessions")
        .select(`
          *,
          host:profiles!jam_sessions_host_id_fkey(user_id, username, display_name, avatar_url)
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as unknown as JamSession[];
    },
  });

  const { data: myOutcomes = [], isError: historyError, isLoading: historyLoading, refetch: retryHistory } = useQuery({
    queryKey: ["jam-session-outcomes", profileId],
    queryFn: async () => {
      if (!profileId) return [];

      const { data, error } = await supabase
        .from("jam_session_outcomes")
        .select("*")
        .eq("participant_id", profileId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as JamSessionOutcome[];
    },
    enabled: !!profileId,
  });

  const startSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      if (!profileId) throw new Error("Select a character first.");
      const { data, error } = await supabase
        .from("jam_sessions")
        .update({ 
          status: "active",
          started_at: new Date().toISOString(),
        })
        .eq("id", sessionId)
        .eq("host_id", profileId)
        .in("status", ["waiting"])
        .select("id, status")
        .single();

      if (error) throw error;
      if (data?.id !== sessionId || data.status !== "active") {
        throw new Error("Session change was not confirmed. Refresh the lobby.");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jam-sessions"] });
      if (!mounted.current) return;
      toast({
        title: "Session started!",
        description: "The jam session is now in progress.",
      });
    },
    onError: (error: any) => {
      queryClient.invalidateQueries({ queryKey: ["jam-sessions"] });
      if (!mounted.current) return;
      toast({
        title: "Failed to start session",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const cancelSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      if (!profileId) throw new Error("Select a character first.");
      const { data, error } = await supabase
        .from("jam_sessions")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
          total_xp_awarded: 0,
        })
        .eq("id", sessionId)
        .eq("host_id", profileId)
        .in("status", ["waiting", "active"])
        .select("id, status")
        .single();

      if (error) throw error;
      if (data?.id !== sessionId || data.status !== "completed") {
        throw new Error("Session change was not confirmed. Refresh the lobby.");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jam-sessions"] });
      if (!mounted.current) return;
      toast({
        title: "Session cancelled",
        description: "The jam session has been cancelled.",
      });
    },
    onError: (error: any) => {
      queryClient.invalidateQueries({ queryKey: ["jam-sessions"] });
      if (!mounted.current) return;
      toast({
        title: "Failed to cancel session",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const completeSessionMutation = useMutation({
    mutationFn: async ({ sessionId }: { sessionId: string; participants: string[] }) => {
      const { data, error } = await supabase.functions.invoke('complete-jam-session', {
        body: { session_id: sessionId }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      
      if (data?.success !== true || data.session_id !== sessionId ||
          !Number.isFinite(data.total_xp_awarded) || data.total_xp_awarded < 0 ||
          !Array.isArray(data.outcomes) || !data.outcomes.some((row: JamSessionOutcome) => row?.participant_id === profileId) ||
          new Set(data.outcomes.map((row: JamSessionOutcome) => row?.participant_id)).size !== data.outcomes.length ||
          data.outcomes.some((row: JamSessionOutcome) => !row?.participant_id || !Number.isFinite(row.xp_earned) || row.xp_earned < 0) ||
          data.outcomes.reduce((sum: number, row: JamSessionOutcome) => sum + row.xp_earned, 0) !== data.total_xp_awarded) {
        throw new Error("Session rewards could not be confirmed. Check your history.");
      }
      return data as JamSessionResults;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["jam-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["jam-session-outcomes"] });
      if (!mounted.current) return;
      setLastResults(data);
      toast({
        title: "Session complete!",
        description: `${data.total_xp_awarded} XP awarded across the group.`,
      });
    },
    onError: (error: any) => {
      queryClient.invalidateQueries({ queryKey: ["jam-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["jam-session-outcomes"] });
      if (!mounted.current) return;
      toast({
        title: "Failed to complete session",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const activeSessions = sessions?.filter(s => s.status === "waiting" || s.status === "active") || [];
  const completedSessions = sessions?.filter(s => s.status === "completed") || [];

  return {
    sessions,
    activeSessions,
    completedSessions,
    myOutcomes,
    historyError,
    historyLoading,
    retryHistory,
    isLoading,
    isError,
    refetch,
    startSession: startSessionMutation.mutate,
    completeSession: completeSessionMutation.mutate,
    cancelSession: cancelSessionMutation.mutate,
    isStarting: startSessionMutation.isPending,
    isCompleting: completeSessionMutation.isPending,
    isCancelling: cancelSessionMutation.isPending,
    lastResults,
    clearResults: () => setLastResults(null),
  };
};
