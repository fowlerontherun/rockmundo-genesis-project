import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Vote } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { uiV2Class } from "@/config/uiV2";
import {
  readDecision,
  useGovernance,
  verifyActor,
  type Member,
} from "@/features/band-governance/useGovernance";
import { castBandProposalVote } from "@/features/band-governance/service";
import type { VoteChoice } from "@/features/band-governance/types";

export default function BandProposalDetailPage() {
  const { proposalId } = useParams();
  const { member, loading, retry, failed } = useGovernance();
  if (loading) return <p role="status">Checking membership…</p>;
  if (!proposalId || !member)
    return (
      <p role="alert">
        Proposal unavailable.{" "}
        {failed && <Button onClick={() => retry()}>Retry</Button>}
      </p>
    );
  return (
    <DecisionPage
      key={[member.bandId, member.profileId, proposalId].join("/")}
      member={member}
      id={proposalId}
    />
  );
}

function DecisionPage({ member, id }: { member: Member; id: string }) {
  const client = useQueryClient();
  const [choice, choose] = useState<VoteChoice>();
  const key = ["band-governance", member.bandId];
  const query = useQuery({
    queryKey: [
      ...key,
      member.profileId,
      "detail",
      id,
      member.role,
      member.canManage,
    ],
    queryFn: () => readDecision(member, id),
  });
  const decision = query.data;
  const proposal = decision?.proposal;
  const deadline = Date.parse(proposal?.closes_at ?? "");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!(deadline > now)) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(deadline - Date.now(), 2147483647),
    );
    return () => clearTimeout(timer);
  }, [deadline, now]);
  const canVote =
    proposal?.status === "open" &&
    decision.eligible &&
    deadline > now &&
    (!decision.hasVote || proposal.votes_changeable);
  const vote = useMutation({
    mutationFn: async (value: VoteChoice) => {
      await verifyActor(member);
      if (!canVote || !(deadline > Date.now()))
        throw new Error("Voting closed.");
      await castBandProposalVote(id, value);
    },
    onSuccess: async () => {
      choose(undefined);
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const back = "/bands/" + member.bandId + "/governance";
  if (query.isLoading) return <p role="status">Loading proposal…</p>;
  if (!decision || !proposal || query.isError)
    return (
      <div role="alert">
        Proposal unavailable.{" "}
        <Button onClick={() => query.refetch()}>Retry</Button>{" "}
        <Link to={back}>Governance</Link>
      </div>
    );
  const counts = decision.counts;
  return (
    <main
      className={
        (uiV2Class ?? "") +
        " mx-auto max-w-3xl space-y-4 break-words p-3 sm:p-5"
      }
    >
      {uiV2Class ? (
        <PageHeader
          title={proposal.title}
          backTo={back}
          backLabel="Governance"
          icon={Vote}
        />
      ) : (
        <>
          <Link to={back}>Governance</Link>
          <h1 className="text-3xl font-bold">{proposal.title}</h1>
        </>
      )}
      <Card className="space-y-3 p-4">
        <strong>
          {proposal.proposal_type.replaceAll("_", " ")} ·{" "}
          {proposal.status.replaceAll("_", " ")}
        </strong>
        <p className="whitespace-pre-wrap">
          {proposal.description || "No description provided."}
        </p>
        <p>
          {proposal.voting_method.replaceAll("_", " ")} · Quorum{" "}
          {proposal.quorum_type} {proposal.quorum_value}
        </p>
        {Number.isFinite(deadline) && (
          <p>Deadline {new Date(deadline).toLocaleString()}</p>
        )}
        {counts ? (
          <p>
            Yes {counts.yes} · No {counts.no} · Abstain {counts.abstain} ·
            Eligible {counts.eligible}
          </p>
        ) : (
          <p>Vote totals unavailable</p>
        )}
        {proposal.discussion_enabled && <p>Comment posting is unavailable.</p>}
      </Card>
      {proposal.status === "open" && (
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">Your vote</h2>
          {decision.hasVote && <p>Vote on file</p>}
          {canVote ? (
            choice ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={vote.isPending}
                  onClick={() => vote.mutate(choice)}
                >
                  Confirm {choice}
                </Button>
                <Button
                  disabled={vote.isPending}
                  variant="outline"
                  onClick={() => choose(undefined)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(["yes", "no", "abstain"] as const).map((value) => (
                  <Button
                    key={value}
                    variant="outline"
                    className="capitalize"
                    disabled={vote.isPending}
                    onClick={() => {
                      vote.reset();
                      choose(value);
                    }}
                  >
                    {value}
                  </Button>
                ))}
              </div>
            )
          ) : (
            <p>
              {!(deadline > now)
                ? "Voting closed or deadline unavailable"
                : !decision.eligible
                  ? "You are not eligible to vote"
                  : "Votes cannot be changed"}
            </p>
          )}
          {vote.isSuccess && <p role="status">Vote recorded</p>}
          {vote.isError && (
            <p role="alert">
              {vote.error instanceof Error
                ? vote.error.message
                : "Could not record vote. Refresh and check your vote."}
            </p>
          )}
        </Card>
      )}
    </main>
  );
}
