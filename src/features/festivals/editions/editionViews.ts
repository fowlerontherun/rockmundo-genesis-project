import type { FestivalCompanyEdition } from "./repository";

/** One active edition, preferring the live event before the next planning year. */
export function currentFestivalEdition(editions: FestivalCompanyEdition[]) {
  return editions.filter(edition => edition.editable).sort((a, b) =>
    Number(b.status === "live") - Number(a.status === "live") ||
    a.editionYear - b.editionYear || a.festivalEditionId.localeCompare(b.festivalEditionId),
  )[0] ?? null;
}

export function previousFestivalResults(editions: FestivalCompanyEdition[], currentGameYear: number) {
  return editions.filter(edition => !edition.editable && edition.editionYear <= currentGameYear)
    .sort((a, b) => b.editionYear - a.editionYear || a.festivalEditionId.localeCompare(b.festivalEditionId));
}