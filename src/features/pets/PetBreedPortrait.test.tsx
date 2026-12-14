import { cleanup,render,screen,fireEvent } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { PetBreedPortrait,hasPetBreedPortrait } from "./PetBreedPortrait";
import { PetCataloguePreview } from "./PetCataloguePreview";

afterEach(cleanup);

describe("pet breed portraits",()=>{
  it("renders four distinct local vector illustrations with accessible breed names",()=>{
    const hamsters=PET_BREEDS.filter(b=>b.species==="hamster");
    expect(hamsters).toHaveLength(4);
    const {container}=render(<>{hamsters.map(b=><PetBreedPortrait key={b.id} breedId={b.id}/>)}</>);
    const images=screen.getAllByRole("img");
    expect(images).toHaveLength(4);
    for(const b of hamsters) expect(screen.getByRole("img",{name:b.name+" illustrative breed portrait"})).toBeTruthy();
    expect(new Set(Array.from(container.querySelectorAll("svg")).map(svg=>svg.innerHTML)).size).toBe(4);
    expect(container.querySelector("image")).toBeNull();
  });
  it("renders unique guinea pig silhouettes and coat details",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="guinea-pig");
    expect(breeds).toHaveLength(5);
    const {container}=render(<>{breeds.map(b=><PetBreedPortrait key={b.id} breedId={b.id}/>)}</>);
    for(const b of breeds) expect(screen.getByRole("img",{name:b.name+" illustrative breed portrait"})).toBeTruthy();
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(5);
    expect(new Set(svgs.map(s=>s.querySelector("path")?.getAttribute("d"))).size).toBe(5);
    expect(container.querySelector("image")).toBeNull();
  });
  it("displays guinea pig portraits without enabling their adoption",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:/guinea pig/i}));
    expect(screen.getAllByRole("img")).toHaveLength(5);
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(5);
  });
  it("does not misrepresent unsupported or unknown breeds",()=>{
    expect(PET_BREEDS.filter(b=>hasPetBreedPortrait(b.id))).toHaveLength(9);
    expect(hasPetBreedPortrait("__proto__")).toBe(false);
    render(<><PetBreedPortrait breedId="dog:labrador"/><PetBreedPortrait breedId="not-a-breed"/></>);
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.getAllByText("Portrait pending")).toHaveLength(2);
  });
  it("shows breed illustrations when browsing the hamster catalogue",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:/hamster/i}));
    expect(screen.getAllByRole("img")).toHaveLength(4);
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(4);
    fireEvent.change(screen.getByLabelText("Find a breed"),{target:{value:"Syrian"}});
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img",{name:"Syrian Hamster illustrative breed portrait"})).toBeTruthy();
  });
});
