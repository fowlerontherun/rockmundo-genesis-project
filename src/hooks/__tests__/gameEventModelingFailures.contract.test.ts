import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
const root = process.cwd();
const gameEvents = fs.readFileSync(path.join(root, "src/hooks/useGameEventNotifications.ts"), "utf8");
const modeling = fs.readFileSync(path.join(root, "src/components/modeling/ModelingOffersPanel.tsx"), "utf8");
const chartAuthority = fs.readFileSync(path.join(root, "supabase/migrations/20261013211126_atomic_chart_entry_notifications.sql"), "utf8");
const modelingAuthority = fs.readFileSync(path.join(root, "src/utils/modelingOfferGenerator.ts"), "utf8");

describe("game notification delivery and modeling read safety", () => {
  it("invalidates stale band ownership immediately when the active profile changes", () => {
    expect(gameEvents).toContain("userBandIdsRef.current = { profileId: profileId ?? null, ids: [] }");
    expect(gameEvents).toContain("if (cancelled || activeIdentityRef.current.userId !== user.id ||");
    expect(gameEvents).toContain("userBandIdsRef.current.profileId === profileId");
    expect(gameEvents).not.toContain("userBandIdsRef.current.includes(");
  });

  it("atomically claims a chart cooldown and returns a durable notification ID", () => {
    const chart = gameEvents.split("const chartChannel =")[1].split("channels.push(chartChannel)")[0];
    const identityGuard = chart.indexOf("activeIdentityRef.current.profileId !== profileId");
    const rpc = chart.indexOf("rpc('create_chart_entry_notification'");
    expect(identityGuard).toBeGreaterThan(0);
    expect(rpc).toBeGreaterThan(identityGuard);
    expect(chart).toContain("p_profile_id: profileId");
    expect(chart).toContain("p_chart_entry_id: entry.id");
    expect(chart).not.toContain(".upsert(");
    expect(chart).not.toContain("await notify(");
    expect(chart).toContain("chartInFlightRef.current.add(chartKey)");
    expect(chart).toContain("chartInFlightRef.current.delete(chartKey)");
    expect(chart).toContain("finally");
    // The RPC is the transaction boundary, not two client writes. The
    // isolated replay lab exercises rollback and retry with a real engine.
    const claim = chartAuthority.indexOf("INSERT INTO public.chart_notification_cooldowns");
    const notification = chartAuthority.indexOf("INSERT INTO public.notifications");
    expect(claim).toBeGreaterThan(0);
    expect(notification).toBeGreaterThan(claim);
    expect(chartAuthority).toContain("last_notified_at <= now()-INTERVAL '12 hours'");
    expect(chartAuthority).toContain("IF v_claimed IS DISTINCT FROM true THEN RETURN NULL");
    expect(chartAuthority).toContain("RETURNING id INTO v_notification_id");
    expect(chartAuthority).toContain("RETURN v_notification_id");
  });

  it("never generates modeling offers until the pending offer query succeeds", () => {
    expect(modeling).toContain("if (!userId || !profileId || !offersLoaded || isLoading || isError || !pendingOffers) return;");
    expect(modeling).toContain("Unable to load modeling offers.");
    expect(modeling).toContain("refetchOffers()");
    expect(modeling).toContain("generateModelingOffersForUser(profileId)");
    expect(modeling).not.toContain("generateModelingOffersForUser(userId");
    expect(modelingAuthority).toContain("p_profile_id: profileId");
    expect(modelingAuthority).toContain("generate_modeling_offers_secure");
  });

  it("scopes modeling dialogs and asynchronous feedback to the selected character", () => {
    expect(modeling).toContain('key={`${props.userId}:${props.profileId}`}');
    expect(modeling).toContain('["modeling-offers-pending", profileId], exact: true');
    expect(modeling).toContain('["modeling-contracts-active", profileId], exact: true');
    expect(modeling).toContain("if (!cancelled && mounted.current) toast.info");
    expect(modeling).toContain("return () => { cancelled = true; };");
    expect(modeling).toContain("if (mounted.current) setConflictMessage(error.message)");
  });
});
