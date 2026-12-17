export type Invitation = {
  invitation_id: string;
  incoming: boolean;
  own_pet: string;
  other_pet: string;
  other_breed: string;
  status: "pending" | "accepted";
  expires_at: string;
  accept_enabled: boolean;
};
export type ResponseAction = "accept" | "decline" | "withdraw";

export function InvitationItem({ item, busy, respond }: {
  item: Invitation;
  busy: boolean;
  respond: (action: ResponseAction) => void;
}) {
  const pending = item.incoming && item.status === "pending";
  const button = "min-h-11 rounded-md border px-3 disabled:opacity-50";
  return <li className="space-y-2 rounded-lg border p-3">
    <p className="text-xs text-muted-foreground">{item.incoming ? "Received" : "Sent"} · {item.status}</p>
    <strong>{item.own_pet} × {item.other_pet} ({item.other_breed})</strong>
    <p>Expires <time dateTime={item.expires_at}>{new Date(item.expires_at).toLocaleString()}</time></p>
    <div className="flex flex-wrap gap-2">
      {pending ? <>
        {item.accept_enabled && <button type="button" className={button + " bg-primary text-primary-foreground"}
          disabled={busy} onClick={() => respond("accept")}>Accept</button>}
        <button type="button" className={button} disabled={busy} onClick={() => respond("decline")}>Decline</button>
      </> : <button type="button" className={button} disabled={busy} onClick={() => respond("withdraw")}>
        {item.status === "accepted" ? "Withdraw consent" : "Cancel invitation"}
      </button>}
    </div>
  </li>;
}
