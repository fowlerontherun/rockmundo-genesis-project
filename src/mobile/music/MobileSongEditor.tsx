import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ProjectCollaboratorsPanel } from "@/components/songwriting/ProjectCollaboratorsPanel";
import { useSongwritingData } from "@/hooks/useSongwritingData";
import type { MobileWritingProject } from "./musicProgress";

export function MobileSongEditor({ project, profileId, userId, bandId }: {
  project: MobileWritingProject; profileId: string; userId: string | null | undefined; bandId?: string;
}) {
  const [lyrics, setLyrics] = useState(project.lyrics ?? project.initial_lyrics ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const { updateProject } = useSongwritingData(profileId, userId);
  const queryClient = useQueryClient();
  const save = async () => {
    if (project.is_locked || updateProject.isPending) return;
    setMessage(null);
    try {
      await updateProject.mutateAsync({ id: project.id, lyrics, initial_lyrics: lyrics });
      await queryClient.invalidateQueries({ queryKey: ["mobile-music-projects", profileId] });
      setMessage("Lyrics saved.");
    } catch {
      setMessage("Lyrics could not be saved. Your edits are still here; try again.");
    }
  };
  return <div className="space-y-3 border-t pt-3">
    <label htmlFor={`lyrics-${project.id}`} className="text-xs font-medium">Lyrics for {project.title}</label>
    <Textarea id={`lyrics-${project.id}`} value={lyrics} onChange={(event) => { setLyrics(event.target.value); setMessage(null); }} disabled={Boolean(project.is_locked) || updateProject.isPending} className="min-h-40 text-sm" />
    {project.is_locked && <p className="text-xs text-muted-foreground">Lyrics and new invitations are locked while a writing session is booked or processing.</p>}
    <Button className="min-h-11 w-full" disabled={Boolean(project.is_locked) || updateProject.isPending} onClick={() => void save()}>{updateProject.isPending ? "Saving lyrics…" : "Save lyrics"}</Button>
    {message && <p role="status" className="text-xs">{message}</p>}
    <ProjectCollaboratorsPanel projectId={project.id} userBandId={bandId} isOwner={!project.is_locked} />
  </div>;
}