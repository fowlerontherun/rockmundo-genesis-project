import { describe, expect, it } from "vitest";
import { messageRequestIdentity, requireMessageReceipt } from "../services/messageReceipt";

const expected = {senderProfileId:"character-a", conversationId:"group-a", body:"hello", clientMessageId:"request-a", replyToMessageId:null};
const row = {id:"message-a", sender_profile_id:"character-a", conversation_id:"group-a", body:"hello", client_message_id:"request-a", reply_to_message_id:null};

describe("message delivery receipts", () => {
  it("accepts the exact server receipt", () => expect(() => requireMessageReceipt(row, expected)).not.toThrow());
  it.each([null, {}, {...row,id:""}, {...row,sender_profile_id:"sibling"}, {...row,conversation_id:"group-b"}, {...row,client_message_id:"request-b"}, {...row,body:"changed"}, {...row,reply_to_message_id:"other-reply"}])("rejects missing or mismatched receipt %j", value => {
    expect(() => requireMessageReceipt(value, expected)).toThrow("Message delivery could not be confirmed");
  });
  it("accepts fallback authority returning a direct row only for the intended recipient", () => {
    const fallback = {...expected, conversationId:undefined, recipientProfileId:"recipient"};
    expect(() => requireMessageReceipt({...row,recipient_profile_id:"recipient"},fallback)).not.toThrow();
    expect(() => requireMessageReceipt({...row,recipient_profile_id:"another"},fallback)).toThrow();
  });
  it("never confuses a literal reply suffix with a reply to another message", () => {
    expect(messageRequestIdentity("canonical","a","b","hello:reply:c",null)).not.toBe(messageRequestIdentity("canonical","a","b","hello","c"));
    expect(messageRequestIdentity("canonical","a","b","hello",null)).not.toBe(messageRequestIdentity("canonical","sibling","b","hello",null));
  });
});
