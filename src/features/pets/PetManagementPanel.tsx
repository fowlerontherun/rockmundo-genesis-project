import { uiV2Class } from "@/config/uiV2";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { useRef,useState } from "react";
import { Card,CardHeader,CardTitle,CardDescription,CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { normalizePetName,prepareAdoptionRequest,petBreedLabel,canPerformPetCare,isPetMemorial,type AdoptionRequest,type OwnedPet,type PetCareAction } from "./petManagement";
import { PetBreedPortrait } from "./PetBreedPortrait";
import { PetIndividualPortrait,PetCoatDetails } from "./PetIndividualPortrait";
import { PetWelfareCard } from "./PetWelfareCard";
import { PetEnrichmentCard } from "./PetEnrichmentCard";
import { PetPersonalityDetails } from "./PetPersonalityDetails";
import { CompanionBenefitsCard } from "./CompanionBenefitsCard";
import { CareSkillProgressCard } from "./CareSkillProgressCard";
import type { CareSkillStatus } from "./careSkillStatus";
import type { CompanionBenefitStatus } from "./companionBenefits";
import { PetLifeDetails,PetMemorialGallery } from "./PetLifeDetails";

export type PetManagementProps={
  enabled:boolean;
  pets:OwnedPet[]|undefined;
  companionBenefit?:CompanionBenefitStatus;
  careSkillStatus?:CareSkillStatus;
  loading:boolean;
  failed:boolean;
  refresh:()=>unknown;
  reconcileBoarding?:()=>Promise<unknown>;
  performCare?:(request:{petId:string;action:PetCareAction})=>Promise<boolean>;
  adopt:(request:AdoptionRequest)=>Promise<unknown>;
  rename:(request:{petId:string;name:string})=>Promise<unknown>;
};
export function PetManagementPanel(props:PetManagementProps) {
  const [name,setName]=useState("");
  const [renaming,setRenaming]=useState<string|null>(null);
  const [newName,setNewName]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const request=useRef<AdoptionRequest|null>(null);
  const lock=useRef(false);
  const pilot="hamster:syrian";
  const ready=props.enabled&&!props.loading&&!props.failed&&props.pets!==undefined;
  const livingPets=props.pets?.filter(p=>!isPetMemorial(p));
  const memorials=props.pets?.filter(isPetMemorial)??[];
  async function adopt(){
    if(!ready||livingPets?.length!==0||lock.current||!normalizePetName(name)) return;
    lock.current=true;setBusy(true);setMessage("");
    try {
      request.current=prepareAdoptionRequest(request.current,pilot,name,()=>crypto.randomUUID());
      await props.adopt(request.current);
      request.current=null;setName("");setMessage("Adoption confirmed.");
    } catch {
      setMessage("Adoption could not be confirmed. Check My Pets or retry the same name.");
    } finally {lock.current=false;setBusy(false);}
  }
  async function rename(petId:string){
    const validated=normalizePetName(newName);
    if(!ready||!validated||lock.current||!livingPets?.some(p=>p.id===petId)) return;
    lock.current=true;setBusy(true);setMessage("");
    try {await props.rename({petId,name:validated});setRenaming(null);setMessage("Name updated.");}
    catch {setMessage("Name change could not be confirmed. Refresh and try again.");}
    finally {lock.current=false;setBusy(false);}
  }
  async function reconcileBoarding(){
    if(!ready||lock.current||!props.reconcileBoarding) return;
    lock.current=true;setBusy(true);setMessage("");
    try {await props.reconcileBoarding();setMessage("Boarding arrangements updated.");}
    catch {setMessage("Boarding could not be confirmed. Refresh and retry.");}
    finally {lock.current=false;setBusy(false);}
  }
  async function careForPet(petId:string,action:PetCareAction){
    const pet=livingPets?.find(p=>p.id===petId);
    if(!ready||!pet||!canPerformPetCare(pet,action)||lock.current||!props.performCare) return;
    lock.current=true;setBusy(true);setMessage("");
    try {
      const applied=await props.performCare({petId,action});
      setMessage(applied?(action==="feed"?"Pet fed.":action==="play"?"Play session completed.":"Wellness check recorded."):"Care is on cooldown. Check the updated statistics.");
    } catch {setMessage("Care could not be confirmed. Refresh and retry.");}
    finally {lock.current=false;setBusy(false);}
  }
  return <Card>
    <CardHeader className={uiV2Class && "relative isolate overflow-hidden rounded-t-lg bg-black text-white"}>
      {uiV2Class && <ArtworkImage scene="pets" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35"/>}
      <CardTitle>My Pets</CardTitle><CardDescription>{props.enabled?"Manage your character's companions.":"Admin preview — live adoption and management are not enabled."}</CardDescription>
      {uiV2Class && ready && <p className="text-xs font-semibold text-primary">{livingPets?.length} living · {memorials.length} remembered</p>}</CardHeader>
    <CardContent className="space-y-4">
      {!props.enabled ? <p>Pet ownership will be available after database and welfare verification.</p>
        : props.loading ? <p role="status">Loading your pets…</p>
        : props.failed ? <div role="alert"><p>Unable to load your pets. No changes can be made.</p><Button onClick={()=>void props.refresh()}>Retry</Button></div>
        : ready && livingPets?.length===0 ? <p>You do not have a living companion.</p>
        : ready && <ul className="space-y-2">{livingPets?.map(p=><li className="space-y-3 rounded-xl border border-border/70 bg-card p-4" key={p.id}>
          <div className="flex flex-wrap items-center gap-4"><PetIndividualPortrait pet={p} className="max-w-28 shrink-0"/><div className="min-w-0"><p className="text-lg font-semibold break-words">{p.name}</p><p className="text-sm text-muted-foreground">{petBreedLabel(p.breed_id)}</p><PetCoatDetails pet={p}/><PetPersonalityDetails pet={p}/></div></div>
          <p className="text-sm" role="status">{p.care_status==="approved_home"?"Approved accommodation":p.care_status==="temporary_care_required"?"Temporary care required — your pet remains yours.":p.care_status==="temporary_boarding"?"In emergency boarding — no charge.":p.care_status==="return_home_available"?"Approved home available — arrange return.":"Care status unavailable — refresh to check."}</p>
          {props.reconcileBoarding&&(p.care_status==="temporary_care_required"||p.care_status==="return_home_available")&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>void reconcileBoarding()}>{p.care_status==="return_home_available"?"Return home":"Arrange free emergency boarding"}</Button>}
          <PetLifeDetails pet={p}/>
          <PetWelfareCard pet={p} busy={busy} onCare={props.performCare?action=>void careForPet(p.id,action):undefined}/>
          {p.breed_id==="hamster:syrian"&&<PetEnrichmentCard training={p.enrichment}/>}
          {renaming===p.id ? <form className="space-y-2" onSubmit={e=>{e.preventDefault();void rename(p.id);}}>
            <label className="block text-sm">New name<input className="block min-h-11 w-full rounded-lg border bg-background p-2" value={newName} onChange={e=>setNewName(e.target.value)} disabled={busy}/></label>
            <Button type="submit" disabled={busy||!normalizePetName(newName)}>Save name</Button>{" "}
            <Button type="button" variant="outline" disabled={busy} onClick={()=>setRenaming(null)}>Cancel</Button>
          </form>:<Button size="sm" variant="outline" disabled={busy} onClick={()=>{setNewName(p.name);setRenaming(p.id);}}>Rename</Button>}
        </li>)}</ul>}
      {ready&&((livingPets?.length??0)>0||props.companionBenefit?.last_reward)&&<CompanionBenefitsCard benefit={props.companionBenefit}/>}
      {ready&&((livingPets?.length??0)>0||props.careSkillStatus?.skills.some(s=>s.progress!==null))&&<CareSkillProgressCard data={props.careSkillStatus}/>}
      {ready&&<PetMemorialGallery pets={memorials}/>}
      <form className="space-y-3 rounded-xl border border-border/70 p-4" onSubmit={e=>{e.preventDefault();void adopt();}}>
        <h3 className="font-medium">Adopt a pet</h3>
        <PetBreedPortrait breedId={pilot} className="max-w-28"/>
        <p className="text-sm text-muted-foreground">Initial pilot: Syrian hamster. Your companion’s individual coat and personality are assigned at adoption. Server approval and available housing capacity are required.</p>
        <label className="block text-sm">Pet name<input className="block min-h-11 w-full rounded-lg border bg-background p-2" value={name} onChange={e=>setName(e.target.value)} disabled={!ready||busy||livingPets?.length!==0}/></label>
        <Button type="submit" disabled={!ready||busy||livingPets?.length!==0||!normalizePetName(name)}>Adopt Syrian hamster</Button>
      </form>
      {message&&<p role="status">{message}</p>}
    </CardContent>
  </Card>;
}
