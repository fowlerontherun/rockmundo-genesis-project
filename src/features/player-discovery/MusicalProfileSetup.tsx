import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MUSIC_GENRES } from "@/data/genres";
import { createInitialPlayerSocialProfile, getOwnPlayerSocialProfile } from "@/services/playerProfileService";
import { buildInitialMusicalProfile, canSaveMusicalProfile, emptyMusicalProfileDraft, MAX_SETUP_GENRES, SETUP_INSTRUMENTS, toggleSetupGenre } from "./musicalProfileSetup";

export function MusicalProfileSetup({ userId, profileId }: { userId?: string | null; profileId?: string | null }) {
  if (!userId || !profileId) return null;
  return <SetupForm key={userId + ":" + profileId} profileId={profileId} />;
}

function SetupForm({ profileId }: { profileId: string }) {
  const id = useId();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(emptyMusicalProfileDraft);
  const queryKey = ["own-social-profile", profileId];
  const existing = useQuery({
    queryKey, queryFn: () => getOwnPlayerSocialProfile(profileId),
    staleTime: 30_000, retry: false,
  });
  const save = useMutation({
    mutationFn: () => createInitialPlayerSocialProfile(buildInitialMusicalProfile(profileId, draft)),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, saved);
      toast.success(saved.visibility === "public" ? "Musical profile published" : "Private musical profile saved");
      void queryClient.invalidateQueries({ queryKey: ["player-discovery"] });
      void queryClient.invalidateQueries({ queryKey: ["player-recommendations"] });
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey }); },
  });
  if (!existing.isSuccess || existing.data !== null) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!save.isPending && canSaveMusicalProfile(draft)) save.mutate();
  };
  const selectClass = "h-10 w-full rounded-md border bg-background px-3 text-sm";
  return <section className="space-y-3 rounded-lg border bg-card p-3" aria-labelledby={id + "-title"}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold" id={id + "-title"}>Set up your musical profile (optional)</h3>
        <p className="text-xs text-muted-foreground">Choose what you like to play and who you want to collaborate with. No effect on skills or starter rewards.</p>
      </div>
      {!expanded && <Button type="button" size="sm" variant="outline" onClick={() => setExpanded(true)}>Quick setup</Button>}
    </div>
    {expanded && <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={save.isPending} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor={id + "-primary"}>Main instrument or performance role</Label>
            <select id={id + "-primary"} className={selectClass} value={draft.primary} onChange={event => setDraft(current => ({ ...current, primary: event.target.value, secondary: current.secondary === event.target.value ? "" : current.secondary }))}>
              <option value="">Choose one</option>{SETUP_INSTRUMENTS.map(role => <option key={role} value={role}>{role}</option>)}
            </select>
          </div>
          <div className="space-y-1"><Label htmlFor={id + "-secondary"}>Second instrument (optional)</Label>
            <select id={id + "-secondary"} className={selectClass} value={draft.secondary} onChange={event => setDraft(current => ({ ...current, secondary: event.target.value }))}>
              <option value="">None</option>{SETUP_INSTRUMENTS.filter(role => role !== draft.primary).map(role => <option key={role} value={role}>{role}</option>)}
            </select>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor={id + "-genre"}>Favourite genres (choose up to {MAX_SETUP_GENRES})</Label>
          <select id={id + "-genre"} className={selectClass} value="" disabled={draft.genres.length >= MAX_SETUP_GENRES}
            onChange={event => { const genre = event.target.value; setDraft(current => ({ ...current, genres: toggleSetupGenre(current.genres, genre) })); }}>
            <option value="">Add a genre</option>{MUSIC_GENRES.filter(genre => !draft.genres.includes(genre)).map(genre => <option key={genre} value={genre}>{genre}</option>)}
          </select>
          <div className="flex flex-wrap gap-2">{draft.genres.map(genre => <Button key={genre} type="button" size="sm" variant="secondary" aria-label={"Remove " + genre} onClick={() => setDraft(current => ({ ...current, genres: toggleSetupGenre(current.genres, genre) }))}>{genre} ×</Button>)}</div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">What are you interested in?</legend>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.lookingForBand} onChange={event => setDraft(current => ({ ...current, lookingForBand: event.target.checked }))} />Joining a band</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.lookingForMembers} onChange={event => setDraft(current => ({ ...current, lookingForMembers: event.target.checked }))} />Finding band members</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.collaboration} onChange={event => setDraft(current => ({ ...current, collaboration: event.target.checked }))} />Writing songs with other musicians</label>
        </fieldset>
        <div className="space-y-2 rounded-md border p-3">
          <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={draft.publish} onChange={event => setDraft(current => ({ ...current, publish: event.target.checked }))} /><span><strong>Publish my musical profile so other players can find me</strong><span className="block text-xs text-muted-foreground">Other signed-in players may see your character's name, avatar, career level, musical interests and selected availability. Your location and activity status remain hidden. Existing privacy restrictions still apply.</span></span></label>
          <p className="text-xs text-muted-foreground">Leave this unticked to save privately. You can change your choice in <Link className="underline" to="/character/profile/edit">profile settings</Link>.</p>
        </div>
      </fieldset>
      {save.isError && <p role="alert" className="text-sm text-destructive">Could not save your profile. Please try again or use the profile editor.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!canSaveMusicalProfile(draft) || save.isPending}>{save.isPending ? "Saving…" : draft.publish ? "Publish musical profile" : "Save private profile"}</Button>
        <Button type="button" size="sm" variant="ghost" disabled={save.isPending} onClick={() => { setExpanded(false); setDraft(emptyMusicalProfileDraft()); save.reset(); }}>Not now</Button>
      </div>
    </form>}
  </section>;
}
