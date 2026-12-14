export interface ChatHistoryCursor { id:string; created_at:string }
export const CHAT_FULL_REFRESH_MS=15000;
export function mergeChatTail<T extends ChatHistoryCursor>(previous:T[],tail:T[],limit:number):T[]{
 const boundary=previous[previous.length-1]?.created_at;
 if(!boundary || tail.length>=limit)return tail.slice(-limit);
 // The tail query includes every visible row at or after the previous newest timestamp.
 // Keep only the earlier portion of the old snapshot; replace the boundary as well.
 const ids=new Set(tail.map(row=>row.id));
 return [...previous.filter(row=>row.created_at<boundary&&!ids.has(row.id)),...tail].slice(-limit);
}
