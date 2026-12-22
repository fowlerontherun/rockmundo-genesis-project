import { describe, expect, it } from "vitest";
import { resolveModuleForPath } from "../fmNavigation";

const v2 = import.meta.env.VITE_UI_V2_ENABLED === "true";

describe("shop route ownership", () => {
  it.each(["/subscription", "/subscription-status"])("resolves %s to its storefront owner", (path) => {
    expect(resolveModuleForPath(path)?.id).toBe(v2 ? "character" : "shop");
  });
});
