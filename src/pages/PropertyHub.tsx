import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, Building2, Home, KeyRound, Search } from "lucide-react";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { Input } from "@/components/ui/input";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrencyMinor } from "@/services/banking/currency";

type PersistentProperty = {
  id: string;
  city: string;
  district: string;
  category: string;
  type: string;
  priceMinor: number;
  currencyCode: string;
  condition: number;
  prestige: number;
  sizeSqm: number;
  rooms: number;
  capacity: number;
  listingStatus: string;
  mortgageEligible: boolean;
};

export default function PropertyHub() {
  const [properties, setProperties] = useState<PersistentProperty[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [search, setSearch] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    setLoadState("loading");
    supabase.rpc("list_persistent_properties" as never)
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setLoadState("error");
          return;
        }
        setProperties(Array.isArray(data) ? data as PersistentProperty[] : []);
        setLoadState("ready");
      }, () => { if (mounted) setLoadState("error"); });
    return () => { mounted = false; };
  }, [retryCount]);

  const term = search.trim().toLowerCase();
  const visibleProperties = properties.filter(property => [property.city, property.district, property.type, property.category].some(value => value?.toLowerCase().includes(term)));

  return <FMPageScaffold title="Property Hub" subtitle="Browse properties and manage mortgage applications." icon={Building2} backTo="/finances">
    <OverviewGrid>
      <OverviewPanel title="Property listings" icon={Search} value={loadState === "loading" ? "Loading…" : loadState === "error" ? "Unavailable" : properties.length} description="Marketplace records · not owned homes" onClick={() => document.getElementById("property-marketplace")?.scrollIntoView({block:"start"})} />
      <OverviewPanel title="My housing" icon={Home} to="/housing?tab=owned" description="Owned homes, rentals and upkeep" />
      <OverviewPanel title="My mortgages" icon={Banknote} to="/finance/mortgages" description="Completed mortgage contracts and payments" />
    </OverviewGrid>
    <Card id="property-marketplace" className="mt-4 scroll-mt-2"><CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" /> Marketplace</CardTitle><CardDescription>Persistent listings with city, district, price, size, prestige, condition and mortgage eligibility.</CardDescription></CardHeader><CardContent className="grid gap-3 md:grid-cols-2">
      <div className="md:col-span-2"><Input value={search} onChange={event => setSearch(event.target.value)} aria-label="Search property listings" placeholder="Search city, district or property type" /></div>
      {loadState === "loading" && <p className="text-sm text-muted-foreground">Loading persistent properties…</p>}
      {loadState === "error" && <p className="text-sm text-destructive">Property listings are unavailable. <Button size="sm" variant="outline" onClick={() => setRetryCount(value => value + 1)}>Retry</Button></p>}
      {loadState === "ready" && properties.length === 0 && <p className="text-sm text-muted-foreground">No persistent property listings are currently available.</p>}
      {loadState === "ready" && properties.length > 0 && visibleProperties.length === 0 && <p className="text-sm text-muted-foreground">No listings match your search.</p>}
      {loadState === "ready" && visibleProperties.map((property) => <div key={property.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{property.district} {property.type}</p><p className="text-sm text-muted-foreground">{property.city} · {property.sizeSqm} sqm · {property.rooms} rooms · capacity {property.capacity}</p></div><Badge>{property.listingStatus.replace(/_/g, " ")}</Badge></div><div className="mt-3 grid gap-2 text-sm sm:grid-cols-3"><span>Value {formatCurrencyMinor({ amountMinor: property.priceMinor, currencyCode: property.currencyCode })}</span><span>Prestige {property.prestige}</span><span>Condition {property.condition}%</span></div><Button asChild className="mt-3" size="sm" variant="outline"><Link to={`/finance/properties/${property.id}`}><KeyRound className="mr-2 h-4 w-4" /> View property</Link></Button>{!property.mortgageEligible && <p className="mt-2 text-xs text-muted-foreground">Mortgage unavailable for this listing</p>}</div>)}
    </CardContent></Card>
  </FMPageScaffold>;
}
