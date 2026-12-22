import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { BandProposalSummary } from "../types";

export function BandProposalCard({
  proposal,
}: {
  proposal: BandProposalSummary;
}) {
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary">
              {proposal.status.replaceAll("_", " ")}
            </Badge>
            {proposal.proposal_type.replaceAll("_", " ")}
          </div>
          <h3 className="font-semibold [overflow-wrap:anywhere]">
            {proposal.title}
          </h3>
          {proposal.closes_at && proposal.status === "open" && (
            <p className="text-xs text-muted-foreground">
              Voting deadline{" "}
              <time dateTime={proposal.closes_at}>
                {new Date(proposal.closes_at).toLocaleString()}
              </time>
            </p>
          )}
        </div>
        <Button asChild variant="outline" size="sm">
          <Link
            aria-label={`Review ${proposal.title}`}
            to={`/bands/${proposal.band_id}/governance/proposals/${proposal.id}`}
          >
            Review
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
