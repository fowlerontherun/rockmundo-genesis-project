export type Partner = { id: string; name: string; breed: string; invited: boolean };
export function PartnerList({ matches, busy, send }: {
  matches: Partner[]; busy: boolean; send: (id: string) => void;
}) {
  if (!matches.length) return <p>No available matches on this page.</p>;
  return <ul className="space-y-2">{matches.slice(0,20).map(p =>
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3" key={p.id}>
      <div><strong>{p.name}</strong><p className="text-muted-foreground">{p.breed}</p></div>
      {p.invited ? <span>Invitation open</span> :
        <button type="button" className="min-h-11 rounded-md bg-primary px-3 text-primary-foreground"
          disabled={busy} onClick={() => send(p.id)}>Invite {p.name}</button>}
    </li>)}</ul>;
}
