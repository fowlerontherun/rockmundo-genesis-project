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
  it("renders distinct rabbit portraits for all seven catalogue breeds",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="rabbit");
    expect(breeds).toHaveLength(7);
    const {container}=render(<>{breeds.map(b=><PetBreedPortrait key={b.id} breedId={b.id}/>)}</>);
    expect(screen.getAllByRole("img")).toHaveLength(7);
    for(const b of breeds) expect(screen.getByRole("img",{name:b.name+" illustrative breed portrait"})).toBeTruthy();
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(new Set(svgs.map(s=>s.querySelector("path")?.getAttribute("d"))).size).toBe(7);
    expect(container.querySelector("image")).toBeNull();
  });
  it("displays rabbit portraits and keeps adoption unavailable",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:/rabbit/i}));
    expect(screen.getAllByRole("img")).toHaveLength(7);
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(7);
    fireEvent.change(screen.getByLabelText("Find a breed"),{target:{value:"Flemish"}});
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img",{name:"Flemish Giant illustrative breed portrait"})).toBeTruthy();
  });
  it("renders fourteen distinct cat breed illustrations",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="cat");
    expect(breeds).toHaveLength(14);
    const {container}=render(<>{breeds.map(b=><PetBreedPortrait key={b.id} breedId={b.id}/>)}</>);
    expect(screen.getAllByRole("img")).toHaveLength(14);
    for(const b of breeds) expect(screen.getByRole("img",{name:b.name+" illustrative breed portrait"})).toBeTruthy();
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(new Set(svgs.map(s=>s.innerHTML)).size).toBe(14);
    expect(new Set(svgs.map(s=>s.querySelectorAll("path")[2]?.getAttribute("d"))).size).toBe(14);
    expect(container.querySelector("image")).toBeNull();
  });
  it("displays cat portraits and keeps adoption unavailable",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:/^cats?$/i}));
    expect(screen.getAllByRole("img")).toHaveLength(14);
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(14);
    fireEvent.change(screen.getByLabelText("Find a breed"),{target:{value:"Maine Coon"}});
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img",{name:"Maine Coon illustrative breed portrait"})).toBeTruthy();
  });
  it("renders twenty distinct dog breed illustrations",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="dog");
    expect(breeds).toHaveLength(20);
    const {container}=render(<>{breeds.map(b=><PetBreedPortrait key={b.id} breedId={b.id}/>)}</>);
    expect(screen.getAllByRole("img")).toHaveLength(20);
    for(const b of breeds) expect(screen.getByRole("img",{name:b.name+" illustrative breed portrait"})).toBeTruthy();
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(new Set(svgs.map(s=>s.innerHTML)).size).toBe(20);
    expect(new Set(svgs.map(s=>s.querySelector("path")?.getAttribute("d"))).size).toBe(20);
    expect(container.querySelector("image")).toBeNull();
  });
  it("displays all dog portraits and keeps adoption unavailable",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:/^dogs?$/i}));
    expect(screen.getAllByRole("img")).toHaveLength(20);
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(20);
    fireEvent.change(screen.getByLabelText("Find a breed"),{target:{value:"Dalmatian"}});
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img",{name:"Dalmatian illustrative breed portrait"})).toBeTruthy();
  });
  it("has one distinct local image for every catalogue entry",()=>{
    expect(PET_BREEDS.every(b=>hasPetBreedPortrait(b.id))).toBe(true);
    const {container}=render(<>{PET_BREEDS.map(b=><PetBreedPortrait key={b.id} breedId={b.id}/>)}</>);
    expect(screen.getAllByRole("img")).toHaveLength(50);
    expect(new Set(Array.from(container.querySelectorAll("svg")).map(s=>s.innerHTML)).size).toBe(50);
    expect(screen.queryByText("Portrait pending")).toBeNull();
  });
  it("does not misrepresent unsupported or unknown breeds",()=>{
    expect(PET_BREEDS.filter(b=>hasPetBreedPortrait(b.id))).toHaveLength(50);
    expect(hasPetBreedPortrait("__proto__")).toBe(false);
    render(<><PetBreedPortrait breedId="dog:unknown"/><PetBreedPortrait breedId="not-a-breed"/></>);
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
