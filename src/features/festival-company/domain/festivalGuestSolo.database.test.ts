import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dir = resolve(process.cwd(), "supabase/migrations");
const migrations = readdirSync(dir).filter(name => name.endsWith(".sql")).map(name => readFileSync(resolve(dir, name), "utf8"));
const base = migrations.find(sql => sql.includes("CREATE TABLE public.festival_guest_solos (")) ?? "";
const repair = migrations.find(sql => sql.includes("CREATE INDEX festival_guest_solos_edition_idx")) ?? "";
describe("guest solo authoritative rules", () => {
  it("requires accepted band friendship and same-edition bookings", () => {
    const eligibility = base.split("CREATE OR REPLACE FUNCTION private.festival_guest_solo_eligible")[1]?.split("$$;")[0] ?? "";
    expect(eligibility).toContain("gp.festival_edition_id=hp.festival_edition_id");
    expect(eligibility).toContain("f.status='accepted'");
    expect(eligibility).toContain("gm.profile_id=p_guest_profile_id AND gm.member_status='active'");
  });
  it("limits each host booking to one invitation", () => {
    expect(base).toContain("booking_id uuid NOT NULL UNIQUE");
    expect(base).toContain("status IN('declined','withdrawn')");
  });
  it("locks invitations before the edition starts and compares booking versions", () => {
    expect(base).toContain("(now() AT TIME ZONE zone)::date<e.starts_on");
    expect(base).toContain("b.version IS DISTINCT FROM p_expected_version");
  });
  it("requires the named guest and current invitation version to respond", () => {
    expect(base).toContain("actor<>i.guest_profile_id OR i.status<>'pending'");
    expect(base).toContain("i.version IS DISTINCT FROM p_expected_version");
  });
  it("requires canonical live attendance and checks external scheduling", () => {
    expect(base).toContain("l.artist_booking_id=i.booking_id");
    expect(base).toContain("ps.status='in_progress'");
    expect(base).toContain("current_city_id=e.city_id");
    expect(repair).toContain("public.dj_external_schedule_conflict(actor,s.scheduled_start_at,s.scheduled_end_at)");
  });
  it("awards exactly 100 XP only on completed, attended performances", () => {
    expect(base).toContain("VALUES ('festival_guest_solo',100)");
    expect(base).toContain("NEW.status::text<>'completed' OR NEW.actual_end_at IS NULL");
    expect(repair).toContain("g.joined_at BETWEEN NEW.actual_start_at AND NEW.actual_end_at");
  });
  it("deduplicates XP per character and edition rather than per invitation", () => {
    expect(base).toContain("'festival-guest-solo:'||i.edition_id||':'||p.id");
    expect(base).toContain("public._apply_game_reward");
  });
  it("requires both players' consent for a public post and contains publication failures", () => {
    expect(base).toContain("IF i.host_share AND i.guest_share THEN");
    expect(repair).toContain("EXCEPTION WHEN OTHERS THEN post_id:=NULL");
  });
  it("never grants browser mutation access or anonymous actions", () => {
    expect(base).toContain("GRANT SELECT ON public.festival_guest_solos TO authenticated");
    expect(base).not.toMatch(/GRANT (?:ALL|INSERT|UPDATE|DELETE)[^;]*festival_guest_solos TO authenticated/);
    expect(base).toContain("REVOKE ALL ON FUNCTION public.festival_guest_solo(uuid,text,uuid,integer,uuid,boolean) FROM PUBLIC,anon");
  });
});