import { StarterRewardsError } from "@/components/recording/StarterRewardsError";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import type { RecordingProducer } from "@/hooks/useRecordingData";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { SessionConfigurator } from "./SessionConfigurator";

const SELF_PRODUCER: RecordingProducer = {
  id: "self-produce", name: "Self-Produce", tier: "budget",
  specialty_genre: "All", cost_per_hour: 0, quality_bonus: -10,
  mixing_skill: 0, arrangement_skill: 0, bio: null, past_works: [],
};

export function isStarterStudio(studio: { city_id: string; company_id?: string | null; is_company_owned?: boolean | null; minimum_booking_hours?: number | null }, cityId: string) {
  return studio.city_id === cityId && !studio.company_id && !studio.is_company_owned &&
    Number(studio.minimum_booking_hours ?? 4) <= 4;
}

interface Props {
  userId: string;
  profileId: string;
  currentCityId: string;
}

export function FirstSongRecordingShortcut({ userId, profileId, currentCityId }: Props) {
  const { rewards, redeemDrink } = useFirstSongStarterRewards(profileId);
  const starter = rewards.data;
  const [open, setOpen] = useState(false);
  const [studioId, setStudioId] = useState<string | null>(null);
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setStudioId(null);
  };
  const booking = useQuery({
    queryKey: ["starter-recording-options", profileId, currentCityId, starter?.songId],
    enabled: open && Boolean(currentCityId && starter?.songId),
    queryFn: async () => {
      const [song, studios] = await Promise.all([
        supabase.from("songs").select("id,title,genre,quality_score,status").eq("id", starter!.songId!).eq("profile_id", profileId).single(),
        supabase.from("city_studios").select("*").eq("city_id", currentCityId).order("name"),
      ]);
      if (song.error) throw song.error;
      if (studios.error) throw studios.error;
      return { song: song.data, studios: (studios.data ?? []).filter(studio => isStarterStudio(studio, currentCityId)) };
    },
  });
  if (!open && rewards.isError) return <StarterRewardsError rewards={rewards} />;
  // Keep the confirmation mounted when the server marks the pass spent.
  if (!open && (!starter?.eligible || !starter.songId || (!starter.drinkAvailable && !starter.passAvailable && !starter.passUsed))) return null;
  const studio = booking.data?.studios.find(item => item.id === studioId);
  return (
    <>
      {!rewards.isError && <Card className="border-primary/30 bg-primary/5">
        <CardContent className="p-4 space-y-3">
          <h2 className="font-semibold">Record your first song</h2>
          <p className="text-sm">{starter?.songTitle}</p>
          {starter?.drinkAvailable && starter.songId && <Button disabled={redeemDrink.isPending} onClick={() => redeemDrink.mutate(starter.songId!)}>Use Backstage Energy Drink</Button>}
          {redeemDrink.isError && <p role="alert" className="text-sm text-destructive">{redeemDrink.error.message}</p>}
          {starter?.rehearsalPercent === 100 && <p className="text-sm font-medium">100% rehearsed</p>}
          {starter?.passAvailable && <><p className="text-sm text-muted-foreground">Your four-hour solo demo is covered. Choose a local studio and time; no cash needed.</p>
            {currentCityId ? <Button onClick={() => changeOpen(true)}>Book free recording</Button> : <Link to="/travel" className="underline">Set your current city first</Link>}</>}
          {starter?.passUsed && <p className="text-sm">Pass used. Check your recording sessions below.</p>}
        </CardContent>
      </Card>}
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Book your free recording</DialogTitle>
            <DialogDescription>Four-hour standard solo demo · Self-produce · $0 with Starter Studio Pass</DialogDescription>
          </DialogHeader>
          {rewards.isError && !studio ? <StarterRewardsError rewards={rewards} /> : !studio && !starter?.passAvailable ? (
            <div role="status" className="space-y-2">
              <p>Your free pass is no longer available. Check your recording sessions before booking again.</p>
              <Button onClick={() => changeOpen(false)}>Return to sessions</Button>
            </div>
          ) : booking.isLoading ? <p>Loading local studios…</p> : booking.isError ? (
            <div role="alert" className="space-y-2"><p>Could not load your song or local studios.</p><Button onClick={() => void booking.refetch()}>Retry</Button></div>
          ) : studio && booking.data?.song ? (
            <div className="space-y-3">
              <p className="font-semibold">{studio.name} · {booking.data.song.title}</p>
              {!rewards.isError && starter?.passAvailable && <Button variant="outline" size="sm" onClick={() => setStudioId(null)}>Change studio</Button>}
              <SessionConfigurator key={studio.id} userId={userId} profileId={profileId}
                studio={studio} song={booking.data.song} producer={SELF_PRODUCER}
                recordingType="demo" recordingVersion="standard" starterOnly
                onComplete={() => changeOpen(false)} />
            </div>
          ) : !booking.data?.studios.length ? <p>No eligible public studios in your current city.</p> : (
            <div className="space-y-2">
              <p className="text-sm">Choose your local studio:</p>
              {booking.data.studios.map(item => <Button key={item.id} className="w-full justify-between h-auto py-3 whitespace-normal" variant="outline" onClick={() => setStudioId(item.id)}>{item.name}<span>$0</span></Button>)}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
