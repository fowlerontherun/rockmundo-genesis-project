import { supabase } from "@/integrations/supabase/client";

export type ChatConnectionStatus = "connecting" | "live" | "reconnecting" | "offline";
type Listener=(incremental:boolean)=>void;
type StatusListener=(status:ChatConnectionStatus)=>void;
type Entry={listeners:Set<Listener>;statusListeners:Set<StatusListener>;status:ChatConnectionStatus;dispose:()=>void};
const entries=new Map<string,Entry>();

// Share transport and timer, not message data, between mounted views of the same character.
export function subscribeChatRoomRefresh(profileId:string,channelKey:string,listener:Listener,onStatus?:StatusListener){
 const key=JSON.stringify([profileId,channelKey]);
 let entry=entries.get(key);
 if(!entry){
  const listeners=new Set<Listener>();
  const statusListeners=new Set<StatusListener>();
  let active=true;
  let pending:ReturnType<typeof setTimeout>|null=null;
  let subscribed=false;
  const current:Entry={listeners,statusListeners,status:navigator.onLine===false?"offline":"connecting",dispose:()=>{}};
  const publish=(status:ChatConnectionStatus)=>{
   if(!active||current.status===status)return;
   current.status=status;
   for(const fn of [...statusListeners])fn(status);
  };
  const refresh=(incremental:boolean)=>{
   if(!active || navigator.onLine===false || document.visibilityState!=="visible")return;
   for(const fn of [...listeners])fn(incremental);
  };
  const onInsert=()=>{
   if(!active || navigator.onLine===false || pending!==null || document.visibilityState!=="visible")return;
   pending=setTimeout(()=>{pending=null;if(document.visibilityState==="visible")refresh(true);},120);
  };
  const channel=supabase.channel(`shared-room-refresh-${crypto.randomUUID()}`)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"global_chat",filter:`channel=eq.${channelKey}`},onInsert)
   .subscribe(status=>{
    if(!active)return;
    subscribed=navigator.onLine!==false && status==="SUBSCRIBED";
    publish(navigator.onLine===false?"offline":subscribed?"live":"reconnecting");
    if(subscribed&&document.visibilityState==="visible")refresh(false);
   });
  const onVisible=()=>{if(document.visibilityState==="visible"&&navigator.onLine!==false)refresh(false);};
  const onOffline=()=>{
   if(pending!==null)clearTimeout(pending);
   pending=null;
   subscribed=false;
   publish("offline");
  };
  const onOnline=()=>{publish(subscribed?"live":"reconnecting");onVisible();};
  const timer=window.setInterval(onVisible,15000);
  document.addEventListener("visibilitychange",onVisible);
  window.addEventListener("offline",onOffline);
  window.addEventListener("online",onOnline);
  current.dispose=()=>{
   active=false;
   if(pending!==null)clearTimeout(pending);
   window.clearInterval(timer);
   document.removeEventListener("visibilitychange",onVisible);
   window.removeEventListener("offline",onOffline);
   window.removeEventListener("online",onOnline);
   void supabase.removeChannel(channel);
  };
  entry=current;
  entries.set(key,entry);
 }
 const current=entry;
 current.listeners.add(listener);
 if(onStatus){current.statusListeners.add(onStatus);onStatus(current.status);}
 return ()=>{
  current.listeners.delete(listener);
  if(onStatus)current.statusListeners.delete(onStatus);
  if(!current.listeners.size&&entries.get(key)===current){
   entries.delete(key);
   current.dispose();
  }
 };
}
