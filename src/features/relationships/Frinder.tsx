import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { asAny } from "@/lib/type-helpers";

type Card = {
  id: string; name: string; age: number; interest: string;
  matched: boolean; choice: "like" | "pass" | null;
  mine: string | null; theirs: string | null;
};
type Session = { joined?: boolean; unavailable?: boolean; interest?: string; cards?: Card[] };
type Command = { action: string; target?: string; value?: string };

export function Frinder({ profileId }: { profileId: string }) {
  const [players, setPlayers] = useState(false);
  return <>
    <div className="mb-4 flex justify-center gap-2">
      <Button aria-pressed={!players} variant={players ? "outline" : "default"} onClick={() => setPlayers(false)}>NPCs</Button>
      <Button aria-pressed={players} variant={players ? "default" : "outline"} onClick={() => setPlayers(true)}>Players</Button>
    </div>
    {players ? <PlayerDeck key={profileId} profileId={profileId}/> : <NpcDeck profileId={profileId}/>}
  </>;
}

function PlayerDeck({ profileId }: { profileId: string }) {
  const client = useQueryClient();
  const key = ["frinder", profileId];
  const [section, setSection] = useState("Discover");
  const [adult, setAdult] = useState(false);
  const [interest, setInterest] = useState("Gigs");
  async function session({action, target, value}: Command): Promise<Session> {
    const {data,error} = await supabase.rpc(asAny("frinder_session"), asAny({
      p_actor: profileId, p_action: action, p_target: target ?? null, p_value: value ?? null
    }));
    if (error) throw error;
    return data as unknown as Session;
  }
  const query = useQuery({queryKey:key, queryFn:()=>session({action:"read"}), retry:false,
    staleTime:0, gcTime:0, refetchInterval:30000});
  const change = useMutation({
    mutationFn:session,
    onMutate:async()=>{await client.cancelQueries({queryKey:key});},
    onSuccess:(data, cmd)=>{
      client.setQueryData(key,data);
      if (cmd.action==="leave") { setAdult(false); setSection("Discover"); }
      if (cmd.action==="like" && data.cards?.some(c=>c.id===cmd.target && c.matched)) setSection("Matches");
    },
    onSettled:()=>client.invalidateQueries({queryKey:key})
  });
  const state=query.data;
  const cards=(state?.cards ?? []).filter(c=>section==="Matches" ? c.matched :
    section==="Sent" ? c.choice==="like" && !c.matched : section==="Passed" ? c.choice==="pass" : !c.choice);
  const interests=["Gigs","Quiet nights","Travel"];
  const send=(action:string,target?:string,value?:string)=>change.mutate({action,target,value});
  if(query.isError) return <div>Player discovery unavailable. <Button onClick={()=>query.refetch()}>Retry</Button></div>;
  if(!state) return <p>Checking Frinder membership…</p>;
  return <fieldset disabled={change.isPending} className="mx-auto min-w-0 max-w-md space-y-4">
    <h2 className="text-2xl font-bold">Frinder · Players</h2>
    {change.isError && <p role="alert">Couldn’t save this change. Check the current profile and retry.</p>}
    {state.unavailable ? <p>Only active adult characters can use discovery.</p> : !state.joined ? <>
      <p>Other members will see your character’s display name, age and preferred activity. Likes stay private until mutual.</p>
      <label className="block">Favourite activity
        <select className="ml-2 rounded border bg-background p-2" value={interest} onChange={e=>setInterest(e.target.value)}>
          {interests.map(x=><option key={x}>{x}</option>)}
        </select>
      </label>
      <label className="block"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/> I am 18 or older and want this character to appear in Frinder.</label>
      <Button disabled={!adult} onClick={()=>send("join_adult",undefined,interest)}>Join discovery</Button>
    </> : <>
      <p className="text-sm">Your preference · {state.interest}. Shared interests appear first.</p>
      <div className="flex flex-wrap gap-2">{["Discover","Matches","Sent","Passed"].map(x=>
        <Button key={x} size="sm" variant={section===x?"default":"outline"} onClick={()=>setSection(x)}>{x}</Button>)}</div>
      {!cards.length && <p className="text-muted-foreground">No profiles here yet.</p>}
      {cards.map(c=><article key={c.id} className="space-y-3 rounded-2xl border bg-gradient-to-br from-pink-500/10 to-purple-500/10 p-4">
        <h3 className="break-words text-lg font-semibold">{c.name}, {c.age}</h3>
        <p>{c.interest}{c.interest===state.interest && " · Shared interest"}</p>
        <div className="flex flex-wrap gap-2">
          {c.matched ? <>
            <p className="w-full" aria-live="polite">{c.mine && c.mine===c.theirs ? "You both chose "+c.mine+"! No booking has been made." :
              c.theirs ? c.name+" suggests "+c.theirs : "Suggest a first date"}</p>
            {["Coffee","Live gig","Walk"].map(x=><Button size="sm" variant={c.mine===x?"default":"outline"} key={x}
              onClick={()=>send("date",c.id,x)}>{x}</Button>)}
            {c.mine && <Button size="sm" variant="ghost" onClick={()=>send("cancel_date",c.id)}>Withdraw suggestion</Button>}
            <RomanceConsent profileId={profileId} target={c.id} agreed={!!c.mine && c.mine===c.theirs} date={c.mine} busy={change.isPending}/>
          </> : c.choice ? <Button onClick={()=>send("withdraw",c.id)}>{c.choice==="like"?"Withdraw like":"Undo pass"}</Button> :
            <><Button variant="outline" onClick={()=>send("pass",c.id)}>Pass</Button><Button onClick={()=>send("like",c.id)}>Like</Button></>}
          <Button variant="ghost" onClick={()=>{if(window.confirm("Hide both profiles from each other and clear any match?")) send("hide",c.id);}}>
            {c.matched?"Unmatch and hide":"Hide"}
          </Button>
        </div>
      </article>)}
    </>}
    {(state.joined || state.unavailable) && <Button variant="outline" onClick={()=>{
      if(window.confirm("Leave Frinder and erase all likes, matches, hidden choices and date suggestions for this character?")) send("leave");
    }}>Leave player discovery</Button>}
  </fieldset>;
}

import { useState } from "react";
import { Heart, Music } from "lucide-react";
import { Button } from "@/components/ui/button";

const people = [
  ["Maya", 29, "Session drummer", "Music", "I collect backstage passes and always pack a spare pair of sticks.", "Touring together", "Our recording schedules might clash."],
  ["Eli", 32, "Baker", "Outside music", "Early mornings, long walks and a kitchen full of friends.", "Quiet days at home", "Late shows can mean missing breakfast together."],
  ["June", 34, "Sound engineer", "Music", "I love a tiny venue with a great sound desk. Sunday is for climbing.", "Studio time together", "I spend festival season on the road."],
  ["Sam", 27, "Veterinary nurse", "Outside music", "Two rescue dogs and room for one more. Looking for someone who wants a family.", "Family weekends", "My shifts make spontaneous trips difficult."],
  ["Alex", 30, "Jazz pianist", "Music", "Send me a melody and I’ll find the chords. I prefer small clubs to arenas.", "Writing duets", "Evenings are usually booked."],
  ["Nia", 31, "Illustrator", "Outside music", "I sketch every city I visit. My favourite dates start in a gallery.", "Flexible travel", "Deadlines sometimes take over the weekend."],
] as const;

type NpcResult = {
  next_stage?: 'exclusive' | 'engaged' | null; required_commitment?: number; eligible?: boolean; passion?: number;
  trait: string; grace: number; relief: number; missed: number;
  tension: number; can_call: boolean; call_at: string;
  score: number; stage: string | null; declined?: boolean; commitment: number;
  ready: boolean; next: string | null; last: string | null; gain: string | null;
};

function NpcDates({profileId, name}: {profileId: string; name: string}) {
  const options = ["Coffee", "Walk", "Live gig"];
  const [interest, setInterest] = useState("Coffee");
  const client = useQueryClient();
  const key = ["frinder-npc", profileId, name, interest];
  async function request(action: string, outing?: string) {
    const {data, error} = await supabase.rpc(asAny("frinder_npc"), asAny({
      p_actor: profileId, p_name: name, p_interest: interest, p_action: action, p_date: outing ?? null
    }));
    if (error) throw error;
    return data as unknown as NpcResult;
  }
  const query = useQuery({queryKey:key, queryFn:()=>request("read"), retry:false, gcTime:0,
    refetchInterval: q => q.state.data?.stage && q.state.data.stage !== "ended" ? 60000 : false});
  const change = useMutation({
    mutationFn:({action,outing}:{action:string;outing?:string})=>request(action,outing),
    onMutate:async()=>{await client.cancelQueries({queryKey:key});},
    onSuccess:data=>{
      client.setQueryData(key,data);
      client.invalidateQueries({queryKey:["romantic-relationships"]});
    },
    onError:()=>{void query.refetch();}
  });
  const result = query.data;
  if(query.isError) return <p>Dating requires an active adult character and a connection to Frinder. <Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></p>;
  if(!result) return <p>Checking compatibility…</p>;
  if(result.stage === "ended") return <p>This relationship has ended.</p>;
  const available = ["flirting","dating","exclusive","engaged","married"].includes(result.stage ?? "");
  return <fieldset disabled={change.isPending} className="space-y-3 border-t pt-4">
    <p className="font-medium">{result.score}% compatibility · {result.stage ?? "First impressions"}</p>
    <p className="text-sm text-muted-foreground">{result.trait} · Comfortable with {result.grace} days between calls or dates.</p>
    {!result.stage ? <>
      <p className="text-sm">Your ideal first date</p>
      <div className="flex flex-wrap gap-2">{options.map(x=>
        <Button key={x} size="sm" aria-pressed={interest===x} variant={interest===x?"default":"outline"}
          onClick={()=>setInterest(x)}>{x}</Button>)}</div>
      {result.declined ? <p>{name} prefers a different kind of date.</p> :
        <Button onClick={()=>change.mutate({action:"like"})}>Like {name}</Button>}
    </> : available ? <>
      <p className="text-sm">Commitment · {result.commitment}/100</p>
      <div className="space-y-2 rounded-lg border bg-background/60 p-3 text-sm">
        <p className="font-medium">Tension · {result.tension}/100</p>
        <p>{result.missed > 0
          ? `${name} would like to catch up. Time apart has added up to ${result.missed * 2} tension.`
          : "Each full day beyond the contact window adds 2 tension, up to 30 per gap."}</p>
        {result.can_call ? <Button size="sm" variant="outline" onClick={()=>change.mutate({action:"call"})}>
          Call {name} · Free
        </Button> : result.call_at && <p>Next call available {new Date(result.call_at).toLocaleString()}</p>}
        <p className="text-muted-foreground">Calls reset the contact window and reduce tension by up to {result.relief}. You can still go on a date today if one is available.</p>
      </div>
      {["dating","exclusive","engaged","married"].includes(result.stage ?? "") && <PartnerSupport married={result.stage==="married"} key={result.stage + ":" + result.commitment + ":" + result.tension} profileId={profileId} name={name}/>}
      {result.last && <p className="text-sm">Last date · {result.last} · +{result.gain} commitment</p>}
      {result.ready ? <>
        <p className="text-sm">Go on a date now. Free once every 24 hours with {name}.</p>
        <div className="flex flex-wrap gap-2">{options.map(outing=>
          <Button key={outing} size="sm" onClick={()=>change.mutate({action:"date",outing})}>{outing}</Button>)}</div>
      </> : result.next && <p className="text-sm">Next date available {new Date(result.next).toLocaleString()}</p>}
      {result.next_stage && <div className="space-y-2 rounded-lg border p-3 text-sm">
        <h4 className="font-semibold">{result.next_stage==="engaged"?"Engagement":"Exclusive relationship"}</h4>
        <p>Commitment {result.commitment}/{result.required_commitment} · Passion {result.passion ?? 0}/55</p>
        <p>Requires 65 compatibility, tension at most 25 and a date within 48 hours. Existing commitments must be resolved.</p>
        <Button size="sm" disabled={!result.eligible} onClick={()=>{if(window.confirm(result.next_stage==="engaged"?"Propose marriage to "+name+"?":"Ask "+name+" to become exclusive?")) change.mutate({action:"progress"});}}>{result.next_stage==="engaged"?"Propose marriage":"Ask to become exclusive"}</Button>
      </div>}
      {result.stage==="engaged" && <NpcWeddingPlanner profileId={profileId} name={name}/>}
      {result.stage==="married" ? <MarriageMilestones profileId={profileId} name={name}/> : <Button variant="ghost" onClick={()=>{
        if(window.confirm("End this relationship permanently? You cannot rematch this character.")) change.mutate({action:"end"});
      }}>End relationship</Button>}
    </> : result.stage==="married" ? <p role="status">Married to {name}. Married-life activities are not yet available here.</p> : <p>Manage this relationship in Romance.</p>}
    {change.isError && <p role="alert">Couldn’t save that action. Check the updated relationship and try again.</p>}
  </fieldset>;
}

function NpcDeck({ profileId }: { profileId: string }) {
  const key = "frinder:preview:v1:" + profileId;
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(list) ? list.filter(x => people.some(p => p[0] === x)) : [];
    } catch { return []; }
  });
  const [temporary, setTemporary] = useState(false);
  const [filter, setFilter] = useState("Everyone");
  const [index, setIndex] = useState(0);
  const deck = people.filter(p => filter === "Everyone" || filter === p[3] || (filter === "Saved" && saved.includes(p[0])));
  const person = deck[index % deck.length];
  const liked = person && saved.includes(person[0]);
  function toggle(name: string) {
    const next = saved.includes(name) ? saved.filter(x => x !== name) : [...saved, name];
    setSaved(next);
    try { localStorage.setItem(key, JSON.stringify(next)); setTemporary(false); }
    catch { setTemporary(true); }
  }
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h2 className="flex items-center gap-2 text-2xl font-bold"><Heart className="text-pink-500"/> Frinder <span className="text-xs text-muted-foreground">NPC dating</span></h2>
      <p className="text-sm text-muted-foreground">Saves stay on this browser. A mutual like starts a romance for your character.</p>
      <div className="flex flex-wrap gap-2">
        {["Everyone", "Music", "Outside music", "Saved"].map(item => (
          <Button key={item} size="sm" variant={filter === item ? "default" : "outline"} aria-pressed={filter === item}
            onClick={() => { setFilter(item); setIndex(0); }}>{item}{item === "Saved" && " · " + saved.length}</Button>
        ))}
      </div>
      {person ? (
        <article aria-live="polite" className="space-y-5 rounded-2xl border bg-gradient-to-br from-pink-500/10 to-purple-500/10 p-5">
          <div><h3 className="text-xl font-semibold">{person[0]}, {person[1]}</h3>
            <p className="flex items-center gap-2 text-sm">{person[3] === "Music" && <Music size={16}/>}{person[2]} · {person[3]}</p></div>
          <p>{person[4]}</p>
          <div className="space-y-1 text-sm"><p className="font-semibold">{person[5]}</p><p>{person[6]}</p></div>
          <div className="flex gap-2">
            <Button className="flex-1" variant="outline" disabled={deck.length < 2} onClick={() => setIndex(i => (i+1)%deck.length)}>Next profile</Button>
            <Button className="flex-1" aria-pressed={liked} onClick={() => toggle(person[0])}>{liked ? "Remove save" : "Save profile"}</Button>
          </div>
          <NpcDates key={profileId + person[0]} profileId={profileId} name={person[0]}/>
        </article>
      ) : <p>No saved profiles yet. Browse Everyone to find a favourite.</p>}
      {temporary && <p role="status">Browser storage unavailable. Changes will only last while this panel is open.</p>}
    </section>
  );
}

function PartnerSupport({profileId,name,married=false}:{profileId:string;name:string;married?:boolean}) {
  const key=["partner-support",profileId,name];
  const client=useQueryClient();
  async function request(claim:boolean,song?:string) {
    const {data,error}=await supabase.rpc(asAny("frinder_partner_support"),asAny({
      p_actor:profileId,p_name:name,p_claim:claim,p_song:song ?? null
    }));
    if(error) throw error;
    return data as unknown as {reason?:string; next?:string; songs?:{id:string;title:string}[]};
  }
  const query=useQuery({queryKey:key,queryFn:()=>request(false),retry:false,gcTime:0,refetchInterval:60000});
  const claim=useMutation({
    mutationFn:(song:string|null)=>request(true,song ?? undefined),
    onSuccess:data=>{
      client.setQueryData(key,data);
      if(data.next) for(const prefix of ["profile","game-data","songwriting-projects","songwriting"]) {
        void client.invalidateQueries({queryKey:[prefix]});
      }
    },
    onError:()=>{void query.refetch();}
  });
  const info=query.data;
  if(query.isError) return <Button variant="outline" onClick={()=>query.refetch()}>Retry partner support</Button>;
  if(!info) return <p>Checking partner support…</p>;
  const music=["Maya","June","Alex"].includes(name);
  return <fieldset disabled={claim.isPending} className="space-y-2 rounded-lg border p-3 text-sm">
    <h3 className="font-semibold">{music?"Write together":"Relax together"}</h3>
    <p>{music?`Add up to ${married?75:50} points each to music and lyrics. You finish the song yourself.`:`Restore up to ${married?15:10} energy and reduce stress by up to ${married?12:8}.`}</p>
    <p>One benefit every 24 hours across all NPC partners.</p>
    {info.reason ? <p role="status">{info.reason} {info.next && "Available "+new Date(info.next).toLocaleString()}</p> :
      music ? info.songs?.map(song=><Button key={song.id} className="w-full" size="sm" onClick={()=>claim.mutate(song.id)}>
        <span className="truncate">Write · {song.title || "Untitled"}</span>
      </Button>) : <Button size="sm" onClick={()=>claim.mutate(null)}>Relax with {name}</Button>}
    {claim.isError && <p role="alert">Couldn’t apply support. Check availability and retry.</p>}
  </fieldset>;
}

type ConsentStatus = {mine:boolean; theirs:boolean; agreed:boolean; romance_id:string|null; active:boolean|null};
function RomanceConsent({profileId,target,agreed,date,busy}:{profileId:string;target:string;agreed:boolean;date:string|null;busy:boolean}) {
  const client=useQueryClient();
  const key=["frinder-consent",profileId,target,date,agreed];
  const query=useQuery({queryKey:key,queryFn:async()=>{
    const {data,error}=await supabase.rpc(asAny("frinder_romance_status"),asAny({p_actor:profileId,p_target:target}));
    if(error) throw error;
    return data as unknown as ConsentStatus;
  },retry:false,staleTime:0,refetchInterval:15000});
  const change=useMutation({
    mutationFn:async(consent:boolean)=>{
      const {error}=await supabase.rpc(asAny("frinder_start_romance"),asAny({p_actor:profileId,p_target:target,p_consent:consent}));
      if(error) throw error;
    },
    onSettled:async()=>{
      await Promise.all([client.invalidateQueries({queryKey:["frinder-consent",profileId,target]}),
        client.invalidateQueries({queryKey:["romantic-relationships"]})]);
    }
  });
  const state=query.data;
  if(query.isError) return <div className="w-full text-sm" role="alert">Romance status unavailable. <Button size="sm" variant="outline" onClick={()=>query.refetch()}>Retry</Button></div>;
  if(!state) return <p className="w-full text-sm">Checking romantic interest…</p>;
  if(state.romance_id) return state.active ? <div className="w-full space-y-3"><SharedDate key={state.romance_id} profileId={profileId} romanceId={state.romance_id} busy={busy}/><RelationshipProgress key={state.romance_id} profileId={profileId} romanceId={state.romance_id} busy={busy}/></div> : <p className="w-full text-sm">A previous relationship exists.</p>;
  if(!agreed || !state.agreed) return <p className="w-full text-sm">Agree on a date activity before confirming romantic interest.</p>;
  return <div className="w-full space-y-2 rounded-lg border p-3 text-sm">
    <p role="status">{state.mine?"Your interest is confirmed. Waiting for mutual consent.":state.theirs?"Your match wants to begin an in-game romance.":"Would you like to start an in-game romance?"}</p>
    <p>This does not book or complete a date. Both characters must agree.</p>
    <Button size="sm" variant={state.mine?"outline":"default"} disabled={busy||change.isPending||query.isFetching}
      onClick={()=>change.mutate(!state.mine)}>{state.mine?"Withdraw interest":state.theirs?"Accept romantic invitation":"Confirm romantic interest"}</Button>
    {change.isError && <p role="alert">Could not update consent. Check the current match and try again.</p>}
  </div>;
}

type SharedDateStatus = {request_id:string|null;activity:string|null;mine:boolean|null;expires_at:string|null;next:string|null;completed:boolean;commitment:number;passion:number;tension:number};
function SharedDate({profileId,romanceId,busy}:{profileId:string;romanceId:string;busy:boolean}) {
  const client=useQueryClient();
  const key=["frinder-shared-date",profileId,romanceId];
  async function request(action:string,activity?:string,id?:string) {
    const {data,error}=await supabase.rpc(asAny("frinder_shared_date"),asAny({p_actor:profileId,p_romance:romanceId,p_action:action,p_activity:activity??null,p_request:id??null}));
    if(error) throw error;
    return data as unknown as SharedDateStatus;
  }
  const query=useQuery({queryKey:key,queryFn:()=>request("read"),retry:false,refetchInterval:30000});
  const change=useMutation({
    mutationFn:({action,activity,id}:{action:string;activity?:string;id?:string})=>request(action,activity,id),
    onMutate:async()=>{await client.cancelQueries({queryKey:key});},
    onSuccess:data=>{client.setQueryData(key,data);},
    onSettled:async()=>{await Promise.all([client.invalidateQueries({queryKey:key}),client.invalidateQueries({queryKey:["romantic-relationships"]}),client.invalidateQueries({queryKey:["frinder-stage",profileId,romanceId]})]);}
  });
  const state=query.data;
  if(query.isError) return <p className="w-full text-sm">Shared dates unavailable. <Button size="sm" onClick={()=>query.refetch()}>Retry</Button></p>;
  if(!state) return <p>Checking date availability…</p>;
  return <fieldset disabled={busy||change.isPending} className="w-full space-y-2 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">Shared dates</h4>
    <p>Commitment {state.commitment}/100 · Passion {state.passion}/100 · Tension {state.tension}/100</p>
    <p>Agree to a simulated date together. No venue booking or calendar reservation is made.</p>
    {state.request_id ? <>
      <p role="status">{state.mine?"You suggested":"Your partner suggested"} {state.activity}.</p>
      {state.expires_at && <p>Expires {new Date(state.expires_at).toLocaleString()}</p>}
      {!state.mine && <Button size="sm" onClick={()=>change.mutate({action:"accept",id:state.request_id!})}>Accept date</Button>}
      <Button size="sm" variant="outline" onClick={()=>change.mutate({action:"cancel",id:state.request_id!})}>{state.mine?"Withdraw invitation":"Decline date"}</Button>
    </> : state.next && Date.parse(state.next)>Date.now() ? <p>Next date available {new Date(state.next).toLocaleString()}</p> :
      <div className="flex flex-wrap gap-2">{["Coffee","Dinner","Live gig","Walk"].map(activity=><Button key={activity} size="sm" variant="outline" onClick={()=>change.mutate({action:"propose",activity})}>{activity}</Button>)}</div>}
    {change.isSuccess && change.data.completed && <p role="status">Shared date completed.</p>}
    {change.isError && <p role="alert">Could not update the invitation. Check the current status and retry.</p>}
  </fieldset>;
}

type ProgressStatus = {stage:string;next_stage:"dating"|"exclusive"|null;eligible:boolean;request_id:string|null;mine:boolean|null;expires_at:string|null;attraction:number};
function RelationshipProgress({profileId,romanceId,busy}:{profileId:string;romanceId:string;busy:boolean}) {
  const client=useQueryClient();
  const key=["frinder-stage",profileId,romanceId];
  async function request(action:string,id?:string) {
    const {data,error}=await supabase.rpc(asAny("frinder_progress_romance"),asAny({p_actor:profileId,p_romance:romanceId,p_action:action,p_request:id??null}));
    if(error) throw error;
    return data as unknown as ProgressStatus;
  }
  const query=useQuery({queryKey:key,queryFn:()=>request("read"),retry:false,refetchInterval:30000});
  const change=useMutation({
    mutationFn:({action,id}:{action:string;id?:string})=>request(action,id),
    onMutate:async()=>{await client.cancelQueries({queryKey:key});},
    onSuccess:data=>{client.setQueryData(key,data);},
    onSettled:async()=>{await Promise.all([client.invalidateQueries({queryKey:key}),client.invalidateQueries({queryKey:["romantic-relationships"]})]);}
  });
  const state=query.data;
  if(query.isError) return <div role="alert">Relationship progression unavailable. <Button size="sm" onClick={()=>query.refetch()}>Retry</Button></div>;
  if(!state) return <p>Checking relationship progression…</p>;
  return <fieldset disabled={busy||change.isPending} className="space-y-2 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">Relationship progression</h4>
    <p className="capitalize">Current stage: {state.stage.replaceAll("_"," ")}</p>
    <p>Attraction {state.attraction}/100</p>
    {state.next_stage && <p>{state.next_stage==="dating"?"Dating requires 10 commitment and a completed date.":"Exclusivity requires 60 commitment, attraction and passion, and no more than 25 tension."}</p>}
    {state.request_id ? <>
      <p role="status">{state.mine?"You proposed":"Your partner proposed"} {state.next_stage}.</p>
      {state.expires_at && <p>Expires {new Date(state.expires_at).toLocaleString()}</p>}
      {!state.mine && <Button size="sm" disabled={!state.eligible} onClick={()=>change.mutate({action:"accept",id:state.request_id!})}>Accept progression</Button>}
      <Button size="sm" variant="outline" onClick={()=>change.mutate({action:"cancel",id:state.request_id!})}>{state.mine?"Withdraw proposal":"Decline proposal"}</Button>
    </> : state.next_stage ? <Button size="sm" disabled={!state.eligible} onClick={()=>change.mutate({action:"propose"})}>{state.next_stage==="dating"?"Ask to start dating":"Ask to become exclusive"}</Button> : <p>No further progression currently available here.</p>}
    {change.isError && <p role="alert">Unable to progress. Check eligibility and existing commitments.</p>}
  </fieldset>;
}

type NpcWeddingPlan = {updated_at:string;tier:string;guest_count:number;estimated_cost_cents:number;ceremony_at:string};
function NpcWeddingPlanner({profileId,name}:{profileId:string;name:string}) {
  const client=useQueryClient();
  const key=["frinder-npc-wedding",profileId,name];
  const [tier,setTier]=useState("small");
  const [guests,setGuests]=useState("20");
  const [date,setDate]=useState("");
  async function request(action:string) {
    const {data,error}=await supabase.rpc(asAny("frinder_npc_wedding_plan"),asAny({
      p_actor:profileId,p_name:name,p_action:action,p_tier:action==="save"?tier:null,
      p_guests:action==="save"?Number(guests):null,p_at:action==="save"?new Date(date).toISOString():null
    }));
    if(error) throw error;
    return data as unknown as {plan:NpcWeddingPlan|null;planning_only:boolean};
  }
  const query=useQuery({queryKey:key,queryFn:()=>request("read"),retry:false});
  const change=useMutation({mutationFn:request,onMutate:async()=>{await client.cancelQueries({queryKey:key});},
    onSuccess:data=>{client.setQueryData(key,data);},onSettled:()=>client.invalidateQueries({queryKey:key})});
  const complete=useMutation({
    mutationFn:async(updatedAt:string)=>{
      const {data,error}=await supabase.rpc(asAny("frinder_complete_npc_wedding"),asAny({p_actor:profileId,p_name:name,p_expected_updated_at:updatedAt}));
      if(error) throw error;
      return data;
    },
    onSuccess:()=>{void client.invalidateQueries({queryKey:["frinder-npc",profileId,name]});void client.invalidateQueries({queryKey:["romantic-relationships"]});void client.invalidateQueries({queryKey:["profile"]});}
  });
  const tiers=[{id:"courthouse",label:"Courthouse",base:50000},{id:"small",label:"Small ceremony",base:500000},
    {id:"medium",label:"Medium ceremony",base:2500000},{id:"grand",label:"Grand wedding",base:10000000},
    {id:"legendary",label:"Legendary celebrity wedding",base:50000000}];
  const count=Number(guests),base=tiers.find(t=>t.id===tier)?.base??0;
  const valid=guests.trim()!==""&&Number.isInteger(count)&&count>=0&&count<=500&&Number.isFinite(Date.parse(date))
    &&Date.parse(date)>=Date.now()+3600000&&Date.parse(date)<=Date.now()+90*86400000;
  if(query.isError) return <p role="alert">Wedding planner unavailable. <Button size="sm" onClick={()=>query.refetch()}>Retry</Button></p>;
  if(!query.data) return <p>Loading wedding plans…</p>;
  const plan=query.data.plan;
  return <fieldset disabled={change.isPending} className="space-y-2 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">Plan your wedding with {name}</h4>
    <p>Saving a plan is free. Completing the ceremony charges the full estimated cost. No venue reservation is made.</p>
    {plan && <div className="rounded border p-2">
      <p>Saved plan: {tiers.find(t=>t.id===plan.tier)?.label??plan.tier} · {plan.guest_count} guests</p>
      <p>{new Date(plan.ceremony_at).toLocaleString()} · Estimated cost ${(plan.estimated_cost_cents/100).toLocaleString()}</p>
      <Button size="sm" disabled={complete.isPending||change.isPending||Date.parse(plan.ceremony_at)>Date.now()} onClick={()=>{if(window.confirm("Complete the ceremony and pay the full saved wedding cost?")) complete.mutate(plan.updated_at);}}>Complete ceremony</Button>
      {complete.isError && <p role="alert">Ceremony could not be completed. Check funds, relationship readiness and the saved plan.</p>}
      <Button size="sm" variant="outline" disabled={complete.isPending} onClick={()=>{if(window.confirm("Cancel this wedding plan?")) change.mutate("cancel");}}>Cancel plan</Button>
    </div>}
    <label className="block">Ceremony type <select className="block w-full rounded border bg-background p-2" value={tier} onChange={e=>setTier(e.target.value)}>
      {tiers.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
    <label className="block">Guest count (0–500)<input className="block w-full rounded border bg-background p-2" type="number" min={0} max={500} step={1} value={guests} onChange={e=>setGuests(e.target.value)}/></label>
    <label className="block">Ceremony date (local time)<input className="block w-full rounded border bg-background p-2" type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></label>
    <p>Estimated cost: ${((base+base/1000*(Number.isFinite(count)?Math.max(0,count):0))/100).toLocaleString()}</p>
    <p>Choose a date between one hour and 90 days from now.</p>
    <Button size="sm" disabled={!valid} onClick={()=>change.mutate("save")}>{plan?"Replace plan":"Save wedding plan"}</Button>
    {change.isError && <p role="alert">Could not save the wedding plan. Check eligibility and date.</p>}
  </fieldset>;
}

type MarriageMilestoneStatus = {married_at:string;divorced_at:string|null;years_elapsed:number;next_anniversary:string;celebrated_year:number;can_celebrate:boolean};
function MarriageMilestones({profileId,name}:{profileId:string;name:string}) {
  const client=useQueryClient();
  const key=["frinder-marriage-milestones",profileId,name];
  async function request(action:string) {
    const {data,error}=await supabase.rpc(asAny("frinder_marriage_milestone"),asAny({p_actor:profileId,p_name:name,p_action:action}));
    if(error) throw error;
    return data as unknown as MarriageMilestoneStatus;
  }
  const query=useQuery({queryKey:key,queryFn:()=>request("read"),retry:false,refetchInterval:60000});
  const change=useMutation({mutationFn:request,onMutate:async()=>{await client.cancelQueries({queryKey:key});},
    onSuccess:data=>{client.setQueryData(key,data);},
    onSettled:async()=>{await Promise.all([client.invalidateQueries({queryKey:key}),client.invalidateQueries({queryKey:["frinder-npc",profileId,name]}),client.invalidateQueries({queryKey:["romantic-relationships"]}),client.invalidateQueries({queryKey:["partner-support",profileId,name]})]);}
  });
  if(query.isError) return <p role="alert">Marriage history unavailable. <Button size="sm" onClick={()=>query.refetch()}>Retry</Button></p>;
  const state=query.data;
  if(!state) return <p>Loading marriage details…</p>;
  if(state.divorced_at) return <p role="status">Divorced on {new Date(state.divorced_at).toLocaleDateString()}.</p>;
  return <fieldset disabled={change.isPending} className="space-y-2 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">Married to {name}</h4>
    <p>Married since {new Date(state.married_at).toLocaleDateString()} · {state.years_elapsed} completed years</p>
    <p>Next anniversary: {new Date(state.next_anniversary).toLocaleDateString()}</p>
    {state.can_celebrate && <><p>Celebrate your latest anniversary for up to 10 commitment and 10 tension reduction.</p>
      <Button size="sm" onClick={()=>change.mutate("celebrate")}>Celebrate anniversary</Button></>}
    <p>Last anniversary celebrated: {state.celebrated_year||"None yet"}</p>
    <Button size="sm" variant="outline" onClick={()=>{if(window.confirm("Permanently divorce "+name+"? Spouse benefits will end. Your marriage history will be retained and you cannot rematch this NPC.")) change.mutate("divorce");}}>Divorce</Button>
    {change.isError && <p role="alert">Unable to update marriage. Check current status and try again.</p>}
  </fieldset>;
}
