export const bandSections = [
  "overview", "members", "chemistry", "repertoire", "finances",
  "fame", "history", "chat", "earnings", "settings",
] as const;

const localTab = (tab: string | null) => tab === "chat" || tab === "earnings";

export function activeBandSection(path: string, params: URLSearchParams) {
  const section = bandSections.find(name => !localTab(name) && path.endsWith("/" + name));
  if (section) return section;
  const tab = params.get("tab");
  return localTab(tab) ? tab : "overview";
}

export function bandSectionLocation(section: string, location: { search: string; hash: string }) {
  const params = new URLSearchParams(location.search);
  if (localTab(section)) params.set("tab", section);
  else if (localTab(params.get("tab"))) params.delete("tab");
  // /band/:bandId is the public profile route, including /band/chat.
  const pathname = localTab(section) || section === "overview" ? "/band" : "/band/" + section;
  return { pathname, search: params.toString(), hash: location.hash };
}
