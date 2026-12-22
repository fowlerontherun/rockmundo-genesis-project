import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { BandProposalCard } from "@/features/band-governance/components/BandProposalCard";
import {
  useGovernance,
  type Member,
} from "@/features/band-governance/useGovernance";
import { listBandProposals } from "@/features/band-governance/service";
import { uiV2Class } from "@/config/uiV2";

export default function BandGovernanceDashboard() {
  const { member, loading, failed, retry } = useGovernance();
  if (loading) return <p role="status">Checking membership…</p>;
  if (!member)
    return (
      <p role="alert">
        Governance unavailable.{" "}
        {failed && <Button onClick={() => retry()}>Retry</Button>}
      </p>
    );
  return <Dashboard member={member} />;
}

function Dashboard({ member }: { member: Member }) {
  const { bandId, profileId, canManage } = member;
  const query = useQuery({
    queryKey: ["band-governance", bandId, profileId, "proposals", canManage],
    queryFn: async () =>
      (await listBandProposals(bandId))
        .filter(
          (item) =>
            item.band_id === bandId &&
            (item.status !== "draft" ||
              canManage ||
              item.created_by === profileId),
        )
        .map(({ id, title, status, proposal_type, band_id, closes_at }) => ({
          id,
          title,
          status,
          proposal_type,
          band_id,
          closes_at,
        })),
  });
  const proposals = query.data ?? [];
  const groups = [
    ["Open proposals", proposals.filter((item) => item.status === "open")],
    ["Drafts", proposals.filter((item) => item.status === "draft")],
    [
      "Execution failed",
      proposals.filter((item) => item.status === "execution_failed"),
    ],
    [
      "Decision history",
      proposals.filter(
        (item) => !["draft", "open", "execution_failed"].includes(item.status),
      ),
    ],
  ] as const;
  const action = canManage && (
    <Button asChild>
      <Link to="proposals/new">Create proposal</Link>
    </Button>
  );
  return (
    <main
      className={`${uiV2Class ?? ""} mx-auto max-w-5xl space-y-4 p-3 sm:p-5`}
    >
      {uiV2Class ? (
        <PageHeader
          title="Governance"
          icon={Vote}
          backTo={`/bands/${bandId}/management`}
          backLabel="Band management"
          subtitle="Review decisions and vote on open proposals."
          actions={action}
        />
      ) : (
        <div className="flex flex-wrap justify-between gap-2">
          <h1 className="text-3xl font-bold">Governance</h1>
          {action}
        </div>
      )}
      {query.isLoading ? (
        <p role="status">Loading proposals…</p>
      ) : query.isError ? (
        <div role="alert">
          Proposals unavailable.{" "}
          <Button onClick={() => query.refetch()}>Retry</Button>
        </div>
      ) : proposals.length === 0 ? (
        uiV2Class ? (
          <EmptyState title="No proposals yet" icon={Vote} />
        ) : (
          <p>No proposals yet</p>
        )
      ) : (
        groups.map(
          ([label, items]) =>
            items.length > 0 && (
              <section key={label} className="space-y-2">
                <h2 className="font-semibold">
                  {label} ({items.length})
                </h2>
                {items.map((item) => (
                  <BandProposalCard key={item.id} proposal={item} />
                ))}
              </section>
            ),
        )
      )}
    </main>
  );
}
