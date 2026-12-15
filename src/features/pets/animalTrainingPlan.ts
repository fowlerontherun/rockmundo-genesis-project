import type { PetSpecies } from "./catalog";
import { ANIMAL_SKILL_PLAN } from "./animalSkillPlan";

/** Fictional activity design only. No booking, rewards, commands or live eligibility. */
export type TrainingActivityPlan={
  id:string;species:PetSpecies;name:string;description:string;
  focus:"confidence"|"bond"|"coordination";
  learningSkill:string;
  welfare:string;
};
export const ANIMAL_TRAINING_PLAN:readonly TrainingActivityPlan[]=[
  {id:"dog:reward-cues",species:"dog",name:"Reward-based cue practice",description:"Build confidence with simple, positive cues at the companion's pace.",focus:"confidence",learningSkill:"animal_dog_training",welfare:"Voluntary participation, rest and no punishment."},
  {id:"dog:scent-game",species:"dog",name:"Scent discovery",description:"Explore an optional scent-search game.",focus:"coordination",learningSkill:"animal_dog_training",welfare:"Safe environment and ability to disengage."},
  {id:"dog:gentle-agility",species:"dog",name:"Gentle agility",description:"Explore low-impact simulated obstacles.",focus:"coordination",learningSkill:"animal_dog_training",welfare:"Age, health and mobility suitability; no forced jumps."},
  {id:"cat:target-play",species:"cat",name:"Target play",description:"Reward voluntary interaction with a target.",focus:"confidence",learningSkill:"animal_behaviour",welfare:"No restraint or forced engagement."},
  {id:"cat:puzzle-explore",species:"cat",name:"Puzzle exploration",description:"Investigate a simple enrichment puzzle.",focus:"coordination",learningSkill:"animal_feline_care",welfare:"Optional participation, no food deprivation."},
  {id:"cat:quiet-bonding",species:"cat",name:"Quiet bonding",description:"Spend relaxed time together with space to retreat.",focus:"bond",learningSkill:"animal_feline_care",welfare:"Respect avoidance and rest signals."},
  {id:"rabbit:tunnel-explore",species:"rabbit",name:"Tunnel exploration",description:"Explore a safe ground-level environment.",focus:"confidence",learningSkill:"animal_small_animal_care",welfare:"Compatible companionship and safe retreat; no forced handling."},
  {id:"rabbit:forage-game",species:"rabbit",name:"Foraging enrichment",description:"Discover optional enrichment in the enclosure.",focus:"coordination",learningSkill:"animal_small_animal_care",welfare:"Normal nutrition maintained; compatible companionship."},
  {id:"rabbit:quiet-trust",species:"rabbit",name:"Quiet trust-building",description:"Allow voluntary approach in a familiar space.",focus:"bond",learningSkill:"animal_behaviour",welfare:"Ground-level interaction; no lifting or isolation."},
  {id:"guinea-pig:hideaway-explore",species:"guinea-pig",name:"Hideaway exploration",description:"Explore a familiar enclosure with safe hiding places.",focus:"confidence",learningSkill:"animal_small_animal_care",welfare:"Compatible companions and unrestricted retreat."},
  {id:"guinea-pig:forage-search",species:"guinea-pig",name:"Forage search",description:"Explore a simple simulated foraging activity.",focus:"coordination",learningSkill:"animal_small_animal_care",welfare:"Normal nutrition maintained; no food deprivation."},
  {id:"guinea-pig:patient-trust",species:"guinea-pig",name:"Patient trust-building",description:"Build familiarity through calm, voluntary interaction.",focus:"bond",learningSkill:"animal_behaviour",welfare:"No forced handling or separation from companions."},
  {id:"hamster:burrow-explore",species:"hamster",name:"Burrow exploration",description:"Investigate a familiar simulated burrowing environment.",focus:"confidence",learningSkill:"animal_small_animal_care",welfare:"Allow natural rest and species-appropriate separate housing."},
  {id:"hamster:forage-discovery",species:"hamster",name:"Forage discovery",description:"Explore a simple enclosure enrichment activity.",focus:"coordination",learningSkill:"animal_small_animal_care",welfare:"No food deprivation or waking a resting animal."},
  {id:"hamster:voluntary-interaction",species:"hamster",name:"Voluntary interaction",description:"Build familiarity through calm, optional ordinary play.",focus:"bond",learningSkill:"animal_behaviour",welfare:"No forced handling or shared Syrian hamster housing."},
];
export const TRAINING_FOCUS_LABELS={confidence:"Confidence",bond:"Owner bond",coordination:"Coordination (planned)"} as const;
export function getSpeciesTrainingPlan(species:PetSpecies):readonly TrainingActivityPlan[]{
  return ANIMAL_TRAINING_PLAN.filter(a=>a.species===species);
}
/** Explain proposed learning routes, not runtime authorization or XP. */
export function getTrainingLearningSkill(activity:TrainingActivityPlan){
  return ANIMAL_SKILL_PLAN.find(s=>s.slug===activity.learningSkill);
}
