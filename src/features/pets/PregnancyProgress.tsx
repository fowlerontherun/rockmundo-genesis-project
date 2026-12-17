export type PregnancyStatus = {
  mother_id: string;
  stage: "gestating" | "recovering" | "birth_review_required" | "calendar_review_required";
  days_left: number | null;
  duration: number | null;
};

export function PregnancyProgress({ name, status }: { name: string; status: PregnancyStatus }) {
  const { stage, days_left: left, duration } = status;
  const valid = left !== null && duration !== null && Number.isInteger(left) &&
    Number.isInteger(duration) && left > 0 && left <= duration;
  const label = stage === "gestating" ? "Pregnancy" : "Recovery";
  return <li className="space-y-1 rounded-lg bg-muted/40 p-3">
    <strong>{name}</strong>
    {stage === "birth_review_required" ? <p>Birth due · Waiting for processing</p>
      : valid && (stage === "gestating" || stage === "recovering") ?
        <>
          <p>{label} · {left} game {left === 1 ? "day" : "days"} remaining</p>
          <progress aria-label={name + " " + label} className="w-full accent-primary"
            value={duration - left} max={duration} />
        </> : <p>Dates need review. Timing is unavailable.</p>}
  </li>;
}
