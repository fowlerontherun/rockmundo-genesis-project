import { useMemo, useState } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { STAGE_INSTRUMENTS } from '../gig-demo-3d/instrumentCatalog';
import { equipmentRefKey, projectOwnedInstruments, suggestOwnedInstrument, type InventoryCandidate } from './ownedInstruments';

export function StagecraftInstrumentCollection({ profileId, inventory }: { profileId: string; inventory: readonly InventoryCandidate[] }) {
  const items = useMemo(() => projectOwnedInstruments(profileId, inventory), [profileId, inventory]);
  const [filter, setFilter] = useState<string>('all');
  const types = [...new Set(items.map(item => item.instrumentId))].sort();
  const effectiveFilter = types.some(type => type === filter) ? filter : 'all';
  const visible = items.filter(item => effectiveFilter === 'all' || item.instrumentId === effectiveFilter);
  const defaults = new Map(types.map(type => [type, suggestOwnedInstrument(profileId, STAGE_INSTRUMENTS[type].label, items).item]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Instrument collection</CardTitle>
        <CardDescription>Individual shop and crafted instruments available for future song arrangements. Automatic defaults are suggestions, not saved assignments.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{items.length} instruments · {items.filter(item => item.equipped).length} equipped</p>
          <label className="flex items-center gap-2 text-sm">
            Instrument type
            <select className="max-w-full rounded-md border bg-background px-2 py-1" value={effectiveFilter} onChange={event => setFilter(event.target.value)}>
              <option value="all">All types</option>
              {types.map(type => <option key={type} value={type}>{STAGE_INSTRUMENTS[type].label}</option>)}
            </select>
          </label>
        </div>
        {visible.length === 0 ? <p className="text-sm text-muted-foreground">No supported shop or crafted instruments in this collection yet.</p> : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map(item => {
              const suggested = defaults.get(item.instrumentId);
              const isDefault = suggested && equipmentRefKey(suggested.ref) === equipmentRefKey(item.ref);
              return (
                <div key={equipmentRefKey(item.ref)} className="min-w-0 space-y-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-1">
                    <span className="font-medium break-words">{item.name}</span>
                    {item.equipped && <Badge variant="secondary">Equipped</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">{STAGE_INSTRUMENTS[item.instrumentId].label} · {item.ref.source === 'luthiery' ? 'Player crafted' : 'Shop'} · Ref {item.ref.id.slice(-8)}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <span>Quality: {item.quality === null ? 'Unknown' : item.quality + '/100'}</span>
                    <span>Condition: {item.condition === null ? 'Unknown' : item.condition + '%'}</span>
                  </div>
                  {item.appearance && <p className="text-xs text-muted-foreground break-words">Colour: {item.appearance.colour} · Finish: {item.appearance.finishId}</p>}
                  {isDefault && <Badge variant="outline">Suggested default</Badge>}
                  {item.condition === 0 && <Badge variant="destructive">Needs maintenance</Badge>}
                </div>
              );
            })}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Blind-box and other legacy equipment remains in its existing inventory until duplicate ownership records can be safely reconciled. Song-specific assignments are not enabled yet.</p>
      </CardContent>
    </Card>
  );
}
