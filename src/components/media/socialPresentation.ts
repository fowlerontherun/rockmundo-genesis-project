/** Presentation helpers operate on already authorised rows only. */
export function matchesConversationSearch(query: string, fields: readonly unknown[]): boolean {
 const needle = query.trim().toLocaleLowerCase();
 return !needle || fields.some(field => typeof field === "string" && field.toLocaleLowerCase().includes(needle));
}
export function inboxDisplayCount(count: number, complete: boolean): string {
 return complete && Number.isSafeInteger(count) && count >= 0 ? String(count) : "—";
}
