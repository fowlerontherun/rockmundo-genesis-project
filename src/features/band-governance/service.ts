import { asAny } from "@/lib/type-helpers";
import { supabase } from "@/integrations/supabase/client";
import type { BandProposalSummary, VoteChoice } from "./types";

export async function listBandProposals(
  bandId: string,
): Promise<BandProposalSummary[]> {
  const { data, error } = await supabase
    .from(asAny("band_proposals"))
    .select("id,band_id,proposal_type,title,status,created_by,closes_at")
    .eq("band_id", bandId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as BandProposalSummary[];
}

export async function createBandProposal(input: Record<string, unknown>) {
  const { data, error } = await asAny(supabase).rpc("create_band_proposal", {
    proposal_input: input,
  });
  if (error) throw error;
  return data;
}

export async function castBandProposalVote(
  proposalId: string,
  choice: VoteChoice,
) {
  const { data, error } = await asAny(supabase).rpc("cast_band_proposal_vote", {
    target_proposal_id: proposalId,
    vote_choice: choice,
  });
  if (error) throw error;
  return data;
}
