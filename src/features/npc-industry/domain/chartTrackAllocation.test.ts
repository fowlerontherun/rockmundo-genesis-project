import {describe,it,expect} from "vitest";
import {allocateChartTracks,type ReleaseDay} from "./chartTrackAllocation";
const album:ReleaseDay={releaseId:"a",countryCode:"GB",date:"2026-12-14",unitsSold:101,streams:1003,kind:"album",tracks:Array.from({length:8},(_,i)=>({trackId:"t"+i,position:i+1}))};
const mapping=[{countryCode:"GB",country:"United Kingdom"}];
describe("NPC chart track allocation",()=>{
 it("conserves album units and integer streams",()=>{const rows=allocateChartTracks([album],mapping);expect(rows.reduce((s,r)=>s+r.units,0)).toBeCloseTo(101);expect(rows.reduce((s,r)=>s+r.streams,0)).toBe(1003);expect(rows.every(r=>!r.single&&r.source==="npc")).toBe(true);});
 it("maps explicit canonical country names",()=>expect(allocateChartTracks([album],mapping)[0].country).toBe("United Kingdom"));
 it("rejects unmapped countries",()=>expect(()=>allocateChartTracks([album],[])).toThrow());
 it("rejects duplicate daily rows",()=>expect(()=>allocateChartTracks([album,album],mapping)).toThrow());
 it("rejects duplicate track identity",()=>expect(()=>allocateChartTracks([{...album,tracks:album.tracks.map(t=>({...t,trackId:"same"}))}],mapping)).toThrow());
 it("assigns all single activity to its track",()=>expect(allocateChartTracks([{...album,kind:"single",tracks:[album.tracks[0]]}],mapping)[0]).toMatchObject({units:101,streams:1003,single:true}));
});
