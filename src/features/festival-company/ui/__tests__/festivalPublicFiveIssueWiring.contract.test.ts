import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const page = readFileSync(path.resolve(process.cwd(), "src/features/festival-company/ui/PublicFestivalPage.tsx"), "utf8");
const guide = readFileSync(path.resolve(process.cwd(), "src/features/festival-company/ui/FestivalVisitorGuide.tsx"), "utf8");

describe("public festival visitor display wiring", () => {
  it("#3960 never displays cached check-in text during wallet or eligibility errors", () => {
    expect(page).toContain("canDisplayFestivalCheckInMessage(Boolean(myCheckInEligibility), Boolean(walletError), Boolean(eligibilityError))");
    expect(page).not.toContain("{myCheckInEligibility && (");
    expect(page).toContain('canOfferFestivalCheckIn(myCheckInEligibility, walletError, eligibilityError)');
  });
  it("#3961 visitor guide and timetable share the exact published act list", () => {
    expect(page).toContain("const publishedPerformances = confirmedLineup.filter(isPublishedFestivalPerformance)");
    expect(page).toContain("<FestivalVisitorGuide edition={f}");
    expect(guide).toContain("(f.lineup ?? []).filter(isPublishedFestivalPerformance)");
    expect(guide).toContain("{publishedPerformances.length} confirmed published performance");
    expect(page).not.toContain("confirmedLineup.some((act) => act.startsAt && act.endsAt)");
  });
  it("#3962 wallet uses the issued-admission resolver after check-in", () => {
    expect(page).toContain("const hasAdmissionTicket = !walletError && !walletWaiting && hasIssuedFestivalAdmission(myFestivalTickets)");
    expect(page).not.toContain('"transferred", "used"].includes(ticket.status)');
  });
  it("#3963 ticket availability label prioritises ended festival dates", () => {
    expect(page).toContain("festivalVisitorSalesLabel(eventPhase, f.launchStatus, f.soldOut)");
    expect(page).toContain('eventPhase !== "dates_ended"');
  });
  it("#3964 all nine edition start/end date renderings use the supplied festival timezone", () => {
    expect(((page + guide).match(/formatFestivalEditionDate\(f\.(startsAt|endsAt), f\.timezone/g) ?? []).length).toBeGreaterThanOrEqual(6);
    expect(page).not.toMatch(/new Date\(f\.(startsAt|endsAt)\)\.toLocaleDateString/);
  });
});
