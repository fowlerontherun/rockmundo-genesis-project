import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { getActiveProfile } from "@/services/profileService";
import { supabase } from "@/integrations/supabase/client";
import { leaveBand } from "@/utils/bandMembers";
import { uiV2Class } from "@/config/uiV2";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function BandLeavePage() {
  const { bandId } = useParams();
  const { profileId, userId, isLoading, error } = useActiveProfile();
  return (
    <main className={`${uiV2Class ?? ""} mx-auto min-w-0 max-w-3xl space-y-4 p-4 [overflow-wrap:anywhere] md:p-6`}>
      {uiV2Class ? <PageHeader backTo="/band" backLabel="Band" icon={LogOut} title="Review departure" /> :
        <><Link to="/band">Back to band</Link><h1 className="text-2xl font-bold">Review departure</h1></>}
      {isLoading ? <p role="status">Loading character…</p> :
        !profileId || !bandId || !userId || error ? <p role="alert">Select a character to review membership.</p> :
        <Departure key={profileId + bandId} profileId={profileId} bandId={bandId} userId={userId} />}
    </main>
  );
}

function Departure({ profileId, bandId, userId }: { profileId: string; bandId: string; userId: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const submitting = useRef(false);
  const membership = useQuery({
    queryKey: ["band-departure", userId, profileId, bandId],
    queryFn: async () => {
      const { data, error } = await supabase.from("band_members")
        .select("profile_id, member_status, band:bands!band_members_band_id_fkey(id,name,status,leader_id,is_solo_artist)")
        .eq("band_id", bandId).eq("profile_id", profileId).eq("user_id", userId)
        .or("is_touring_member.eq.false,is_touring_member.is.null").maybeSingle();
      if (error) throw error;
      if (data?.profile_id !== profileId || data.band?.id !== bandId ||
        (data.member_status ?? "active") !== "active" || data.band.status === "disbanded") return null;
      return data.band;
    },
  });
  const band = membership.data;
  const blocked = band?.is_solo_artist ? "Solo artists cannot leave their own act." :
    band?.leader_id === profileId ? "Transfer leadership before leaving this band." : null;
  const departure = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!band || blocked || (await getActiveProfile(userId))?.id !== profileId) {
        throw new Error("Membership changed");
      }
      await leaveBand(profileId, bandId);
    },
    onSuccess: () => {
      for (const key of ["user-bands", "band-members", "band-members-chemistry", "band-departure", "music-collaboration"]) {
        void client.invalidateQueries({ queryKey: [key] });
      }
      toast.success(`You left ${band?.name}.`);
      navigate("/band", { replace: true });
    },
    onError: () => {
      submitting.current = false;
      void membership.refetch();
    },
  });

  if (membership.isLoading) return <p role="status">Checking membership…</p>;
  if (membership.isError) return <div role="alert">Membership unavailable. <Button variant="outline" onClick={() => membership.refetch()}>Retry</Button></div>;
  if (!band) return <p role="status">No active permanent membership was found for this character.</p>;

  return <Card>
    <CardHeader><CardTitle>{band.name}</CardTitle></CardHeader>
    <CardContent className="space-y-4 text-sm">
      <p>Leaving ends this character’s membership immediately. It does not start a notice period.</p>
      <ul className="list-disc space-y-2 pl-5">
        <li>Band chemistry drops by up to 10 points.</li>
        <li>If this is your account’s last active permanent membership in the band, affected song ownership falls to 30% of the original share.</li>
        <li>Check upcoming gigs, outstanding earnings and equipment commitments before you confirm.</li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link to={`/bands/${bandId}/agreements`}>Agreements</Link></Button>
        <Button asChild variant="outline"><Link to="/schedule">Schedule</Link></Button>
        <Button asChild variant="outline"><Link to={`/bands/${bandId}/management`}>Band management</Link></Button>
      </div>
      {blocked ? <p role="status">{blocked}</p> :
        <AlertDialog open={open} onOpenChange={next => { if (!departure.isPending) setOpen(next); }}>
          <AlertDialogTrigger asChild><Button variant="destructive" disabled={membership.isFetching}>Leave band</Button></AlertDialogTrigger>
          <AlertDialogContent className={uiV2Class}>
            <AlertDialogHeader>
              <AlertDialogTitle className="[overflow-wrap:anywhere]">Leave {band.name}?</AlertDialogTitle>
              <AlertDialogDescription>This ends your membership now and may reduce your song ownership. You cannot undo this here.</AlertDialogDescription>
            </AlertDialogHeader>
            {departure.isError && <p role="alert">Departure was not confirmed. Check your active character and membership before trying again.</p>}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={departure.isPending}>Stay in band</AlertDialogCancel>
              <Button variant="destructive" disabled={departure.isPending || membership.isFetching} onClick={() => {
                if (submitting.current) return;
                submitting.current = true;
                departure.mutate();
              }}>{departure.isPending ? "Leaving…" : "Confirm departure"}</Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>}
    </CardContent>
  </Card>;
}
