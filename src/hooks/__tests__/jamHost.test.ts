// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  auth: { getUser: async () => ({ data: { user: { id: "account" } } }) },
  from: vi.fn(), select: vi.fn(), eq: vi.fn(), is: vi.fn(), order: vi.fn(),
  limit: vi.fn(), maybeSingle: vi.fn(), single: vi.fn(),
}));
vi.mock("https://esm.sh/@supabase/supabase-js@2", () => ({ createClient: () => db }));

let handler: (req: Request) => Promise<Response>;
beforeAll(async () => {
  vi.stubGlobal("Deno", { env: { get: () => "fixture" }, serve: (fn: typeof handler) => { handler = fn; } });
  const edgeModule = "../../../supabase/functions/complete-jam-session/index.ts";
  await import(edgeModule);
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  vi.clearAllMocks();
  for (const method of [db.from, db.select, db.eq, db.is, db.order, db.limit]) method.mockReturnValue(db);
});
const complete = () => handler(new Request("http://localhost/complete", {
  method: "POST", headers: { Authorization: "Bearer fixture" }, body: JSON.stringify({ session_id: "jam" }),
}));

it("checks the active living character before any rewards and denies a sibling's session", async () => {
  db.maybeSingle.mockResolvedValue({ data: { id: "active" } });
  db.single.mockResolvedValue({ data: { host_id: "sibling", status: "active" } });
  expect((await complete()).status).toBe(403);
  expect(db.eq).toHaveBeenCalledWith("user_id", "account");
  expect(db.eq).toHaveBeenCalledWith("is_active", true);
  expect(db.is.mock.calls).toEqual([["died_at", null], ["deleted_at", null]]);
  expect(db.order.mock.calls.map(([key]) => key)).toEqual(["updated_at", "created_at", "id"]);
  expect(db.limit).toHaveBeenCalledWith(1);
  expect(db.from.mock.calls).toEqual([["profiles"], ["jam_sessions"]]);
});

it("does not fall back to an inactive character", async () => {
  db.maybeSingle.mockResolvedValue({ data: null });
  expect((await complete()).status).toBe(404);
  expect(db.from.mock.calls).toEqual([["profiles"]]);
});
