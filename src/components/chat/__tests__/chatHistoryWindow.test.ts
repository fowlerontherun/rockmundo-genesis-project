import { describe, expect, it } from "vitest";
import { CHAT_HISTORY_MAX, CHAT_HISTORY_PAGE_SIZE, nextChatHistoryLimit, resolveChatHistoryWindow, findLoadedChatMessages } from "../chatHistoryWindow";

const row = (id: string, created_at: string) => ({ id, created_at, message: "song " + id, displayName: "Player " + id });

describe("expanded chat history", () => {
  it("expands in bounded increments", () => {
    expect(CHAT_HISTORY_PAGE_SIZE).toBe(80);
    expect(nextChatHistoryLimit(80)).toBe(160);
    expect(nextChatHistoryLimit(CHAT_HISTORY_MAX)).toBe(CHAT_HISTORY_MAX);
  });
  it("uses one extra server row to detect earlier history", () => {
    const a = row("a", "1"), b = row("b", "2"), c = row("c", "3");
    expect(resolveChatHistoryWindow([c,b,a],2)).toEqual({ rows:[b,c], hasOlder:true });
    expect(resolveChatHistoryWindow([c,b],2)).toEqual({ rows:[b,c], hasOlder:false });
  });
  it("preserves expanded history when new live messages arrive", () => {
    const a = row("a","1"), b = row("b","2"), c = row("c","3"), d = row("d","4");
    expect(resolveChatHistoryWindow([d,c],4,{rows:[a,b,c],hasOlder:false})).toEqual({rows:[a,b,c,d],hasOlder:false});
    expect(resolveChatHistoryWindow([d,c],3,{rows:[a,b,c],hasOlder:false})).toEqual({rows:[b,c,d],hasOlder:true});
  });
  it("replaces history with fresh server results on full revalidation", () => {
    const a = row("a","1"), c = row("c","3");
    expect(resolveChatHistoryWindow([c,a],4)).toEqual({rows:[a,c],hasOlder:false});
  });
  it("searches loaded message text and player names without exposing mention UUIDs", () => {
    const a = { ...row("a","1"), message:"Hello @[Rock Star](1d47d1cb-6201-4e5d-96e3-d02fcbf3d334)" };
    const b = { ...row("b","2"), displayName:"Vinyl Jack" };
    expect(findLoadedChatMessages([a,b]," ROCK STAR ")).toEqual([a]);
    expect(findLoadedChatMessages([a,b],"vinyl")).toEqual([b]);
    expect(findLoadedChatMessages([a,b],"1d47d1cb")).toEqual([]);
    expect(findLoadedChatMessages([a,b]," ")).toEqual([]);
  });
});
