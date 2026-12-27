import { describe, expect, it } from "vitest";
import { matchesRecordingTakeIdentity, type RecordingTakeIdentity } from "../../../supabase/functions/_shared/recordingTakeIdentity";

const expected = { sessionId:"session", parentSongId:"parent", version:"acoustic", userId:"account", profileId:"character", bandId:"band", genre:"acoustic" };
const take: RecordingTakeIdentity = { id:"child", source_recording_session_id:"session", parent_song_id:"parent", version:"acoustic", user_id:"account", profile_id:"character", band_id:"band", genre:"acoustic" };
describe("recording take provenance", () => {
  it("accepts the same immutable take after interrupted linkage", () => {
    expect(matchesRecordingTakeIdentity(take, expected)).toBe(true);
  });
  it.each([
    {id:"parent"}, {source_recording_session_id:"other-session"}, {parent_song_id:"other-parent"},
    {version:"remix"}, {user_id:"other-account"}, {profile_id:"sibling"},
    {band_id:"other-band"}, {genre:"rock"}, {id:""},
  ])("rejects inconsistent take identity %o", patch => {
    expect(matchesRecordingTakeIdentity({...take,...patch}, expected)).toBe(false);
  });
  it("does not guess an absent creator account", () => {
    expect(matchesRecordingTakeIdentity({...take,user_id:null}, {...expected,userId:null})).toBe(false);
  });
  it("permits a matching solo take without a band", () => {
    expect(matchesRecordingTakeIdentity({...take,band_id:null}, {...expected,bandId:null})).toBe(true);
  });
});
