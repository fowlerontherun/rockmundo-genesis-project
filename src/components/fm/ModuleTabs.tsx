import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { partitionFMModules, findModuleForPath } from "@/config/fmNavigation";
import {
  buildMayorOfficePath,
  isMayorOfficePath,
  MAYOR_OFFICE_MODULE_ICON,
  MAYOR_OFFICE_MODULE_LABEL,
} from "@/config/mayorOfficeNavigation";
import { shellPage } from "@/lib/shellHistory";
import type { CurrentMayorOffice } from "@/hooks/useCurrentMayorOffice";
import { useTranslation } from "@/hooks/useTranslation";
import { translateFMLabel, translateFMText } from "@/i18n/fm";
import { cn } from "@/lib/utils";

// FMShell shares useCurrentMayorOffice with the sidebar.
export const ModuleTabs = ({ mayorOffice, profileId }: {
  mayorOffice?: CurrentMayorOffice | null;
  profileId?: string;
}) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { language } = useTranslation();
  const active = findModuleForPath(pathname);
  const cityHallActive = isMayorOfficePath(pathname);
  const { primary: modules } = partitionFMModules(false);

  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    rail.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [active.id, cityHallActive, mayorOffice]);

  const renderCityHall = () => {
    if (!mayorOffice) return null;
    const Icon = MAYOR_OFFICE_MODULE_ICON;
    return (
      <button
        key="city-hall"
        onClick={() => navigate(buildMayorOfficePath(mayorOffice.cityId))}
        aria-current={cityHallActive ? "page" : undefined}
        title={translateFMText(language, "manageCity", { city: mayorOffice.cityName })}
        className={cn(
          "relative my-1.5 px-3 flex shrink-0 items-center gap-2 text-[12px] font-medium tracking-tight transition-colors rounded-[7px]",
          cityHallActive
            ? "text-fm-accent"
            : "text-fm-fg-muted hover:text-fm-fg",
        )}
        style={cityHallActive ? { background: "hsl(var(--fm-accent) / 0.15)" } : undefined}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <span>{translateFMLabel(language, MAYOR_OFFICE_MODULE_LABEL)}</span>
      </button>
    );
  };

  return (
    <>
      <nav
        ref={rail}
        className="rm-module-tabs min-w-0 flex-1 basis-60 h-11 flex items-stretch bg-fm-panel px-1 gap-1 overflow-x-auto fm-scrollbar-thin"
        aria-label={translateFMText(language, "primaryModules")}
      >
        {modules.map((mod) => {
          const Icon = mod.icon;
          const isActive = !cityHallActive && mod.id === active.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => navigate(isActive ? mod.rootPath : shellPage(profileId, mod) ?? mod.rootPath)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center justify-center gap-2 px-3 text-sm font-medium",
                isActive ? "text-fm-accent" : "text-fm-fg-muted hover:bg-fm-panel-2 hover:text-fm-fg",
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span>{translateFMLabel(language, mod.label)}</span>
            </button>
          );
        })}
      </nav>
      {renderCityHall()}
    </>
  );
};

export default ModuleTabs;
