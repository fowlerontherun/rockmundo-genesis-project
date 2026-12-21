import { classWindowUtcLabel } from "@/features/education/utils/developmentPresentation";
import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";
import { LiveWorkspaceHeader } from "@/components/gig/LiveWorkspaceHeader";
import { useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { GraduationCap, Clock, DollarSign, TrendingUp, Users, ChevronDown, CalendarCheck, Search, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { EnrollmentProgressCard } from "@/components/university/EnrollmentProgressCard";
import { VisitingProfessors } from "@/components/university/VisitingProfessors";
import { AttendanceCard } from "@/components/university/AttendanceCard";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useUniversityAttendance } from "@/hooks/useUniversityAttendance";
import { format } from "date-fns";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FMPageSkeleton } from "@/components/fm/FMPageSkeleton";
import {
  calculateUniversityCourseDuration,
  calculateUniversityCoursePrice,
  calculateUniversityCourseTotalXpRange,
  getUniversityPrestigeBand,
  getUniversityQualityBand,
  normalizeUniversityRating,
} from "@/lib/universityBalance";
import { getEquivalentSkillLevel } from "@/lib/skillSlugAliases";
import { isEducationSkillVisible, useSkillTierAccess } from "@/features/education/hooks/useSkillTierAccess";

const formatClassWindowLabel = (startHour: number, endHour: number) => {
  if (uiV2Class) return classWindowUtcLabel(startHour, endHour);
  const sanitizedStart = Math.min(Math.max(Math.floor(startHour), 0), 23);
  const sanitizedEnd = Math.min(Math.max(Math.floor(endHour), sanitizedStart + 1), 24);
  const startDate = new Date();
  startDate.setHours(sanitizedStart, 0, 0, 0);
  const endDate = new Date();
  endDate.setHours(sanitizedEnd, 0, 0, 0);
  return `${format(startDate, "h a")} - ${format(endDate, "h a")}`;
};

interface University {
  id: string;
  name: string;
  city: string | null;
  prestige: number | null;
  quality_of_learning: number | null;
  course_cost_modifier: number | null;
  description: string | null;
}

interface Course {
  id: string;
  skill_slug: string;
  name: string;
  description: string | null;
  base_price: number;
  base_duration_days: number;
  required_skill_level: number;
  xp_per_day_min: number;
  xp_per_day_max: number;
  max_enrollments: number | null;
  is_active: boolean;
  class_start_hour: number | null;
  class_end_hour: number | null;
}

interface SkillProgress {
  skill_slug: string;
  current_level: number;
}

interface SkillDefinition {
  id: string;
  slug: string;
  display_name: string | null;
  tier_caps: Record<string, unknown> | null;
}

interface SkillParentLink {
  skill_id: string;
  parent_skill_id: string;
  unlock_threshold: number | null;
}

interface CoursePrerequisite {
  slug: string;
  requiredLevel: number;
  label: string;
  currentLevel: number;
}

export default function UniversityDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const educationReturnPath = location.pathname.startsWith("/mobile/") ? "/mobile/education" : "/education";
  const focusedCourseId = new URLSearchParams(location.search).get("course");
  const { toast } = useToast();
  const { profileId, userId } = useActiveProfile();
  const queryClient = useQueryClient();
  const [courseSearch, setCourseSearch] = useState("");
  const [showAllCourses, setShowAllCourses] = useState(false);

  const { data: university, isLoading: universityLoading, isError: universityError, refetch: retryUniversity } = useQuery({
    queryKey: ["university", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("universities")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as University;
    },
    enabled: !!id,
  });

  const { data: courses } = useQuery({
    queryKey: ["university_courses", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("university_courses")
        .select("*")
        .eq("university_id", id)
        .eq("is_active", true)
        .order("required_skill_level");
      if (error) throw error;
      return data as Course[];
    },
    enabled: !!id,
  });

  const tierAccess = useSkillTierAccess(profileId, (courses ?? []).map((course) => course.skill_slug));
  const accessBySkill = tierAccess.data ?? new Map<string, boolean>();

  const { data: courseEnrollmentCounts } = useQuery({
    queryKey: ["university_course_enrollment_counts", id],
    queryFn: async () => {
      const rows: Array<{course_id: string}> = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase
          .from("player_university_enrollments")
          .select("course_id")
          .eq("university_id", id)
          .in("status", ["enrolled", "in_progress"])
          .order("id").range(offset, offset + 499);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 500) break;
      }
      return rows.reduce((acc, enrollment) => {
        const courseId = (enrollment as { course_id: string }).course_id;
        acc[courseId] = (acc[courseId] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
    },
    enabled: !!id,
  });

  const { data: coursePerformance } = useQuery({
    queryKey: ["university_course_performance", id],
    queryFn: async () => {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const since = sevenDaysAgo.toISOString().split("T")[0];

      const rows: Array<any> = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase
          .from("player_university_attendance")
          .select(`
            xp_earned,
            player_university_enrollments!inner (
              course_id,
              university_id
            )
          `)
          .eq("player_university_enrollments.university_id", id)
          .gte("attendance_date", since)
          .order("id").range(offset, offset + 499);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 500) break;
      }
      return rows.reduce((acc, record) => {
        const enrollment = (record as any).player_university_enrollments;
        if (!enrollment?.course_id) {
          return acc;
        }

        const stats = acc[enrollment.course_id] || { totalXp: 0, count: 0 };
        stats.totalXp += record.xp_earned;
        stats.count += 1;
        acc[enrollment.course_id] = stats;
        return acc;
      }, {} as Record<string, { totalXp: number; count: number }>);
    },
    enabled: !!id,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, cash")
        .eq("id", profileId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!profileId,
  });

  const { data: skillProgress } = useQuery({
    queryKey: ["skill_progress", profile?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("skill_progress")
        .select("skill_slug, current_level")
        .eq("profile_id", profile!.id);
      if (error) throw error;
      return data;
    },
    enabled: !!profile?.id,
  });

  const {
    data: skillDefinitions,
    isLoading: skillDefinitionsLoading,
    isError: skillDefinitionsError,
  } = useQuery({
    queryKey: ["skill_definitions", "university_prerequisites"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("skill_definitions")
        .select("id, slug, display_name, tier_caps");
      if (error) throw error;
      return (data || []) as SkillDefinition[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: skillParentLinks,
    isLoading: skillParentLinksLoading,
    isError: skillParentLinksError,
  } = useQuery({
    queryKey: ["skill_parent_links", "university_prerequisites"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("skill_parent_links")
        .select("skill_id, parent_skill_id, unlock_threshold");
      if (error) throw error;
      return (data || []) as SkillParentLink[];
    },
    staleTime: 5 * 60 * 1000,
  });

  // Fetch every active enrollment; legacy players can have more than one.
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string | null>(() => new URLSearchParams(location.search).get("enrollment"));
  const { data: currentEnrollments = [] } = useQuery({
    queryKey: ["current_enrollment", profile?.id],
    queryFn: async () => {
      if (!profile?.id) return [];
      const { data, error } = await supabase
        .from("player_university_enrollments")
        .select(`
          id, status, course_id, university_id, days_attended, enrolled_at,
          total_xp_earned, scheduled_end_date, payment_amount, auto_attend,
          university_courses(name,base_duration_days),
          universities(name),
          player_university_attendance(attendance_date,xp_earned,was_locked_out)
        `)
        .eq("profile_id", profile.id)
        .in("status", ["enrolled", "in_progress"])
        .order("enrolled_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!profile?.id,
    refetchInterval: 60_000,
  });
  const currentEnrollment = currentEnrollments.find(enrollment => enrollment.id === selectedEnrollmentId)
    ?? currentEnrollments.find(enrollment => enrollment.university_id === id)
    ?? currentEnrollments[0] ?? null;

  const { data: completionReceipts = [] } = useQuery({
    queryKey: ["university_completion_receipts", profileId, id],
    enabled: !!profileId && !!id,
    refetchInterval: 60_000,
    queryFn: async () => {
      if (!profileId || !id) return [];
      const { data, error } = await supabase
        .from("university_course_completions")
        .select("enrollment_id, bonus_xp, completed_at, player_university_enrollments!inner(university_id, university_courses(name))")
        .eq("profile_id", profileId)
        .eq("player_university_enrollments.university_id", id)
        .order("completed_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });

  const enrollMutation = useMutation({
    mutationFn: async (courseId: string) => {
      if (!profile || !university) throw new Error("Missing profile or university");

      // Check if already enrolled in ANY course
      if (currentEnrollment) {
        throw new Error("You are already enrolled in a course. Complete or quit it first.");
      }

      const course = courses?.find((c) => c.id === courseId);
      if (!course) throw new Error("Course not found");
      if (tierAccess.isLoading || tierAccess.isError || !isEducationSkillVisible(course.skill_slug, accessBySkill)) {
        throw new Error("This skill tier is not unlocked for your character.");
      }

      if (skillDefinitionsLoading || skillParentLinksLoading) {
        throw new Error("Course requirements are still loading. Please try again in a moment.");
      }
      if (
        skillDefinitionsError ||
        skillParentLinksError ||
        !skillDefinitions ||
        !skillParentLinks
      ) {
        throw new Error("Course requirements could not be loaded. Please refresh and try again.");
      }

      const prerequisite = getCoursePrerequisite(course);
      if (prerequisite && prerequisite.currentLevel < prerequisite.requiredLevel) {
        throw new Error(
          `Requires ${prerequisite.label} level ${prerequisite.requiredLevel} (you have ${prerequisite.currentLevel})`,
        );
      }

      const targetSkillLevel = getSkillLevel(course.skill_slug);
      if (targetSkillLevel < course.required_skill_level) {
        throw new Error(
          `Requires skill level ${course.required_skill_level} (you have ${targetSkillLevel})`,
        );
      }

      const finalPrice = calculateUniversityCoursePrice(
        course.base_price,
        university.course_cost_modifier,
      );

      if (profile.cash < finalPrice) {
        throw new Error("Insufficient funds");
      }

      if (course.max_enrollments !== null) {
        const { count, error: capacityError } = await supabase
          .from("player_university_enrollments")
          .select("id", { count: "exact", head: true })
          .eq("course_id", courseId)
          .in("status", ["enrolled", "in_progress"]);

        if (capacityError) throw capacityError;

        if ((count ?? 0) >= course.max_enrollments) {
          throw new Error("This course has reached its maximum capacity.");
        }
      }

      // The server recalculates price and duration and serialises both tuition
      // deduction and enrollment to prevent unpaid or concurrent admissions.
      const { error } = await (supabase as any).rpc("enroll_university_course_atomic", {
        p_profile_id: profile.id,
        p_course_id: courseId,
      });
      if (error) throw error;

      return {
        courseName: course.name,
        classWindow: formatClassWindowLabel(
          course.class_start_hour ?? 10,
          course.class_end_hour ?? 14,
        ),
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["current_enrollment"] });
      queryClient.invalidateQueries({ queryKey: ["current_enrollment_full"] });
      queryClient.invalidateQueries({ queryKey: ["university_course_enrollment_counts", id] });
      queryClient.invalidateQueries({ queryKey: ["course_enrollment_usage"] });
      toast({
        title: "Enrollment Successful! 🎓",
        description: result
          ? `You're enrolled in ${result.courseName}! Attend between ${result.classWindow} or enable auto-attend.`
          : "You're enrolled! Enable auto-attend or attend during the class window.",
      });
    },
    onError: (error: any) => {
      const rawMessage = error?.message || "Unable to enroll in this course.";
      const description = rawMessage.includes("university_course_prerequisite_not_met")
        ? "This course tier is still locked. Complete the required previous-tier skill first."
        : rawMessage;

      toast({
        title: "Enrollment Failed",
        description,
        variant: "destructive",
      });
    },
  });

  const calculateDuration = (baseDays: number) => {
    return calculateUniversityCourseDuration(
      baseDays,
      university?.quality_of_learning,
    );
  };

  const calculatePrice = (basePrice?: number | null): number => {
    return calculateUniversityCoursePrice(
      basePrice,
      university?.course_cost_modifier,
    );
  };

  const getSkillLevel = (skillSlug: string) =>
    getEquivalentSkillLevel(skillProgress as SkillProgress[] | undefined, skillSlug);

  const getSkillDefinition = (skillSlug: string) =>
    skillDefinitions?.find((definition) => definition.slug === skillSlug);

  const getSkillMaxLevel = (skillSlug: string) => {
    if (["guitar", "vocals", "drums", "bass", "performance", "songwriting", "composition", "technical"].includes(skillSlug)) {
      return 100;
    }

    const maxLevel = getSkillDefinition(skillSlug)?.tier_caps?.max_level;
    return typeof maxLevel === "number" && Number.isFinite(maxLevel)
      ? Math.max(1, Math.floor(maxLevel))
      : 20;
  };

  const getCoursePrerequisites = (course: Course): CoursePrerequisite[] => {
    const definition = getSkillDefinition(course.skill_slug);

    // The database relationship is authoritative. In particular, genre tier
    // links currently unlock at level 10; using the previous skill's max level
    // here would incorrectly turn that into level 20.
    if (definition && skillParentLinks) {
      const linked = skillParentLinks
        .filter((link) => link.skill_id === definition.id)
        .map((link) => {
          const prerequisiteDefinition = skillDefinitions?.find(
            (candidate) => candidate.id === link.parent_skill_id,
          );
          if (!prerequisiteDefinition) return null;

          const linkedThreshold = Number(link.unlock_threshold);
          const requiredLevel = Number.isFinite(linkedThreshold) && linkedThreshold > 0
            ? Math.max(1, Math.floor(linkedThreshold))
            : getSkillMaxLevel(prerequisiteDefinition.slug);

          return {
            slug: prerequisiteDefinition.slug,
            requiredLevel,
            label: prerequisiteDefinition.display_name || formatSkillSlug(prerequisiteDefinition.slug),
            currentLevel: getSkillLevel(prerequisiteDefinition.slug),
          } satisfies CoursePrerequisite;
        })
        .filter((prerequisite): prerequisite is CoursePrerequisite => prerequisite !== null);

      if (linked.length > 0) return linked;
    }

    // Backwards-compatible fallback for definitions that pre-date parent links.
    const tierCaps = definition?.tier_caps || {};
    const explicitPrerequisite =
      typeof tierCaps.requires === "string" && tierCaps.requires.trim()
        ? tierCaps.requires.trim()
        : null;

    let prerequisiteSlug = explicitPrerequisite;
    let requiredLevel =
      typeof tierCaps.required_level === "number" && Number.isFinite(tierCaps.required_level)
        ? Math.max(1, Math.floor(tierCaps.required_level))
        : null;

    if (!prerequisiteSlug && course.skill_slug.includes("_professional_")) {
      prerequisiteSlug = course.skill_slug.replace("_professional_", "_basic_");
    } else if (!prerequisiteSlug && course.skill_slug.includes("_mastery_")) {
      prerequisiteSlug = course.skill_slug.replace("_mastery_", "_professional_");
    } else if (!prerequisiteSlug && course.skill_slug.startsWith("professional_")) {
      const candidate = `basic_${course.skill_slug.slice("professional_".length)}`;
      if (getSkillDefinition(candidate)) {
        prerequisiteSlug = candidate;
      } else {
        prerequisiteSlug = ({
          professional_ai_music_integration: "basic_ai_music_tools",
          professional_crowd_engagement: "basic_crowd_interaction",
          professional_daw_production: "basic_daw_use",
          professional_social_media_musician: "basic_social_media_performance",
          professional_streaming_shows: "basic_streaming_concerts",
          professional_visual_shows: "basic_visual_performance_integration",
          professional_vocal_production: "basic_vocal_tuning_processing",
        } as Record<string, string>)[course.skill_slug] || null;
      }
    }

    if (!prerequisiteSlug || !getSkillDefinition(prerequisiteSlug)) {
      return [];
    }

    if (requiredLevel === null) {
      requiredLevel = getSkillMaxLevel(prerequisiteSlug);
    }

    const prerequisiteDefinition = getSkillDefinition(prerequisiteSlug);
    return [{
      slug: prerequisiteSlug,
      requiredLevel,
      label: prerequisiteDefinition?.display_name || formatSkillSlug(prerequisiteSlug),
      currentLevel: getSkillLevel(prerequisiteSlug),
    }];
  };

  const getCoursePrerequisite = (course: Course): CoursePrerequisite | null => {
    const prerequisites = getCoursePrerequisites(course);
    return prerequisites.find(
      (prerequisite) => prerequisite.currentLevel < prerequisite.requiredLevel,
    ) || prerequisites[0] || null;
  };

  const canEnroll = (course: Course) => {
    if (tierAccess.isLoading || tierAccess.isError || !isEducationSkillVisible(course.skill_slug, accessBySkill)) return false;
    if (
      skillDefinitionsLoading ||
      skillParentLinksLoading ||
      skillDefinitionsError ||
      skillParentLinksError ||
      !skillDefinitions ||
      !skillParentLinks
    ) {
      return false;
    }

    const skillLevel = getSkillLevel(course.skill_slug);
    const tierPrerequisite = getCoursePrerequisite(course);
    const hasTargetLevel = skillLevel >= course.required_skill_level;
    const hasTierPrerequisite =
      !tierPrerequisite || tierPrerequisite.currentLevel >= tierPrerequisite.requiredLevel;
    const hasPrerequisite = hasTargetLevel && hasTierPrerequisite;
    const hasEnoughCash = (profile?.cash || 0) >= calculatePrice(course.base_price);
    const currentEnrollments = courseEnrollmentCounts?.[course.id] || 0;
    const hasCapacity =
      course.max_enrollments === null || currentEnrollments < course.max_enrollments;
    return hasPrerequisite && hasEnoughCash && hasCapacity;
  };

  const getEnrollmentMessage = (course: Course) => {
    if (tierAccess.isLoading) return "Checking skill tier access...";
    if (tierAccess.isError || !isEducationSkillVisible(course.skill_slug, accessBySkill)) return "This skill tier has not been unlocked yet.";
    if (skillDefinitionsLoading || skillParentLinksLoading) {
      return "Checking course requirements...";
    }
    if (
      skillDefinitionsError ||
      skillParentLinksError ||
      !skillDefinitions ||
      !skillParentLinks
    ) {
      return "Unable to load course requirements. Refresh the page to try again.";
    }

    const skillLevel = getSkillLevel(course.skill_slug);
    const tierPrerequisite = getCoursePrerequisite(course);
    const price = calculatePrice(course.base_price);
    const currentEnrollments = courseEnrollmentCounts?.[course.id] || 0;

    if (tierPrerequisite && tierPrerequisite.currentLevel < tierPrerequisite.requiredLevel) {
      return `Requires ${tierPrerequisite.label} level ${tierPrerequisite.requiredLevel} (you have ${tierPrerequisite.currentLevel})`;
    }
    if (skillLevel < course.required_skill_level) {
      return `Requires skill level ${course.required_skill_level} (you have ${skillLevel})`;
    }
    if ((profile?.cash || 0) < price) {
      return `Insufficient funds (need $${price.toLocaleString()})`;
    }
    if (course.max_enrollments !== null && currentEnrollments >= course.max_enrollments) {
      return "Course is at capacity";
    }
    return "";
  };

  const renderCourseCard = (course: Course) => {
    const duration = calculateDuration(course.base_duration_days);
    const price = calculatePrice(course.base_price);
    const enrollmentMsg = getEnrollmentMessage(course);
    const currentEnrollments = courseEnrollmentCounts?.[course.id] || 0;
    const atCapacity =
      course.max_enrollments !== null && currentEnrollments >= course.max_enrollments;
    const capacityLabel =
      course.max_enrollments === null
        ? `${currentEnrollments} enrolled`
        : `${currentEnrollments}/${course.max_enrollments} seats`;
    const stats = coursePerformance?.[course.id];
    const avgXp = stats && stats.count > 0 ? Math.round(stats.totalXp / stats.count) : null;
    const classWindowLabel = formatClassWindowLabel(
      course.class_start_hour ?? 10,
      course.class_end_hour ?? 14,
    );
    const totalXpRange = calculateUniversityCourseTotalXpRange(
      course.xp_per_day_min,
      course.xp_per_day_max,
      duration,
    );
    const tierPrerequisite = getCoursePrerequisite(course);
    const requirementLabel = tierPrerequisite
      ? `${tierPrerequisite.label} level ${tierPrerequisite.requiredLevel} required`
      : `Level ${course.required_skill_level}+ required`;

    return (
      <Card key={course.id} className={uiV2Class ? `rm-game-panel min-w-0 ${atCapacity ? "border-destructive/40" : ""}` : atCapacity ? "border-destructive/40" : undefined}>
        <CardHeader className={uiV2Class ? "p-3" : undefined}>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className={uiV2Class ? "text-base break-words" : undefined}>{course.name}</CardTitle>
              {course.description && <CardDescription>{course.description}</CardDescription>}
            </div>
            {atCapacity && (
              <Badge variant="destructive" className="shrink-0">
                At Capacity
              </Badge>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Badge variant="secondary">{classWindowLabel}</Badge>
            <Badge variant="outline">{capacityLabel}</Badge>
            {avgXp !== null && <Badge variant="outline">Avg {avgXp} XP (7d)</Badge>}
          </div>
        </CardHeader>
        <CardContent className={uiV2Class ? "space-y-2 p-3 pt-0" : "space-y-4"}>
          <div className={uiV2Class ? "grid grid-cols-1 gap-2 text-sm sm:grid-cols-2" : "grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 sm:gap-4"}>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span>{duration} days</span>
            </div>
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-muted-foreground" />
              <span>${price.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
              <span>
                <span className="block">
                  {course.xp_per_day_min}-{course.xp_per_day_max} XP/day
                </span>
                <span className="block text-xs text-muted-foreground">
                  {totalXpRange.minimum.toLocaleString()}-{totalXpRange.maximum.toLocaleString()} XP including completion bonus
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <span>{requirementLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-muted-foreground" />
              <span>{capacityLabel}</span>
            </div>
          </div>

          {enrollmentMsg && (
            <p className="text-sm text-destructive">{enrollmentMsg}</p>
          )}

          <Button
            className="w-full"
            disabled={!canEnroll(course) || enrollMutation.isPending || !!currentEnrollment}
            onClick={() => enrollMutation.mutate(course.id)}
          >
            {currentEnrollment
              ? "Already Enrolled Elsewhere"
              : enrollMutation.isPending
              ? "Enrolling..."
              : "Enroll Now"}
          </Button>
        </CardContent>
      </Card>
    );
  };

  const dropCourseMutation = useMutation({
    mutationFn: async () => {
      if (!currentEnrollment) return;
      
      const { error } = await supabase
        .from("player_university_enrollments")
        .update({ status: "dropped" })
        .eq("id", currentEnrollment.id);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Course Dropped",
        description: "You have withdrawn from the course.",
      });
      queryClient.invalidateQueries({ queryKey: ["current_enrollment"] });
      queryClient.invalidateQueries({ queryKey: ["university_course_enrollment_counts", id] });
      queryClient.invalidateQueries({ queryKey: ["course_enrollment_usage"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const {
    activityStatus: universityActivityStatus,
    todayAttendance,
    canAttendClass,
    attendClass,
    isAttending,
    toggleAutoAttend,
    isTogglingAuto,
    classWindow,
  } = useUniversityAttendance(profile?.id, currentEnrollment?.id);

  const autoAttendEnabled = Boolean((currentEnrollment as any)?.auto_attend);

  const formatSkillSlug = (slug: string) =>
    slug.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  const filteredCourses = (() => {
    if (!courses) return [];
    let result = courses.filter((course) => isEducationSkillVisible(course.skill_slug, accessBySkill));
    if (focusedCourseId) return result.filter(course => course.id === focusedCourseId);
    if (courseSearch.trim()) {
      const q = courseSearch.toLowerCase();
      result = result.filter(c =>
        c.name.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q) ||
        c.skill_slug.replace(/_/g, " ").includes(q)
      );
    }
    return result;
  })();
  const displayedCourses = focusedCourseId || showAllCourses ? filteredCourses : filteredCourses.slice(0, 24);

  const courseFilterUI = (
    <div className="space-y-3 mb-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search courses by name..."
          value={courseSearch}
          onChange={(e) => setCourseSearch(e.target.value)}
          className="pl-9"
        />
      </div>
      {tierAccess.isError && <p role="alert" className="text-sm text-destructive">Could not verify course eligibility. Refresh to retry.</p>}
      {courseSearch.trim() && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {filteredCourses.length} course{filteredCourses.length !== 1 ? "s" : ""} found
          </span>
          <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setCourseSearch("")}>
            <X className="h-3 w-3 mr-1" /> Clear search
          </Button>
        </div>
      )}
    </div>
  );

  if (!university) {
    return (
      <FMPageScaffold title="University" icon={GraduationCap} backTo={educationReturnPath}>
        {universityLoading ? <FMPageSkeleton kpiCount={3} actionCount={1} bodyBlocks={2} showTabs /> :
          <div role="alert" className="space-y-3 p-6"><p>{universityError ? "University details could not be loaded." : "University not found."}</p><Button onClick={() => void retryUniversity()}>Retry</Button></div>}
      </FMPageScaffold>
    );
  }

  const prestigeRating = normalizeUniversityRating(university.prestige);
  const qualityRating = normalizeUniversityRating(university.quality_of_learning);
  const prestigeBand = getUniversityPrestigeBand(prestigeRating);
  const qualityBand = getUniversityQualityBand(qualityRating);

  const coursePicker = (
    <>
      {focusedCourseId ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm font-medium">Your selected course is ready to review. Check the fee, class time and requirements, then enrol below.</p>
          <Button variant="outline" size="sm" onClick={() => navigate(location.pathname)}>Choose a different course</Button>
        </div>
      ) : courseFilterUI}
      {focusedCourseId && filteredCourses.length === 0 && (
        <Alert role="alert"><AlertDescription>This course is no longer available or its skill tier is locked. Choose another course.</AlertDescription></Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {displayedCourses.map(renderCourseCard)}
      </div>
      {!focusedCourseId && !showAllCourses && filteredCourses.length > displayedCourses.length && (
        <Button variant="outline" className="mt-4 w-full" onClick={() => setShowAllCourses(true)}>
          Show all {filteredCourses.length} matching courses
        </Button>
      )}
    </>
  );

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={university.name}
      subtitle={university.city || undefined}
      icon={GraduationCap}
      backTo={educationReturnPath}
    >
      <div className={uiV2Class ? "space-y-3" : "space-y-6"}>
        {uiV2Class && <LiveWorkspaceHeader eyebrow="Education / University" ariaLabel="University overview" title={university.name} description={university.city || "Location unavailable"} scene="campus" />}
        <VisitingProfessors universityId={university.id} locationName={university.city} />

        {completionReceipts.length > 0 && (
          <section aria-label="Completed courses" className="space-y-2">
            <h2 className="text-sm font-semibold">Completed courses</h2>
            {completionReceipts.map(receipt => (
              <div key={receipt.enrollment_id} className="flex items-center justify-between gap-3 border-b py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium break-words">{receipt.player_university_enrollments.university_courses.name}</p>
                  <p className="text-xs text-muted-foreground">Completed {format(new Date(receipt.completed_at), "MMM d, yyyy")}</p>
                </div>
                <span className="shrink-0 text-primary">+{receipt.bonus_xp} XP bonus</span>
              </div>
            ))}
          </section>
        )}

        {/* Every active enrollment remains accessible, including migrated legacy duplicates. */}
        {currentEnrollments.length > 1 && (
          <div role="group" aria-label="Active university enrollments" className="flex flex-wrap gap-2">
            {currentEnrollments.map(enrollment => (
              <Button key={enrollment.id} type="button" size="sm"
                variant={enrollment.id === currentEnrollment?.id ? "default" : "outline"}
                onClick={() => setSelectedEnrollmentId(enrollment.id)}>
                {enrollment.university_courses?.name || "Course"} · {enrollment.universities?.name || "University"}
              </Button>
            ))}
          </div>
        )}
        {/* Show enrollment progress if user is enrolled */}
        {currentEnrollment && (
          <div className="space-y-4">
            <EnrollmentProgressCard
              enrollment={currentEnrollment as any}
              onDropCourse={() => dropCourseMutation.mutate()}
            />

            {/* Attend Class Section - only show if enrolled at THIS university */}
            {currentEnrollment.university_id === id && (
              <AttendanceCard
                canAttendClass={canAttendClass}
                isAttending={isAttending}
                activityStatus={universityActivityStatus}
                autoAttendEnabled={autoAttendEnabled}
                todayAttendance={todayAttendance}
                onAttendClass={attendClass}
                onToggleAutoAttend={toggleAutoAttend}
                isTogglingAuto={isTogglingAuto}
                classWindow={classWindow}
              />
            )}

            {currentEnrollment.university_id !== id && (
              <Card className="border-amber-500/50 bg-amber-500/10">
                <CardContent className="py-4">
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    You are currently enrolled at <strong>{currentEnrollment.universities?.name}</strong>. 
                    Complete or quit that course before enrolling here.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        <Card>
          <CardHeader>
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div>
                <CardTitle className="break-words text-xl sm:text-3xl">{university.name}</CardTitle>
                <CardDescription className="mt-2 text-sm sm:text-lg">
                  {university.city && `${university.city} • `}
                  <Badge variant="secondary">
                    Prestige: {prestigeRating}/100 · {prestigeBand.label}
                  </Badge>
                  {" "}
                  <Badge variant="secondary">
                    Quality: {qualityRating}/100 · {qualityBand.label}
                  </Badge>
                </CardDescription>
              </div>
              <GraduationCap className="h-8 w-8 shrink-0 text-muted-foreground sm:h-12 sm:w-12" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <p className="text-muted-foreground">{university.description}</p>
              <p className="text-xs text-muted-foreground">
                Quality controls learning speed and course length. Prestige contributes to both XP potential and tuition pricing.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Collapse course list if enrolled at THIS university */}
        {currentEnrollment && currentEnrollment.university_id === id ? (
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="w-full">
                <ChevronDown className="mr-2 h-4 w-4" />
                Browse Other Courses at {university.name}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-4">
              {coursePicker}
            </CollapsibleContent>
          </Collapsible>
        ) : (
          <div>
            <h2 className="text-2xl font-bold mb-4">Available Courses</h2>
            {coursePicker}
          </div>
        )}
      </div>
    </FMPageScaffold>
  );
}
