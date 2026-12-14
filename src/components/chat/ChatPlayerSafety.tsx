import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSocialSafety } from "@/features/social-safety/hooks/useSocialSafety";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { toast } from "sonner";
import { Shield } from "lucide-react";

function SafetyActions({viewer,target,onChanged}:{viewer:string;target:string;onChanged?:()=>void}){
 const safety=useSocialSafety(viewer,target);
 const [confirmBlock,setConfirmBlock]=useState(false);
 const busy=safety.isBlocking||safety.isUnblocking||safety.isMuting||safety.isUnmuting;
 const run=async(action:"mute"|"unmute"|"block"|"unblock")=>{
  try{
   const result=await (action==="mute"?safety.muteProfile({}):action==="unmute"?safety.unmuteProfile():action==="block"?safety.blockProfile({}):safety.unblockProfile());
   if(result===false)throw new Error("Action unavailable");
   setConfirmBlock(false);onChanged?.();toast.success("Safety preference updated");
  }catch{toast.error("Could not update your safety preference. Try again.");}
 };
 if(safety.isError)return <p role="alert">Could not check safety settings. <Button onClick={()=>void safety.refetch()}>Retry</Button></p>;
 if(!safety.data)return <p role="status">Checking safety settings…</p>;
 return <div className="space-y-3">
 <p className="text-sm text-muted-foreground">Mute to reduce unwanted contact and notifications. Block to restrict contact. You can reverse these choices in social safety settings.</p>
 <Button disabled={busy} variant="outline" onClick={()=>void run(safety.data.isMuted?"unmute":"mute")}>{safety.data.isMuted?"Unmute player":"Mute player"}</Button>
 {safety.data.isBlocked?<Button disabled={busy} variant="outline" onClick={()=>void run("unblock")}>Unblock player</Button>:confirmBlock?<div className="space-y-2"><p className="text-sm">Block this player?</p><Button disabled={busy} variant="destructive" onClick={()=>void run("block")}>Confirm block</Button><Button disabled={busy} variant="ghost" onClick={()=>setConfirmBlock(false)}>Cancel</Button></div>:<Button disabled={busy} variant="destructive" onClick={()=>setConfirmBlock(true)}>Block player</Button>}
 </div>;
}

export function ChatPlayerSafety({targetProfileId,displayName,onChanged}:{targetProfileId?:string|null;displayName:string;onChanged?:()=>void}){
 const {profileId}=useActiveProfile();
 const [open,setOpen]=useState(false);
 if(!profileId||!targetProfileId||profileId===targetProfileId)return null;
 return <Dialog open={open} onOpenChange={setOpen}>
 <DialogTrigger asChild><Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[10px] text-muted-foreground" aria-label={`Safety options for ${displayName}`}><Shield className="mr-1 h-3 w-3"/>Safety</Button></DialogTrigger>
 <DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Safety options for {displayName}</DialogTitle><DialogDescription>Manage contact with this character.</DialogDescription></DialogHeader>{open&&<SafetyActions key={profileId+":"+targetProfileId} viewer={profileId} target={targetProfileId} onChanged={onChanged}/>}</DialogContent>
 </Dialog>;
}
