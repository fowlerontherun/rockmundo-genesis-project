import { describe, expect, it } from "vitest";
import { missingRecordingParticipants } from "./recordingProjectionCoverage";

describe("paid recording projection coverage", () => {
  it("requires each booked character rather than a single visible diary entry", () => {
    expect(missingRecordingParticipants(["a","b"], [{profile_id:"a",status:"scheduled"}])).toEqual(["b"]);
  });
  it("does not mistake cancelled, failed, unattributed or unrelated entries for attendance", () => {
    expect(missingRecordingParticipants(["a","b"], [
      {profile_id:"a",status:"cancelled"}, {profile_id:"b",status:"failed"},
      {profile_id:null,status:"scheduled"}, {profile_id:"c",status:"completed"},
    ])).toEqual(["a","b"]);
  });
  it("accepts scheduled, in-progress and completed entries and deduplicates IDs", () => {
    expect(missingRecordingParticipants(["a","a","b","c"], [
      {profile_id:"a",status:"scheduled"}, {profile_id:"a",status:"scheduled"},
      {profile_id:"b",status:"in_progress"}, {profile_id:"c",status:"completed"},
    ])).toEqual([]);
  });
  it("does not accept a missing identity", () => {
    expect(missingRecordingParticipants([""], [{profile_id:null,status:"scheduled"}])).toEqual([""]);
  });
});
