/** Presentation helpers operate on already authorised rows only. */
export function matchesConversationSearch(query: string, fields: readonly unknown[]): boolean {
 const needle = query.trim().toLocaleLowerCase();
 return !needle || fields.some(field => typeof field === "string" && field.toLocaleLowerCase().includes(needle));
}
export function inboxDisplayCount(count: number, complete: boolean): string {
 return complete && Number.isSafeInteger(count) && count >= 0 ? String(count) : "—";
}

export function recordedShareMetric(value: unknown): string {
 return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString() : "—";
}
/** Only preview the persisted PNG capture produced by the existing avatar pipeline. */
export function savedAvatarPreview(value: unknown): string | undefined {
 return typeof value === "string" && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : undefined;
}
