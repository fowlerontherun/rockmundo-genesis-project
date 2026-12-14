import { describe,it,expect } from "vitest";
import { stableChatHistory } from "./chatHistory";
const row={id:"1",user_id:"u",profile_id:"p",channel:"world",message:"Hello",created_at:"2026-12-14",displayName:"Player",avatarUrl:null};
describe("stableChatHistory",()=>{
 it("retains previous reference for equivalent rows",()=>{const previous=[row];expect(stableChatHistory(previous,[{...row}])).toBe(previous);});
 it("detects removed messages",()=>{expect(stableChatHistory([row],[])).toEqual([]);});
 it("detects changed identities and message content",()=>{const previous=[row];expect(stableChatHistory(previous,[{...row,displayName:"New"}])).not.toBe(previous);expect(stableChatHistory(previous,[{...row,message:"Changed"}])).not.toBe(previous);});
});
