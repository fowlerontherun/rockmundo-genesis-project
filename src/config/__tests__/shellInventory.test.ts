// @vitest-environment node
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";
import { festivalRoutePatterns } from "@/features/festivals/routes";
import { resolveModuleForPath, shellModules } from "../fmNavigation";

const source = ts.createSourceFile("App.tsx", readFileSync("src/App.tsx", "utf8"), ts.ScriptTarget.Latest, true);
const rows: string[] = [];
const routes = new Set<string>();
const aliases: [string, string][] = [];
function walk(node: ts.Node, parent = "", scope = "Public") {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
    const tag = ts.isJsxElement(node) ? node.openingElement : node;
    if (tag.tagName.getText() === "Route") {
      const attrs = tag.attributes.properties;
      const attr = (name: string) => attrs.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === name);
      const path = attr("path")?.initializer;
      const element = attr("element")?.initializer?.getText() ?? "";
      const screen = element.match(/<([\w.]+)/)?.[1] ?? "Outlet";
      if (screen === "Layout") scope = "Player";
      if (screen === "MobileLayout") scope = "Mobile";
      if (screen === "AdminRouteBoundary") scope = "Admin";
      if (path || attr("index")) {
        let segment = "";
        if (path && ts.isStringLiteral(path)) segment = path.text;
        else if (path) {
          const key = path.getText().match(/festivalRoutePatterns\.(\w+)/)?.[1] as keyof typeof festivalRoutePatterns;
          segment = festivalRoutePatterns[key];
          if (!segment) throw new Error(path.getText());
          if (path.getText().includes(".split(")) segment = segment.split("/").at(-1)!;
        }
        parent = segment.startsWith("/") ? segment : [parent, segment].filter(Boolean).join("/");
        if (!parent.startsWith("/")) parent = "/" + parent;
        const sample = parent.replace(/:\w+/g, "example");
        const owner = scope === "Player" && !parent.endsWith("*")
          ? resolveModuleForPath(sample, shellModules)?.label : scope;
        if (!owner) throw new Error("Unowned " + parent);
        const target = element.match(/\bto="([^"]+)"/)?.[1];
        if (scope === "Player" && target) aliases.push([parent, target]);
        rows.push(`| \`${parent}\` | ${owner} | ${screen}${target ? " → " + target : ""} |`);
        routes.add(parent);
      }
    }
  }
  node.forEachChild(child => walk(child, parent, scope));
}

it("inventories nested App routes, redirects, mobile and admin boundaries", () => {
  walk(source);
  const file = "docs/ui-v2/phase-2/routes.md";
  const report = ["# Shell route inventory", "", "Generated from App.tsx by shellInventory.test.ts. Run with UPDATE_SHELL_ROUTES=1 to refresh. Ownership describes navigation, not authorization. Layout and index rows can share a path.", "", "| Path | Owner | Element / static target |", "| --- | --- | --- |", ...rows.sort(), ""].join("\n");
  if (process.env.UPDATE_SHELL_ROUTES === "1") writeFileSync(file, report);
  expect(readFileSync(file, "utf8")).toBe(report);
  for (const mod of shellModules) {
    const destinations = [...mod.subTabs, ...mod.sidebar.flatMap(group => group.items), ...(mod.quickActions ?? [])];
    for (const path of [mod.rootPath, ...destinations.map(item => item.path.split(/[?#]/)[0])]) {
      expect(routes.has(path), path).toBe(true);
    }
  }
  for (const [alias, target] of aliases) {
    expect(resolveModuleForPath(alias, shellModules)?.id, alias).toEqual(resolveModuleForPath(target, shellModules)?.id);
  }
});
