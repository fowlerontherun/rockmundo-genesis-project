import {describe,it,expect} from "vitest";
import {mergeChatTail} from "./chatHistoryTail";
const row=(id:string,created_at:string)=>({id,created_at});
describe("mergeChatTail",()=>{
 it("replaces overlapping boundary and keeps earlier rows",()=>expect(mergeChatTail([row("a","1"),row("b","2")],[row("b","2"),row("c","3")],3).map(r=>r.id)).toEqual(["a","b","c"]));
 it("drops no-longer-visible boundary rows",()=>expect(mergeChatTail([row("a","1"),row("b","2")],[row("c","3")],3).map(r=>r.id)).toEqual(["a","c"]));
 it("bounds the history",()=>expect(mergeChatTail([row("a","1"),row("b","2")],[row("b","2"),row("c","3")],2).map(r=>r.id)).toEqual(["b","c"]));
});
