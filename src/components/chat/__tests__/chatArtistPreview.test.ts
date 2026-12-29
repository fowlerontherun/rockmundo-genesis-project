import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { PublicProfileDetail } from "@/services/publicProfileDetail";
import { chatArtistPreview } from "../chatArtistPreview";

const id = "1d47d1cb-6201-4e5d-96e3-d02fcbf3d334";
const bandId = "d5486611-88bf-4e74-a04a-4e5b7018f677";
const detail = (patch: Partial<PublicProfileDetail> = {}): PublicProfileDetail => ({
  id, user_id: "account", username: "player", display_name: "Artist", avatar_url: null,
  bio: null, fame: 0, fans: 0, level: 1, city_name: null, created_at: null,
  bands: [], social_profile: null, badges: [], public_activity: [], career_summary: null, ...patch,
});
const band = { id: bandId, name: "The Records", genre: "Indie", fame: 0, chemistry_level: 0, role: "member", instrument_role: "Guitar", vocal_role: null, joined_at: null };

describe("chat artist snapshots", () => {
  it("rejects missing or mismatched profile detail", () => {
    expect(chatArtistPreview(null, id)).toBeNull();
    expect(chatArtistPreview(detail(), bandId)).toBeNull();
  });
  it("preserves omitted private fields without inventing defaults", () => {
    expect(chatArtistPreview(detail(), id)).toEqual({city:null,instrument:null,bands:[],moreBands:0,badges:[],gigs:null,releases:null});
  });
  it("uses only returned bands and public instrument, city and career fields", () => {
    expect(chatArtistPreview(detail({ bands:[band,band],city_name:"London",social_profile:{primary_instrument:"Guitar", secondary_instruments:["Bass"]}, career_summary:{gigs_performed:0, recordings_released:4, current_job:"Hidden field"} }), id)).toEqual({
      city:"London",instrument:"Guitar",bands:[{id:bandId,name:"The Records",genre:"Indie",role:"Guitar"}],moreBands:0,badges:[],gigs:0,releases:4,
    });
  });
  it("ignores invalid band identifiers, duplicate badge names and invalid metrics", () => {
    const preview = chatArtistPreview(detail({bands:[{...band,id:"invalid"}],badges:[{label:"Touring artist"},{label:"Touring artist"},null,{label:2}],career_summary:{gigs_performed:-1,recordings_released:"5"}}),id);
    expect(preview?.bands).toEqual([]);
    expect(preview?.badges).toEqual(["Touring artist"]);
    expect(preview?.gigs).toBeNull();
    expect(preview?.releases).toBeNull();
  });
  it("loads only inside permitted player actions and reuses the public profile service", () => {
    const menu=readFileSync("src/components/chat/ChatPlayerMenu.tsx","utf8");
    const preview=readFileSync("src/components/chat/ChatArtistPreview.tsx","utf8");
    expect(menu).toContain("permission.data?.can_view_profile && !permission.isFetching && !connection.isFetching && <ChatArtistPreview");
    expect(preview).toContain("getPublicProfileDetail(target, viewer)");
    expect(preview).toContain('["chat-artist-preview", userId, viewer, target]');
    expect(preview).toContain("profileId === viewer");
    expect(preview).toContain("query.isError || query.isPlaceholderData");
    expect(preview).not.toContain('.from("profiles")');
    expect(preview).not.toContain('.from("band_members")');
  });
});
