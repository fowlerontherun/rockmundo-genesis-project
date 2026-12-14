/** Proposed animal skill definitions; preview only until canonical DB/XP certification.
 * Slugs are stable candidate skill_definitions identifiers, not a new XP ledger.
 */
export type AnimalSkillRoute="course"|"book"|"video"|"mentor"|"pet-care"|"training"|"breeding"|"specialist-practice";
export type AnimalSkillStage="foundation"|"specialisation"|"advanced"|"future";
export type AnimalSkillPlan={slug:string;name:string;stage:AnimalSkillStage;description:string;prerequisites:readonly {slug:string;level:number}[];routes:readonly AnimalSkillRoute[]};
export const ANIMAL_SKILL_PLAN:readonly AnimalSkillPlan[]=[
  {slug:"animal_basic_care",name:"Basic Animal Care",stage:"foundation",description:"Understand everyday welfare, safe accommodation and responsible companionship.",prerequisites:[],routes:["course","book","video","pet-care"]},
  {slug:"animal_nutrition",name:"Animal Nutrition",stage:"foundation",description:"Learn appropriate feeding routines and nutrition for each species.",prerequisites:[{slug:"animal_basic_care",level:5}],routes:["course","book","pet-care"]},
  {slug:"animal_behaviour",name:"Animal Behaviour",stage:"foundation",description:"Recognise animal signals and develop positive, patient interactions.",prerequisites:[{slug:"animal_basic_care",level:5}],routes:["course","video","mentor","training"]},
  {slug:"animal_small_animal_care",name:"Small Animal Care",stage:"specialisation",description:"Develop welfare knowledge for hamsters, rabbits and guinea pigs.",prerequisites:[{slug:"animal_basic_care",level:10},{slug:"animal_nutrition",level:5}],routes:["course","book","pet-care"]},
  {slug:"animal_dog_training",name:"Dog Training",stage:"specialisation",description:"Build positive training routines, reliable commands and canine confidence.",prerequisites:[{slug:"animal_behaviour",level:10}],routes:["course","mentor","training"]},
  {slug:"animal_feline_care",name:"Feline Care",stage:"specialisation",description:"Understand feline enrichment, care and handling.",prerequisites:[{slug:"animal_basic_care",level:10},{slug:"animal_behaviour",level:5}],routes:["course","book","pet-care"]},
  {slug:"animal_grooming",name:"Animal Grooming",stage:"specialisation",description:"Maintain coats and learn species-appropriate grooming routines.",prerequisites:[{slug:"animal_basic_care",level:10}],routes:["course","mentor","specialist-practice"]},
  {slug:"animal_handling",name:"Animal Handling",stage:"specialisation",description:"Learn calm, humane and safe handling for different animals.",prerequisites:[{slug:"animal_behaviour",level:10}],routes:["course","mentor","training"]},
  {slug:"animal_first_aid",name:"Animal First Aid",stage:"specialisation",description:"Recognise simulated welfare concerns and arrange appropriate veterinary care.",prerequisites:[{slug:"animal_basic_care",level:15}],routes:["course","book","mentor"]},
  {slug:"animal_genetics",name:"Animal Genetics",stage:"advanced",description:"Understand inherited characteristics and responsible pairing constraints.",prerequisites:[{slug:"animal_behaviour",level:15},{slug:"animal_nutrition",level:10}],routes:["course","book","mentor"]},
  {slug:"animal_breeding",name:"Animal Breeding",stage:"advanced",description:"Plan welfare-first breeding, capacity and recovery requirements.",prerequisites:[{slug:"animal_genetics",level:15},{slug:"animal_first_aid",level:10},{slug:"animal_handling",level:10}],routes:["course","mentor","breeding"]},
  {slug:"animal_veterinary_science",name:"Veterinary Science",stage:"advanced",description:"Develop in-game veterinary knowledge for future professional services.",prerequisites:[{slug:"animal_first_aid",level:20},{slug:"animal_nutrition",level:20}],routes:["course","book","mentor","specialist-practice"]},
  {slug:"animal_equine_care",name:"Equine Care",stage:"future",description:"Learn horse welfare and stable management after horses are introduced.",prerequisites:[{slug:"animal_handling",level:15},{slug:"animal_nutrition",level:10}],routes:["course","mentor","pet-care"]},
  {slug:"animal_horse_riding",name:"Horse Riding",stage:"future",description:"Develop riding skills after equine ownership is available.",prerequisites:[{slug:"animal_equine_care",level:10}],routes:["course","mentor","training"]},
  {slug:"animal_exotic_care",name:"Exotic Animal Care",stage:"future",description:"Learn specialised environments and enrichment for future exotic species.",prerequisites:[{slug:"animal_basic_care",level:15},{slug:"animal_nutrition",level:15}],routes:["course","book","mentor"]},
  {slug:"animal_aquarium_management",name:"Aquarium Management",stage:"future",description:"Learn water quality and aquarium welfare when fish are introduced.",prerequisites:[{slug:"animal_basic_care",level:10}],routes:["course","book","specialist-practice"]},
];
export const ANIMAL_SKILL_STAGE_LABELS:Record<AnimalSkillStage,string>={foundation:"Foundations",specialisation:"Specialisations",advanced:"Advanced skills",future:"Future species"};
export const ANIMAL_SKILL_ROUTE_LABELS:Record<AnimalSkillRoute,string>={course:"Courses",book:"Books",video:"Videos",mentor:"Mentors","pet-care":"Pet care",training:"Training",breeding:"Breeding","specialist-practice":"Specialist practice"};
/** Preview a proposed route, not authorisation to learn or award XP. */
export function missingAnimalSkillPrerequisites(skill:AnimalSkillPlan,levels:Readonly<Record<string,number>>){
  return skill.prerequisites.filter(req=>{
    const value=Object.prototype.hasOwnProperty.call(levels,req.slug)?levels[req.slug]:undefined;
    return typeof value!=="number"||!Number.isFinite(value)||value<req.level;
  });
}
