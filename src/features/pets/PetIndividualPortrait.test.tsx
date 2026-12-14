import { cleanup,render,screen,within } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { PetIndividualPortrait,PetCoatDetails } from "./PetIndividualPortrait";
import { PetManagementPanel } from "./PetManagementPanel";
import { PetMemorialGallery } from "./PetLifeDetails";
import { parsePetAppearance,SYRIAN_COATS,type SyrianCoatId } from "./petAppearance";
import type { OwnedPet,PetLifeStage } from "./petManagement";
import { petPortraitAgeStage } from "./petPortraitAge";

afterEach(cleanup);
const pet:OwnedPet={id:"pet-one",profile_id:"profile-one",breed_id:"hamster:syrian",name:"Ziggy",adopted_at:"2026-12-14T00:00:00Z"};
describe("individual hamster appearances",()=>{
  it("only accepts known Syrian coat IDs and supported artwork versions",()=>{
    for(const variant_id of Object.keys(SYRIAN_COATS))expect(parsePetAppearance(pet.breed_id,{variant_id,artwork_version:1})).toEqual({variant_id,artwork_version:1});
    for(const invalid of [null,{}, {variant_id:"__proto__",artwork_version:1},{variant_id:"golden",artwork_version:2},{variant_id:"golden",artwork_version:"1"}])expect(parsePetAppearance(pet.breed_id,invalid)).toBeUndefined();
    expect(parsePetAppearance("dog:labrador",{variant_id:"golden",artwork_version:1})).toBeUndefined();
  });
  it("renders six distinct appearances without remote images",()=>{
    const {container}=render(<>{(Object.keys(SYRIAN_COATS) as SyrianCoatId[]).map(variant_id=><PetIndividualPortrait key={variant_id} pet={{...pet,appearance:{variant_id,artwork_version:1}}}/>)}</>);
    expect(screen.getAllByRole("img")).toHaveLength(6);
    expect(new Set(Array.from(container.querySelectorAll("svg")).map(svg=>svg.innerHTML)).size).toBe(6);
    expect(container.querySelector("image")).toBeNull();
  });
  it("does not assign an appearance on the client when missing",()=>{
    render(<><PetIndividualPortrait pet={pet}/><PetCoatDetails pet={pet}/></>);
    expect(screen.getByRole("img",{name:"Syrian Hamster illustrative breed portrait"})).toBeTruthy();
    expect(screen.getByText("Individual coat unavailable — breed illustration shown.")).toBeTruthy();
  });
  it("preserves the saved appearance when renamed or memorialized",()=>{
    const living:OwnedPet={...pet,appearance:{variant_id:"cream-banded",artwork_version:1}};
    const {rerender}=render(<PetIndividualPortrait pet={living}/>);
    const first=screen.getByRole("img").innerHTML;
    rerender(<PetMemorialGallery pets={[{...living,name:"Bowie",memorialized_at:"2026-12-14T12:00:00Z"}]}/>);
    expect(screen.getByRole("img",{name:"Bowie — Cream banded Syrian hamster"}).innerHTML).toBe(first);
    expect(screen.getByText("Coat: Cream banded")).toBeTruthy();
  });
  it("displays the saved coat in the living-pet dashboard",()=>{
    render(<PetManagementPanel enabled pets={[{...pet,appearance:{variant_id:"black",artwork_version:1}}]} loading={false} failed={false} refresh={vi.fn()} adopt={vi.fn()} rename={vi.fn()}/>);
    const card=screen.getByRole("listitem");
    expect(within(card).getByRole("img",{name:"Ziggy — Black Syrian hamster"})).toBeTruthy();
    expect(within(card).getByText("Coat: Black")).toBeTruthy();
    expect(screen.getByRole("img",{name:"Syrian Hamster illustrative breed portrait"})).toBeTruthy();
  });
});

const life=(life_stage:PetLifeStage["life_stage"],age_game_days:number|null):PetLifeStage=>({life_stage,age_game_days,birthday_game_month:1,birthday_game_day:1,lifespan_min_game_days:720,lifespan_max_game_days:1080,calendar_aligned:life_stage!=="calendar_review_required"});
describe("age-specific portraits",()=>{
  const individual:OwnedPet={...pet,appearance:{variant_id:"golden-banded",artwork_version:1}};
  it("renders three age-specific illustrations while retaining coat markings",()=>{
    const {container}=render(<>{(["young","adult","senior"] as const).map((stage,i)=><PetIndividualPortrait key={stage} pet={{...individual,life:life(stage,[60,300,600][i])}}/>)}</>);
    const images=screen.getAllByRole("img");
    expect(images).toHaveLength(3);
    expect(new Set(images.map(image=>image.innerHTML)).size).toBe(3);
    expect(container.querySelectorAll('path[fill="#fff9ec"]')).toHaveLength(3);
    for(const stage of ["young","adult","senior"])expect(screen.getByRole("img",{name:"Ziggy — Golden banded Syrian hamster · "+stage})).toBeTruthy();
  });
  it("does not guess age from adoption date or calendar mismatch",()=>{
    expect(petPortraitAgeStage(individual)).toBe("unknown");
    expect(petPortraitAgeStage({...individual,life:life("calendar_review_required",null)})).toBe("unknown");
    expect(petPortraitAgeStage({...individual,breed_id:"dog:labrador",life:life("senior",600)})).toBe("unknown");
  });
  it("uses the frozen memorial age, including boundaries",()=>{
    for(const [age,stage] of [[119,"young"],[120,"adult"],[539,"adult"],[540,"senior"]] as const){
      expect(petPortraitAgeStage({...individual,memorialized_at:"2026-12-14T12:00:00Z",memorial_age_game_days:age,life:life("memorial",age)})).toBe(stage);
    }
    expect(petPortraitAgeStage({...individual,memorialized_at:"2026-12-14T12:00:00Z",memorial_age_game_days:600,life:life("memorial",300)})).toBe("unknown");
  });
  it("retains the same senior artwork in the memorial gallery",()=>{
    const {rerender}=render(<PetIndividualPortrait pet={{...individual,life:life("senior",720)}}/>);
    const original=screen.getByRole("img").innerHTML;
    rerender(<PetMemorialGallery pets={[{...individual,memorialized_at:"2026-12-14T12:00:00Z",memorial_age_game_days:720,life:life("memorial",720)}]}/>);
    expect(screen.getByRole("img",{name:"Ziggy — Golden banded Syrian hamster · senior"}).innerHTML).toBe(original);
  });
});
