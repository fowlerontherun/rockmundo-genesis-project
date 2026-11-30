import { useEffect, useState } from "react";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import {
  alertScope,
  defaultMobileAlertPreferences,
  MOBILE_ALERT_PREFERENCES_CHANGED,
  readMobileAlertPreferences,
  writeMobileAlertPreferences,
  type MobileAlertPreferences,
} from "./mobileAlerts";

export function useMobileAlertPreferences() {
  const { userId, profileId } = useActiveProfile();
  const scope = userId && profileId ? alertScope(userId, profileId) : null;
  const [snapshot, setSnapshot] = useState(() => ({
    scope,
    preferences: scope ? readMobileAlertPreferences(scope) : { ...defaultMobileAlertPreferences },
  }));
  const preferences = snapshot.scope === scope
    ? snapshot.preferences
    : scope ? readMobileAlertPreferences(scope) : { ...defaultMobileAlertPreferences };

  useEffect(() => {
    const refresh = () => setSnapshot({ scope, preferences: scope
      ? readMobileAlertPreferences(scope) : { ...defaultMobileAlertPreferences } });
    refresh();
    const onLocalChange = (event: Event) => {
      if ((event as CustomEvent<string>).detail === scope) refresh();
    };
    window.addEventListener("storage", refresh);
    window.addEventListener(MOBILE_ALERT_PREFERENCES_CHANGED, onLocalChange);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(MOBILE_ALERT_PREFERENCES_CHANGED, onLocalChange);
    };
  }, [scope]);

  const update = (patch: Partial<MobileAlertPreferences>) => {
    if (!scope) return;
    writeMobileAlertPreferences(scope, { ...readMobileAlertPreferences(scope), ...patch });
  };

  return { scope, preferences, update };
}
