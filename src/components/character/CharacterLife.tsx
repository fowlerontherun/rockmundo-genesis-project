import { useQuery } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCharacterEquipment } from "@/hooks/useEquipmentStore";
import { useOwnedSkins } from "@/hooks/useSkinStore";
import { usePlayerProperties, usePlayerRental } from "@/hooks/useHousing";
import type { PlayerProfile } from "@/hooks/useGameData";
import { LifeBoard } from "./LifeBoard";

function useTotal(
  id: string,
  label: string,
  request: () => PromiseLike<{ count: number | null; error: unknown }>,
) {
  const query = useQuery({
    queryKey: ["character-life", id, label],
    staleTime: 60000,
    queryFn: async () => {
      const { count, error } = await request();
      if (error) throw error;
      return count;
    },
  });
  return query.isPending
    ? "Loading…"
    : query.isError || query.data == null
      ? label + " unavailable"
      : query.data +
        " " +
        (query.data === 1 ? (label === "children" ? "child" : label.replace(/s$/, "")) : label);
}
const head = { count: "exact", head: true } as const;
type Props = Omit<ComponentProps<typeof LifeBoard>, "summary" | "equipped" | "profile"> & {
  profile: PlayerProfile;
};
export function CharacterLife({ profile, ...props }: Props) {
  const id = profile.id;
  const gear = useCharacterEquipment(id);
  const wardrobe = useOwnedSkins(id);
  const properties = usePlayerProperties();
  const rental = usePlayerRental();
  const metadata = profile.weekly_bonus_metadata;
  const garage =
    metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata.personal_vehicles : null;
  const education = useTotal(id, "active university courses", () =>
    supabase
      .from("player_university_enrollments")
      .select("id", head)
      .eq("profile_id", id)
      .in("status", ["enrolled", "in_progress"]),
  );
  const family = useTotal(id, "children", () =>
    supabase.from("player_children").select("id", head).or(`parent_a_id.eq.${id},parent_b_id.eq.${id}`),
  );
  const contacts = useTotal(id, "connections", () =>
    supabase.from("character_relationships").select("id", head).eq("entity_a_id", id),
  );
  const badges = useTotal(id, "achievements", () =>
    supabase
      .from("player_achievements")
      .select("id", head)
      .eq("profile_id", id)
      .not("unlocked_at", "is", null),
  );
  const inventory = useTotal(id, "personal instruments", () =>
    supabase.from("player_personal_gear").select("id", head).eq("profile_id", id),
  );
  const worn = wardrobe.data?.filter((item) => item.item_type === "clothing" && item.is_equipped).length;
  const vehicles = Array.isArray(garage) ? garage.length : 0;
  return (
    <LifeBoard
      {...props}
      profile={profile}
      gearStatus={gear.isError ? "Equipment unavailable" : gear.isPending ? "Loading…" : undefined}
      equipped={(gear.data ?? []).filter(
        (item) => item.profile_id === id && item.is_equipped && item.equipment,
      )}
      summary={{
        education,
        family,
        contacts,
        badges,
        inventory,
        clothes: wardrobe.isError
          ? "Wardrobe unavailable"
          : wardrobe.isPending
            ? "Loading…"
            : worn + " skin pack " + (worn === 1 ? "item" : "items") + " worn",
        homes:
          properties.isError || rental.isError
            ? "Housing unavailable"
            : properties.isPending || rental.isPending
              ? "Loading…"
              : properties.data.length + " owned" + (rental.data ? " · Active rental" : ""),
        garage: vehicles + (vehicles === 1 ? " vehicle owned" : " vehicles owned"),
      }}
    />
  );
}
