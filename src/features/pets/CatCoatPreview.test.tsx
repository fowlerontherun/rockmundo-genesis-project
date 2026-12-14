import { cleanup,render,screen,fireEvent } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { CatPortrait } from "./CatPortrait";
import { PetCataloguePreview } from "./PetCataloguePreview";
import { catCoatOptions,getCatCoatPreview } from "./catCoatPreviews";

afterEach(cleanup);
describe("cat coat catalogue previews",()=>{
  it("renders fourteen breed examples and fifty-six additional distinct variants",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="cat");
    for(const b of breeds)expect(Object.keys(catCoatOptions(b.id))).toHaveLength(4);
    const {container}=render(<>{breeds.flatMap(b=>["",...Object.keys(catCoatOptions(b.id))].map(v=><CatPortrait key={b.id+":"+v} breedId={b.id} name={b.name} previewCoat={v}/>))}</>);
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(70);
    expect(new Set(svgs.map(svg=>svg.innerHTML)).size).toBe(70);
    expect(container.querySelector("image")).toBeNull();
  });
  it("preserves point colours, Birman white mittens and breed-specific restrictions",()=>{
    const {container}=render(<><CatPortrait breedId="cat:siamese" name="Siamese" previewCoat="blue"/><CatPortrait breedId="cat:birman" name="Birman" previewCoat="lilac"/></>);
    const [siamese,birman]=Array.from(container.querySelectorAll("svg"));
    expect(siamese.querySelector('path[fill="#617183"]')).toBeTruthy();
    expect(siamese.querySelector('path[fill="#55a9d1"]')).toBeTruthy();
    expect(birman.querySelectorAll('ellipse[cy="123"][fill="#fff5e6"]')).toHaveLength(2);
    expect(getCatCoatPreview("cat:russian-blue","ginger")).toBeUndefined();
    expect(getCatCoatPreview("cat:siamese","cream")).toBeUndefined();
    expect(getCatCoatPreview("cat:siamese","__proto__")).toBeUndefined();
    expect(Object.keys(catCoatOptions("unknown"))).toHaveLength(0);
  });
  it("lets admins preview and reset colours independently without enabling adoption",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:"Cats"}));
    fireEvent.change(screen.getByLabelText("Preview coat — Siamese"),{target:{value:"blue"}});
    expect(screen.getByRole("img",{name:"Siamese — Blue point coat preview"})).toBeTruthy();
    expect(screen.getByRole("img",{name:"Birman illustrative breed portrait"})).toBeTruthy();
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(14);
    fireEvent.change(screen.getByLabelText("Preview coat — Siamese"),{target:{value:""}});
    expect(screen.getByRole("img",{name:"Siamese illustrative breed portrait"})).toBeTruthy();
  });
});
