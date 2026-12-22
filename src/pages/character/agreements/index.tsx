import { FileSignature } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { uiV2Class } from "@/config/uiV2";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useMyMusicCollaborationContracts,
  useRespondToMusicCollaborationContract,
  useSettleMusicCollaborationContract,
} from "@/hooks/useMusicCollaborationContracts";

const labels: Record<string, string> = {
  guest_feature: "Guest feature",
  co_writing: "Co-writing",
  production_credit: "Production credit",
  session_musician: "Session musician",
  tour_participation: "Tour participation",
  live_guest: "Live guest",
};

function money(minor: number, code?: string) {
  const currency = code?.trim().toUpperCase();
  const amount = (minor / 100).toFixed(2);
  return currency && /^[A-Z]{3}$/.test(currency)
    ? `${currency} ${amount}`
    : `${amount} (currency unavailable)`;
}

export default function CharacterAgreementsPage() {
  const query = useMyMusicCollaborationContracts();
  const respond = useRespondToMusicCollaborationContract();
  const settle = useSettleMusicCollaborationContract();

  const shell = uiV2Class
    ? "rm-ui-v2 mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-3 p-3 text-fm-fg [overflow-wrap:anywhere] sm:p-5"
    : "mx-auto flex max-w-5xl flex-col gap-5 p-4 md:p-6";
  if (query.profileLoading || query.isLoading) return <main className={shell}><p role="status">Loading agreements…</p></main>;
  if (query.profileUnavailable || query.isError) {
    const title = query.profileUnavailable ? "Active character unavailable" : "Could not load agreements";
    const action = <Button variant="outline" onClick={() => query.profileUnavailable ? window.location.reload() : query.refetch()}>Retry</Button>;
    return <main className={shell}><div role="alert">{uiV2Class
      ? <EmptyState icon={FileSignature} title={title} action={action} />
      : <><p className="text-destructive">{title}</p>{action}</>}</div></main>;
  }

  const profileId = query.data?.profileId;
  const contracts = query.data?.contracts ?? [];

  return (
    <main className={shell}>
      {uiV2Class ? <PageHeader icon={FileSignature} eyebrow="Career" title="My agreements"
        subtitle="Review obligations, credits, royalty splits and fixed fees before accepting a collaboration." /> :
      <div>
        <h1 className="text-2xl font-bold">My agreements</h1>
        <p className="text-muted-foreground">Review music collaborations, exact obligations, credits, royalty splits and escrowed fixed fees before accepting.</p>
      </div>}

      {contracts.length === 0 ? (
        uiV2Class ? <EmptyState icon={FileSignature} title="No music collaboration agreements yet" description="New offers and existing agreements will appear here." /> :
        <Card><CardContent className="p-6 text-sm text-muted-foreground">No music collaboration agreements yet.</CardContent></Card>
      ) : contracts.map((contract) => {
        const myParty = contract.parties.find((party) => party.partyType === "profile" && party.partyId === profileId);
        const myCredit = contract.credits.find((credit) => credit.profileId === profileId);
        const myEscrow = contract.escrows.find((escrow) => escrow.payeeProfileId === profileId);
        const awaiting = contract.status === "offered" && myParty?.status === "invited";

        return (
          <Card key={contract.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span>{contract.title}</span>
                <span className="flex flex-wrap gap-2"><Badge variant="secondary">{labels[contract.collaborationType] ?? contract.collaborationType}</Badge><Badge>{contract.status}</Badge></span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <p className="text-muted-foreground">{contract.summary}</p>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-md border p-3">
                  <div className="font-medium">Your obligations</div>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{(myParty?.obligations ?? myCredit?.obligations ?? []).map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
                <div className="rounded-md border p-3">
                  <div className="font-medium">Band obligations</div>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{(contract.terms.bandObligations ?? []).map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              </div>

              <div className="grid gap-2 rounded-md bg-muted p-3 md:grid-cols-3">
                <div><div className="text-muted-foreground">Credit</div><strong>{myCredit?.creditRole ?? myParty?.role ?? "Participant"}</strong></div>
                <div><div className="text-muted-foreground">Royalty</div><strong>{((myCredit?.royaltyBasisPoints ?? myParty?.paymentTerms.royaltyBasisPoints ?? 0) / 100).toFixed(2)}%</strong></div>
                <div><div className="text-muted-foreground">Fixed fee</div><strong>{money(myCredit?.fixedFeeMinor ?? myParty?.paymentTerms.fixedFeeMinor ?? 0, myEscrow?.currencyCode ?? myParty?.paymentTerms.currencyCode)}</strong>{myEscrow && <div className="text-xs text-muted-foreground">Escrow: {myEscrow.status}</div>}</div>
              </div>

              <div>
                <div className="font-medium">Deliverables</div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{contract.deliverables.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>

              {awaiting && <div className="rounded-md border p-3"><p className="mb-3 font-medium">Accepting confirms the obligations, credit, fixed fee and royalty split shown above.</p><div className="flex flex-wrap gap-2"><Button className="h-auto whitespace-normal" disabled={respond.isPending} onClick={() => respond.mutate({ contractId: contract.id, accept: true })}>Accept obligations and split</Button><Button variant="outline" disabled={respond.isPending} onClick={() => respond.mutate({ contractId: contract.id, accept: false })}>Decline</Button></div></div>}

              {contract.status === "active" && myParty?.status === "accepted" && <div className="flex flex-wrap items-center gap-3"><span className="text-muted-foreground">Settlement only succeeds after the linked music activity is complete.</span><Button variant="outline" disabled={settle.isPending} onClick={() => settle.mutate(contract.id)}>Check and settle</Button></div>}
            </CardContent>
          </Card>
        );
      })}
    </main>
  );
}
