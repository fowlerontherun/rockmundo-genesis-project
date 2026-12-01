import { useEffect, useCallback, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "./use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { logGameActivity } from "./useGameActivityLog";
import type { SongRehearsalResult } from "@/components/rehearsal/RehearsalCompletionReport";

export interface RehearsalCompletionData {
  results: SongRehearsalResult[];
  chemistryGain: number;
  xpGained: number;
  durationHours: number;
}

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

/**
 * Hook to automatically complete rehearsals that have passed their scheduled end time.
 * Uses edge function with service role for guaranteed familiarity updates.
 * Server failure leaves the rehearsal pending for a later retry.
 */
export const useAutoRehearsalCompletion = (userId: string | null) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [pendingReport, setPendingReport] = useState<RehearsalCompletionData | null>(null);
  const processingRef = useRef(false);

  const clearPendingReport = useCallback(() => {
    setPendingReport(null);
  }, []);

  const completeRehearsalsViaEdgeFunction = useCallback(async (retryCount = 0): Promise<boolean> => {
    if (!userId) return false;

    try {
      console.log(`[AutoRehearsal] Calling edge function (attempt ${retryCount + 1})`);
      
      const { data, error } = await supabase.functions.invoke('complete-rehearsals', {
        body: { userId }
      });

      if (error) {
        console.error(`[AutoRehearsal] Edge function error:`, error);
        throw error;
      }

      if (data?.completed && data.completed.length > 0) {
        console.log(`[AutoRehearsal] Edge function completed ${data.completed.length} rehearsals`);
        
        // Build report from edge function response
        const allResults: SongRehearsalResult[] = [];
        let totalChemistry = 0;
        let totalXp = 0;
        let totalHours = 0;

        for (const completed of data.completed) {
          totalChemistry += completed.chemistryGain || 0;
          totalXp += completed.xpEarned || 0;
          totalHours += completed.durationHours || 0;

          for (const song of completed.songResults || []) {
            allResults.push({
              songId: song.songId,
              songTitle: song.songTitle,
              previousMinutes: song.previousMinutes,
              addedMinutes: song.addedMinutes,
              newMinutes: song.newMinutes,
            });
          }

          // Log activity
          logGameActivity({
            userId,
            bandId: completed.bandId,
            activityType: 'rehearsal_completed',
            activityCategory: 'rehearsal',
            description: `Rehearsal completed (${completed.durationHours.toFixed(1)} hours) - +${completed.xpEarned} XP, +${completed.chemistryGain} chemistry`,
            amount: completed.xpEarned,
            metadata: {
              rehearsalId: completed.rehearsalId,
              songCount: completed.songResults?.length || 0,
            }
          });
        }

        if (allResults.length > 0) {
          setPendingReport({
            results: allResults,
            chemistryGain: totalChemistry,
            xpGained: totalXp,
            durationHours: totalHours,
          });
        } else {
          toast({
            title: 'Rehearsal Completed!',
            description: `${data.completed.length} rehearsal(s) finished. Chemistry updated!`,
          });
        }

        return true;
      }

      return true; // No rehearsals to complete is still success
    } catch (err) {
      console.error(`[AutoRehearsal] Attempt ${retryCount + 1} failed:`, err);

      if (retryCount < MAX_RETRIES - 1) {
        // Exponential backoff
        await new Promise(r => setTimeout(r, RETRY_DELAY_MS * Math.pow(2, retryCount)));
        return completeRehearsalsViaEdgeFunction(retryCount + 1);
      }

      return false;
    }
  }, [userId, toast]);

  const completeRehearsals = useCallback(async () => {
    if (!userId || processingRef.current) return;
    
    processingRef.current = true;
    
    try {
      // Only the server may settle rehearsals.
      const success = await completeRehearsalsViaEdgeFunction();
      
      if (!success) {
        console.warn('[AutoRehearsal] Server completion unavailable; leaving rehearsals for retry');
        return;
      }

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ['all-rehearsals'] });
      queryClient.invalidateQueries({ queryKey: ['band-rehearsals'] });
      queryClient.invalidateQueries({ queryKey: ['band-song-familiarity'] });
      queryClient.invalidateQueries({ queryKey: ['user-bands'] });
      queryClient.invalidateQueries({ queryKey: ['songs'] });
      queryClient.invalidateQueries({ queryKey: ['band-songs'] });
      queryClient.invalidateQueries({ queryKey: ['setlist-songs'] });
    } finally {
      processingRef.current = false;
    }
  }, [userId, completeRehearsalsViaEdgeFunction, queryClient]);

  useEffect(() => {
    if (!userId) return;

    // Check on mount
    completeRehearsals();

    // Check every 2 minutes
    const interval = setInterval(completeRehearsals, 2 * 60 * 1000);

    return () => clearInterval(interval);
  }, [userId, completeRehearsals]);

  return {
    pendingReport,
    clearPendingReport,
  };
};
