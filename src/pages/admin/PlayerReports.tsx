import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { REPORT_CATEGORIES } from "@/services/socialSafety";

const STATUSES = ["submitted", "triage", "under_review", "awaiting_information", "action_taken", "no_action", "duplicate", "closed"];
const PRIORITIES = ["low", "normal", "high", "urgent"];

type ModerationPatch = {
  status?: string | null;
  priority?: string | null;
  assignToSelf?: boolean;
  note?: string;
  resolution?: string;
  duplicateOf?: string;
};

export default function AdminPlayerReports() {
  const queryClient = useQueryClient();
  const [statusFilter,setStatusFilter]=useState("all");
  const [priorityFilter,setPriorityFilter]=useState("all");
  const [search,setSearch]=useState("");
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [resolutions,setResolutions]=useState<Record<string,string>>({});
  const [duplicates,setDuplicates]=useState<Record<string,string>>({});
  const reports = useQuery({
    queryKey: ["admin-player-reports",statusFilter],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_moderation_report_queue", {
        p_status: statusFilter==="all"?null:statusFilter,
        p_limit: 100,
      });
      if (error) throw error;
      return Array.isArray(data) ? data : [];
    },
  });

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ModerationPatch }) => {
      const { error } = await (supabase as any).rpc("moderate_player_report", {
        p_report_id: id,
        p_status: patch.status ?? null,
        p_priority: patch.priority ?? null,
        p_resolution_summary: patch.resolution?.trim() || null,
        p_note: patch.note?.trim() || null,
        p_assign_to_self: patch.assignToSelf ?? false,
        p_duplicate_of_report_id: patch.duplicateOf ?? null,
      });
      if (error) throw error;
    },
    onSuccess: (_,variables) => { if(variables.patch.duplicateOf)setDuplicates(prev=>({...prev,[variables.id]:""})); if(variables.patch.note)setNotes(prev=>({...prev,[variables.id]:""})); if(variables.patch.resolution)setResolutions(prev=>({...prev,[variables.id]:""})); toast.success("Moderation action saved"); return queryClient.invalidateQueries({ queryKey: ["admin-player-reports"] }); },
    onError: (error: unknown)=>{const message=(error as {message?:string})?.message??"";toast.error(/resolution summary/i.test(message)?"Enter a resolution summary before closing the report.":/valid original report|duplicate itself/i.test(message)?"Select a valid original report.":"Could not save moderation action. Please retry.");},
  });

  const label = (value: string) => REPORT_CATEGORIES.find((item) => item.value === value)?.label ?? value.replace(/_/g, " ");

  const rows=(reports.data??[]).filter((report:any)=> (priorityFilter==="all"||report.priority===priorityFilter) && (!search.trim()||[report.id,report.category,report.target_type,report.description,report.reported?.display_name,report.reported?.username,report.reporter?.display_name,report.reporter?.username].some(value=>String(value??"").toLowerCase().includes(search.trim().toLowerCase()))));

  return (
    <FMPageScaffold
      title="Player reports"
      subtitle="Unified moderation queue with authoritative evidence snapshots and audited moderator actions."
      icon={ShieldAlert}
      backTo="/admin"
      backLabel="Back to Admin"
    >
      <div className="space-y-3">
        <Card><CardContent className="space-y-3 p-4">
          <div className="grid gap-2 sm:grid-cols-3"><Input aria-label="Search loaded reports" placeholder="Search player, reason or report ID" value={search} onChange={e=>setSearch(e.target.value)}/><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger aria-label="Filter report status"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{STATUSES.map(v=><SelectItem key={v} value={v}>{v.replace(/_/g," ")}</SelectItem>)}</SelectContent></Select><Select value={priorityFilter} onValueChange={setPriorityFilter}><SelectTrigger aria-label="Filter priority"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All priorities</SelectItem>{PRIORITIES.map(v=><SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></div>
          <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{rows.length} matching of {reports.data?.length??0} loaded reports (up to 100)</span><Button variant="outline" size="sm" disabled={reports.isFetching} onClick={()=>void reports.refetch()}>Refresh</Button></div>
        </CardContent></Card>
        {reports.isLoading && <Card><CardContent className="p-6">Loading moderation queue…</CardContent></Card>}
        {reports.isError && <Card role="alert"><CardContent className="p-6 text-destructive">Report queue unavailable.</CardContent></Card>}
        {rows.map((report: any) => (
          <Card key={report.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-medium">{label(report.category)}</p>
                  <p className="text-sm text-muted-foreground">
                    Reported: {report.reported?.display_name || report.reported?.username || report.target_type || "Content"}
                    {" · "}Reporter: {report.reporter?.display_name || report.reporter?.username || "Unknown"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">{String(report.target_type || report.content_type || "content").replace(/_/g, " ")}</Badge>
                  <Badge variant={report.priority==="urgent"?"destructive":"default"}>{report.priority}</Badge>
                  <Badge variant="outline">{report.status}</Badge>
                </div>
              </div>

              <p className="rounded-md bg-muted/40 p-3 text-sm whitespace-pre-wrap break-words">{report.description}</p>
              <p className="text-xs text-muted-foreground">Report ID: {report.id}{report.submitted_at ? ` · ${new Date(report.submitted_at).toLocaleString()}` : ""}</p>

              <div className="grid gap-2 sm:grid-cols-2">
                <Select
                  value={report.status}
                  onValueChange={(status) => { if (["action_taken","no_action","closed","duplicate"].includes(status)) return; update.mutate({ id: report.id, patch: { status } }); }}
                  disabled={update.isPending}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((status) => <SelectItem key={status} value={status} disabled={["action_taken","no_action","closed","duplicate"].includes(status)}>{status.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select
                  value={report.priority}
                  onValueChange={(priority) => update.mutate({ id: report.id, patch: { priority } })}
                  disabled={update.isPending}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRIORITIES.map((priority) => <SelectItem key={priority} value={priority}>{priority}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <details className="text-sm">
                <summary className="cursor-pointer">Server evidence ({report.evidence?.length ?? 0})</summary>
                <pre className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs">
                  {JSON.stringify(report.evidence ?? [], null, 2)}
                </pre>
              </details>

              <details className="text-sm">
                <summary className="cursor-pointer">Moderator audit trail ({report.audit?.length ?? 0})</summary>
                <pre className="mt-2 max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs">
                  {JSON.stringify(report.audit ?? [], null, 2)}
                </pre>
              </details>

              <div className="space-y-2 rounded border p-3"><Textarea aria-label="Internal moderator note" placeholder="Internal moderator note" value={notes[report.id]??""} maxLength={1000} onChange={e=>setNotes(prev=>({...prev,[report.id]:e.target.value}))}/><Button size="sm" variant="outline" disabled={update.isPending||!notes[report.id]?.trim()} onClick={()=>update.mutate({id:report.id,patch:{note:notes[report.id]}})}>Save audit note</Button><Textarea aria-label="Resolution summary" placeholder="Resolution summary" value={resolutions[report.id]??report.resolution_summary??""} maxLength={2000} onChange={e=>setResolutions(prev=>({...prev,[report.id]:e.target.value}))}/><div className="flex flex-wrap gap-2">{["action_taken","no_action","closed"].map(status=><Button key={status} size="sm" variant="outline" disabled={update.isPending||!(resolutions[report.id]??report.resolution_summary??"").trim()} onClick={()=>update.mutate({id:report.id,patch:{status,resolution:resolutions[report.id]??report.resolution_summary}})}>{status==="action_taken"?"Record action taken":status==="closed"?"Close report":"Resolve without action"}</Button>)}</div><p className="text-xs text-muted-foreground">Final decisions require a resolution summary. To mark a duplicate, enter the original report ID.</p><div className="flex flex-wrap items-center gap-2"><Input aria-label="Original report ID" placeholder="Original report UUID" className="flex-1 min-w-40" value={duplicates[report.id]??""} onChange={e=>setDuplicates(prev=>({...prev,[report.id]:e.target.value}))}/><Button size="sm" variant="outline" disabled={update.isPending||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((duplicates[report.id]??"").trim()))||(duplicates[report.id]??"").trim().toLowerCase()===report.id.toLowerCase()} onClick={()=>update.mutate({id:report.id,patch:{status:"duplicate",duplicateOf:duplicates[report.id].trim(),resolution:resolutions[report.id]||undefined}})}>Mark duplicate</Button></div></div>
              <Button
                size="sm"
                variant="outline"
                disabled={update.isPending}
                onClick={() => update.mutate({ id: report.id, patch: { status: "under_review", assignToSelf: true } })}
              >
                Assign to review
              </Button>
            </CardContent>
          </Card>
        ))}
        {!reports.isLoading && !reports.isError && !rows.length && <Card><CardContent className="p-6 text-center">No reports match the current filters.</CardContent></Card>}
      </div>
    </FMPageScaffold>
  );
}
