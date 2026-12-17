import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PregnancyProgress, type PregnancyStatus } from "./PregnancyProgress";

const show = (stage: PregnancyStatus["stage"], days_left: number | null, duration: number | null) =>
  renderToStaticMarkup(<PregnancyProgress name="Pip" status={{mother_id:"pet",stage,days_left,duration}}/>);

it("shows remaining game days and elapsed progress", () => {
  expect(show("gestating", 1, 63)).toContain("1 game day remaining");
  expect(show("recovering", 178, 180)).toContain('value="2"');
});
it("avoids a misleading countdown when due or dates are invalid", () => {
  expect(show("birth_review_required", null, null)).toContain("Birth due");
  expect(show("calendar_review_required", null, null)).not.toContain("<progress");
  expect(show("gestating", 64, 63)).not.toContain("<progress");
});
