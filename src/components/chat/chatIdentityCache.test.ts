import { describe,it,expect } from "vitest";
import { getChatIdentity,pruneChatIdentities,type ChatIdentity } from "./chatIdentityCache";
describe("chat identity cache",()=>{
 it("returns only fresh entries",()=>{const cache=new Map<string,ChatIdentity>([["p:a",{name:"A",avatar:null,expires:100}]]);expect(getChatIdentity(cache,"p:a",99)?.name).toBe("A");expect(getChatIdentity(cache,"p:a",100)).toBeUndefined();});
 it("prunes expired entries without removing fresh entries",()=>{const cache=new Map<string,ChatIdentity>([["p:a",{name:"A",avatar:null,expires:100}],["u:a",{name:"B",avatar:null,expires:200}]]);pruneChatIdentities(cache,100);expect([...cache.keys()]).toEqual(["u:a"]);});
});
