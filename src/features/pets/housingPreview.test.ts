import { describe,it,expect } from "vitest";
import { assessPetHousingPreview } from "./housingPreview";
import type { PlayerProperty, PlayerRental } from "@/hooks/useHousing";
const home = {country:"UK",is_primary:true,is_rented_out:false,housing_types:{is_active:true}} as PlayerProperty;
const rental = {country:"UK",status:"active",ended_at:null,rental_types:{id:"rental"}} as PlayerRental;
const base = {country:"UK",properties:[],rental:null,pending:false,failed:false};
describe("pet housing discovery preview",()=>{
  it("never grants eligibility even for confirmed accommodation",()=>{
    expect(assessPetHousingPreview({...base,properties:[home]})).toBe("review-required");
    expect(assessPetHousingPreview({...base,rental})).toBe("review-required");
  });
  it("excludes rented-out, non-primary, foreign and inactive properties",()=>{
    for(const p of [{...home,is_rented_out:true},{...home,is_primary:false},{...home,country:"France"},{...home,housing_types:{...home.housing_types!,is_active:false}}]){
      expect(assessPetHousingPreview({...base,properties:[p]})).toBe("no-home");
    }
  });
  it("excludes ended or foreign rentals and missing joined data",()=>{
    for(const r of [{...rental,status:"ended"},{...rental,ended_at:"2026-01-01"},{...rental,country:"France"},{...rental,rental_types:undefined}]){
      expect(assessPetHousingPreview({...base,rental:r})).toBe("no-home");
    }
  });
  it("fails closed on pending, failed or missing data",()=>{
    for(const override of [{pending:true},{failed:true},{country:null},{properties:undefined},{rental:undefined}]){
      expect(assessPetHousingPreview({...base,properties:[home],...override})).toBe("unknown");
    }
  });
});
