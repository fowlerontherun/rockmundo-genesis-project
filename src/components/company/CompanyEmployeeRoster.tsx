import { useState } from "react";
import { Input } from "@/components/ui/input";
import { uiV2Class } from "@/config/uiV2";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface RosterRow {
  id: string;
  profile_id: string;
  display_name: string | null;
  username: string | null;
  role: string;
  salary: number;
  status: string;
  performance_rating: number | null;
  shifts_completed: number | null;
  total_earned: number | null;
  hired_at: string;
}

export function useCompanyEmployeeRoster(companyId?: string) {
  return useQuery({
    queryKey: ["company-employee-roster", companyId],
    queryFn: async (): Promise<RosterRow[]> => {
      if (!companyId) return [];
      const { data, error } = await (supabase as any).rpc("get_company_employee_roster", {
        p_company_id: companyId,
      });
      if (error) throw error;
      return (data ?? []) as RosterRow[];
    },
    enabled: !!companyId,
  });
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  active: "default",
  on_leave: "secondary",
  terminated: "destructive",
};

export function CompanyEmployeeRoster({ companyId, isOwner }: { companyId: string; isOwner: boolean }) {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const { data: roster = [], isLoading, isError, refetch } = useCompanyEmployeeRoster(companyId);

  const dismiss = useMutation({
    mutationFn: async (employeeId: string) => {
      const { error } = await (supabase as any).rpc("dismiss_company_employee", {
        p_employee_id: employeeId,
        p_reason: "Dismissed by company owner",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Employee dismissed");
      queryClient.invalidateQueries({ queryKey: ["company-employee-roster", companyId] });
    },
    onError: (e: any) => toast.error(e.message ?? "Could not dismiss employee"),
  });

  const visibleRoster = uiV2Class ? roster.filter(row => [row.display_name, row.username, row.role.replace(/_/g, " "), row.status].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))) : roster;
  const active = roster.filter((r) => r.status === "active");
  const wageBill = active.reduce((sum, r) => sum + Number(r.salary ?? 0), 0);

  return (
    <Card className={uiV2Class ? "rm-game-panel" : undefined}>
      <CardHeader className={uiV2Class ? "p-3" : undefined}>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4" /> Employees ({isLoading || isError ? "—" : active.length})
        </CardTitle>
        <CardDescription>
          Recorded active weekly wage bill: {isLoading || isError || active.some(r => r.salary == null) ? "unavailable" : `${wageBill.toLocaleString()}`}. Player staff boost performance; wages are paid from company funds each week.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {uiV2Class && !isLoading && !isError && roster.length > 0 && <div><label htmlFor="staff-search" className="text-xs font-medium">Find employees</label><Input id="staff-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, role or status" /><p className="mt-1 text-xs text-muted-foreground">{visibleRoster.length} of {roster.length} employees</p></div>}
        {isLoading ? (
          <>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </>
        ) : isError ? (<div role="alert">Employee roster unavailable. <Button variant="outline" onClick={() => void refetch()}>Retry</Button></div>) : roster.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Users className="h-10 w-10 mx-auto mb-3 opacity-50" />
            <p className="text-sm">No employees yet. Post a vacancy in the Recruitment tab to start hiring.</p>
          </div>
        ) : (
          visibleRoster.length === 0 ? <p className="text-sm text-muted-foreground">No matching employees.</p> : visibleRoster.map((r) => (
            <div key={r.id} className={uiV2Class ? "flex flex-wrap items-center justify-between gap-2 rounded-md border p-2" : "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"}>
              <div className="min-w-0">
                <p className="text-sm font-medium break-words">{r.display_name || r.username || "Unknown"}</p>
                <p className="text-xs text-muted-foreground break-words">
                  {r.role.replace(/_/g, " ")} • {r.salary == null ? "Wage unavailable" : `${Number(r.salary).toLocaleString()}/wk`} • since{" "}
                  {format(new Date(r.hired_at), "d MMM yyyy")}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {r.shifts_completed ?? "—"} shifts • {r.total_earned == null ? "Earnings unavailable" : `${Number(r.total_earned).toLocaleString()} earned`} • rating{" "}
                  {r.performance_rating ?? "Unknown"}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={STATUS_VARIANT[r.status] ?? "outline"} className="text-[10px]">
                  {r.status}
                </Badge>
                {isOwner && r.status === "active" && (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Dismiss ${r.display_name || r.username || "employee"}`} onClick={() => { if (window.confirm(`Dismiss ${r.display_name || r.username || "this employee"}?`)) dismiss.mutate(r.id); }}
                    disabled={dismiss.isPending}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
