import { uiV2Class } from "@/config/uiV2";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { matchesWorldSearch, worldNumber } from "@/components/world/worldPresentation";
import { Music, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface Studio {
  id: string;
  name: string;
  hourly_rate: number;
  quality_rating: number;
  specialties: string[] | null;
  equipment_rating: number;
  available_slots: number;
  district?: {
    name: string;
  } | null;
}

interface CityStudiosSectionProps {
  studios: Studio[];
}

export const CityStudiosSection = ({ studios }: CityStudiosSectionProps) => {
  const [search,setSearch] = useState("");
  const visible = uiV2Class ? studios.filter(studio => matchesWorldSearch(search,[studio.name,studio.district?.name,...(studio.specialties ?? [])])) : studios;
  if (!studios.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Music className="h-5 w-5 text-primary" />
            Recording Studios
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground">
            No recording studios available in this city yet.
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Music className="h-5 w-5 text-primary" />
          Recording Studios
        </CardTitle>
      </CardHeader>
      <CardContent className={uiV2Class ? "space-y-2 p-3" : "space-y-4"}>
        {uiV2Class && <><Input aria-label="Search recording studios" placeholder="Studio, district or specialty" value={search} onChange={event => setSearch(event.target.value)} /><p className="text-xs text-muted-foreground" role="status">{visible.length} of {studios.length} studios</p></>}
        {visible.map((studio) => (
          <div key={studio.id} className={uiV2Class ? "space-y-2 rounded-lg border p-2" : "space-y-3 rounded-lg border border-border/60 p-4 hover:border-primary/50 transition-colors"}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h3 className="text-base font-semibold">{studio.name}</h3>
                {studio.district && (
                  <p className="text-sm text-muted-foreground">{studio.district.name}</p>
                )}
              </div>
              <div className="text-right">
                <div className="text-lg font-bold">{uiV2Class ? `${worldNumber(studio.hourly_rate)}/hr (game rate)` : `${studio.hourly_rate}/hr`}</div>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />
                  <span>{uiV2Class ? worldNumber(studio.quality_rating,"/100") : `${studio.quality_rating}/100`}</span>
                </div>
              </div>
            </div>
            {studio.specialties && studio.specialties.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {studio.specialties.map((specialty) => (
                  <Badge key={`${studio.id}-${specialty}`} variant="secondary">
                    {specialty}
                  </Badge>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between pt-2">
              <div className="flex gap-4 text-xs text-muted-foreground">
                <span>Equipment: {uiV2Class ? worldNumber(studio.equipment_rating,"/100") : `${studio.equipment_rating}/100`}</span>
                <span>Available slots: {uiV2Class ? worldNumber(studio.available_slots) : studio.available_slots}</span>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/recording-studio">Book Session</Link>
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};
