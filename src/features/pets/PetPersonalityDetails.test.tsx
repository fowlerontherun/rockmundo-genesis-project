import { cleanup,render,screen,within } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { PET_PERSONALITIES,parsePetPersonality } from "./petPersonality";
import { PetPersonalityDetails } from "./PetPersonalityDetails";
import { PetManagementPanel } from "./PetManagementPanel";
import type { OwnedPet } from "./petManagement";
afterEach(cleanup);
const pet:OwnedPet={id:"a",profile_id:"p",breed_id:"hamster:syrian",name:"Ziggy",adopted_at:"2026-12-14T12:00:00Z",personality:{trait:"curious",assignment_version:1}};
describe("pet personality display",()=>{
  it("accepts only the seven known versioned traits for the pilot breed",()=>{
    expect(Object.keys(PET_PERSONALITIES)).toHaveLength(7);
    for(const trait of Object.keys(PET_PERSONALITIES))expect(parsePetPersonality(pet.breed_id,{trait,assignment_version:1})).toEqual({trait,assignment_version:1});
    for(const value of [undefined,null,{}, {trait:"unknown",assignment_version:1},{trait:"__proto__",assignment_version:1},{trait:"curious",assignment_version:2}])expect(parsePetPersonality(pet.breed_id,value)).toBeUndefined();
    expect(parsePetPersonality("dog:labrador",pet.personality)).toBeUndefined();
  });
  it("shows the confirmed trait and never guesses missing data",()=>{
    const {rerender}=render(<PetPersonalityDetails pet={pet}/>);
    expect(screen.getByText("Curious")).toBeTruthy();
    expect(screen.getByText("An inquisitive little explorer.")).toBeTruthy();
    rerender(<PetPersonalityDetails pet={{...pet,personality:undefined}}/>);
    expect(screen.getByText("Personality unavailable — refresh to check.")).toBeTruthy();
    expect(screen.queryByText("Curious")).toBeNull();
    rerender(<PetPersonalityDetails pet={{...pet,breed_id:"dog:labrador"}}/>);
    expect(screen.queryByText(/Personality/)).toBeNull();
  });
  it("preserves distinct traits in living and memorial profiles",()=>{
    render(<PetManagementPanel enabled pets={[pet,{...pet,id:"b",name:"Bowie",memorialized_at:"2026-12-15T12:00:00Z",personality:{trait:"calm",assignment_version:1}}]} loading={false} failed={false} refresh={vi.fn()} adopt={vi.fn()} rename={vi.fn()}/>);
    expect(screen.getByText("Curious")).toBeTruthy();
    expect(within(screen.getByRole("region",{name:"In memory"})).getByText("Calm")).toBeTruthy();
  });
});
