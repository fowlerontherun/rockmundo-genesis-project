import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, rpc, active } = vi.hoisted(() => ({
  active: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from, rpc },
}));

vi.mock("@/services/profileService", () => ({ getActiveProfile: active }));
vi.mock("@/hooks/useActiveProfile", () => ({
  useActiveProfile: () => ({
    profile: {
      id: "profile-1",
      user_id: "user-1",
      display_name: "Active Player",
      is_active: true,
    },
    profileId: "profile-1",
    userId: "user-1",
    isLoading: false,
  }),
}));

vi.mock("@/components/bands/BandFinanceRules", () => ({ BandFinanceRules: () => null }));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { BandFinancesTab } from "./BandFinancesTab";

const band = {
  id: "band-1",
  name: "The Fallbacks",
  band_balance: 1234,
  weekly_pay_percent: 10,
  leader_id: "profile-1",
};

const eligibleBankSource = {
  sourceKind: "bank",
  sourceAccountId: "account-1",
  displayName: "Current Account",
  accountType: "current",
  currencyCode: "GBP",
  availableBalanceMinor: 10000,
  eligible: true,
};

const firstFundingPreview = {
  sourceDisplay: "Current Account",
  currencyCode: "GBP",
  sourceBalanceMinor: 10000,
  amountMinor: 2500,
  resultingSourceBalanceMinor: 7500,
  treasuryBalanceMinor: 0,
  resultingTreasuryBalanceMinor: 2500,
  treasuryWillBeCreated: true,
};

const earnings = [
  {
    id: "earn-1",
    band_id: "band-1",
    amount: 200,
    source: "gig",
    created_at: "2026-07-20T10:00:00Z",
  },
  {
    id: "earn-2",
    band_id: "band-1",
    amount: -50,
    source: "rehearsal",
    created_at: "2026-07-20T11:00:00Z",
  },
];

function mockCoreQueries() {
  from.mockImplementation((table: string) => {
    if (table === "bands") {
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: band, error: null }),
      };
    }
    if (table === "band_earnings") {
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        lt: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        range: vi.fn().mockResolvedValue({ data: [], error: null }),
        limit: vi.fn().mockResolvedValue({ data: earnings, error: null }),
      };
    }
    if (table === "band_members") {
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({
          data: [
            { id: "member-1", is_touring_member: false, user_id: "user-1" },
          ],
          error: null,
        }),
      };
    }
    throw new Error(`Unexpected table ${table}`);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCoreQueries();
  rpc.mockImplementation((fn: string) => {
    if (fn === "get_band_treasury_dashboard") {
      return Promise.resolve({
        data: null,
        error: { message: "invalid input value for enum" },
      });
    }
    if (fn === "get_my_band_funding_sources") {
      return Promise.resolve({
        data: { status: "no_eligible_accounts", sources: [] },
        error: null,
      });
    }
    return Promise.resolve({ data: null, error: null });
  });
});

describe("BandFinancesTab treasury regression handling", () => {
  it("keeps core finances visible when the treasury dashboard RPC fails", async () => {
    render(<BandFinancesTab bandId="band-1" />);

    expect(
      await screen.findByText("Band treasury could not be loaded."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Your other finance information is still available."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("invalid input value for enum"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Unable to load band finances"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Legacy balance fallback active")).toBeInTheDocument();
    expect(screen.getByText("Add money to band")).toBeInTheDocument();
    expect(screen.getByText("Weekly Member Pay")).toBeInTheDocument();
    expect(screen.getByText("£1,234.00")).toBeInTheDocument();
  });

  it("does not replace a legacy balance with zero when no treasury exists", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: "treasury_missing",
            canViewBalance: true,
            canViewDetails: false,
            primaryCurrencyCode: "GBP",
            treasuries: [],
            contributions: [],
          },
          error: null,
        });
      }
      return Promise.resolve({
        data: { status: "no_eligible_accounts", sources: [] },
        error: null,
      });
    });

    render(<BandFinancesTab bandId="band-1" />);

    expect(
      await screen.findByText("Band treasury is not available yet."),
    ).toBeInTheDocument();
    expect(screen.getByText("£1,234.00")).toBeInTheDocument();
    expect(screen.getByText("Balance").nextElementSibling).toHaveTextContent("£1,234.00");
  });

  it("renders the deployed treasury transaction shape without crashing on a missing contributionType", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: "ok",
            canViewBalance: true,
            canViewDetails: true,
            primaryCurrencyCode: "GBP",
            treasuries: [],
            contributions: [
              {
                id: "transaction-1",
                amountMinor: 2500,
                currencyCode: "GBP",
                category: "member_deposit",
                sourceKind: "wallet",
                note: "Tour fund",
                createdAt: "2026-09-05T10:00:00Z",
                contributorName: "Active Player",
              },
            ],
          },
          error: null,
        });
      }
      return Promise.resolve({
        data: { status: "no_eligible_accounts", sources: [] },
        error: null,
      });
    });

    render(<BandFinancesTab bandId="band-1" />);

    expect(await screen.findByText(/Active Player/)).toBeInTheDocument();
    expect(screen.getByText(/Member Deposit/)).toBeInTheDocument();
    expect(screen.getByText("Tour fund")).toBeInTheDocument();
  });

  it("does not activate legacy fallback after treasury permission denial", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: "permission_denied",
            canViewBalance: false,
            canViewDetails: false,
            primaryCurrencyCode: "GBP",
            treasuries: [],
            contributions: [
              {
                id: "hidden",
                amountMinor: 5000,
                currencyCode: "GBP",
                contributionType: "voluntary_deposit",
                refundableStatus: "not_refundable",
                notes: "protected",
                createdAt: "2026-07-20T12:00:00Z",
                contributorDisplayName: "Hidden Member",
                contributorAvatarUrl: null,
              },
            ],
          },
          error: null,
        });
      }
      return Promise.resolve({
        data: { status: "no_eligible_accounts", sources: [] },
        error: null,
      });
    });

    render(<BandFinancesTab bandId="band-1" />);

    expect(
      await screen.findByText("Band treasury permission required."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Legacy balance fallback active"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Hidden Member")).not.toBeInTheDocument();
    expect(screen.queryByText("£1,234.00")).not.toBeInTheDocument();
  });

  it("shows active profile errors without contribution controls enabled", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: "profile_missing",
            canViewBalance: false,
            canViewDetails: false,
            primaryCurrencyCode: "GBP",
            treasuries: [],
            contributions: [],
          },
          error: null,
        });
      }
      return Promise.resolve({
        data: { status: "profile_missing", sources: [] },
        error: null,
      });
    });

    render(<BandFinancesTab bandId="band-1" />);

    expect(
      await screen.findByText("Active profile required."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Legacy balance fallback active"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Preview band funding/i }),
    ).toBeDisabled();
  });

  it("isolates personal account RPC failures to the contribution section", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: "ok",
            canViewBalance: true,
            canViewDetails: false,
            primaryCurrencyCode: "GBP",
            treasuries: [],
            contributions: [],
          },
          error: null,
        });
      }
      if (fn === "get_my_band_funding_sources") {
        return Promise.resolve({
          data: null,
          error: new Error("accounts unavailable"),
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<BandFinancesTab bandId="band-1" />);

    await waitFor(() =>
      expect(
        screen.getByText(/accounts unavailable/),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByText("Unable to load band finances"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Add money to band")).toBeInTheDocument();
    expect(screen.getByText("Revenue Breakdown")).toBeInTheDocument();
  });


  it("reports not_band_member without exposing balances or contributions", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: "not_band_member",
            canViewBalance: false,
            canViewDetails: false,
            primaryCurrencyCode: "GBP",
            treasuries: [],
            contributions: [],
          },
          error: null,
        });
      }
      return Promise.resolve({
        data: { status: "not_band_member", sources: [] },
        error: null,
      });
    });

    render(<BandFinancesTab bandId="band-1" />);

    expect(await screen.findByText("Band membership required.")).toBeInTheDocument();
    expect(screen.queryByText("Legacy balance fallback active")).not.toBeInTheDocument();
    expect(screen.queryByText("£1,234.00")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Preview band funding/i })).toBeDisabled();
  });

  it.each([1, 2])("blocks a currency mismatch on preview request %i", async request => {
    let calls = 0;
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({ data: { status: "treasury_missing", canViewBalance: true, canViewDetails: false, primaryCurrencyCode: "GBP", treasuries: [], contributions: [] }, error: null });
      }
      if (fn === "get_my_band_funding_sources") {
        return Promise.resolve({ data: { status: "ok", sources: [eligibleBankSource] }, error: null });
      }
      if (fn === "preview_my_band_funding") {
        return Promise.resolve({ data: ++calls === request ? { ...firstFundingPreview, currencyCode: "USD" } : firstFundingPreview, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<BandFinancesTab bandId="band-1" />);
    await screen.findByText("Band treasury is not available yet.");
    fireEvent.change(await screen.findByPlaceholderText("0.00"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /Preview band funding/i }));

    if (request === 2) fireEvent.click(await screen.findByRole("button", { name: /Confirm band funding/i }));
    await screen.findByText(/Funding amounts or currency/);
    expect(screen.queryByRole("button", { name: /Confirm band funding/i })).toBeNull();
    expect(rpc.mock.calls.some(([name]) => name === "fund_my_band")).toBe(false);
  });

  it("rejects character switches after preview even if the same balances are returned", async () => {
    active.mockResolvedValueOnce({id:"another-profile"});
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({ data: { status: "treasury_missing", canViewBalance: true, canViewDetails: false, primaryCurrencyCode: "GBP", treasuries: [], contributions: [] }, error: null });
      }
      if (fn === "get_my_band_funding_sources") {
        return Promise.resolve({ data: { status: "ok", sources: [eligibleBankSource] }, error: null });
      }
      if (fn === "preview_my_band_funding") {
        return Promise.resolve({ data: firstFundingPreview, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<BandFinancesTab bandId="band-1" />);
    await screen.findByText("Band treasury is not available yet.");
    fireEvent.change(await screen.findByPlaceholderText("0.00"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /Preview band funding/i }));

    fireEvent.click(await screen.findByRole("button", { name: /Confirm band funding/i }));
    await screen.findByText(/active character changed/);
    expect(active).toHaveBeenCalledWith("user-1");
    expect(rpc.mock.calls.filter(([name]) => name === "preview_my_band_funding")).toHaveLength(2);
    expect(rpc.mock.calls.some(([name]) => name === "fund_my_band")).toBe(false);
  });

  it("shows first-contribution previews with treasury creation semantics", async () => {
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({ data: { status: "treasury_missing", canViewBalance: true, canViewDetails: false, primaryCurrencyCode: "GBP", treasuries: [], contributions: [] }, error: null });
      }
      if (fn === "get_my_band_funding_sources") {
        return Promise.resolve({ data: { status: "ok", sources: [eligibleBankSource] }, error: null });
      }
      if (fn === "preview_my_band_funding") {
        return Promise.resolve({ data: firstFundingPreview, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<BandFinancesTab bandId="band-1" />);
    await screen.findByText("Band treasury is not available yet.");
    fireEvent.change(await screen.findByPlaceholderText("0.00"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /Preview band funding/i }));

    expect(await screen.findByText(/Band GBP treasury:.*new treasury/)).toBeInTheDocument();
    expect(screen.getAllByText(/£25.00/).length).toBeGreaterThan(0);
    expect(rpc).toHaveBeenCalledWith("preview_my_band_funding", expect.objectContaining({ p_amount_minor: 2500 }));
  });

  it("updates contribution balances in minor units without synthetic treasury ids", async () => {
    active.mockResolvedValueOnce({id:"profile-1"});
    let funded = false;
    rpc.mockImplementation((fn: string) => {
      if (fn === "get_band_treasury_dashboard") {
        return Promise.resolve({
          data: {
            status: funded ? "ok" : "treasury_missing",
            canViewBalance: true,
            canViewDetails: false,
            primaryCurrencyCode: "GBP",
            treasuries: funded
              ? [{ accountId: "treasury-1", currencyCode: "GBP", currentBalanceMinor: 2500, availableBalanceMinor: 2500, isPrimary: true }]
              : [],
            contributions: [],
          },
          error: null,
        });
      }
      if (fn === "get_my_band_funding_sources") return Promise.resolve({ data: { status: "ok", sources: [eligibleBankSource] }, error: null });
      if (fn === "preview_my_band_funding") return Promise.resolve({ data: firstFundingPreview, error: null });
      if (fn === "fund_my_band") {
        funded = true;
        return Promise.resolve({ data: { contributionId: "contribution-1", transactionId: "tx-1", newBandTreasuryBalanceMinor: 2500, newPlayerAvailableBalanceMinor: 7500 }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    });

    render(<BandFinancesTab bandId="band-1" />);
    await screen.findByText("Band treasury is not available yet.");
    fireEvent.change(await screen.findByPlaceholderText("0.00"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: /Preview band funding/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Confirm band funding/i }));

    await waitFor(() => expect(rpc).toHaveBeenCalledWith("fund_my_band", expect.objectContaining({ p_amount_minor: 2500, p_source_account_id: "account-1", p_idempotency_key: expect.any(String) })));
    expect(screen.queryByText("pending-refresh")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Balance").nextElementSibling).toHaveTextContent("£25.00"));
    expect(rpc.mock.calls.filter(([fn]) => fn === "fund_my_band")).toHaveLength(1);
  });
});
