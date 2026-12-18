import { describe, expect, it } from "vitest";
import { selectHubNavigationItem } from "./HubLayout";
const navigation = [
  { id: "overview", label: "Overview", path: "/social" },
  { id: "players", label: "Players", path: "/social/players", matchPaths: ["/player/:playerId"] },
  { id: "discover", label: "Discover", path: "/social/players/discover" },
  { id: "messages", label: "Messages", path: "/social/messages", matchPaths: ["/social?tab=messages"] },
];
describe("hub navigation selection", () => {
  it("selects child instead of overview", () => expect(selectHubNavigationItem("/social/players", navigation)?.id).toBe("players"));
  it("selects most specific nested destination", () => expect(selectHubNavigationItem("/social/players/discover", navigation)?.id).toBe("discover"));
  it("honours query-based aliases", () => expect(selectHubNavigationItem("/social?tab=messages&extra=1", navigation)?.id).toBe("messages"));
  it("matches parameterized aliases", () => expect(selectHubNavigationItem("/player/abc", navigation)?.id).toBe("players"));
  it("does not match unrelated prefixes", () => expect(selectHubNavigationItem("/socially", navigation)).toBeUndefined());
});
 
describe("hub query specificity", () => {
  it("does not let a parent query alias override a concrete child", () => {
    expect(selectHubNavigationItem("/social/players?tab=messages", navigation)?.id).toBe("players");
  });
});

describe("hub fragment specificity", () => {
  const routes = [
    { id: "companies", label: "Companies", path: "/business/companies", matchPaths: ["/my-companies"] },
    { id: "festivals", label: "My Festivals", path: "/my-companies#festivals", matchPaths: ["/festival-company/:id"] },
  ];
  it("selects festivals only when its fragment matches", () => {
    expect(selectHubNavigationItem("/my-companies#festivals", routes)?.id).toBe("festivals");
    expect(selectHubNavigationItem("/my-companies?source=home#festivals", routes)?.id).toBe("festivals");
    expect(selectHubNavigationItem("/my-companies", routes)?.id).toBe("companies");
    expect(selectHubNavigationItem("/my-companies#other", routes)?.id).toBe("companies");
    expect(selectHubNavigationItem("/festival-company/abc", routes)?.id).toBe("festivals");
  });
});
