import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { festivalCompanySetupQueryKey } from "@/features/festival-company/application/useFestivalCompanySetup";
import { getFestivalCompanySetup } from "@/features/festival-company/data/festivalCompanyRepository";
import {
  festivalCompanyEditionsQueryKey,
  getFestivalCompanyEditions,
} from "@/features/festivals/editions/repository";
import { festivalRoutes } from "@/features/festivals/routes";
import { currentFestivalEdition } from "@/features/festivals/editions/editionViews";

export function FestivalOwnerNavigation({
  festivalCompanyId,
  currentEditionId,
}: {
  festivalCompanyId: string;
  currentEditionId?: string | null;
}) {
  const { pathname, hash, search } = useLocation();
  const setupQuery = useQuery({
    queryKey: festivalCompanySetupQueryKey(festivalCompanyId),
    queryFn: () => getFestivalCompanySetup(festivalCompanyId),
    enabled: Boolean(festivalCompanyId),
  });
  const editionsQuery = useQuery({
    queryKey: festivalCompanyEditionsQueryKey(festivalCompanyId),
    queryFn: () => getFestivalCompanyEditions(festivalCompanyId),
    enabled: Boolean(festivalCompanyId),
  });

  const currentEditionIsEditable = Boolean(
    currentEditionId &&
      editionsQuery.data?.editions.some(
        (edition) =>
          edition.editable && edition.festivalEditionId === currentEditionId,
      ),
  );
  const editableEditionId =
    (currentEditionIsEditable ? currentEditionId : null) ??
    currentFestivalEdition(editionsQuery.data?.editions ?? [])?.festivalEditionId ??
    null;
  const overviewPath = festivalRoutes.company(festivalCompanyId);
  const editionsPath = festivalRoutes.editions(festivalCompanyId);
  const currentFestivalPath = editableEditionId
    ? festivalRoutes.edition(festivalCompanyId, editableEditionId)
    : editionsPath;
  const upgradesPath = festivalRoutes.upgrades(festivalCompanyId);
  const companyId = setupQuery.data?.companyId ?? null;
  const financePath = companyId ? festivalRoutes.genericCompany(companyId) : null;

  const items = [
    {
      key: "overview",
      label: "Overview",
      to: overviewPath,
      active: pathname === overviewPath,
    },
    {
      key: "current",
      label: "Current Festival",
      to: currentFestivalPath,
      active: editableEditionId
        ? pathname.startsWith(`${editionsPath}/${editableEditionId}`)
        : false,
    },
    {
      key: "upgrades",
      label: "Upgrades & licence",
      to: upgradesPath,
      active: pathname === upgradesPath,
    },
    {
      key: "history",
      label: "Festival history",
      to: `${editionsPath}?view=results`,
      active: pathname === editionsPath && (hash === "#festival-history" || new URLSearchParams(search).get("view") === "results"),
    },
  ] as const;

  return (
    <nav
      aria-label="Festival owner management"
      className={uiV2Class ? "grid grid-cols-2 gap-1 rounded-lg border bg-card p-1 md:grid-cols-5" : "-mx-1 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"}
    >
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          aria-current={item.active ? "page" : undefined}
          className={`${uiV2Class ? "min-h-11 min-w-0 break-words" : "shrink-0"} rounded-md px-3 py-2 text-sm font-medium transition-colors ${
            item.active
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          {item.label}
        </Link>
      ))}
      {financePath ? (
        <Link
          to={financePath}
          className="shrink-0 rounded-md bg-muted px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Company finances
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className="shrink-0 rounded-md bg-muted px-3 py-2 text-sm font-medium text-muted-foreground opacity-60"
        >
          Company finances
        </span>
      )}
    </nav>
  );
}
