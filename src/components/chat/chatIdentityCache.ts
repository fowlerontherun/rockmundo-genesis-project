export type ChatIdentity = { name:string; avatar:string|null; expires:number };
export const CHAT_IDENTITY_TTL=60_000;
export function getChatIdentity(cache:Map<string,ChatIdentity>,key:string,now=Date.now()){
 const value=cache.get(key);
 return value && value.expires>now ? value : undefined;
}
export function pruneChatIdentities(cache:Map<string,ChatIdentity>,now=Date.now()){
 for(const [key,value] of cache)if(value.expires<=now)cache.delete(key);
}
