import { describe, expect, it, vi } from "vitest";
import { createFestivalEditionArtistOffer, getFestivalEditionTicketPlan, saveFestivalEditionTicketPlan } from "../repository";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
const request = {
  festivalCompanyId: "3f7b70f6-7b1e-43e9-b890-a2d65164285a",
  festivalEditionId: "1360260f-c1b2-4335-8cbe-f96338534eba",
  idempotencyKey: "830946bd-9461-4f07-a27c-1590b2c999d9",
};

describe("Festival financial requests", () => {
  it("rejects invalid versions and fees before contacting the server", async () => {
    rpc.mockClear();
    for (const invalid of [NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(createFestivalEditionArtistOffer({
        ...request, identity: { type: "band", bandId: request.idempotencyKey },
        feeMinor: invalid, setMinutes: 40, responseDeadline: "2030-05-10T12:00:00Z",
      })).rejects.toThrow("festival_artist_offer_invalid");
      await expect(saveFestivalEditionTicketPlan({
        ...request, expectedVersion: invalid, draft: {} as Parameters<typeof saveFestivalEditionTicketPlan>[0]["draft"],
      })).rejects.toThrow("festival_ticket_plan_invalid");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects cross-company and cross-edition responses before parsing", async () => {
    for (const field of ["festivalCompanyId", "festivalEditionId"]) {
      rpc.mockResolvedValueOnce({ data: { [field]: request.idempotencyKey }, error: null });
      await expect(getFestivalEditionTicketPlan(request.festivalCompanyId, request.festivalEditionId))
        .rejects.toThrow("festival_projection_identity_mismatch");
    }
  });
});
