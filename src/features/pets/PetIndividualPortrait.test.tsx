import { cleanup,render,screen,within } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { PetIndividualPortrait,PetCoatDetails } from "./PetIndividualPortrait";
import { PetManagementPanel } from "./PetManagementPanel";
import { PetMemorialGallery } from "./PetLifeDetails";
import { parsePetAppearance,SYRIAN_COATS,type SyrianCoatId } from "./petAppearance";
import type { OwnedPet } from "./petManagement";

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
