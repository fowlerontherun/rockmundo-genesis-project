import { getCompanyShiftAction } from "@/lib/companyShiftLifecycle";
import { COMPANY_BALANCE_QUERY_KEYS } from "@/hooks/useCompanyBalanceDeduction";
import { CompanyIdentity } from '@/components/game-art/CompanyIdentity';
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { useActiveProfile } from "@/hooks/useActiveProfile";

interface OpenShift {
  id: string;
  company_id: string;
  role: string;
  wage_per_hour: number;
  duration_hours: number;
  required_skill: string | null;
  min_skill_level: number;
  slots_total: number;
  slots_filled: number;
  starts_at: string | null;
  expires_at: string | null;
  status: string;
  companies?: { name: string; company_type: string } | null;
}

export function CompanyShiftMarketplace() {
  const queryClient = useQueryClient();
  const { profileId } = useActiveProfile();

  const { data: shifts = [], isLoading, isError: shiftsError, refetch: retryShifts } = useQuery({
    queryKey: ["open-company-shifts"],
    refetchInterval: 30000,
    queryFn: async (): Promise<OpenShift[]> => {
      const shifts: OpenShift[] = [];
      for (let offset = 0; ; offset += 500) {
      const { data, error } = await (supabase as any)
        .from("company_shifts")
        .select("*, companies:company_id(name, company_type)")
        .eq("status", "open")
        .order("wage_per_hour", { ascending: false })
        .order("id", { ascending: true })
        .range(offset, offset + 499);
      if (error) throw error;
      shifts.push(...((data ?? []) as OpenShift[]));
      if (!data || data.length < 500) break;
      }
      return shifts;
    },
  });

  const { data: myClaims = [], isError: claimsError, refetch: retryClaims } = useQuery({
    queryKey: ["my-shift-claims", profileId],
    queryFn: async () => {
      if (!profileId) return [];
      const { data, error } = await (supabase as any)
        .from("company_shift_claims")
        .select("id, shift_id, status, claimed_at, completed_at")
        .eq("profile_id", profileId);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!profileId,
  });

  const { data: myClaimedShifts = [], isError: claimedShiftError, refetch: retryClaimedShifts } = useQuery({
    queryKey: ['my-company-claimed-shifts', profileId, myClaims.map(c => c.shift_id).join(',')],
    enabled: !!profileId && myClaims.length > 0,
    queryFn: async (): Promise<OpenShift[]> => {
      const ids = [...new Set(myClaims.map(c => c.shift_id))];
      const rows: OpenShift[] = [];
      for (let offset = 0; offset < ids.length; offset += 100) {
        const { data, error } = await (supabase as any).from('company_shifts')
          .select('*, companies:company_id(name, company_type)').in('id', ids.slice(offset, offset + 100));
        if (error) throw error;
        rows.push(...((data || []) as OpenShift[]));
      }
      return rows;
    },
  });
  const visibleShifts = [...shifts, ...myClaimedShifts.filter(shift => !shifts.some(open => open.id === shift.id))];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['my-company-claimed-shifts', profileId] });
    queryClient.invalidateQueries({ queryKey: ["open-company-shifts"] });
    queryClient.invalidateQueries({ queryKey: ["my-shift-claims", profileId] });
  };

  const claim = useMutation({
    mutationFn: async (shiftId: string) => {
      const { error } = await (supabase as any).rpc("claim_company_shift", { p_shift_id: shiftId });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Shift claimed");
      invalidate();
    },
    onError: (e: any) => toast.error(e.message ?? "Could not claim shift"),
  });

  const complete = useMutation({
    mutationFn: async (claimId: string) => {
      const { data, error } = await (supabase as any).rpc("complete_company_shift", { p_claim_id: claimId });
      if (error) throw error;
      if (!data) throw new Error("Shift settlement was not confirmed");
      return data as { status?: string; paid?: number };
    },
    onSuccess: (result) => {
      if (result.status === "unpaid") toast.warning("Shift recorded as unpaid. Retry once the company has funds.");
      else if (result.status === "completed" || Number(result.paid) > 0) toast.success("Shift completed and paid");
      else toast.error("Shift settlement was not confirmed");
      invalidate();
      COMPANY_BALANCE_QUERY_KEYS.forEach(key => void queryClient.invalidateQueries({ queryKey: [key] }));
      for (const key of ["profile", "user-balance", "my-shift-claims", "company-shift-claims", "my-company-claimed-shifts", "company-shifts", "open-company-shifts"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e: any) => toast.error(e.message ?? "Could not complete shift"),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="h-4 w-4" /> Player-run company shifts
        </CardTitle>
        <CardDescription>
          Claim before the scheduled start and complete after the shift ends. Expired or late claims are kept for support review.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading ? (
          <Skeleton className="h-14 w-full" />
        ) : shiftsError || claimsError || claimedShiftError ? (
          <div role="alert" className="py-4 text-sm text-destructive">Could not load shifts or your claims. <Button variant="outline" size="sm" onClick={() => { void retryShifts(); void retryClaims(); void retryClaimedShifts(); }}>Retry</Button></div>
        ) : visibleShifts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No open shifts right now. New shifts are published every morning.
          </p>
        ) : (
          visibleShifts.map((s) => {
            const myClaim = (myClaims as any[]).find((c) => c.shift_id === s.id);
            const pay = Number(s.wage_per_hour) * s.duration_hours;
            const action = getCompanyShiftAction(s, myClaim);
            return (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/10 p-3">
                <div className="min-w-0 flex-1 basis-48 space-y-2">
                  <CompanyIdentity id={s.company_id} name={s.companies?.name} type={s.companies?.company_type} />
                  <p className="text-[11px] capitalize text-muted-foreground">
                    {s.role.replace(/_/g, " ")} • {s.duration_hours}h • ${pay.toLocaleString()}
                    {s.starts_at ? ` • ${format(new Date(s.starts_at), "d MMM HH:mm")}` : ""}
                  </p>
                  {s.required_skill && (
                    <p className="text-[11px] text-muted-foreground">
                      Requires {s.required_skill} level {s.min_skill_level}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {s.slots_filled}/{s.slots_total}
                  </Badge>
                  {action === "complete" || action === "retry" ? (
                    <Button size="sm" onClick={() => complete.mutate(myClaim.id)} disabled={complete.isPending}>
                      {action === "retry" ? "Retry payment" : "Complete"}
                    </Button>
                  ) : action === "claim" ? (
                    <Button size="sm" variant="outline" onClick={() => claim.mutate(s.id)} disabled={claim.isPending}>
                      Claim
                    </Button>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      {action === "waiting" ? "Await shift end" : action === "review" ? "Needs review" : action === "paid" ? "Paid" : "Closed"}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
