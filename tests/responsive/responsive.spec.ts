import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const widths = [320,390,430,768,1024,1280,1440,1920];
const workspaces = ["dashboard","character","band","writing","recording","gigs","touring","education","relationships","career","business","world","festivals","media","companion"];
const fixture = (workspace:string) => "/tests/responsive/fixture.html?workspace="+workspace;
async function noOverflow(page:import("@playwright/test").Page) {
 const measured=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
 expect(measured.scroll).toBeLessThanOrEqual(measured.width+1);
}
for (const width of widths) for (const orientation of ["portrait","landscape"] as const) {
 test(`${width}px ${orientation}: shared workspace and companion layout`, async ({page})=>{
  await page.setViewportSize({width,height:orientation==="portrait"?Math.max(740,width+100):Math.max(220,Math.floor(width*0.62))});
  for(const workspace of ["dashboard","companion"]) {
   await page.goto(fixture(workspace)); await expect(page.getByRole("heading",{level:1})).toBeVisible();
   await noOverflow(page);
   await page.getByRole("button",{name:"Open form"}).click();
   const dialog=page.getByRole("dialog");
   await expect(dialog).toBeVisible();
   await dialog.getByLabel("Name",{exact:true}).fill("Keyboard-safe preview");
   await noOverflow(page);
   await page.keyboard.press("Escape"); await expect(dialog).not.toBeVisible();
  }
 });
}
test("keyboard controls and accessibility",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto(fixture("companion"));
 await page.getByRole("button",{name:/More:/}).click();
 await expect(page.getByRole("dialog")).toBeVisible();
 await page.getByLabel("Find an action",{exact:true}).fill("music");
 await page.keyboard.press("Escape");
 await expect(page.getByRole("dialog")).not.toBeVisible();
 const result=await new AxeBuilder({page}).analyze();
 expect(result.violations.filter(v=>v.impact==="serious"||v.impact==="critical")).toEqual([]);
});
for (const workspace of workspaces) test(`component screenshots: ${workspace}`,async({page},testInfo)=>{
 for (const [width, height] of [[390,844], [768,1024], [1280,720], [1440,900], [1920,1080]]) {
  await page.setViewportSize({width, height});
  await page.goto(fixture(workspace)); await expect(page.getByRole("heading",{level:1})).toBeVisible();
  await noOverflow(page);
  await page.screenshot({path:testInfo.outputPath(`${workspace}-${width}.png`),fullPage:true,animations:"disabled"});
 }
});
