import { OverviewPanel } from "@/components/hub/OverviewPanel";
import { useMemo, useState } from "react";
import { Sparkles, Zap, Trophy, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameData } from "@/hooks/useGameData";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { usePlayerAttributesQuery } from "@/hooks/usePlayerAttributesQuery";
import { useSkillCatalogue } from "@/hooks/useSkillCatalogue";
import { AttributePanel } from "@/components/attributes/AttributePanel";
import { SkillXpSpendDialog } from "@/components/skills/SkillXpSpendDialog";
import { MobileEntityCard, MobileErrorState, MobileLoadingSkeleton, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";

export default function MobileProgression() {
  const { profileId } = useActiveProfile();
  const { profile, skillProgress, xpWallet, refetch, loading, error } = useGameData();
  const attributes = usePlayerAttributesQuery(profileId);
  const catalogue = useSkillCatalogue();
  const [spendSkill, setSpendSkill] = useState<{ profileId: string | null | undefined; skill: any } | null>(null);
  const [section, setSection] = useState<"skills" | "attributes">("skills");
  const skillXp = Number(xpWallet?.skill_xp_balance ?? xpWallet?.xp_balance ?? 0);
  const ap = Number(xpWallet?.attribute_points_balance ?? 0);
  const characterReady = !!profileId && profile?.id === profileId;
  const walletReady = characterReady && !!xpWallet && !loading && !error && Number.isFinite(skillXp) && Number.isFinite(ap);

  const skills = useMemo(() => {
    const names = new Map((catalogue.data ?? []).map((item: any) => [item.slug, item]));
    return (characterReady ? skillProgress ?? [] : []).map((progress: any) => {
      const item: any = names.get(progress.skill_slug) ?? {};
      return {
        slug: progress.skill_slug,
        name: item.name ?? progress.skill_slug?.replace(/[_-]+/g, " ") ?? "Skill",
        currentLevel: Number(progress.current_level ?? 0),
        xpIntoLevel: Number(progress.xp_into_level ?? 0),
        xpRequiredForNextLevel: progress.xp_required_for_next_level == null ? null : Number(progress.xp_required_for_next_level),
        maxLevel: Number(item.max_level ?? 200),
        unlocked: Boolean(progress.is_unlocked ?? Number(progress.current_level ?? 0) > 0),
        active: item.is_active ?? true,
      };
    }).filter((skill: any) => skill.unlocked).sort((a: any, b: any) => b.currentLevel - a.currentLevel);
  }, [catalogue.data, skillProgress, characterReady]);

  const refresh = async () => { await Promise.all([refetch(), attributes.refetch(), catalogue.refetch()]); };

  return <div className="space-y-4">
    <MobileSectionHeader eyebrow="Progression" title="Spend XP & AP" description="Use Skill XP on unlocked skills and Attribute Points on core attributes." />
    <div className="grid grid-cols-2 gap-2" aria-label="Career progression summary">
      <OverviewPanel title="Skill XP" icon={Zap} value={loading || !characterReady ? "Loading…" : walletReady ? skillXp.toLocaleString() : "Unavailable"} description="Available to spend" onClick={() => setSection("skills")} />
      <OverviewPanel title="Attribute points" icon={Sparkles} value={loading || !characterReady ? "Loading…" : walletReady ? ap.toLocaleString() : "Unavailable"} description="Available to spend" onClick={() => setSection("attributes")} />
      <OverviewPanel title="Career level" icon={Trophy} value={loading || !characterReady ? "Loading…" : profile?.level == null ? "Unavailable" : `${profile.level}/100`} description="View skill progression" onClick={() => setSection("skills")} />
      <OverviewPanel title="Unlocked skills" icon={GraduationCap} value={loading || !characterReady || catalogue.isLoading ? "Loading…" : error || catalogue.isError ? "Unavailable" : skills.length} description="Review skills" onClick={() => setSection("skills")} />
    </div>
    <div role="group" aria-label="Progression details" className="grid grid-cols-2 gap-2">
      <Button type="button" className="min-h-11" variant={section === "skills" ? "default" : "outline"} aria-pressed={section === "skills"} onClick={() => setSection("skills")}>Skills</Button>
      <Button type="button" className="min-h-11" variant={section === "attributes" ? "default" : "outline"} aria-pressed={section === "attributes"} onClick={() => setSection("attributes")}>Attributes</Button>
    </div>

    {!loading && !walletReady && <MobileErrorState message="XP and AP balances could not be verified." onRetry={refresh} />}
    {section === "skills" && <MobileSectionCard title="Skills" subtitle="Spend Skill XP on skills already unlocked for this character.">
      {loading || !characterReady || catalogue.isLoading ? <MobileLoadingSkeleton /> : catalogue.isError || error ? <MobileErrorState message="Skill data could not be loaded." onRetry={refresh} /> : <div className="space-y-2">{skills.map((skill: any) => <MobileEntityCard key={skill.slug} title={skill.name} subtitle={`Level ${skill.currentLevel} • ${skill.xpIntoLevel}/${skill.xpRequiredForNextLevel ?? "Max"} XP`} icon={<Zap className="h-5 w-5" />} meta={<Button size="sm" disabled={!walletReady || !skill.active || skillXp <= 0 || skill.currentLevel >= skill.maxLevel} onClick={(event) => { event.stopPropagation(); setSpendSkill({ profileId, skill }); }}>Spend XP</Button>} />)}</div>}
    </MobileSectionCard>}

    {section === "attributes" && <MobileSectionCard title="Attributes" subtitle="Spend AP on your core character attributes." action={<MobileStatusBadge tone={ap > 0 ? "success" : "neutral"}>{walletReady ? ap + " AP" : "— AP"}</MobileStatusBadge>}>
      {attributes.isLoading ? <MobileLoadingSkeleton /> : attributes.isError ? <MobileErrorState message="Attributes could not be loaded." onRetry={() => attributes.refetch()} /> : !walletReady ? <p className="text-sm text-muted-foreground">Verify your AP balance before spending.</p> : <AttributePanel attributes={attributes.data ?? null} xpBalance={ap} onXpSpent={refresh} />}
    </MobileSectionCard>}

    {spendSkill && spendSkill.profileId === profileId && walletReady && <SkillXpSpendDialog open={!!spendSkill} onOpenChange={(open) => !open && setSpendSkill(null)} skill={spendSkill.skill} availableSkillXp={skillXp} onSpent={refresh} />}
  </div>;
}
