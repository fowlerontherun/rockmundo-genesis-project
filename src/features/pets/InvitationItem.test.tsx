import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { InvitationItem, type Invitation } from "./InvitationItem";

const show = (override: Partial<Invitation>) => renderToStaticMarkup(
  <InvitationItem busy={false} respond={() => undefined} item={{
    invitation_id:"1", incoming:true, own_pet:"Max", other_pet:"Pip", other_breed:"Poodle",
    status:"pending", expires_at:"2026-12-20T00:00:00Z", accept_enabled:true, ...override
  }}/>
);
it("limits acceptance to incoming requests while enabled", () => {
  expect(show({})).toContain("Accept");
  expect(show({accept_enabled:false})).not.toContain("Accept");
  expect(show({accept_enabled:false})).toContain("Decline");
  expect(show({incoming:false})).toContain("Cancel invitation");
  expect(show({status:"accepted"})).toContain("Withdraw consent");
});
