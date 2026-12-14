import { useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { Gamepad2 } from 'lucide-react';
import { FMPageScaffold } from '@/components/fm/FMPageScaffold';
import { StagePracticeSelection } from '@/components/stage-practice/StagePracticeSelection';
import { StagePracticeGame } from '@/components/stage-practice/StagePracticeGame';
import { StagePracticeResults } from '@/components/stage-practice/StagePracticeResults';
import type { GameState } from '@/lib/minigames/stagePracticeTypes';

type StartRpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> };
const rpcClient = supabase as unknown as StartRpc;

interface SessionConfig {
  receiptId: string;
  songId: string;
  songTitle: string;
  instrumentSlug: string;
  skillLevel: number;
  audioUrl?: string | null;
}

const StagePractice = () => {
  const navigate = useNavigate();
  const { profileId } = useActiveProfile();
  const startingRef = useRef(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'selection' | 'playing' | 'results'>('selection');
  const [config, setConfig] = useState<SessionConfig | null>(null);
  const [finalState, setFinalState] = useState<GameState | null>(null);

  const handleStart = useCallback(async (songId: string, songTitle: string, instrumentSlug: string, skillLevel: number, audioUrl?: string | null) => {
    if (!profileId || startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setStartError(null);
    try {
      const { data, error } = await rpcClient.rpc('begin_career_practice', {
        p_profile_id: profileId,
        p_instrument_slug: instrumentSlug,
        p_song_id: songId.startsWith('default-') ? null : songId,
      });
      if (error || typeof data !== 'string') throw new Error(error?.message || 'Could not start practice.');
      setConfig({ receiptId: data, songId, songTitle, instrumentSlug, skillLevel, audioUrl });
      setFinalState(null);
      setPhase('playing');
    } catch (error) {
      setStartError(error instanceof Error ? error.message : 'Could not start practice.');
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }, [profileId]);

  const handleGameOver = useCallback((state: GameState) => {
    setFinalState(state);
    setPhase('results');
  }, []);

  const handlePlayAgain = useCallback(() => {
    setFinalState(null);
    setPhase('selection');
  }, []);

  const handleExit = useCallback(() => {
    navigate('/home');
  }, [navigate]);

  return (
    <FMPageScaffold
      title="Active Practice"
      subtitle="Play an optional hands-on rhythm session, improve your instrument skill, and earn performance-based XP."
      icon={Gamepad2}
      backTo="/hub/music"
      backLabel="Back to Music Hub"
    >
      {phase === 'selection' && (
        <>
          {startError && <p role="alert" className="text-sm text-destructive">{startError}</p>}
          <StagePracticeSelection onStart={handleStart} starting={starting || !profileId} />
        </>
      )}

      {phase === 'playing' && config && (
        <StagePracticeGame
          songTitle={config.songTitle}
          instrumentSlug={config.instrumentSlug}
          skillLevel={config.skillLevel}
          audioUrl={config.audioUrl}
          onGameOver={handleGameOver}
        />
      )}

      {phase === 'results' && config && finalState && (
        <StagePracticeResults
          gameState={finalState}
          songTitle={config.songTitle}
          instrumentSlug={config.instrumentSlug}
          skillLevel={config.skillLevel}
          receiptId={config.receiptId}
          onPlayAgain={handlePlayAgain}
          onExit={handleExit}
        />
      )}
    </FMPageScaffold>
  );
};

export default StagePractice;
