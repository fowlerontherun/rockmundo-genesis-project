type Contact = {friendship:{status:string};otherProfile:{id:string;avatar_url?:string|null}|null};
/** Only reuse already-authorized, currently accepted friendship portraits. No lookup. */
export function acceptedContactPortrait(contacts: readonly Contact[], id?: string|null): string|null {
  if (!id) return null;
  const contact=contacts.find(c=>c.friendship.status==="accepted" && c.otherProfile?.id===id);
  return contact?.otherProfile?.avatar_url || null;
}
export function relationshipCount(rows: readonly unknown[], loading:boolean, error:boolean): number|null {
  return loading || error ? null : rows.length;
}
export function relationshipEntityLabel(type: string): string {
  return type==="player"?"Player character":type==="npc"?"NPC · industry unknown":type==="band"?"Band":"Type unavailable";
}
