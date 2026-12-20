import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const band = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/usePrimaryBand", () => ({ usePrimaryBand: band }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => { throw new Error("Fixture offline"); } } }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("Band Equipment presentation", () => {
  it.each([undefined, "false", "1", "true"])("requires an explicit opt-in (%s)", async value => {
    vi.stubEnv("VITE_UI_V2_ENABLED", value);
    vi.resetModules();
    const { uiV2Class } = await import("@/config/uiV2");
    expect(uiV2Class).toBe(value === "true" ? "rm-ui-v2" : undefined);
  });

  it("keeps loading, membership, empty inventory and retry states inside the migrated screen", async () => {
    vi.stubEnv("VITE_UI_V2_ENABLED", "true");
    vi.resetModules();
    const { default: Page } = await import("../StageEquipmentSystem");
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const view = () => (
      <MemoryRouter initialEntries={["/stage-equipment?tab=inventory"]}>
        <QueryClientProvider client={client}><Page /></QueryClientProvider>
      </MemoryRouter>
    );
    band.mockReturnValue({ isLoading: true });
    const { rerender } = render(view());
    expect(screen.getByText("Loading band equipment...").closest(".rm-ui-v2")).toBeTruthy();
    band.mockReturnValue({});
    rerender(view());
    expect(screen.getByText("No band selected").closest(".rm-ui-v2")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
    client.setQueryData(["band-member-count", "test"], 1);
    client.setQueryData(["band-stage-equipment", "test"], []);
    band.mockReturnValue({ data: { band_id: "test" } });
    rerender(view());
    expect(screen.getByText("No shared stage equipment owned yet.").closest(".rm-ui-v2")).toBeTruthy();
    band.mockReturnValue({ data: { band_id: "unavailable" } });
    rerender(view());
    expect((await screen.findByRole("button", { name: "Retry" })).closest(".rm-ui-v2")).toBeTruthy();
  });
});
