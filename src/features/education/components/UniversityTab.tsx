import { uiV2Class } from "@/config/uiV2";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { Loader2, GraduationCap, Search, MapPin, Globe, Filter, Music, Mic, Headphones, Radio, Zap, PenTool, Cpu, X, Clock, DollarSign, TrendingUp, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  calculateUniversityCourseDuration,
  calculateUniversityCoursePrice,
  calculateUniversityCourseTotalXpRange,
  getUniversityPrestigeBand,
  getUniversityQualityBand,
  normalizeUniversityRating,
} from "@/lib/universityBalance";
import { isEducationSkillVisible, useSkillTierAccess } from "../hooks/useSkillTierAccess";
import { matchesEducationSkillFocus } from "../utils/educationSkillFocus";

interface University {
  id: string;
  name: string;
  city: string | null;
  prestige: number | null;
  quality_of_learning: number | null;
  course_cost_modifier: number | null;
  description: string | null;
}

interface CourseWithUniversity {
  id: string;
  name: string;
  skill_slug: string;
  base_price: number;
  base_duration_days: number | null;
  required_skill_level: number | null;
  xp_per_day_min: number | null;
  xp_per_day_max: number | null;
  university_id: string;
  universities: {
    id: string;
    name: string;
    city: string | null;
    prestige: number | null;
    quality_of_learning: number | null;
    course_cost_modifier: number | null;
  } | null;
}

// Skill category mapping for filters
const SKILL_CATEGORIES = [
  { value: "all", label: "All Categories", icon: Filter },
  { value: "instrument", label: "Instruments", icon: Music },
  { value: "vocals", label: "Vocals & Lyrics", icon: Mic },
  { value: "genre", label: "Genres", icon: Radio },
  { value: "other", label: "Other Skills", icon: GraduationCap },
  { value: "production", label: "Production", icon: Headphones },
  { value: "performance", label: "Performance", icon: Zap },
  { value: "composition", label: "Composition", icon: PenTool },
  { value: "technology", label: "Technology", icon: Cpu },
] as const;

type SkillCategory = (typeof SKILL_CATEGORIES)[number]["value"];

function getSkillCategory(slug: string): SkillCategory {
  // Instruments
  if (
    /^(guitar|bass|drums|piano|basic_keyboard|basic_strings|basic_brass|basic_woodwinds|basic_percussions|basic_electronic_instruments|professional_keyboard|professional_strings|professional_bass|guitar_mastery|drums_mastery|piano_mastery)/.test(slug)
  ) return "instrument";
  // Vocals
  if (/^(basic_singing|basic_lyrics|professional_singing|lead_vocals)/.test(slug)) return "vocals";
  // Production
  if (/(daw|beatmaking|mixing|mastering|record_production|sampling|sound_design|vocal_tuning)/.test(slug)) return "production";
  // Performance
  if (/(showmanship|crowd|stage|streaming|social_media|visual_performance|live_looping|dj|midi|rapping)/.test(slug)) return "performance";
  // Composition
  if (/(composing|songwriting|arrangement)/.test(slug)) return "composition";
  // Technology
  if (/(ai_music)/.test(slug)) return "technology";
  // Genre
  if (/(rock|pop|rnb|country|reggae|classical|metal|jazz|blues|hip_hop|edm|punk|flamenco|trap|drill|synthwave|hyperpop|indie|lofi|world|african|afrobeats|latin|kpop|jpop|electronica|soul|metalcore|neo_soul|amapiano)/.test(slug)) return "genre";
  return "other"; // unknown skill types are not automatically musical genres
}

function formatSkillSlug(slug: string): string {
  return slug
    .replace(/^(basic_|professional_|instruments_basic_|genres_basic_)/, "")
    .replace(/_mastery$/, " (mastery)")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const UniversityTab = () => {
  const universityBase = useLocation().pathname.startsWith("/mobile") ? "/mobile/university/" : "/university/";
  const { profileId } = useActiveProfile();
  const focusedSkill = new URLSearchParams(window.location.search).get("skill");
  const [searchQuery, setSearchQuery] = useState("");
  // Skill-first links should compare the full catalogue, not silently restrict to a city.
  const [selectedCity, setSelectedCity] = useState<string>(() => new URLSearchParams(window.location.search).get("skill") ? "all" : "current");
  const [selectedCategory, setSelectedCategory] = useState<SkillCategory>("all");
  const [viewMode, setViewMode] = useState<"universities" | "courses">("courses");

  // Fetch profile with current city
  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["profile_with_city", profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(`
          id,
          current_city_id,
          cities:current_city_id (
            id,
            name
          )
        `)
        .eq("id", profileId!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!profileId,
  });

  const currentCityName = (profile?.cities as { name?: string } | null)?.name ?? null;

  const { data: currentEnrollments = [] } = useQuery({
    queryKey: ["current_enrollment", profile?.id],
    queryFn: async () => {
      if (!profile?.id) return [];
      
      const { data, error } = await supabase
        .from("player_university_enrollments")
        .select(`
          id,
          university_id,
          course_id,
          university_courses (
            name,
            base_duration_days
          ),
          universities (
            name
          ),
          days_attended,
          total_xp_earned,
          scheduled_end_date,
          auto_attend
        `)
        .eq("profile_id", profile.id)
        .in("status", ["enrolled", "in_progress"])
        .order("enrolled_at", { ascending: false })
        .limit(100);

      if (error) throw error;
      return data ?? [];
    },
    enabled: !!profile?.id,
  });

  const currentEnrollment = currentEnrollments[0] ?? null;
  const { data: professorVisits = [], isError: professorVisitsError } = useQuery({
    queryKey: ["active_professor_residencies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("active_professor_residencies")
        .select("id,university_id,name,skill_family,ends_at");
      if (error) throw error;
      return (data ?? []) as { id: string; university_id: string; name: string; skill_family: string; ends_at: string }[];
    },
    staleTime: 5 * 60 * 1000,
  });
  const professorByUniversity = useMemo(() => {
    const groups = new Map<string, typeof professorVisits>();
    for (const visit of professorVisits) groups.set(visit.university_id, [...(groups.get(visit.university_id) ?? []), visit]);
    return groups;
  }, [professorVisits]);

  const { data: universities, isLoading } = useQuery({
    queryKey: ["universities"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("universities")
        .select("*")
        .order("prestige", { ascending: false });
      if (error) throw error;
      return data as University[];
    },
  });

  const globalSearchTerm = searchQuery.trim().replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim();
  const globalSearchRequired = selectedCity === "all" && !focusedSkill && globalSearchTerm.length < 2;
  const { data: courses, isLoading: coursesLoading } = useQuery({
    queryKey: ["all_courses_with_unis", focusedSkill, selectedCity, currentCityName, selectedCity === "all" ? searchQuery.trim() : ""],
    queryFn: async () => {
      const batchSize = 1000;
      const allCourses: CourseWithUniversity[] = [];
      let offset = 0;
      let hasMore = true;
      const desiredCity = selectedCity === "current" ? currentCityName : selectedCity === "all" ? null : selectedCity;
      const universityIds = desiredCity
        ? (universities ?? []).filter((university) => university.city === desiredCity).map((university) => university.id)
        : null;

      if (universityIds && universityIds.length === 0) return [];

      while (hasMore) {
        let request = supabase
          .from("university_courses")
          .select(`
            id,
            name,
            skill_slug,
            base_price,
            base_duration_days,
            required_skill_level,
            xp_per_day_min,
            xp_per_day_max,
            university_id,
            universities (
              id,
              name,
              city,
              prestige,
              quality_of_learning,
              course_cost_modifier
            )
          `)
          .eq("is_active", true);
        // Skill-first discovery should not download tens of thousands of
        // unrelated university courses before filtering them in the browser.
        if (focusedSkill) request = request.eq("skill_slug", focusedSkill);
        if (selectedCity === "all" && !focusedSkill) {
          // Global search is server-side to avoid transferring the full 33k+
          // course catalogue on every visit. Avoid PostgREST filter syntax.
          request = request.or(`name.ilike.%${globalSearchTerm}%,skill_slug.ilike.%${globalSearchTerm.replace(/ /g, "_")}%`);
        }
        // Most players need a local course. Filter on the server so visiting
        // their local catalogue does not download the global 33k+ rows.
        if (universityIds) request = request.in("university_id", universityIds);
        const { data, error } = await request
          .order("name")
          .order("id")
          .range(offset, offset + batchSize - 1);
        if (error) throw error;

        if (data && data.length > 0) {
          allCourses.push(...(data as CourseWithUniversity[]));
          offset += batchSize;
          hasMore = data.length === batchSize;
        } else {
          hasMore = false;
        }
      }

      return allCourses;
    },
    enabled: !!universities && !globalSearchRequired && (selectedCity !== "current" || !!currentCityName),
  });

  const tierAccess = useSkillTierAccess(profileId, (courses ?? []).map((course) => course.skill_slug));
  const accessBySkill = useMemo(() => tierAccess.data ?? new Map<string, boolean>(), [tierAccess.data]);

  // Counts must reflect only courses this character is eligible to discover.
  const visibleCourseCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const course of courses ?? []) {
      if (!isEducationSkillVisible(course.skill_slug, accessBySkill)) continue;
      counts.set(course.university_id, (counts.get(course.university_id) ?? 0) + 1);
    }
    return counts;
  }, [courses, accessBySkill]);

  // Get unique cities from universities
  const availableCities = useMemo(() => {
    if (!universities) return [];
    const cities = new Set(universities.map(u => u.city).filter(Boolean) as string[]);
    return Array.from(cities).sort();
  }, [universities]);

  // Determine which city to filter by
  const filterCity = useMemo(() => {
    if (selectedCity === "all") return null;
    if (selectedCity === "current") return currentCityName;
    return selectedCity;
  }, [selectedCity, currentCityName]);

  // Filter universities
  const filteredUniversities = useMemo(() => {
    if (!universities) return [];
    
    let result = universities;
    if (selectedCity === "current" && !currentCityName) return [];
    
    if (filterCity) {
      result = result.filter(u => u.city === filterCity);
    }
    
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      const queryWords = query.split(/\s+/);
      result = result.filter(u => {
        const searchText = [u.name, u.city, u.description].filter(Boolean).join(" ").toLowerCase();
        return queryWords.every(word => searchText.includes(word));
      });
    }
    
    return result;
  }, [universities, selectedCity, currentCityName, filterCity, searchQuery]);

  // Filter courses
  const filteredCourses = useMemo(() => {
    if (!courses) return [];
    
    let result = courses;
    if (selectedCity === "current" && !currentCityName) return [];

    result = result.filter(c => isEducationSkillVisible(c.skill_slug, accessBySkill) && matchesEducationSkillFocus(c.skill_slug, focusedSkill));

    // Filter by city
    if (filterCity) {
      result = result.filter(c => c.universities?.city === filterCity);
    }

    // Filter by skill category
    if (selectedCategory !== "all") {
      result = result.filter(c => getSkillCategory(c.skill_slug) === selectedCategory);
    }
    
    // Filter by search query — match against name, formatted skill, university name, city
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      const queryWords = query.split(/\s+/);
      result = result.filter(c => {
        const formattedSkill = formatSkillSlug(c.skill_slug);
        const searchText = [
          c.name,
          formattedSkill,
          c.skill_slug,
          c.universities?.name,
          c.universities?.city,
        ].filter(Boolean).join(" ").toLowerCase();
        return queryWords.every(word => searchText.includes(word));
      });
    }
    
    return result;
  }, [courses, selectedCity, currentCityName, filterCity, searchQuery, selectedCategory, accessBySkill, focusedSkill]);

  // Group filtered universities by city
  const groupedUniversities = useMemo(() => {
    const groups = new Map<string, University[]>();
    for (const uni of filteredUniversities) {
      const city = uni.city || "Other";
      const existing = groups.get(city) || [];
      existing.push(uni);
      groups.set(city, existing);
    }
    return Object.fromEntries(groups.entries());
  }, [filteredUniversities]);

  // Count courses per category for badges
  const categoryCounts = useMemo(() => {
    if (!courses) return {};
    const counts: Record<string, number> = {};
    let cityFiltered = courses;
    if (selectedCity === "current" && !currentCityName) return {};
    cityFiltered = cityFiltered.filter(c => isEducationSkillVisible(c.skill_slug, accessBySkill) && matchesEducationSkillFocus(c.skill_slug, focusedSkill));
    if (filterCity) {
      cityFiltered = cityFiltered.filter(c => c.universities?.city === filterCity);
    }
    for (const c of cityFiltered) {
      const cat = getSkillCategory(c.skill_slug);
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [courses, selectedCity, currentCityName, filterCity, accessBySkill, focusedSkill]);

  const hasActiveFilters = searchQuery.trim() || selectedCity !== "current" || selectedCategory !== "all";

  const clearAllFilters = () => {
    setSearchQuery("");
    setSelectedCity(focusedSkill ? "all" : "current");
    setSelectedCategory("all");
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Find a Course</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Search for the skill you want to learn, compare university quality and daily XP, then choose a course. Higher-quality universities offer stronger learning rewards.
        </p>
      </div>

      {uiV2Class && professorVisitsError && <p role="status" className="text-sm text-muted-foreground">Super Professor residency information is unavailable.</p>}
      {tierAccess.isError && <Alert role="alert"><AlertDescription>Could not verify skill unlocks. Higher-tier courses are hidden until verification succeeds.</AlertDescription></Alert>}
      {currentEnrollments.length > 1 && <Alert role="alert"><AlertDescription>You have {currentEnrollments.length} active university enrollments. Review every course before enrolling again.</AlertDescription></Alert>}
      {currentEnrollment && (
        <Card className="border-primary/50 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="space-y-1">
              <p className="flex items-center gap-2 text-sm font-semibold"><GraduationCap className="h-4 w-4" /> Your current course</p>
              <p className="font-medium">{currentEnrollment.university_courses?.name}</p>
              <p className="text-xs text-muted-foreground">
                {currentEnrollment.universities?.name} · {currentEnrollment.days_attended ?? 0} days attended · {(currentEnrollment.total_xp_earned ?? 0).toLocaleString()} XP earned
                {currentEnrollment.auto_attend ? " · Auto-attend on" : " · Manual attendance"}
              </p>
            </div>
            <Button asChild size="sm">
              <Link to={`${universityBase}${currentEnrollment.university_id}?enrollment=${currentEnrollment.id}`}>Manage course</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {selectedCity === "current" && !currentCityName && <Alert role="alert"><AlertDescription>Your character city could not be loaded. Choose All Cities to browse worldwide.</AlertDescription></Alert>}
      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={viewMode === "universities" ? "Search universities..." : "What skill do you want to learn?"}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          
          <Select value={selectedCity} onValueChange={setSelectedCity}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <MapPin className="mr-2 h-4 w-4" />
              <SelectValue placeholder="Select city" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">
                <div className="flex items-center gap-2">
                  <MapPin className="h-3 w-3" />
                  {currentCityName ? `My City (${currentCityName})` : "My City"}
                </div>
              </SelectItem>
              <SelectItem value="all">
                <div className="flex items-center gap-2">
                  <Globe className="h-3 w-3" />
                  All Cities
                </div>
              </SelectItem>
              {availableCities.map((city) => (
                <SelectItem key={city} value={city}>
                  {city}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Higher-tier courses are never offered before unlock. */}

        {/* A single category chooser keeps mobile course discovery uncluttered. */}
        {viewMode === "courses" && (
          <Select value={selectedCategory} onValueChange={(value) => setSelectedCategory(value as SkillCategory)}>
            <SelectTrigger className="w-full sm:w-[240px]" aria-label="Filter course category">
              <Filter className="mr-2 h-4 w-4" />
              <SelectValue placeholder="Skill category" />
            </SelectTrigger>
            <SelectContent>
              {SKILL_CATEGORIES.map((cat) => (
                <SelectItem value={cat.value} key={cat.value}>
                  {cat.label}{cat.value !== "all" ? ` (${categoryCounts[cat.value] ?? 0})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {/* Active filters summary */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Active filters:</span>
            {searchQuery.trim() && (
              <Badge variant="secondary" className="gap-1 text-xs">
                "{searchQuery}"
                <X className="h-3 w-3 cursor-pointer" onClick={() => setSearchQuery("")} />
              </Badge>
            )}
            {selectedCity !== "current" && (
              <Badge variant="secondary" className="gap-1 text-xs">
                {selectedCity === "all" ? "All Cities" : selectedCity}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedCity("current")} />
              </Badge>
            )}
            {selectedCategory !== "all" && (
              <Badge variant="secondary" className="gap-1 text-xs">
                {SKILL_CATEGORIES.find(c => c.value === selectedCategory)?.label}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedCategory("all")} />
              </Badge>
            )}
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={clearAllFilters}>
              Clear all
            </Button>
          </div>
        )}
      </div>

      {/* View Mode Tabs */}
      <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as "universities" | "courses")}>
        <TabsList>
          <TabsTrigger value="universities" className="gap-2">
            <GraduationCap className="h-4 w-4" />
            <span>Universities</span>
          </TabsTrigger>
          <TabsTrigger value="courses" className="gap-2">
            <Filter className="h-4 w-4" />
            <span>Courses</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="universities" className="mt-4">
          {isLoading && (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading universities...
            </div>
          )}

          {!isLoading && filteredUniversities.length === 0 && (
            <div className="py-12 text-center text-muted-foreground">
              <GraduationCap className="mx-auto h-12 w-12 opacity-50" />
              <p className="mt-4">No universities found{filterCity ? ` in ${filterCity}` : ""}.</p>
              {filterCity && (
                <Button
                  variant="link"
                  onClick={() => setSelectedCity("all")}
                  className="mt-2"
                >
                  View all cities
                </Button>
              )}
            </div>
          )}

          {!isLoading &&
            Object.entries(groupedUniversities).map(([city, cityUniversities]) => (
              <div key={city} className="mb-6 space-y-4">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold">{city}</h3>
                  <Badge variant="secondary" className="text-xs">
                    {cityUniversities.length} {cityUniversities.length === 1 ? "university" : "universities"}
                  </Badge>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {cityUniversities.map((uni) => {
                    const courseCount = visibleCourseCounts.get(uni.id) ?? 0;
                    const prestigeRating = normalizeUniversityRating(uni.prestige);
                    const qualityRating = normalizeUniversityRating(uni.quality_of_learning);
                    const prestigeBand = getUniversityPrestigeBand(prestigeRating);
                    const qualityBand = getUniversityQualityBand(qualityRating);

                    return (
                      <Card key={uni.id} className={uiV2Class ? "rm-game-panel min-w-0 hover:border-primary/50" : "transition-all hover:border-primary/50 hover:shadow-md"}>
                        <CardHeader className="pb-3">
                          <CardTitle className="text-base leading-snug">{uni.name}</CardTitle>
                          {professorByUniversity.has(uni.id) && (
                            <p className="text-xs font-medium text-amber-600">Visiting: {(professorByUniversity.get(uni.id) ?? []).map(visit => `${visit.name} · +70% ${visit.skill_family.replace(/_/g, " ")} XP`).join("; ")}</p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary" className="text-xs">
                              Prestige {prestigeRating}/100 · {prestigeBand.label}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              Quality {qualityRating}/100 · {qualityBand.label}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {uni.description && (
                            <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                              {uni.description}
                            </p>
                          )}
                          <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">Cost modifier</span>
                              <span className="font-semibold">{uni.course_cost_modifier}x</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">Courses</span>
                              <span className="font-semibold">{courseCount}</span>
                            </div>
                          </div>
                          <Button asChild variant="secondary" size="sm" className="w-full">
                            <Link to={`${universityBase}${uni.id}`}>Browse Courses</Link>
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
        </TabsContent>

        <TabsContent value="courses" className="mt-4">
          {(coursesLoading || isLoading || profileLoading) && (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading courses...
            </div>
          )}

          {globalSearchRequired && (
            <div className="rounded-lg border bg-muted/20 p-5 text-sm text-muted-foreground">
              Enter a skill or course name above to search universities worldwide, or choose a city to browse its complete catalogue.
            </div>
          )}

          {!globalSearchRequired && !coursesLoading && !isLoading && !profileLoading && filteredCourses.length === 0 && (
            <div className="py-12 text-center text-muted-foreground">
              <Filter className="mx-auto h-12 w-12 opacity-50" />
              <p className="mt-4">No courses found{searchQuery ? ` matching "${searchQuery}"` : ""}.</p>
              {hasActiveFilters && (
                <Button
                  variant="link"
                  onClick={clearAllFilters}
                  className="mt-2"
                >
                  Clear all filters
                </Button>
              )}
            </div>
          )}

          {!coursesLoading && !isLoading && filteredCourses.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Found {filteredCourses.length} courses
                {filterCity ? ` in ${filterCity}` : ""}
                {selectedCategory !== "all" ? ` in ${SKILL_CATEGORIES.find(c => c.value === selectedCategory)?.label}` : ""}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredCourses
                  .slice()
                  .sort((a, b) => {
                    // Put the strongest local learning options first, so players
                    // see meaningful quality differences before picking a course.
                    const localDifference = Number(b.universities?.city === currentCityName) - Number(a.universities?.city === currentCityName);
                    return localDifference
                      || (b.universities?.quality_of_learning ?? 0) - (a.universities?.quality_of_learning ?? 0)
                      || (b.xp_per_day_max ?? 0) - (a.xp_per_day_max ?? 0)
                      || a.name.localeCompare(b.name);
                  })
                  .slice(0, 50)
                  .map((course) => {
                  const locked = !isEducationSkillVisible(course.skill_slug, accessBySkill);
                  const effectivePrice = calculateUniversityCoursePrice(
                    course.base_price,
                    course.universities?.course_cost_modifier,
                  );
                  const effectiveDuration = calculateUniversityCourseDuration(
                    course.base_duration_days,
                    course.universities?.quality_of_learning,
                  );
                  const totalXpRange = calculateUniversityCourseTotalXpRange(
                    course.xp_per_day_min,
                    course.xp_per_day_max,
                    effectiveDuration,
                  );

                  return (
                    <Card key={course.id} className={uiV2Class ? "rm-game-panel min-w-0 hover:border-primary/50" : "transition-all hover:border-primary/50"}>
                      <CardContent className="p-4">
                        <div className="space-y-2">
                          <h4 className="font-medium leading-tight">{course.name}</h4>
                          <div className="flex flex-wrap gap-1.5">
                            <Badge variant="outline" className="text-xs">
                              {formatSkillSlug(course.skill_slug)}
                            </Badge>
                            {locked && (
                              <Badge variant="outline" className="gap-1 text-xs">
                                <Lock className="h-3 w-3" /> Locked
                              </Badge>
                            )}
                            <Badge variant="secondary" className="gap-1 text-xs">
                              <DollarSign className="h-3 w-3" />
                              {effectivePrice.toLocaleString()}
                            </Badge>
                            <Badge variant="secondary" className="gap-1 text-xs">
                              <Clock className="h-3 w-3" />
                              {effectiveDuration}d
                            </Badge>
                            <Badge variant="secondary" className="gap-1 text-xs">
                              <TrendingUp className="h-3 w-3" />
                              {course.xp_per_day_min}-{course.xp_per_day_max} XP/day
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              Quality {normalizeUniversityRating(course.universities?.quality_of_learning)}/100
                            </Badge>
                            {course.required_skill_level != null && course.required_skill_level > 0 && (
                              <Badge variant="outline" className="text-xs text-muted-foreground">
                                Lvl {course.required_skill_level}+
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Full attendance + completion: {totalXpRange.minimum.toLocaleString()}-{totalXpRange.maximum.toLocaleString()} XP
                          </div>
                          {course.universities && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <GraduationCap className="h-3 w-3" />
                              <span className="truncate">{course.universities.name}</span>
                            </div>
                          )}
                          {course.universities?.city && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <MapPin className="h-3 w-3" />
                              <span>{course.universities.city}</span>
                            </div>
                          )}
                          {locked ? (
                            <div className="mt-2 rounded-md border bg-muted/30 p-2 text-center text-xs text-muted-foreground">
                              Max the previous skill tier to unlock enrollment.
                            </div>
                          ) : (
                            <Button asChild size="sm" className="mt-2 w-full">
                              <Link to={`${universityBase}${course.university_id}?course=${course.id}`}>Choose this course</Link>
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              {filteredCourses.length > 50 && (
                <p className="text-center text-sm text-muted-foreground">
                  Showing first 50 of {filteredCourses.length} courses. Refine your search for more specific results.
                </p>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};
