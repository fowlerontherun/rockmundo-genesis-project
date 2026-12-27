/** Only the server calculates demand. Never present an old result for edited inputs. */
export function FestivalDemandForecast({ stale, changed, basisPoints }: {
  stale: boolean;
  changed: boolean;
  basisPoints: number | null | undefined;
}) {
  return (
    <output className="block text-xs text-muted-foreground" htmlFor="festival-ticket-price festival-tickets-available">
      {stale ? "Reload the saved plan to see the latest forecast." :
        changed || basisPoints == null
          ? "Save your price and availability to recalculate demand."
          : `Forecast sell-through: ${basisPoints / 100}%`}
    </output>
  );
}
