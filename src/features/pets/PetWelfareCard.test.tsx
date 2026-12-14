import { render,screen,fireEvent,waitFor,cleanup } from "@testing-library/react";
import { afterEach,describe,it,expect,vi } from "vitest";
import { PetManagementPanel,type PetManagementProps } from "./PetManagementPanel";
import { parsePetWelfare,canPerformPetCare,type OwnedPet } from "./petManagement";

afterEach(cleanup);
const welfare={nutrition:72,happiness:80,bond:4,feed_ready:true,play_ready:true};
const pet:OwnedPet={id:"pet",profile_id:"profile",breed_id:"hamster:syrian",name:"Bowie",adopted_at:"2026-12-01",care_status:"approved_home",welfare};
const props=():PetManagementProps=>({enabled:true,pets:[pet],loading:false,failed:false,refresh:vi.fn(),adopt:vi.fn(),rename:vi.fn(),performCare:vi.fn().mockResolvedValue(true)});
describe("pet welfare",()=>{
  it("rejects malformed server statistics and fails closed",()=>{
    expect(parsePetWelfare(welfare)).toEqual(welfare);
    for(const value of [null,{}, {...welfare,nutrition:101},{...welfare,bond:-1},{...welfare,happiness:NaN},{...welfare,feed_ready:"true"}]) expect(parsePetWelfare(value)).toBeUndefined();
    expect(canPerformPetCare({...pet,welfare:undefined},"feed")).toBe(false);
    expect(canPerformPetCare({...pet,care_status:"temporary_boarding"},"play")).toBe(false);
    expect(canPerformPetCare({...pet,breed_id:"dog:labrador"},"play")).toBe(false);
  });
  it("renders actual server scores and calls feeding",async()=>{
    const p=props();render(<PetManagementPanel {...p}/>);
    expect((screen.getByRole("progressbar",{name:"Nutrition"}) as HTMLProgressElement).value).toBe(72);
    fireEvent.click(screen.getByRole("button",{name:"Feed",exact:true}));
    await waitFor(()=>expect(p.performCare).toHaveBeenCalledWith({petId:"pet",action:"feed"}));
    expect(await screen.findByText("Pet fed.")).toBeTruthy();
  });
  it("does not claim a successful play when server refuses on cooldown",async()=>{
    const p=props();p.performCare=vi.fn().mockResolvedValue(false);
    render(<PetManagementPanel {...p}/>);
    fireEvent.click(screen.getByRole("button",{name:"Play",exact:true}));
    expect(await screen.findByText("Care is on cooldown. Check the updated statistics.")).toBeTruthy();
    expect(screen.queryByText("Play session completed.")).toBeNull();
  });
  it("blocks care when boarded, data missing or cooldown active",()=>{
    const p=props();
    const {rerender}=render(<PetManagementPanel {...p} pets={[{...pet,care_status:"temporary_boarding"}]}/>);
    const disabled=()=>expect((screen.getByRole("button",{name:"Feed",exact:true}) as HTMLButtonElement).disabled).toBe(true);
    disabled();rerender(<PetManagementPanel {...p} pets={[{...pet,welfare:undefined}]}/>);disabled();
    expect(screen.getByText("Welfare statistics unavailable — refresh to check.")).toBeTruthy();
    rerender(<PetManagementPanel {...p} pets={[{...pet,welfare:{...welfare,feed_ready:false}}]}/>);disabled();
    expect(p.performCare).not.toHaveBeenCalled();
  });
  it("does not expose care controls while release lock is off",()=>{
    render(<PetManagementPanel {...props()} enabled={false}/>);
    expect(screen.queryByRole("button",{name:"Feed",exact:true})).toBeNull();
  });
});
