import { cleanup,render,screen,fireEvent } from "@testing-library/react";
import { afterEach,describe,expect,it } from "vitest";
import { PET_BREEDS } from "./catalog";
import { RabbitPortrait } from "./RabbitPortrait";
import { PetCataloguePreview } from "./PetCataloguePreview";
import { RABBIT_COAT_PREVIEWS,getRabbitCoatPreview } from "./rabbitCoatPreviews";

afterEach(cleanup);
describe("rabbit coat catalogue previews",()=>{
  it("renders seven breed examples and twenty-eight additional distinct coat variants",()=>{
    const breeds=PET_BREEDS.filter(b=>b.species==="rabbit");
    const variants=["",...Object.keys(RABBIT_COAT_PREVIEWS)];
    const {container}=render(<>{breeds.flatMap(b=>variants.map(v=><RabbitPortrait key={b.id+v} breedId={b.id} name={b.name} previewCoat={v}/>))}</>);
    const svgs=Array.from(container.querySelectorAll("svg"));
    expect(svgs).toHaveLength(35);
    expect(new Set(svgs.map(svg=>svg.innerHTML)).size).toBe(35);
    expect(container.querySelector("image")).toBeNull();
  });
  it("preserves the English Spot white body and Dutch white markings",()=>{
    const {container}=render(<><RabbitPortrait breedId="rabbit:english-spot" name="English Spot" previewCoat="blue"/><RabbitPortrait breedId="rabbit:dutch" name="Dutch Rabbit" previewCoat="chocolate"/></>);
    const [spot,dutch]=Array.from(container.querySelectorAll("svg"));
    expect(spot.querySelector('path[fill="#faf1e5"]')).toBeTruthy();
    expect(spot.querySelector('g[fill="#60798c"]')).toBeTruthy();
    expect(dutch.querySelector('path[fill="#fff3e5"]')).toBeTruthy();
    expect(dutch.querySelector('path[fill="#795442"]')).toBeTruthy();
  });
  it("rejects unknown preview identifiers",()=>{
    expect(getRabbitCoatPreview("__proto__")).toBeUndefined();
    expect(getRabbitCoatPreview("unknown")).toBeUndefined();
    render(<RabbitPortrait breedId="rabbit:mini-rex" name="Mini Rex" previewCoat="unknown"/>);
    expect(screen.getByRole("img",{name:"Mini Rex illustrative breed portrait"})).toBeTruthy();
  });
  it("lets admins select and reset previews independently without enabling adoption",()=>{
    render(<PetCataloguePreview housing="unknown"/>);
    fireEvent.click(screen.getByRole("button",{name:"Rabbits"}));
    fireEvent.change(screen.getByLabelText("Preview coat — Mini Rex"),{target:{value:"blue"}});
    expect(screen.getByRole("img",{name:"Mini Rex — Blue-grey coat preview"})).toBeTruthy();
    expect(screen.getByRole("img",{name:"Rex illustrative breed portrait"})).toBeTruthy();
    expect(screen.getAllByText("Not available for adoption")).toHaveLength(7);
    fireEvent.change(screen.getByLabelText("Preview coat — Mini Rex"),{target:{value:""}});
    expect(screen.getByRole("img",{name:"Mini Rex illustrative breed portrait"})).toBeTruthy();
  });
});
