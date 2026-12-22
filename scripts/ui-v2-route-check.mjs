import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import ts from "typescript";

const read = path => readFileSync(path, "utf8");
const patterns = Object.fromEntries(
  [...read("src/features/festivals/routes.ts").matchAll(/^  (\w+): "(.*?)"/gm)].map(match => match.slice(1))
);
const source = ts.createSourceFile("App.tsx", read("src/App.tsx"), ts.ScriptTarget.Latest, true);
const routes = [];

function visit(node, parent = "", boundary = "public") {
  const tag = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null;
  if (tag?.tagName.getText() === "Route") {
    const attrs = Object.fromEntries(tag.attributes.properties.map(p => [p.name.getText(), p.initializer?.getText()]));
    const view = attrs.element?.match(/<(\w+)/)?.[1];
    if (["Layout", "AdminRouteBoundary", "MobileLayout"].includes(view)) boundary = view;
    let path = attrs.path;
    if (path) {
      if (path.startsWith("{")) {
        const key = path.match(/festivalRoutePatterns\.(\w+)/)?.[1];
        assert(patterns[key], "Resolve dynamic route in audit script: " + path);
        path = path.includes("split") ? patterns[key].split("/").pop() : patterns[key];
      } else path = JSON.parse(path);
      parent = path.startsWith("/") ? path : parent + "/" + path;
    }
    if (path || "index" in attrs) routes.push([parent, view, boundary].join(","));
  }
  ts.forEachChild(node, child => visit(child, parent, boundary));
}

visit(source);
// Compare as a multiset. Preserve evidence, including commas in later fields.
const rows = read("docs/ui-v2/phase-20/routes.csv").trimEnd().split(/\r?\n/).slice(1);
assert.deepEqual(rows.map(row => row.split(",", 3).join(",")).sort(), routes.sort(),
  "Reconcile routes.csv with App.tsx before certifying this build");
console.log("Matched %d route entries", routes.length);

// A route can still match after a page has moved. Reject stale source links
// and missing review tasks without parsing free-form evidence as columns.
const sources = new Set();
for (const row of rows) {
  const match = row.match(/,(src\/[\w./[\]-]+\.tsx?),([^,]+),([^,]+)$/);
  assert(match, "Missing source, indicator or next review for " + row.split(",")[0]);
  sources.add(match[1]);
}
for (const file of sources) read(file);
console.log("Verified %d distinct source paths", sources.size);
