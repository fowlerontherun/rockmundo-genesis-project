import { cleanup,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { parsePetEnrichment,type PetEnrichment } from "./petEnrichment";
import { PetEnrichmentCard } from "./PetEnrichmentCard";
afterEach(cleanup);
const row:PetEnrichment={enabled:true,confidence:24,sessions:12,last_session_at:"2026-12-14T12:00:00Z",next_progress_at:"2026-12-14T16:00:00Z"};
describe("pet enrichment",()=>{
  it("accepts confirmed progress and rejects invalid cooldowns and scores",()=>{
    expect(parsePetEnrichment(row)).toEqual(row);
    expect(parsePetEnrichment({...row,confidence:101})).toBeUndefined();
    expect(parsePetEnrichment({...row,sessions:0})).toBeUndefined();
    expect(parsePetEnrichment({...row,next_progress_at:"2026-12-14T15:00:00Z"})).toBeUndefined();
    expect(parsePetEnrichment({...row,enabled:false})).toBeUndefined();
    expect(parsePetEnrichment({enabled:false,confidence:0,sessions:0,last_session_at:null,next_progress_at:null})).toBeDefined();
  });
  it("shows confirmed progress and next window without a separate action",()=>{
    const {container}=render(<PetEnrichmentCard training={row}/>);
    expect(screen.getByText("24/100")).toBeTruthy();
    expect(screen.getByText("Progression sessions: 12")).toBeTruthy();
    expect(screen.getByRole("progressbar",{name:"Confidence"})).toBeTruthy();
    expect(container.querySelector('time[datetime="2026-12-14T16:00:00Z"]')).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("distinguishes unavailable, disabled and mastered training",()=>{
    const {rerender}=render(<PetEnrichmentCard/>);
    expect(screen.getByText("Training progress unavailable — refresh to check.")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
    rerender(<PetEnrichmentCard training={{...row,enabled:false,next_progress_at:null}}/>);
    expect(screen.getByText("Enrichment progression is not enabled.")).toBeTruthy();
    rerender(<PetEnrichmentCard training={{...row,confidence:100,next_progress_at:null}}/>);
    expect(screen.getByText("Maximum confidence reached. Ordinary play remains available.")).toBeTruthy();
  });
});
