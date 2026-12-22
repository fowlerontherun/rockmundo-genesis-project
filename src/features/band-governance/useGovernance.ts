import { getActiveProfile } from "@/services/profileService";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";
import { asAny } from "@/lib/type-helpers";
import type { BandProposalSummary, VoteTally } from "./types";

export function useGovernance() {
  const { bandId } = useParams();
  const profile = useActiveProfile();
  const { profileId, userId } = profile;
  const query = useQuery({
    queryKey: ["band-governance", bandId, profileId, "membership"],
    enabled: Boolean(bandId && profileId && userId && !profile.error),
    queryFn: async () => {
      if (!bandId || !profileId || !userId) return null;
      const { data, error } = await supabase
        .from("band_members")
        .select("role,member_status,is_touring_member")
        .eq("band_id", bandId)
        .eq("profile_id", profileId)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      if (
        !data ||
        data.is_touring_member ||
        (data.member_status ?? "active") !== "active"
      )
        return null;
      const canManage =
        !data.is_touring_member &&
        ["leader", "founder", "manager", "recruiter"].includes(data.role);
      return { bandId, profileId, userId, canManage, role: data.role };
    },
  });
  return {
    member: profile.error || query.isError ? null : query.data,
    loading: profile.isLoading || query.isLoading,
    failed: query.isError,
    retry: query.refetch,
  };
}

export type Member = NonNullable<ReturnType<typeof useGovernance>["member"]>;

export interface Decision extends BandProposalSummary {
  description: string;
  voting_method: string;
  quorum_type: string;
  quorum_value: number;
  votes_visibility: string;
  votes_changeable: boolean;
  result_snapshot?: VoteTally;
  discussion_enabled: boolean;
}

export async function readDecision(member: Member, id: string) {
  const { data, error } = await supabase
    .from(asAny("band_proposals"))
    .select(
      "id,band_id,proposal_type,title,description,status,created_by,closes_at,executed_at,voting_method,quorum_type,quorum_value,votes_visibility,votes_changeable,discussion_enabled",
    )
    .eq("band_id", member.bandId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  const proposal = data as unknown as Decision | null;
  if (
    !proposal ||
    proposal.id !== id ||
    proposal.band_id !== member.bandId ||
    (proposal.status === "draft" &&
      !member.canManage &&
      proposal.created_by !== member.profileId)
  )
    return null;
  const closed = proposal.status !== "open";
  const visible =
    proposal.votes_visibility === "public" ||
    (closed &&
      ["hidden_until_close", "anonymous"].includes(
        proposal.votes_visibility,
      )) ||
    (proposal.votes_visibility === "leaders_only" && member.role === "leader");
  const [eligibility, vote, tally] = await Promise.all([
    !closed &&
      supabase
        .from(asAny("band_proposal_eligible_voters"))
        .select("profile_id")
        .eq("proposal_id", id)
        .eq("profile_id", member.profileId)
        .eq("user_id", member.userId)
        .eq("eligible", true)
        .maybeSingle(),
    !closed &&
      supabase
        .from(asAny("band_proposal_votes"))
        .select("choice")
        .eq("proposal_id", id)
        .eq("voter_profile_id", member.profileId)
        .eq("is_active", true)
        .maybeSingle(),
    visible &&
      supabase
        .from(asAny("band_proposals"))
        .select("result_snapshot")
        .eq("band_id", member.bandId)
        .eq("id", id)
        .maybeSingle(),
  ]);
  for (const result of [eligibility, vote, tally])
    if (result && result.error) throw result.error;
  const counts = tally
    ? (tally.data as unknown as Pick<Decision, "result_snapshot"> | null)
        ?.result_snapshot
    : null;
  const hasCounts =
    counts &&
    [counts.yes, counts.no, counts.abstain, counts.eligible].every(
      (value) => Number.isInteger(value) && value >= 0,
    );
  return {
    proposal,
    eligible: Boolean(eligibility && eligibility.data),
    hasVote: Boolean(vote && vote.data),
    counts: hasCounts ? counts : null,
  };
}

// Historical proposal RPCs pick the first profile for the account. Never
// submit an ambiguous identity while that contract remains in place.
export async function verifyActor(member: Member) {
  const active = await getActiveProfile(member.userId);
  if (active?.id !== member.profileId)
    throw new Error("Active character changed. Reload this page.");
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", member.userId)
    .limit(2);
  if (error || data?.length !== 1 || data[0].id !== member.profileId)
    throw new Error(
      "Cannot verify a unique voting character for this account.",
    );
}
