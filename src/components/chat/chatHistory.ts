import { useEffect, useRef, type RefObject } from "react";

type HistoryRow={id:string;user_id:string;profile_id:string|null;channel:string;message:string;created_at:string;reply_to_id?:string|null;displayName:string;avatarUrl?:string|null};
export function stableChatHistory<T extends HistoryRow>(previous:T[],next:T[]):T[]{
 return previous.length===next.length && previous.every((p,i)=>{
  const n=next[i];
  return n && p.id===n.id && p.user_id===n.user_id && p.profile_id===n.profile_id && p.channel===n.channel && p.message===n.message && p.created_at===n.created_at && p.reply_to_id===n.reply_to_id && p.displayName===n.displayName && p.avatarUrl===n.avatarUrl;
 }) ? previous : next;
}
export function useChatFollowBottom(ref:RefObject<HTMLDivElement|null>,scope:string,lastId:string|undefined){
 const follow=useRef(true);
 useEffect(()=>{
  follow.current=true;
  const viewport=ref.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement|null;
  if(!viewport)return;
  const onScroll=()=>{follow.current=viewport.scrollHeight-viewport.clientHeight-viewport.scrollTop<=80;};
  viewport.addEventListener("scroll",onScroll,{passive:true});
  return ()=>viewport.removeEventListener("scroll",onScroll);
 },[ref,scope]);
 useEffect(()=>{
  const viewport=ref.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement|null;
  if(viewport&&follow.current)viewport.scrollTop=viewport.scrollHeight;
 },[ref,scope,lastId]);
}
