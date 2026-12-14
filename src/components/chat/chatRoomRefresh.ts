import { supabase } from "@/integrations/supabase/client";
type Listener=(incremental:boolean)=>void;
type Entry={listeners:Set<Listener>;dispose:()=>void};
const entries=new Map<string,Entry>();

// Share transport and timer, not message data, between mounted views of the same character.
export function subscribeChatRoomRefresh(profileId:string,channelKey:string,listener:Listener){
 const key=JSON.stringify([profileId,channelKey]);
 let entry=entries.get(key);
 if(!entry){
  const listeners=new Set<Listener>();
  let active=true;
  let pending:ReturnType<typeof setTimeout>|null=null;
  const refresh=(incremental:boolean)=>{
   if(!active)return;
   for(const fn of [...listeners])fn(incremental);
  };
  const onInsert=()=>{
   if(!active || pending!==null)return;
   pending=setTimeout(()=>{pending=null;refresh(true);},120);
  };
  const channel=supabase.channel(`shared-room-refresh-${crypto.randomUUID()}`)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"global_chat",filter:`channel=eq.${channelKey}`},onInsert)
   .subscribe(status=>{if(status==="SUBSCRIBED")refresh(false);});
  const onVisible=()=>{if(document.visibilityState==="visible")refresh(false);};
  const timer=window.setInterval(onVisible,15000);
  document.addEventListener("visibilitychange",onVisible);
  entry={listeners,dispose:()=>{
   active=false;
   if(pending!==null)clearTimeout(pending);
   window.clearInterval(timer);
   document.removeEventListener("visibilitychange",onVisible);
   void supabase.removeChannel(channel);
  }};
  entries.set(key,entry);
 }
 const current=entry;
 current.listeners.add(listener);
 return ()=>{
  current.listeners.delete(listener);
  if(!current.listeners.size&&entries.get(key)===current){
   entries.delete(key);
   current.dispose();
  }
 };
}
