import { describe, expect, it } from "vitest";
import { visibleViewport } from "./responsivePresentation";
describe("responsive viewport presentation", () => {
 it("uses the visible keyboard-safe height only at normal scale", () => {
  expect(visibleViewport(844,500,1,true)).toEqual({height:500,keyboard:true});
  expect(visibleViewport(844,420,2,true)).toEqual({height:844,keyboard:false});
  expect(visibleViewport(844,500,1,false)).toEqual({height:500,keyboard:false});
 });
 it("handles missing and invalid visual viewport data", () => {
  expect(visibleViewport(844,undefined,undefined,true)).toEqual({height:844,keyboard:false});
  expect(visibleViewport(844,0,1,true)).toEqual({height:844,keyboard:false});
  expect(visibleViewport(844,NaN,1,true)).toEqual({height:844,keyboard:false});
 });
 it("does not mistake small browser chrome changes for the keyboard", () => {
  expect(visibleViewport(844,725,1,true)).toEqual({height:725,keyboard:false});
  expect(visibleViewport(844,724,1,true)).toEqual({height:724,keyboard:true});
  expect(visibleViewport(844,850,1,true)).toEqual({height:844,keyboard:false});
 });
});
