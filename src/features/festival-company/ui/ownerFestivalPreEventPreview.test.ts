import { admissionsSoldOut } from "../application/festivalTicketPurchaseRetry";
import { festivalSaleLabel } from "@/features/festivals/guidance/festivalGuidance";
import { festivalLaunchInvalidations } from "../application/festivalCacheInvalidations";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("pre-event Festival owner and directory sales preview", () => {
  const owner = source("src/features/festival-company/ui/FestivalOwnerSalesPreview.tsx");
  const planner = source("src/features/festival-company/ui/FestivalTicketPlanner.tsx");
  const hooks = source("src/features/festival-company/application/useFestivalLaunch.ts");
  const directory = source("src/features/festival-company/ui/PublicFestivalDirectory.tsx");

  it("places current sales beside the owner's ticket plan", () => {
    expect(planner).toContain("<FestivalOwnerSalesPreview");
    expect(planner).toContain("festivalDates={data.festivalDates}");
    expect(owner).toContain("Paid admissions sold");
    expect(owner).toContain("Available admissions");
    expect(owner).toContain("Gross ticket receipts");
    expect(owner).toContain("gross !== null");
    expect(owner).toContain("Confirmed acts");
    expect(owner).toContain("current.lineup?.length ?? 0");
    expect(owner).not.toContain("current.timetable.length");
  });

  it("reads the nested launch object and never carries last year's sales to a new edition", () => {
    expect(owner).toContain("launchPayload?.launch ?? launchPayload");
    expect(owner).toContain("current.startsAt.slice(0, 10) !== festivalDates[0]");
    expect(owner).toContain("useFestivalSalesSummary");
    expect(owner).toContain("usePublicFestival");
    expect(owner).not.toContain('.from("festival_ticket_sales")');
  });

  it("keeps sales up to date and previews the complete publicly announced lineup", () => {
    expect(owner).toContain("festivalRoutes.publicCompany(slug)");
    expect(festivalLaunchInvalidations).toContainEqual(["festival-sales-summary"]);
    expect(hooks).toContain('queryClient.invalidateQueries({ queryKey: ["festival-sales-summary"] })');
    expect(hooks).toContain("refetchInterval:60_000");
  });

  it("separates actual player purchases from demand and refreshes the owner breakdown", () => {
    expect(owner).toContain("Real player purchases");
    expect(owner).toContain("Unique players");
    expect(owner).toContain("Sales by ticket type");
    expect(owner).toContain("Forecast attendance and future simulated sales are not included.");
    expect(owner).toContain("useFestivalPlayerTicketSalesBreakdown");
    expect(hooks).toContain('queryClient.invalidateQueries({ queryKey: ["festival-player-sales-breakdown"] })');
  });

  it("marks a festival sold out when admissions sell out even if upgrades remain", () => {
    const ticketSales = { admissionTicketAllocation: 50, admissionTicketsAvailable: 0 };
    const soldOut = admissionsSoldOut({ soldOut: false, ticketSales });
    expect(soldOut).toBe(true);
    expect(festivalSaleLabel("tickets_on_sale", soldOut)).toBe("Sold out");
    expect(admissionsSoldOut({soldOut:false,ticketSales:{...ticketSales,admissionTicketsAvailable:1}})).toBe(false);
    expect(admissionsSoldOut({soldOut:false,ticketSales:{...ticketSales,admissionTicketAllocation:0}})).toBe(false);
    expect(admissionsSoldOut({soldOut:true,ticketSales:null})).toBe(true);
    expect(directory).toContain("admissionsSoldOut(festival)");
    expect(directory).toContain("festivalSaleLabel(festival.launchStatus, soldOut)");
    expect(directory).toContain("availableAdmission = soldOut ? []");
    expect(directory).toContain('"Admission sold out"');
  });
});
