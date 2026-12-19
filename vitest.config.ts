import { configDefaults, defineConfig } from "vitest/config";
import { findNodeNativeTests } from "./scripts/native-test-discovery.mjs";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Vite rewrites `new URL("./file", import.meta.url)` into a browser asset URL
// (http://localhost:3000/...) for jsdom suites, so source-contract tests that
// read repository files fail with "The URL must be of scheme file". Keep the
// real file URL inside test files only.
const keepTestFileUrls = {
  name: "rockmundo:keep-test-file-urls",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/\.(test|spec)\.[cm]?[jt]sx?$/.test(id.split("?")[0])) return null;
    if (!code.includes("import.meta.url")) return null;
    return { code: code.replaceAll("import.meta.url", 'import.meta["url"]'), map: null };
  },
};

export default defineConfig({
  plugins: [keepTestFileUrls, react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    globals: true,
    // Node-native tests run separately using node --test; retain genuine
    // Vitest .test.mjs suites in this runner.
    exclude: [
      ...configDefaults.exclude,
      ...findNodeNativeTests().map((p) => `**/${p}`),
      // Playwright browser specs run through their own playwright.*.config.ts.
      "tests/**/*.spec.ts",
      // Deno and Bun suites need their own runtimes (Deno globals, bun:test,
      // https imports) and cannot load under Vitest.
      "supabase/tests/processRadioSubmission.test.ts",
      "supabase/functions/progression/**/*.test.ts",
      "supabase/functions/_shared/boundedAudioDownload.test.ts",
      "supabase/functions/_shared/mp3Duration.test.ts",
      "supabase/functions/_shared/musicStylePrompt.test.ts",
      "supabase/functions/_shared/recordingUnderworldBoost.test.ts",
      "supabase/functions/_shared/gig-simulation/index.test.ts",
      "supabase/functions/book-reading-attendance/retry.test.ts",
      "supabase/functions/festival-performance-worker/auth.test.ts",
    ],
    // Vitest 2 leaves the pool minimum above a CLI --maxWorkers=1 unless the
    // minimum is explicit. Certification intentionally runs serially so that
    // touring/festival state leaks are reproducible rather than race-dependent.
    minWorkers: 1,
  },
});
