import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { FestivalCompanyEdition } from "@/features/festivals/editions/repository";
import { festivalRoutes } from "@/features/festivals/routes";
import { festivalCountdown, ownerNextStep, todayDateKey, type OwnerStepSection } from "./festivalGuidance";

const sectionPath = (section: OwnerStepSection, companyId: string, editionId: string | null) => {
  if (!editionId || section === "editions") return festivalRoutes.editions(companyId);
  switch (section) {
    case "lineup": return festivalRoutes.applications(companyId, editionId);
    case "tickets": return festivalRoutes.finance(companyId, editionId);
    case "live": return festivalRoutes.live(companyId, editionId);
    case "results": return festivalRoutes.history(companyId, editionId);
    default: return festivalRoutes.edition(companyId, editionId);
  }
};

/** One clear next action for the owner, with a countdown to the event. */
export function FestivalOwnerNextStep({
  festivalCompanyId,
  edition,
  canPlanNext,
}: {
  festivalCompanyId: string;
  edition: FestivalCompanyEdition | null;
  canPlanNext: boolean;
}) {
  const step = ownerNextStep(
    edition
      ? {
          status: edition.status,
          planningStatus: edition.planningStatus,
          readinessScore: edition.readinessScore,
          planReady: edition.planningStatus === "ready" && edition.planBindings.site,
        }
      : null,
    canPlanNext,
  );
  const countdown = edition ? festivalCountdown(edition.startsOn, edition.endsOn, todayDateKey()) : null;

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your next step</p>
            {countdown && countdown.timing !== "finished" ? (
              <Badge variant="secondary" className="gap-1">
                <CalendarClock className="h-3 w-3" aria-hidden="true" /> {countdown.label}
              </Badge>
            ) : null}
          </div>
          <h2 className="text-lg font-bold">{step.title}</h2>
          <p className="text-sm text-muted-foreground">{step.body}</p>
        </div>
        <Button asChild className="min-h-11 shrink-0">
          <Link to={sectionPath(step.section, festivalCompanyId, edition?.festivalEditionId ?? null)}>
            {step.actionLabel} <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
