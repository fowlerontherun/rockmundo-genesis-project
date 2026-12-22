import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/PageHeader";
import { uiV2Class } from "@/config/uiV2";
import { Vote } from "lucide-react";
import {
  useGovernance,
  verifyActor,
  type Member,
} from "@/features/band-governance/useGovernance";
import { supabase } from "@/integrations/supabase/client";
import { asAny } from "@/lib/type-helpers";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  BAND_PROPOSAL_TYPES,
  policyForProposalType,
  type BandProposalType,
} from "@/features/band-governance/catalog";
import { createBandProposal } from "@/features/band-governance/service";

const proposalTypes = Object.values(BAND_PROPOSAL_TYPES).flat();
export default function NewBandProposalPage() {
  const { member, loading, failed, retry } = useGovernance();
  const [params] = useSearchParams();
  const draft = params.get("draft");
  if (loading) return <p role="status">Checking membership…</p>;
  if (!member?.canManage)
    return (
      <p role="alert">
        Proposal creation unavailable.{" "}
        {failed && <Button onClick={() => retry()}>Retry</Button>}
      </p>
    );
  if (draft)
    return (
      <Link
        to={
          "/bands/" +
          member.bandId +
          "/governance/proposals/" +
          encodeURIComponent(draft)
        }
      >
        Review existing draft
      </Link>
    );
  return (
    <Editor key={member.bandId + "/" + member.profileId} member={member} />
  );
}

function Editor({ member }: { member: Member }) {
  const { bandId } = member;
  const back = "/bands/" + bandId + "/governance";
  const [preview, setPreview] = useState(false);
  const [validation, setValidation] = useState("");
  const client = useQueryClient();
  const rules = useQuery({
    queryKey: ["band-governance", bandId, member.profileId, "policies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from(asAny("band_proposal_type_policies"))
        .select(
          "proposal_type,voting_method,quorum_type,quorum_value,approval_threshold",
        );
      if (error) throw error;
      return data as unknown as {
        proposal_type: string;
        voting_method: string;
        quorum_type: string;
        quorum_value: number;
        approval_threshold: number;
      }[];
    },
  });
  const navigate = useNavigate();
  const [type, setType] = useState<BandProposalType>("accept_gig");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [payload, setPayload] = useState("{}");
  const [discussion, setDiscussion] = useState(true);
  const [dirty, setDirty] = useState(false);
  const policy = useMemo(() => policyForProposalType(type), [type]);

  const rule = rules.data?.find((r) => r.proposal_type === type);
  const save = useMutation({
    mutationFn: async (status: "draft" | "open") => {
      await verifyActor(member);
      await createBandProposal({
        band_id: bandId,
        proposal_type: type,
        title: title.trim(),
        description,
        action_payload: JSON.parse(payload.trim() || "{}"),
        status,
        discussion_enabled: discussion,
        policy,
      });
    },
    onSuccess: (_, status) => {
      void client.invalidateQueries({ queryKey: ["band-governance", bandId] });
      toast.success(status === "draft" ? "Draft saved" : "Proposal opened");
      navigate(back);
    },
  });
  function proceed(mode: "draft" | "preview") {
    save.reset();
    if (
      title.trim().length < 3 ||
      /<[^>]+>/.test(title) ||
      /<[^>]+>/.test(description)
    )
      return setValidation(
        "Use a title of at least three characters and plain text without HTML.",
      );
    try {
      const parsed = JSON.parse(payload.trim() || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error();
    } catch {
      return setValidation("Enter a valid JSON object for the action.");
    }
    setValidation("");
    if (mode === "draft") save.mutate(mode);
    else setPreview(true);
  }
  if (rules.isLoading) return <p role="status">Loading voting rules…</p>;
  if (
    rules.isError ||
    !rules.data?.some((r) => proposalTypes.some((x) => x === r.proposal_type))
  )
    return (
      <p role="alert">
        Voting rules unavailable.{" "}
        <Button onClick={() => rules.refetch()}>Retry</Button>
      </p>
    );
  return (
    <main className={(uiV2Class ?? "") + " mx-auto max-w-4xl p-4 sm:p-6"}>
      {uiV2Class ? (
        <PageHeader
          title="Create proposal"
          icon={Vote}
          backTo={back}
          backLabel="Governance"
        />
      ) : (
        <>
          <Link to={back}>Governance</Link>
          <h1 className="text-3xl font-bold">Create proposal</h1>
        </>
      )}
      {dirty && <p role="status">Unsaved changes</p>}
      {preview ? (
        <section className="my-4 space-y-2 rounded-xl border bg-card p-4 break-words">
          <h2 className="font-semibold">{title.trim()}</h2>
          <p>
            {type.replaceAll("_", " ")} · {policy.votingDurationHours} hours
          </p>
          <p className="whitespace-pre-wrap">{description}</p>
          <pre className="whitespace-pre-wrap break-all">{payload}</pre>
          <p>Discussion {discussion ? "enabled" : "disabled"}</p>
        </section>
      ) : (
        <fieldset disabled={save.isPending} className="min-w-0">
          <section className="mt-6 grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
            <Label className="space-y-2">
              <span>Proposal type</span>
              <Select
                value={type}
                onValueChange={(v) => {
                  setType(v as BandProposalType);
                  setDirty(true);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {proposalTypes
                    .filter((x) =>
                      rules.data.some((r) => r.proposal_type === x),
                    )
                    .map((x) => (
                      <SelectItem key={x} value={x}>
                        {x.replace(/_/g, " ")}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Label>
            <Label className="space-y-2">
              <span>Voting deadline</span>
              <Input
                readOnly
                value={`${policy.votingDurationHours} hours after opening`}
              />
            </Label>
            <Label className="space-y-2 sm:col-span-2">
              <span>Title</span>
              <Input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDirty(true);
                }}
                maxLength={140}
              />
            </Label>
            <Label className="space-y-2 sm:col-span-2">
              <span>Description</span>
              <Textarea
                maxLength={8000}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setDirty(true);
                }}
                rows={6}
              />
            </Label>
            <details
              className="min-w-0 sm:col-span-2"
              open={validation.includes("JSON") || undefined}
            >
              <summary>Action details</summary>
              <Label>
                <span>Action payload JSON</span>
                <Textarea
                  value={payload}
                  onChange={(e) => {
                    setPayload(e.target.value);
                    setDirty(true);
                  }}
                  rows={8}
                  aria-describedby="payload-help"
                />
                <span
                  id="payload-help"
                  className="text-xs text-muted-foreground"
                >
                  Example fields: gig_id, amount_cents, candidate_profile_id,
                  recording_id, proposed_split. Unsafe HTML is not rendered.
                </span>
              </Label>
            </details>
            <Label className="flex items-center gap-3">
              <Switch
                checked={discussion}
                onCheckedChange={(v) => {
                  setDiscussion(v);
                  setDirty(true);
                }}
              />
              Discussion enabled
            </Label>
          </section>
        </fieldset>
      )}
      {rule && (
        <p className="mt-3 text-sm">
          {rule.voting_method.replaceAll("_", " ")} · Quorum {rule.quorum_type}{" "}
          {rule.quorum_value} · Approval{" "}
          {Number((rule.approval_threshold * 100).toFixed(2))}%
        </p>
      )}
      {validation && <p role="alert">{validation}</p>}
      {save.isError && (
        <p role="alert">
          {save.error instanceof Error
            ? save.error.message
            : "Could not save proposal. Check governance before retrying."}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {preview ? (
          <>
            <Button
              disabled={save.isPending}
              variant="outline"
              onClick={() => setPreview(false)}
            >
              Edit
            </Button>
            <Button
              disabled={!rule || save.isPending}
              onClick={() => save.mutate("open")}
            >
              Open vote
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={!rule || save.isPending}
              onClick={() => proceed("draft")}
            >
              Save draft
            </Button>
            <Button
              disabled={!rule || save.isPending}
              onClick={() => proceed("preview")}
            >
              Preview
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
