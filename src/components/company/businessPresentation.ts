import type { SceneId } from "@/components/game-art/registry";
import { formatCompanyMoney } from "@/lib/companyFinancePresentation";

const industryScenes: Readonly<Record<string, SceneId>> = { holding:"office", label:"label", security:"backstage", factory:"merch", logistics:"coach", venue:"theatre", rehearsal:"rehearsal", recording_studio:"studio", festival:"festival" };
export function companyScene(type?: string | null): SceneId {
  return type && Object.prototype.hasOwnProperty.call(industryScenes, type) ? industryScenes[type] : "office";
}
export function recordedCompanyMoney(amount: number | null | undefined): string {
  return typeof amount === "number" && Number.isFinite(amount) ? formatCompanyMoney(amount) : "Unavailable";
}
export function matchesCompany(company: {name?:string|null; company_type?:string|null; headquarters_city?:{name?:string|null;country?:string|null}|null}, search: string): boolean {
  const query = search.trim().toLocaleLowerCase();
  return !query || [company.name,company.company_type?.replaceAll("_"," "),company.headquarters_city?.name,company.headquarters_city?.country].some(value => value?.toLocaleLowerCase().includes(query));
}
export function craftingSessionCounts(sessions: readonly {status?:string|null}[]): {label:string;value:number}[] {
  return [{label:"In progress",value:sessions.filter(s=>s.status==="in_progress").length},{label:"Completed builds",value:sessions.filter(s=>s.status==="completed").length}];
}
