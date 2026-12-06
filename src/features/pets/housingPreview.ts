import type { PetSpecies } from "./catalog";
import type { PlayerProperty, PlayerRental } from "@/hooks/useHousing";

export const SPECIES_LABELS: Record<PetSpecies,string> = {
  dog: "Dogs", cat: "Cats", rabbit: "Rabbits", "guinea-pig": "Guinea pigs", hamster: "Hamsters",
};

type HousingPreview = {
  country: string | null;
  properties: readonly PlayerProperty[] | undefined;
  rental: PlayerRental | null | undefined;
  pending: boolean;
  failed: boolean;
};
export type HousingPreviewResult = "unknown" | "no-home" | "review-required";

/** Preliminary housing discovery only. Never grants adoption capacity. */
export function assessPetHousingPreview(input: HousingPreview): HousingPreviewResult {
  if(input.pending || input.failed || !input.country || !input.properties || input.rental === undefined) return "unknown";
  const home = input.properties.some(p =>
    p.country === input.country && p.is_primary === true && p.is_rented_out === false &&
    p.housing_types?.is_active === true);
  const rental = input.rental;
  const activeRental = rental?.country === input.country && rental.status === "active" &&
    rental.ended_at === null && !!rental.rental_types;
  return home || activeRental ? "review-required" : "no-home";
}
