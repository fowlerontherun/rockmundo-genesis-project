import { render,screen,fireEvent,waitFor } from "@testing-library/react";
import { describe,it,expect,vi } from "vitest";
import { PetManagementPanel,type PetManagementProps } from "./PetManagementPanel";

const props=():PetManagementProps=>({enabled:true,pets:[],loading:false,failed:false,refresh:vi.fn(),adopt:vi.fn().mockResolvedValue(undefined),rename:vi.fn().mockResolvedValue(undefined)});
describe("My Pets panel",()=>{
  it("does not allow adoption in the locked preview",()=>{
    const p=props();
    render(<PetManagementPanel {...p} enabled={false}/>);
    const button=screen.getByRole("button",{name:"Adopt Syrian hamster"}) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(p.adopt).not.toHaveBeenCalled();
  });
  it("fails closed when the owned-pet query errors",()=>{
    const p=props();
    render(<PetManagementPanel {...p} failed={true}/>);
    expect((screen.getByRole("button",{name:"Adopt Syrian hamster"}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button",{name:"Retry"}));
    expect(p.refresh).toHaveBeenCalledOnce();
  });
  it("renames an existing pet through the supplied server action",async()=>{
    const p=props();
    render(<PetManagementPanel {...p} pets={[{id:"pet",profile_id:"profile",breed_id:"hamster:syrian",name:"Bowie",adopted_at:"2026-12-01"}]}/>);
    fireEvent.click(screen.getByRole("button",{name:"Rename"}));
    fireEvent.change(screen.getByLabelText("New name"),{target:{value:" Ziggy "}});
    fireEvent.click(screen.getByRole("button",{name:"Save name"}));
    await waitFor(()=>expect(p.rename).toHaveBeenCalledWith({petId:"pet",name:"Ziggy"}));
    expect(await screen.findByText("Name updated.")).toBeTruthy();
    expect((screen.getByRole("button",{name:"Adopt Syrian hamster"}) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("pet care status display",()=>{
  it("retains the pet card when temporary care is required",()=>{
    render(<PetManagementPanel {...props()} pets={[{id:"pet",profile_id:"profile",breed_id:"hamster:syrian",name:"Bowie",adopted_at:"2026-12-01",care_status:"temporary_care_required"}]}/>);
    expect(screen.getByText("Bowie")).toBeTruthy();
    expect(screen.getByText("Temporary care required — your pet remains yours.")).toBeTruthy();
  });
  it("does not claim housing is approved when care status is missing",()=>{
    render(<PetManagementPanel {...props()} pets={[{id:"pet",profile_id:"profile",breed_id:"hamster:syrian",name:"Bowie",adopted_at:"2026-12-01"}]}/>);
    expect(screen.getByText("Care status unavailable — refresh to check.")).toBeTruthy();
  });
});
