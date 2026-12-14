import { cleanup,render,screen,fireEvent } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { DogPortrait } from "./DogPortrait";
import { PetCataloguePreview } from "./PetCataloguePreview";
import { dogCoatOptions,getDogCoatPreview } from "./dogCoatPreviews";

afterEach(cleanup);
describe("dog coat catalogue previews",()=>{
  it("renders twenty original examples and eighty additional distinct variants",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="dog");
    for(const b of breeds)expect(Object.keys(dogCoatOptions(b.id))).toHaveLength(4);
    const {container}=render(<>{breeds.flatMap(b=>["",...Object.keys(dogCoatOptions(b.id))].map(v=><DogPortrait key={b.id+":"+v} breedId={b.id} name={b.name} previewCoat={v}/>))}</>);
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(100);
    expect(new Set(svgs.map(svg=>svg.innerHTML)).size).toBe(100);
    expect(container.querySelector("image")).toBeNull();
  });
  it("retains Dalmatian spots, Bernese tricolour markings and white breed restrictions",()=>{
    const {container}=render(<><DogPortrait breedId="dog:dalmatian" name="Dalmatian" previewCoat="liver"/><DogPortrait breedId="dog:bernese" name="Bernese Mountain Dog" previewCoat="amber"/></>);
    const [dalmatian,bernese]=Array.from(container.querySelectorAll("svg"));
    expect(dalmatian.querySelector('g[fill="#744b39"]')).toBeTruthy();
    expect(dalmatian.querySelector('path[fill="#fbf5ea"]')).toBeTruthy();
    expect(bernese.querySelector('g[fill="#c68a4d"]')).toBeTruthy();
    expect(bernese.querySelector('path[fill="#fff1e0"]')).toBeTruthy();
    expect(getDogCoatPreview("dog:samoyed","black")).toBeUndefined();
    expect(getDogCoatPreview("dog:golden-retriever","black")).toBeUndefined();
    expect(getDogCoatPreview("dog:dalmatian","__proto__")).toBeUndefined();
    expect(Object.keys(dogCoatOptions("unknown"))).toHaveLength(0);
  });
  it("lets admins preview and reset colours independently without enabling adoption",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.change(screen.getByLabelText("Preview coat — Dalmatian"),{target:{value:"liver"}});
    expect(screen.getByRole("img",{name:"Dalmatian — Liver spots coat preview"})).toBeTruthy();
    expect(screen.getByRole("img",{name:"Labrador Retriever illustrative breed portrait"})).toBeTruthy();
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(20);
    fireEvent.change(screen.getByLabelText("Preview coat — Dalmatian"),{target:{value:""}});
    expect(screen.getByRole("img",{name:"Dalmatian illustrative breed portrait"})).toBeTruthy();
  });
});
