import { render,screen,fireEvent,cleanup } from "@testing-library/react";
import { afterEach,describe,it,expect,vi } from "vitest";
import { PetManagementPanel,type PetManagementProps } from "./PetManagementPanel";
import { formatPetGameAge,isPetMemorial,parsePetLifeStage,type OwnedPet,type PetLifeStage } from "./petManagement";
afterEach(cleanup);
const life:PetLifeStage={age_game_days:390,life_stage:"adult",birthday_game_month:3,birthday_game_day:8,lifespan_min_game_days:720,lifespan_max_game_days:1080,calendar_aligned:true};
const pet:OwnedPet={id:"living",profile_id:"profile",breed_id:"hamster:syrian",name:"Bowie",adopted_at:"2026-12-01",memorialized_at:null,life};
const memorial:OwnedPet={...pet,id:"previous",name:"Luna",memorialized_at:"2026-12-12T12:00:00Z",memorial_age_game_days:900,life:{...life,age_game_days:900,life_stage:"memorial"}};
const props=():PetManagementProps=>({enabled:true,pets:[pet],loading:false,failed:false,refresh:vi.fn(),adopt:vi.fn().mockResolvedValue(undefined),rename:vi.fn(),performCare:vi.fn()});
describe("pet lifecycle dashboard",()=>{
  it("validates calendar data and formats canonical game age",()=>{
    expect(parsePetLifeStage(life)).toEqual(life);
    expect(formatPetGameAge(390)).toBe("1 game year, 1 month");
    for(const value of [null,{}, {...life,age_game_days:-1},{...life,birthday_game_day:31},{...life,calendar_aligned:false},{...life,lifespan_max_game_days:100}]) expect(parsePetLifeStage(value)).toBeUndefined();
    expect(parsePetLifeStage({...life,age_game_days:null,life_stage:"calendar_review_required",calendar_aligned:false})).toBeDefined();
    expect(isPetMemorial(memorial)).toBe(true);
    expect(isPetMemorial(pet)).toBe(false);
  });
  it("shows age, birthday and stage for living pets",()=>{
    render(<PetManagementPanel {...props()}/>);
    expect(screen.getByText("Adult")).toBeTruthy();
    expect(screen.getByText("1 game year, 1 month")).toBeTruthy();
    expect(screen.getByText("Game month 3, day 8")).toBeTruthy();
  });
  it("preserves memorial history without occupying the adoption slot",()=>{
    render(<PetManagementPanel {...props()} pets={[memorial]}/>);
    expect(screen.getByRole("region",{name:"In memory"})).toBeTruthy();
    expect(screen.getByText("Luna")).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Rename"})).toBeNull();
    expect(screen.queryByRole("button",{name:"Feed",exact:true})).toBeNull();
    fireEvent.change(screen.getByLabelText("Pet name"),{target:{value:"Ziggy"}});
    expect((screen.getByRole("button",{name:"Adopt Syrian hamster"}) as HTMLButtonElement).disabled).toBe(false);
  });
  it("keeps the adoption slot occupied when a living companion exists",()=>{
    render(<PetManagementPanel {...props()} pets={[pet,memorial]}/>);
    expect(screen.getByText("Bowie")).toBeTruthy();
    expect(screen.getByText("Luna")).toBeTruthy();
    expect(screen.getAllByRole("button",{name:"Rename"})).toHaveLength(1);
    expect((screen.getByRole("button",{name:"Adopt Syrian hamster"}) as HTMLButtonElement).disabled).toBe(true);
  });
  it("shows unavailable dates rather than inventing ages",()=>{
    render(<PetManagementPanel {...props()} pets={[{...pet,life:undefined}]}/>);
    expect(screen.getByText("Age and birthday unavailable — refresh to check.")).toBeTruthy();
  });
  it("does not show memorials in the locked preview",()=>{
    render(<PetManagementPanel {...props()} enabled={false} pets={[memorial]}/>);
    expect(screen.queryByRole("region",{name:"In memory"})).toBeNull();
  });
});
