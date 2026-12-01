import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("free-trial discovery is visible on Today before the feedback check-in", () => {
  const dashboard = read("../src/pages/Dashboard.tsx");
  const today = dashboard.split('<TabsContent value="profile"')[1].split("</TabsContent>")[0];
  assert.match(dashboard, /import \{ VipTrialPrompt \} from "@\/components\/dashboard\/VipTrialPrompt"/);
  assert.match(today, /<VipTrialPrompt \/>/);
  assert.ok(today.indexOf("<VipTrialPrompt />") < today.indexOf("<PlayerFeedbackPulseCard"));
});

test("trial prompt is gated to active trials with actionable, valid routes", () => {
  const prompt = read("../src/components/dashboard/VipTrialPrompt.tsx");
  assert.match(prompt, /!vipStatus\?\.isVip \|\| vipStatus\.subscriptionType !== "trial"/);
  assert.match(prompt, /to="\/vip-subscribe"/);
  assert.match(prompt, /to="\/recording-studio"/);
  assert.match(prompt, /quick check-in below/);
});

test("free and gifted VIP never see Stripe subscription management", () => {
  const page = read("../src/pages/VipSubscribe.tsx");
  assert.match(page, /vipStatus\.subscriptionType === "paid" \? \(\s*<Button\s+onClick=\{handleManageSubscription\}/);
  assert.match(page, /vipStatus\.subscriptionType === "trial" \? "Your Free VIP Trial Is Active!"/);
  assert.match(page, /navigate\("\/recording-studio"\)/);
  assert.match(page, /navigate\("\/social"\)/);
  assert.match(page, /vipStatus\?\.subscriptionType === 'paid' \? 'Switch Plan' : 'Subscribe Now'/);
});
