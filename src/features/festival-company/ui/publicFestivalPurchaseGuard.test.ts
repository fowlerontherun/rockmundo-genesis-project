import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(resolve(process.cwd(), "src/features/festival-company/ui/PublicFestivalPage.tsx"), "utf8");

describe("public festival purchase controls", () => {
  it("uses independent quantities for each ticket product", () => {
    expect(page).toContain("useState<Record<string, number>>({})");
    expect(page).toContain("value={quantities[p.id] ?? 1}");
    expect(page).toContain("[p.id]: Number(e.target.value)");
    expect(page).toContain("const quantity = quantities[p.id] ?? 1");
  });

  it("shows purchase success or failure only beside the selected ticket type", () => {
    expect(page).toContain("buy.reset();");
    expect(page).toContain("setActivePurchaseProductId(p.id)");
    expect(page).toContain("buy.isPending && activePurchaseProductId === p.id");
    expect(page).toContain("buy.isError && activePurchaseProductId === p.id");
    expect(page).toContain("buy.isSuccess && activePurchaseProductId === p.id");
  });

});
