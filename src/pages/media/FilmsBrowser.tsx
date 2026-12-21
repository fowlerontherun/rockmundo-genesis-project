import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { MediaSocialHeader } from "@/components/media/MediaSocialHeader";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Film, DollarSign, Star, Search, Filter, Clapperboard } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FMPageSkeleton } from "@/components/fm/FMPageSkeleton";


interface FilmProduction {
  id: string;
  title: string;
  film_type: string;
  genre: string | null;
  description: string | null;
  min_fame_required: number;
  compensation_min: number | null;
  compensation_max: number | null;
  fame_boost: number | null;
  filming_duration_days: number | null;
  is_available: boolean;
}

const FilmsBrowser = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [availableOnly, setAvailableOnly] = useState<string>("all");

  const { data: films, isLoading } = useQuery({
    queryKey: ['films-browser'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('film_productions')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as unknown as FilmProduction[];
    }
  });

  const filmTypes = [...new Set(films?.map(f => f.film_type).filter(Boolean) || [])];

  const filteredFilms = films?.filter(film => {
    const matchesSearch = film.title?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === "all" || film.film_type === typeFilter;
    const matchesAvailable = availableOnly === "all" || (availableOnly === "available" && film.is_available);
    return matchesSearch && matchesType && matchesAvailable;
  });

  const formatCompensation = (min: number | null, max: number | null) => {
    if (!min && !max) return "TBD";
    const formatNum = (n: number) => {
      if (n >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
      if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
      return `$${n}`;
    };
    if (min && max) return `${formatNum(min)} - ${formatNum(max)}`;
    if (min) return `From ${formatNum(min)}`;
    if (max) return `Up to ${formatNum(max)}`;
    return "TBD";
  };

  if (isLoading) {
    return (
      <FMPageScaffold title="Film Productions" subtitle="Browse film and TV production opportunities" icon={Film}>
        <FMPageSkeleton kpiCount={0} actionCount={3} bodyBlocks={2} />
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Film Productions"
      subtitle="Browse film and TV production opportunities for cameos and roles"
      icon={Film}
    >
      {uiV2Class && <MediaSocialHeader title="Screen opportunities" scene="video" description="Explore productions and existing cameo or acting opportunities." links={[{label:"Media hub",to:"/media"},{label:"PR history",to:"/media/pr-history"},{label:"Inbox",to:"/inbox"}]} />}

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            aria-label="Search film productions" placeholder="Search films..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-full md:w-48">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Film Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {filmTypes.map(type => (
              <SelectItem key={type} value={type}>{type.replace('_', ' ')}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={availableOnly} onValueChange={setAvailableOnly}>
          <SelectTrigger className="w-full md:w-48">
            <Clapperboard className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Availability" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="available">Available Only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Results count */}
      <p className="text-sm text-muted-foreground">
        Showing {filteredFilms?.length || 0} productions
      </p>

      {/* Films Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredFilms?.map(film => (
          <Link key={film.id} to={`/media/films/${film.id}`} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
            <Card className="hover:shadow-lg transition-shadow h-full">
              <CardHeader className="pb-2">
                <div className="flex justify-between items-start">
                  <CardTitle className="text-lg">{film.title}</CardTitle>
                  <Badge variant={film.is_available ? "default" : "secondary"}>
                    {film.is_available ? 'Available' : 'Unavailable'}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {film.film_type?.replace('_', ' ')}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {film.genre && (
                  <Badge variant="outline">{film.genre}</Badge>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                  <span>{formatCompensation(film.compensation_min, film.compensation_max)}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Star className="h-4 w-4 text-muted-foreground" />
                  <span>Min Fame: {film.min_fame_required}</span>
                </div>
                {film.filming_duration_days && (
                  <div className="flex items-center gap-2 text-sm">
                    <Clapperboard className="h-4 w-4 text-muted-foreground" />
                    <span>{film.filming_duration_days} filming days</span>
                  </div>
                )}
                {film.fame_boost && (
                  <div className="text-sm text-green-600">
                    +{film.fame_boost} fame boost
                  </div>
                )}
                {film.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {film.description}
                  </p>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}

      </div>

      {filteredFilms?.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <Film className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No film productions found matching your criteria</p>
        </div>
      )}
    </FMPageScaffold>
  );
};

export default FilmsBrowser;
