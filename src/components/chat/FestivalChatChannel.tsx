import { useState } from "react";
import { Link } from "react-router-dom";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useMyFestivalAttendance } from "@/features/festival-company/attendance/useFestivalAttendance";
import type { FestivalPlayerAttendance } from "@/features/festival-company/attendance/festivalAttendance";
import { RoomChat } from "@/features/roleplay/RoomChat";
import { Button } from "@/components/ui/button";

export function FestivalChatChannel({ editionId }: { editionId?: string } = {}) {
  const { profileId, userId } = useActiveProfile();
  return <ScopedFestivalChat key={JSON.stringify([userId, profileId, editionId])} editionId={editionId} />;
}

function ScopedFestivalChat({ editionId }: { editionId?: string }) {
  const { profileId, userId } = useActiveProfile();
  const attendance = useMyFestivalAttendance(!!profileId && !!userId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!profileId || !userId) return <p className="p-3 text-xs text-muted-foreground">Choose a character to view festival chat.</p>;
  if (attendance.isError) return <div role="alert" className="p-3 text-xs">Could not check your festival attendance. <Button size="sm" variant="outline" onClick={() => void attendance.refetch()}>Retry</Button></div>;
  if (attendance.isPending) return <p role="status" className="p-3 text-xs">Checking festival attendance…</p>;
  const active = (attendance.data ?? []).filter(row => row.status === "attending" && (!editionId || row.festivalEditionId === editionId));
  const selected: FestivalPlayerAttendance | undefined = active.find(row => row.festivalEditionId === selectedId) ?? active[0];
  if (!selected) return <div className="space-y-2 p-3 text-xs text-muted-foreground"><p>Check in with a valid festival ticket to access attendee conversations.</p>{!editionId && <Button asChild variant="outline" size="sm"><Link to="/festivals">Browse festivals</Link></Button>}</div>;
  const roomKey = `festival:${selected.festivalEditionId}`;
  // Attendance discovery is not authorization: RoomChat independently calls
  // social_active_room_access, and never reads or writes without a positive result.
  // Existing servers deny festival keys until the backend extension is deployed.
  return <div className="flex min-h-0 flex-1 flex-col">
    {active.length > 1 && <label className="flex shrink-0 items-center gap-2 border-b p-2 text-xs">Festival
      <select className="min-w-0 flex-1 rounded border bg-background p-1.5" value={selected.festivalEditionId} onChange={e => setSelectedId(e.target.value)}>
        {active.map(row => <option key={row.festivalEditionId} value={row.festivalEditionId}>{row.festivalName}</option>)}
      </select>
    </label>}
    <RoomChat key={JSON.stringify([userId, profileId, roomKey])} roomKey={roomKey} title={`${selected.festivalName} Chat`} subtitle="Attendee conversation · edition-specific access" embedded textOnly />
  </div>;
}
