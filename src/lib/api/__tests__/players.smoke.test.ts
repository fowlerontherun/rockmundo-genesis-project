import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co");
vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "test-key");

const { supabase } = await import("@/integrations/supabase/client");
const { ensurePlayerProfile, getPlayerProfileForUser, updatePlayerOnboarding } = await import("@/lib/api/players");

const fromMock = vi.fn();
let query: any;
let result: any;

beforeEach(() => {
  result = { data: null, error: null };
  query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    insert: vi.fn(() => query),
    update: vi.fn(() => query),
    single: vi.fn(async () => result),
    maybeSingle: vi.fn(async () => result),
  };
  fromMock.mockReturnValue(query);
  (supabase as any).from = fromMock;
  vi.clearAllMocks();
});

describe("profile loading regressions", () => {
  it("loads a profile by Supabase user id", async () => {
    result.data = { id: "profile-1", user_id: "user-1", username: "ace" };

    await expect(getPlayerProfileForUser("user-1")).resolves.toMatchObject({ id: "profile-1" });

    expect(fromMock).toHaveBeenCalledWith("profiles");
    expect(query.select).toHaveBeenCalledWith("id, user_id, username, display_name, avatar_url, bio");
    expect(query.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(query.maybeSingle).toHaveBeenCalled();
  });

  it("creates a normalized opaque fallback profile without exposing private contact fields", async () => {
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    query.single.mockResolvedValueOnce({
      data: { id: "profile-2", user_id: "user-2", username: "jane-rocker", display_name: "Jane Rocker" },
      error: null,
    });

    await ensurePlayerProfile({
      id: "user-2",
      email: "Jane Rocker@example.com",
      phone: "+447700900123",
      user_metadata: {},
    } as any);

    expect(query.insert).toHaveBeenCalledWith([
      expect.objectContaining({ user_id: "user-2", username: "player-user-2", display_name: "Player USER", avatar_url: null, bio: null }),
    ]);
    const inserted = JSON.stringify(query.insert.mock.calls);
    expect(inserted).not.toContain("example.com");
    expect(inserted).not.toContain("7700900123");
  });

  it("normalizes an explicitly supplied public stage identity", async () => {
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    query.single.mockResolvedValueOnce({ data: { id: "profile-2" }, error: null });
    await ensurePlayerProfile({
      id: "user-2", email: "private@example.com",
      user_metadata: { preferred_username: "  Jane Rocker!  " },
    } as any);
    expect(query.insert).toHaveBeenCalledWith([
      expect.objectContaining({ user_id: "user-2", username: "jane-rocker", display_name: "Jane Rocker!" }),
    ]);
    expect(JSON.stringify(query.insert.mock.calls)).not.toContain("private@example.com");
  });

  it("does not create another profile after an ambiguous account lookup", async () => {
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: { code: "PGRST116", message: "Multiple rows" } });
    await expect(ensurePlayerProfile({ id: "user-2", user_metadata: {} } as any)).rejects.toThrow("Unable to identify a single character");
    expect(query.insert).not.toHaveBeenCalled();
  });

  it("does not create a character when the existing-profile read fails", async () => {
    const error = { code: "42501", message: "Permission denied" };
    query.maybeSingle.mockResolvedValueOnce({ data: null, error });
    await expect(ensurePlayerProfile({ id: "user-2", user_metadata: {} } as any)).rejects.toEqual(error);
    expect(query.insert).not.toHaveBeenCalled();
  });

  it("reuses an existing unambiguous profile without writing", async () => {
    const existing = { id: "profile-2", user_id: "user-2", username: "stage-name" };
    query.maybeSingle.mockResolvedValueOnce({ data: existing, error: null });
    await expect(ensurePlayerProfile({ id: "user-2", user_metadata: {} } as any)).resolves.toEqual(existing);
    expect(query.insert).not.toHaveBeenCalled();
  });

  it("trims onboarding updates and stores empty optional values as null", async () => {
    result.data = { id: "profile-3", display_name: "Nova", avatar_url: null, bio: null };

    await updatePlayerOnboarding("profile-3", { displayName: "  Nova  ", avatarUrl: "   ", bio: "  " });

    expect(query.update).toHaveBeenCalledWith({ display_name: "Nova", avatar_url: null, bio: null });
    expect(query.eq).toHaveBeenCalledWith("id", "profile-3");
  });
});
