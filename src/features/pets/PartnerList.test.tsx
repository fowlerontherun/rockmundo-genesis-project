import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {PartnerList} from "./PartnerList";

it("shows open requests without duplicate buttons and hides the lookahead row",()=>{
  const matches=Array.from({length:21},(_,i)=>({id:String(i),name:"Pet "+i,breed:"Poodle",invited:i===0}));
  const html=renderToStaticMarkup(<PartnerList matches={matches} busy={false} send={()=>{}}/>);
  expect(html).toContain("Invitation open");
  expect(html).not.toContain("Invite Pet 0");
  expect(html).toContain("Invite Pet 19");
  expect(html).not.toContain("Pet 20");
});
