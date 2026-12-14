import { cleanup,render,screen,fireEvent } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { GuineaPigPortrait } from "./GuineaPigPortrait";
import { PetCataloguePreview } from "./PetCataloguePreview";
import { GUINEA_PIG_COAT_PREVIEWS,getGuineaPigCoatPreview } from "./guineaPigCoatPreviews";

afterEach(cleanup);
describe("guinea pig coat catalogue previews",()=>{
  it("renders five breed examples and twenty distinct coat variations",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="guinea-pig");
    const variants=["",...Object.keys(GUINEA_PIG_COAT_PREVIEWS)];
    const {container}=render(<>{breeds.flatMap(b=>variants.map(v=><GuineaPigPortrait key={b.id+v} breedId={b.id} name={b.name} previewCoat={v}/>))}</>);
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(25);
    expect(new Set(svgs.map(s=>s.innerHTML.replace(/id="[^"]+"/g,'id="clip"').replace(/url\(#[^)]+\)/g,"url(#clip)"))).size).toBe(25);
    expect(container.querySelector("image")).toBeNull();
    const ids=Array.from(container.querySelectorAll("clipPath")).map(p=>p.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
  });
  it("rejects invalid preview identifiers and retains representative artwork",()=>{
    expect(getGuineaPigCoatPreview("__proto__")).toBeUndefined();
    expect(getGuineaPigCoatPreview("unknown")).toBeUndefined();
    render(<GuineaPigPortrait breedId="guinea-pig:american" name="American Guinea Pig" previewCoat="unknown"/>);
    expect(screen.getByRole("img",{name:"American Guinea Pig illustrative breed portrait"})).toBeTruthy();
  });
  it("lets admins preview coats independently without granting adoption",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:"Guinea pigs"}));
    fireEvent.change(screen.getByLabelText("Preview coat — American Guinea Pig"),{target:{value:"black-white"}});
    expect(screen.getByRole("img",{name:"American Guinea Pig — Black and white coat preview"})).toBeTruthy();
    expect(screen.getByRole("img",{name:"Teddy Guinea Pig illustrative breed portrait"})).toBeTruthy();
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(5);
    fireEvent.change(screen.getByLabelText("Preview coat — American Guinea Pig"),{target:{value:""}});
    expect(screen.getByRole("img",{name:"American Guinea Pig illustrative breed portrait"})).toBeTruthy();
  });
});
