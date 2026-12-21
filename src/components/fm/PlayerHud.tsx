import { uiV2Class } from "@/config/uiV2";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useTranslation } from "@/hooks/useTranslation";
import { getFMStatusCopy } from "@/i18n/fmStatus";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BatteryCharging, Heart, Smile, Flame, Wallet, Landmark, MapPin, Clock, Sparkles, ChevronDown, type LucideIcon } from "lucide-react";
import { useGameData } from "@/hooks/useGameData";
import { useCashAccount } from "@/hooks/useFinancialHistory";
import { useMobileVisibleClock } from "@/mobile/hooks/useMobileForeground";
import { fetchFinanceCommandCenter } from "@/lib/api/financeCommandCenter";
import { getFameTitle } from "@/utils/gameBalance";
import { localTime, money, personalBank, vital } from "./playerStatus";
import "./player-hud.css";

type StatProps = {
  icon: LucideIcon;
  label: string;
  value?: string | null;
  to: string;
  note?: string | null;
};

function Stat({ icon: Icon, label, value, to, note }: StatProps) {
  const { t } = useTranslation();
  const detail = note === "Critical" ? t("playerControls.critical") : note === "Low" ? t("playerControls.low") : note;
  const description = [label, value ?? t("playerControls.unavailable"), detail].filter(Boolean).join(" · ");
  return (
    <Link className="rm-hud-stat" to={to} title={description} aria-label={description} data-state={note}>
      <Icon size={15} aria-hidden />
      <span>
        <small>{label}</small>
        <strong>{value ?? "—"}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </Link>
  );
}

export function PlayerHud({ profileId, mobile = false }: { profileId: string; mobile?: boolean }) {
  const { language, t } = useTranslation();
  const copy = getFMStatusCopy(language);
  const { profile, currentCity, xpWallet, error, loading } = useGameData();
  const [expanded, setExpanded] = useState(false);
  const ready = profile?.id === profileId && !loading && !error;
  const city = ready && currentCity?.id === profile?.current_city_id ? currentCity : null;
  const now = useMobileVisibleClock(60_000, !!city?.timezone);
  const cash = useCashAccount(ready);
  // Same key, verified response and request shape as useFinances. Never install its page timer.
  const finance = useQuery({
    queryKey: ["finance-command-center", profileId],
    queryFn: () => fetchFinanceCommandCenter(250, profileId),
    enabled: ready && (!mobile || expanded),
    staleTime: 60_000,
    retry: false,
    select: data => personalBank(data, profileId),
  });

  if (!ready) return <div className="rm-hud" role="status">{error ? t("playerControls.unavailable") : t("playerControls.loadingPlayer")}</div>;

  const energy = vital(profile.energy);
  const health = vital(profile.health);
  const mood = vital(profile.mood);
  const fame = Number.isFinite(profile.fame) ? profile.fame : null;
  const ap = xpWallet?.profile_id === profileId ? xpWallet.attribute_points_balance : null;
  const skillXp = xpWallet?.profile_id === profileId ? xpWallet.skill_xp_balance : null;
  const wellness = mobile ? "/mobile/health" : "/wellness";
  const wallet = !cash.isError && cash.data ? money(cash.data.available_balance_minor, cash.data.default_currency_code) : null;

  return (
    <div className="rm-hud" data-expanded={expanded} data-mobile={mobile} role="group" aria-label={t("playerControls.hud")}>
      <Stat icon={BatteryCharging} label={copy.energy} value={energy && `${energy.value}/100`} note={energy?.status} to={wellness} />
      <Stat icon={Heart} label={copy.health} value={health && `${health.value}%`} note={health?.status} to={wellness} />
      {mobile && uiV2Class ? <><Stat icon={Sparkles} label="AP" value={ap?.toLocaleString()} to="/mobile/progression" /><Stat icon={Sparkles} label="XP" value={skillXp?.toLocaleString()} to="/mobile/progression" /></> : <Stat icon={Wallet} label={copy.cash} value={wallet} to={mobile ? "/mobile/money" : "/finances"} />}
      <button type="button" className="rm-hud-more" aria-label={t("playerControls.moreStats")} aria-expanded={expanded}
        aria-controls="player-details" onClick={() => setExpanded(!expanded)}>
        <ChevronDown size={16} aria-hidden />
      </button>
      <div id="player-details">
        {mobile && uiV2Class && <Stat icon={Wallet} label={copy.cash} value={wallet} to="/mobile/money" />}
        <Stat icon={Smile} label={t("playerControls.mood")} value={mood && `${mood.value}%`} note={mood?.status} to={wellness} />
        <Stat icon={Flame} label={copy.fame} value={fame?.toLocaleString()} note={fame == null ? null : getFameTitle(fame)}
          to={mobile ? "/mobile/progression" : "/statistics"} />
        {(!mobile || !uiV2Class) && <Stat icon={Sparkles} label={t("playerControls.attributes")} value={ap?.toLocaleString()} to={mobile ? "/mobile/progression" : "/skills"} />}
        <Stat icon={Landmark} label={t("playerControls.bank")} value={finance.isError ? null : finance.data === "No accounts" ? t("playerControls.noAccounts") : finance.data} to={mobile ? "/mobile/money" : "/finance/banking"} />
        <Stat icon={MapPin} label={t("playerControls.city")} value={city?.name} to={mobile ? "/mobile/travel" : "/world/current-city"} />
        <Stat icon={Clock} label={t("playerControls.localTime")} value={localTime(now, city?.timezone)} to={mobile ? "/mobile" : "/schedule"} />
      </div>
    </div>
  );
}

export function MobilePlayerHud() {
  const { profileId, error } = useActiveProfile();
  return profileId && !error ? <div className="rm-mobile-hud"><PlayerHud key={profileId} profileId={profileId} mobile /></div> : null;
}
