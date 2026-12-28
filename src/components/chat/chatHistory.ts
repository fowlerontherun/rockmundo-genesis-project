import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type HistoryRow={id:string;user_id:string;profile_id:string|null;channel:string;message:string;created_at:string;reply_to_id?:string|null;displayName:string;avatarUrl?:string|null};
export function stableChatHistory<T extends HistoryRow>(previous:T[],next:T[]):T[]{
 return previous.length===next.length && previous.every((p,i)=>{
  const n=next[i];
  return n && p.id===n.id && p.user_id===n.user_id && p.profile_id===n.profile_id && p.channel===n.channel && p.message===n.message && p.created_at===n.created_at && p.reply_to_id===n.reply_to_id && p.displayName===n.displayName && p.avatarUrl===n.avatarUrl;
 }) ? previous : next;
}
export function useChatFollowBottom(ref:RefObject<HTMLDivElement|null>,scope:string,lastId:string|undefined){
 const follow=useRef(true);
 const [isFollowing,setIsFollowing]=useState(true);
 const [hasNewMessages,setHasNewMessages]=useState(false);
 const previousLast=useRef<string|undefined>(undefined);
 const jumpToLatest=useCallback(()=>{
  follow.current=true;
  setIsFollowing(true);
  setHasNewMessages(false);
  const viewport=ref.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement|null;
  if(viewport)viewport.scrollTop=viewport.scrollHeight;
 },[ref]);
 useEffect(()=>{
  follow.current=true;
  previousLast.current=undefined;
  setIsFollowing(true);
  setHasNewMessages(false);
  const viewport=ref.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement|null;
  if(!viewport)return;
  const onScroll=()=>{
   const nearBottom=viewport.scrollHeight-viewport.clientHeight-viewport.scrollTop<=80;
   follow.current=nearBottom;
   setIsFollowing(nearBottom);
   if(nearBottom)setHasNewMessages(false);
  };
  viewport.addEventListener("scroll",onScroll,{passive:true});
  // Shared cards and images may grow after their message is rendered.
  const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(()=>{
   if(follow.current)viewport.scrollTop=viewport.scrollHeight;
  });
  observer?.observe(viewport);
  if(viewport.firstElementChild)observer?.observe(viewport.firstElementChild);
  return ()=>{viewport.removeEventListener("scroll",onScroll);observer?.disconnect();};
 },[ref,scope]);
 useEffect(()=>{
  const previous=previousLast.current;
  previousLast.current=lastId;
  const viewport=ref.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement|null;
  if(viewport&&follow.current)viewport.scrollTop=viewport.scrollHeight;
  else if(previous&&lastId&&previous!==lastId)setHasNewMessages(true);
 },[ref,scope,lastId]);
 const jumpToMessage=useCallback((messageId:string)=>{
  const viewport=ref.current?.querySelector("[data-radix-scroll-area-viewport]") as HTMLElement|null;
  const target=document.getElementById(`room-message-${messageId}`);
  if(!viewport||!target||!viewport.contains(target))return;
  follow.current=false;
  setIsFollowing(false);
  viewport.scrollTop+=target.getBoundingClientRect().top-viewport.getBoundingClientRect().top;
 },[ref]);
 const pauseFollowing=useCallback(()=>{
  follow.current=false;
  setIsFollowing(false);
 },[]);
 return {isFollowing,hasNewMessages,jumpToLatest,jumpToMessage,pauseFollowing};
}
