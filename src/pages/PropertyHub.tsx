import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, Building2, Home, KeyRound, Search, Wrench } from "lucide-react";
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

  useEffect(() => {
    let mounted = true;
    supabase.rpc("list_persistent_properties" as never)
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setLoadState("error");
          return;
        }
        setProperties(Array.isArray(data) ? data as PersistentProperty[] : []);
        setLoadState("ready");
      });
    return () => { mounted = false; };
  }, []);

  const featuredProperty = properties.find((property) => property.category === "residential") ?? properties[0];

  return <FMPageScaffold title="Property Hub" subtitle="Browse properties and manage mortgage applications." icon={Building2} backTo="/finances">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Home className="h-5 w-5" /> Featured listing</CardTitle></CardHeader><CardContent><p className="font-semibold">{featuredProperty ? `${featuredProperty.district} ${featuredProperty.type}` : "No listing available"}</p><p className="text-sm text-muted-foreground">Example from the marketplace, not your current residence.</p></CardContent></Card>
      <Card><CardHeader><CardTitle>Indicative value</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{featuredProperty ? formatCurrencyMinor({ amountMinor: featuredProperty.priceMinor, currencyCode: featuredProperty.currencyCode }) : "—"}</p><p className="text-sm text-muted-foreground">Persistent valuation for the selected marketplace property.</p></CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2"><Wrench className="h-5 w-5" /> Condition</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{featuredProperty ? `${featuredProperty.condition}%` : "—"}</p><p className="text-sm text-muted-foreground">Recorded condition of the featured property.</p></CardContent></Card>
    </div>

    <Card className="mt-6"><CardHeader><CardTitle className="flex items-center gap-2"><Banknote className="h-5 w-5" /> Mortgage dashboard</CardTitle><CardDescription>View your mortgage contracts and repayment information.</CardDescription></CardHeader><CardContent><div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground"><Button asChild variant="outline"><Link to="/finance/mortgages">View my mortgages</Link></Button></div></CardContent></Card>

    <Card className="mt-6"><CardHeader><CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" /> Marketplace</CardTitle><CardDescription>Persistent listings with city, district, price, size, prestige, condition and mortgage eligibility.</CardDescription></CardHeader><CardContent className="grid gap-3 md:grid-cols-2">
      {loadState === "loading" && <p className="text-sm text-muted-foreground">Loading persistent properties…</p>}
      {loadState === "error" && <p className="text-sm text-destructive">Property listings are unavailable. Refresh the page to retry.</p>}
      {loadState === "ready" && properties.length === 0 && <p className="text-sm text-muted-foreground">No persistent property listings are currently available.</p>}
      {properties.map((property) => <div key={property.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{property.district} {property.type}</p><p className="text-sm text-muted-foreground">{property.city} · {property.sizeSqm} sqm · {property.rooms} rooms · capacity {property.capacity}</p></div><Badge>{property.listingStatus.replace(/_/g, " ")}</Badge></div><div className="mt-3 grid gap-2 text-sm sm:grid-cols-3"><span>Value {formatCurrencyMinor({ amountMinor: property.priceMinor, currencyCode: property.currencyCode })}</span><span>Prestige {property.prestige}</span><span>Condition {property.condition}%</span></div><Button asChild className="mt-3" size="sm" variant="outline" disabled={!property.mortgageEligible}><Link to={`/finance/properties/${property.id}`}><KeyRound className="mr-2 h-4 w-4" /> {property.mortgageEligible ? "Start mortgage" : "Mortgage unavailable"}</Link></Button></div>)}
    </CardContent></Card>
  </FMPageScaffold>;
}
