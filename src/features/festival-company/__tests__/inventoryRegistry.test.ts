import { execFileSync } from "node:child_process";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const inventoryPath = path.resolve(
  __dirname,
  "../../../../docs/festivals/festival-domain-inventory.json",
);
const matrixPath = path.resolve(__dirname, "../../../../docs/ui-v2/phase-20/routes.csv");

interface Route {
  path: string;
  kind: string;
  disposition: string;
}

const loadInventory = () => JSON.parse(fs.readFileSync(inventoryPath, "utf8")) as {
  routes: Route[];
};

describe("festival inventory registry", () => {
  it("classifies every festival route registered in App.tsx", () => {
    // The shared JSX walker resolves parent scopes, index children and route constants.
    // Require a current matrix before using its paths for domain coverage.
    execFileSync(process.execPath, ["scripts/ui-v2-route-check.mjs"], { cwd: path.resolve(__dirname, "../../../..") });
    const routeMatches = fs.readFileSync(matrixPath, "utf8").trimEnd().split(/\r?\n/)
      .map(row => row.split(",", 1)[0]).filter(route => /festival/i.test(route));
    expect(routeMatches).toEqual(expect.arrayContaining([
      "/mobile/festivals/:festivalCompanyIdentifier",
      "/world/festivals/:festivalCompanyIdentifier/editions/:editionIdentifier",
      "/festival-company/:festivalCompanyId/editions/:editionId/finance",
    ]));

    const inventoryPaths = new Set(loadInventory().routes.map((r) => r.path));

    const missing = routeMatches.filter((p) => !inventoryPaths.has(p));
    expect(
      missing,
      `Add these routes to docs/festivals/festival-domain-inventory.json: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("uses only valid dispositions", () => {
    const valid = new Set([
      "remove",
      "replace",
      "reuse",
      "adapt",
      "archive",
      "unknown_requires_investigation",
    ]);
    for (const r of loadInventory().routes) {
      expect(valid.has(r.disposition), `bad disposition on ${r.path}: ${r.disposition}`).toBe(true);
    }
  });
});
