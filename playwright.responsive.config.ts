import { defineConfig } from "@playwright/test";
export default defineConfig({
 testDir:"./tests/responsive",
 timeout:60_000,
 fullyParallel:false,
 workers:2,
 use:{baseURL:"http://127.0.0.1:4188",browserName:"chromium",trace:"retain-on-failure",screenshot:"only-on-failure",reducedMotion:"reduce"},
 webServer:{command:"npx vite --mode test --host 127.0.0.1 --port 4188 --strictPort",url:"http://127.0.0.1:4188/tests/responsive/fixture.html",timeout:120_000,reuseExistingServer:false},
 outputDir:"test-results/responsive",
 reporter:[["list"],["html",{outputFolder:"playwright-responsive-report",open:"never"}]]
});
