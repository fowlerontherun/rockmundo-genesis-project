import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";
import { WritingWorkspaceHeader } from "@/components/songwriting/WritingWorkspaceHeader";
import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MusicOwnershipReminder } from "@/components/legal/MusicOwnershipReminder";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
// useAuth removed — profileId from useActiveProfile
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { useGameData } from "@/hooks/useGameData";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useSongwritingData,
  type SongwritingProject,
  type SongwritingSession,
  getSongQualityDescriptor,
  SONG_RATING_RANGE,
} from "@/hooks/useSongwritingData";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Badge } from "@/components/ui/badge";
import { MUSIC_GENRES, getGenreSkillSlug } from "@/data/genres";
import {
  canStartSongwriting,
  canWriteGenre,
} from "@/utils/songQuality";
import { getSongRating } from "@/data/songRatings";
import { SONGWRITING_PROGRESS_TARGET } from "@/lib/songwritingProgress";
import { AILyricsGenerator } from "@/components/songwriting/AILyricsGenerator";
import { SongQualityBreakdown } from "@/components/songwriting/SongQualityBreakdown";
import {
  LyricsEditor,
  parseLyricsToSections,
  sectionsToLyrics,
  type LyricsSection,
} from "@/components/songwriting/LyricsEditor";
import {
  SongNotesDisplay,
  generateSongNotesForAI,
} from "@/components/songwriting/SongNotesDisplay";
import { SongCompletionDialog } from "@/components/songwriting/SongCompletionDialog";
import { AddToRepertoireDialog } from "@/components/band/AddToRepertoireDialog";
import { SongwritingInstrumentSelector } from "@/components/songwriting/SongwritingInstrumentSelector";
import { SongSoundDesignFields } from "@/components/songwriting/SongSoundDesignFields";
import type { SongSoundProfile } from "../../supabase/functions/_shared/songSoundPrompt";
import { SimplifiedProjectCard } from "@/components/songwriting/SimplifiedProjectCard";
import { getSongwritingProjectStage, writingDeskProjects } from "@/components/songwriting/songwritingProjectStage";
import { SongwritingScheduleDialog } from "@/components/songwriting/SongwritingScheduleDialog";
import { CollaboratorInviteDialog } from "@/components/songwriting/CollaboratorInviteDialog";
import { PendingCollaborationInvites } from "@/components/songwriting/PendingCollaborationInvites";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Music,
  Plus,
  Edit,
  Trash2,
  Play,
  CheckCircle2,
  Clock as ClockIcon,
  NotebookPen,
  Trophy,
  Filter,
  History,
  Sparkles,
  Wand2,
  Users,
  Lightbulb,
  BadgeCheck,
  LockOpen,
  Lock,
  Music2,
  Pen,
  UserPlus,
  Save,
  Loader2,
  Zap,
  Share2,
} from "lucide-react";
import logger from "@/lib/logger";
import { loadSongsByOwnership } from "@/lib/songwritingResilientLoader";
import { MusicWorkflowNav } from "@/components/music/MusicWorkflowNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { PageEmptyState, PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { AvatarShareStudio } from "@/features/shareable-moments/CharacterShareStudio";
import { referralAwareDestination } from "@/features/shareable-moments/referralDestination";
import { createdSongId, isWrittenSong, songwritingMilestoneMoment, type CompletedSongMilestone } from "@/features/shareable-moments/songwritingMilestone";
import { WeeklySongSpotlight } from "@/features/weekly-song-spotlight/WeeklySongSpotlight";
import type { ShareMoment } from "@/features/shareable-moments/types";

interface Song {
  id: string;
  title: string;
  genre: string;
  status: string;
  quality_score?: number | null;
  song_rating?: number;
  streams?: number | null;
  revenue?: number | null;
  release_date?: string | null;
  lyrics_strength?: number | null;
  melody_strength?: number | null;
  rhythm_strength?: number | null;
  arrangement_strength?: number | null;
  production_potential?: number | null;
  inspiration_modifiers?: string[] | null;
  mood_modifiers?: string[] | null;
  co_writers?: string[] | null;
  split_percentages?: number[] | null;
  rating_revealed_at?: string | null;
  duration_seconds?: number | null;
  duration_display?: string | null;
}

interface ProjectFormState {
  title: string;
  theme_id: string;
  chord_progression_id: string;
  initial_lyrics: string;
  lyricsSections: LyricsSection[];
  additionalNotes: string;
  genre: string;
  writingMode: string;
  coWriters: string[];
  producers: string[];
  sessionMusicians: string[];
  inspirationModifiers: string[];
  moodModifiers: string[];
  instruments: string[];
  soundProfile: SongSoundProfile;
}

type SessionEffortOption = {
  id: "focus-1" | "burst-2" | "standard-4";
  label: string;
  hours: number;
  description: string;
};

const SESSION_EFFORT_OPTIONS: SessionEffortOption[] = [
  {
    id: "focus-1",
    label: "1-hour focus",
    hours: 1,
    description: "Safest option: full efficiency with the smallest schedule block.",
  },
  {
    id: "burst-2",
    label: "2-hour sprint",
    hours: 2,
    description: "Quick focused session for rapid ideas and hooks.",
  },
  {
    id: "standard-4",
    label: "4-hour session",
    hours: 4,
    description: "Balanced creative session with time for refinement.",
  },
];

const DEFAULT_EFFORT_OPTION = SESSION_EFFORT_OPTIONS[0];
const PROGRESS_TARGET = SONGWRITING_PROGRESS_TARGET;

const DEFAULT_FORM_STATE: ProjectFormState = {
  title: "",
  theme_id: "",
  chord_progression_id: "",
  initial_lyrics: "",
  lyricsSections: parseLyricsToSections(""),
  additionalNotes: "",
  genre: "",
  writingMode: "",
  coWriters: [],
  producers: [],
  sessionMusicians: [],
  inspirationModifiers: [],
  moodModifiers: [],
  instruments: [],
  soundProfile: {},
};

type LyricsSaveStatus =
  | "idle"
  | "saving"
  | "saved"
  | "saved_local"
  | "recovered"
  | "error";

type CachedLyricsDraft = {
  lyrics: string;
  updatedAt: string;
};

const LYRICS_AUTOSAVE_DELAY_MS = 1500;
const LYRICS_DRAFT_STORAGE_PREFIX = "rockmundo:songwriting-lyrics-draft:v1";

const getLyricsDraftStorageKey = (
  profileId: string | null | undefined,
  projectId?: string | null,
) =>
  profileId
    ? `${LYRICS_DRAFT_STORAGE_PREFIX}:${profileId}:${projectId ?? "new"}`
    : null;

const readCachedLyricsDraft = (
  storageKey: string | null,
): CachedLyricsDraft | null => {
  if (!storageKey || typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<CachedLyricsDraft>;
    if (
      typeof parsed.lyrics !== "string" ||
      typeof parsed.updatedAt !== "string"
    ) {
      return null;
    }

    return {
      lyrics: parsed.lyrics,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
};

const writeCachedLyricsDraft = (storageKey: string | null, lyrics: string) => {
  if (!storageKey || typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        lyrics,
        updatedAt: new Date().toISOString(),
      } satisfies CachedLyricsDraft),
    );
  } catch {
    // The database autosave remains available if browser storage is blocked.
  }
};

const clearCachedLyricsDraft = (storageKey: string | null) => {
  if (!storageKey || typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore browser storage cleanup failures.
  }
};

// Simplified song select - only use existing columns
const SONG_SELECT_COLUMNS =
  "id, title, genre, status, quality_score, song_rating, streams, revenue, release_date, duration_seconds";

type PostgrestErrorLike = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

type PostgrestErrorContext = {
  code: string | null;
  haystack: string;
};

const getPostgrestErrorContext = (
  error: unknown,
): PostgrestErrorContext | null => {
  if (!error || typeof error !== "object") {
    return null;
  }

  const candidate = error as PostgrestErrorLike;
  const code = typeof candidate.code === "string" ? candidate.code : null;
  const haystack = [candidate.message, candidate.details, candidate.hint]
    .filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    )
    .join("")
    .toLowerCase();

  return { code, haystack };
};

const isMissingTableError = (error: unknown, tableName: string): boolean => {
  const context = getPostgrestErrorContext(error);

  if (!context) {
    return false;
  }

  const knownMissingTableCodes = new Set([
    "PGRST201",
    "PGRST202",
    "PGRST205",
    "PGRST114",
    "42P01",
  ]);
  if (context.code && knownMissingTableCodes.has(context.code)) {
    return true;
  }

  if (!context.haystack) {
    return false;
  }

  const normalizedTable = tableName.toLowerCase();
  if (!context.haystack.includes(normalizedTable)) {
    return false;
  }

  return (
    context.haystack.includes("schema cache") ||
    context.haystack.includes("relation") ||
    context.haystack.includes("table") ||
    context.haystack.includes("does not exist") ||
    context.haystack.includes("not found")
  );
};

type NamedOption = {
  id: string;
  label: string;
  description?: string;
  role?: string;
  familiarity?: string;
  defaultSplit?: number;
};

// Genre library - use centralized genre list from skill tree
const GENRE_LIBRARY = MUSIC_GENRES.map((genre) => ({
  id: genre,
  label: genre,
  relatedSkill: getGenreSkillSlug(genre, "basic"),
}));

const WRITING_MODE_OPTIONS: NamedOption[] = [
  {
    id: "solo",
    label: "Solo writing",
    description: "You drive the full process.",
  },
  {
    id: "topline",
    label: "Top-line",
    description: "Craft lyrics and melody over existing track.",
  },
  {
    id: "track-led",
    label: "Track-led",
    description: "Build the production bed before lyric focus.",
  },
  {
    id: "camp",
    label: "Writing camp",
    description: "Coordinate multiple collaborators in rotations.",
  },
];

const CO_WRITER_OPTIONS: NamedOption[] = [
  {
    id: "lyricist",
    label: "Specialist Lyricist",
    familiarity: "Wordsmith",
    role: "lyrics",
    defaultSplit: 25,
  },
  {
    id: "melodist",
    label: "Hook Melody Writer",
    familiarity: "Hook architect",
    role: "melody",
    defaultSplit: 25,
  },
  {
    id: "producer-writer",
    label: "Producer Writer",
    familiarity: "Track architect",
    role: "production",
    defaultSplit: 20,
  },
  {
    id: "bandmate",
    label: "Bandmate",
    familiarity: "Shared chemistry",
    role: "band",
    defaultSplit: 15,
  },
  {
    id: "remote",
    label: "Remote collaborator",
    familiarity: "Online match",
    role: "remote",
    defaultSplit: 15,
  },
];

const PRODUCER_OPTIONS: NamedOption[] = [
  {
    id: "self-produce",
    label: "Self-produce",
    description: "Artist leads the console and creative calls.",
  },
  {
    id: "trusted-pro",
    label: "Trusted Producer",
    description: "Bring in your go-to sonic director.",
  },
  {
    id: "experimental",
    label: "Experimental Architect",
    description: "Chase adventurous textures and sound design.",
  },
];

const SESSION_MUSICIAN_OPTIONS: NamedOption[] = [
  { id: "guitarist", label: "Session Guitarist", role: "guitar" },
  { id: "keys", label: "Keys / Synths", role: "keys" },
  { id: "drums", label: "Drummer", role: "drums" },
  { id: "strings", label: "String Section", role: "strings" },
  { id: "horns", label: "Horn Section", role: "horns" },
];

const INSPIRATION_TAGS: NamedOption[] = [
  { id: "city-nights", label: "City nights" },
  { id: "retro", label: "Retro throwback" },
  { id: "future", label: "Future-facing" },
  { id: "story", label: "Story-driven" },
  { id: "anthemic", label: "Anthemic" },
];

const MOOD_TAGS: NamedOption[] = [
  { id: "uplifting", label: "Uplifting" },
  { id: "moody", label: "Moody" },
  { id: "intimate", label: "Intimate" },
  { id: "urgent", label: "Urgent" },
  { id: "playful", label: "Playful" },
];

const computeCoreAttributes = (project: SongwritingProject) => {
  const creativeAttributes = project.creative_brief?.core_attributes;
  if (creativeAttributes) {
    return {
      lyrics: creativeAttributes.lyrics ?? 0,
      melody: creativeAttributes.melody ?? 0,
      rhythm: creativeAttributes.rhythm ?? 0,
      arrangement: creativeAttributes.arrangement ?? 0,
      production: creativeAttributes.production ?? 0,
    };
  }

  const lyricsProgress = project.lyrics_progress ?? 0;
  const musicProgress = project.music_progress ?? 0;
  const quality = project.quality_score ?? 0;

  const progressRatio = (value: number) =>
    Math.min(1, Math.max(0, value / PROGRESS_TARGET));
  const qualityRatio = Math.min(
    1,
    Math.max(0, quality / SONG_RATING_RANGE.max),
  );

  return {
    lyrics: Math.round(progressRatio(lyricsProgress) * 100),
    melody: Math.round(
      (progressRatio(musicProgress) * 0.6 + qualityRatio * 0.4 || 0) * 100,
    ),
    rhythm: Math.round(progressRatio(musicProgress) * 100),
    arrangement: Math.round(
      ((progressRatio(musicProgress) + qualityRatio) / 2) * 100,
    ),
    production: Math.round(qualityRatio * 100),
  };
};

const computeCoWriterSplits = (project: SongwritingProject) => {
  const coWriters = project.creative_brief?.co_writers ?? [];
  if (coWriters.length === 0) {
    return [] as Array<{
      id: string;
      label: string;
      split: number;
      role?: string | null;
    }>;
  }

  return coWriters.map((writer) => ({
    id: writer.id,
    label: writer.name,
    split:
      typeof writer.split === "number"
        ? Math.round(writer.split)
        : Math.round(100 / coWriters.length),
    role: writer.role,
  }));
};

const formatWordCount = (value: string) => {
  if (!value.trim()) return "0 words";
  return `${value.trim().split(/\s+/).length} words`;
};

const computeLockState = (lockedUntil: string | null | undefined) => {
  if (!lockedUntil) {
    return { locked: false, message: "Ready for the next focus sprint." };
  }

  const target = new Date(lockedUntil);
  if (Number.isNaN(target.getTime()) || target <= new Date()) {
    return { locked: false, message: "Ready for the next focus sprint." };
  }

  const diffMinutes = Math.ceil((target.getTime() - Date.now()) / 60000);
  return {
    locked: true,
    message: `Locked for ${diffMinutes} more minute${diffMinutes === 1 ? "" : "s"}.`,
  };
};

const findActiveSession = (sessions?: SongwritingSession[] | null) => {
  if (!Array.isArray(sessions)) return null;
  return (
    sessions.find((session) => !session.session_end && !session.completed_at) ??
    sessions.find((session) => !session.completed_at)
  );
};

const getProgressPercent = (value?: number | null) => {
  if (!value || Number.isNaN(value)) {
    return 0;
  }
  return Math.min(100, Math.round((value / PROGRESS_TARGET) * 100));
};
const Songwriting = () => {
  const { t } = useTranslation();
  // useAuth removed — profileId from useActiveProfile below
  const { profileId, userId } = useActiveProfile();
  const [searchParams, setSearchParams] = useSearchParams();
  const { rewards: starterRewards, redeemDrink: redeemStarterDrink } = useFirstSongStarterRewards(profileId);
  const { data: primaryBand } = usePrimaryBand();
  const {
    profile,
    activityStatus,
    clearActivityStatus,
    refreshActivityStatus,
    skills,
    attributes: rawAttributes,
  } = useGameData();
  const {
    themes,
    chordProgressions,
    projects,
    isLoadingProjects,
    isLoadingThemes,
    isLoadingChordProgressions,
    createProject,
    updateProject,
    deleteProject,
    startSession,
    pauseSession,
    completeSession,
    convertToSong,
    refetchProjects,
    projectsError,
    themesError,
    chordProgressionsError,
    refetchThemes,
    refetchChordProgressions,
  } = useSongwritingData(profileId, userId);

  // Map attributes to required format
  const attributes = useMemo(() => {
    if (!rawAttributes) return null;
    return {
      creative_insight: rawAttributes.creative_insight || 10,
      musical_ability: rawAttributes.musical_ability || 10,
      technical_mastery: rawAttributes.technical_mastery || 10,
    };
  }, [rawAttributes]);

  const [songs, setSongs] = useState<Song[]>([]);
  const [songsLoadedForProfile, setSongsLoadedForProfile] = useState<string | null>(null);
  const [celebrationSong, setCelebrationSong] = useState<CompletedSongMilestone | null>(null);
  const [shareMoment, setShareMoment] = useState<ShareMoment | null>(null);
  const [songView, setSongView] = useState<"desk" | "ready" | "catalog">("desk");
  const [titleSearch, setTitleSearch] = useState("");
  const [themeFilter, setThemeFilter] = useState<string>("all");
  const [showActiveOnly, setShowActiveOnly] = useState(false);
  const [showLockedOnly, setShowLockedOnly] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedProject, setSelectedProject] =
    useState<SongwritingProject | null>(null);
  const [historyProject, setHistoryProject] =
    useState<SongwritingProject | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [completionProject, setCompletionProject] =
    useState<SongwritingProject | null>(null);
  const [completionNotes, setCompletionNotes] = useState("");
  const [formState, setFormState] =
    useState<ProjectFormState>(DEFAULT_FORM_STATE);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [lyricsSaveStatus, setLyricsSaveStatus] =
    useState<LyricsSaveStatus>("idle");
  const [lyricsSavedAt, setLyricsSavedAt] = useState<Date | null>(null);
  const lyricsAutosaveTimerRef = useRef<number | null>(null);
  const lyricsSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastPersistedLyricsRef = useRef("");
  const latestLyricsRef = useRef("");
  latestLyricsRef.current = formState.initial_lyrics;
  const [effortSelections, setEffortSelections] = useState<
    Record<string, SessionEffortOption["id"]>
  >({});
  const [sessionParticipants, setSessionParticipants] = useState<
    Record<
      string,
      { coWriters: string[]; producers: string[]; musicians: string[] }
    >
  >({});
  const [rehearsalUnlocks, setRehearsalUnlocks] = useState<
    Record<string, boolean>
  >({});

  // Quick Create dialog state
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickCreateTitle, setQuickCreateTitle] = useState("");
  const [quickCreateGenre, setQuickCreateGenre] = useState("");
  const [quickCreateMood, setQuickCreateMood] = useState("auto");
  const [quickCreateError, setQuickCreateError] = useState<string | null>(null);
  const [quickCreateBusy, setQuickCreateBusy] = useState(false);
  const quickCreateInFlight = useRef(false);
  const latestQuickProfile = useRef(profileId);
  useEffect(() => { latestQuickProfile.current = profileId; }, [profileId]);

  // Song completion dialog state
  const [showCompletionDialog, setShowCompletionDialog] = useState(false);
  const [completedProject, setCompletedProject] =
    useState<SongwritingProject | null>(null);
  const [completionQuality, setCompletionQuality] = useState<any>(null);
  const [completionXp, setCompletionXp] = useState(0);

  // Add to repertoire dialog state
  const [showRepertoireDialog, setShowRepertoireDialog] = useState(false);
  const [repertoireProjectSongId, setRepertoireProjectSongId] = useState<
    string | null
  >(null);

  // Schedule dialog state
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleProject, setScheduleProject] =
    useState<SongwritingProject | null>(null);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [inviteProjectId, setInviteProjectId] = useState<string | null>(null);
  const createFormRef = useRef<HTMLFormElement | null>(null);
  const [inviteAfterCreateRequested, setInviteAfterCreateRequested] =
    useState(false);

  // Check if player can start songwriting
  const canWrite = useMemo(() => {
    return canStartSongwriting(skills || {});
  }, [skills]);

  // Filter genres by unlocked skills
  const availableGenres = useMemo(() => {
    return MUSIC_GENRES.filter((genre) => canWriteGenre(genre, skills || {}));
  }, [skills]);

  const fetchSongs = useCallback(async () => {
    if (!profileId && !userId) {
      setSongs([]);
      setSongsLoadedForProfile(null);
      return;
    }

    logger.info("Fetching songs for songwriting", {
      endpoint: "songs",
      profileId,
      userId,
    });

    try {
      const { songs: resolvedRows, failures } = await loadSongsByOwnership(
        supabase,
        SONG_SELECT_COLUMNS,
        profileId,
        userId,
      );

      if (failures.length > 0) {
        logger.warn("Songwriting songs ownership fallback had non-critical failures", {
          endpoint: "songs",
          profileId,
          userId,
          failures,
        });
        // A failed catalogue query is not evidence that the player has zero
        // finished songs. Keep the catalogue in a retryable unknown state.
        throw new Error("Song catalogue query failed");
      }

      const resolvedSongs = resolvedRows as unknown as Song[];
      logger.info("Songs query succeeded for songwriting", {
        endpoint: "songs",
        profileId,
        userId,
        responseCode: 200,
        count: resolvedSongs.length,
      });
      setSongs(resolvedSongs);
      setSongsLoadedForProfile(profileId);
    } catch (error) {
      logger.error("Error fetching songs for songwriting", {
        endpoint: "songs",
        profileId,
        userId,
        error,
      });
      toast.error("Failed to load songs");
      setSongs([]);
      setSongsLoadedForProfile(null);
    }
  }, [profileId, userId]);

  const handleSongCreated = (song: CompletedSongMilestone) => {
    // A character's first song is only claimed when the existing catalog was
    // successfully loaded. Never infer it from a failed or pending query.
    const isFirstSong = songsLoadedForProfile === profileId && songs.length === 0;
    setCelebrationSong({ ...song, isFirstSong });
    void starterRewards.refetch();
    void fetchSongs();
  };

  const handleShareSongMilestone = async (song: CompletedSongMilestone) => {
    // A private catalog entry is not a public playback URL. Share only the
    // achievement poster, linking to the public game landing page.
    setCelebrationSong(null);
    const destination = await referralAwareDestination(
      profileId,
      `${window.location.origin}/`,
      "songwriting_milestone",
    );
    setShareMoment(songwritingMilestoneMoment(song, destination));
  };

  useEffect(() => {
    void fetchSongs();
  }, [fetchSongs]);

  // Only refresh activity status once on mount - refreshActivityStatus changes when profile changes
  // which would cause an infinite loop if we put it in dependencies
  useEffect(() => {
    void refreshActivityStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      convertToSong.isSuccess ||
      createProject.isSuccess ||
      updateProject.isSuccess
    ) {
      void fetchSongs();
    }
  }, [
    convertToSong.isSuccess,
    createProject.isSuccess,
    updateProject.isSuccess,
    fetchSongs,
  ]);

  const projectsList = useMemo(() => projects ?? [], [projects]);
  const canStartFirstBasicSession = Boolean(profileId && !isLoadingProjects && !projectsError && projects && projects.length === 0 && songsLoadedForProfile === profileId && songs.length === 0);
  // Intent from the first-record invitation: open the basic form only after the
  // active character and its project list are known. Never auto-create a project.
  useEffect(() => {
    if (searchParams.get("basic") !== "1" || !profileId || isLoadingProjects || projectsError || !projects || songsLoadedForProfile !== profileId) return;
    const next = new URLSearchParams(searchParams);
    next.delete("basic");
    setSearchParams(next, { replace: true });
    if (projects.length > 0 || songs.length > 0) return;
    setQuickCreateTitle("");
    setQuickCreateGenre("");
    setQuickCreateMood("auto");
    setQuickCreateError(null);
    setIsQuickCreateOpen(true);
  }, [searchParams, setSearchParams, profileId, isLoadingProjects, projectsError, projects, songsLoadedForProfile, songs.length]);
  const themesList = useMemo(() => themes ?? [], [themes]);
  const progressionsList = useMemo(
    () => chordProgressions ?? [],
    [chordProgressions],
  );
  const coWriterOptionMap = useMemo(
    () =>
      CO_WRITER_OPTIONS.reduce<Record<string, NamedOption>>(
        (accumulator, option) => {
          accumulator[option.id] = option;
          return accumulator;
        },
        {},
      ),
    [],
  );
  const producerOptionMap = useMemo(
    () =>
      PRODUCER_OPTIONS.reduce<Record<string, NamedOption>>(
        (accumulator, option) => {
          accumulator[option.id] = option;
          return accumulator;
        },
        {},
      ),
    [],
  );
  const sessionMusicianOptionMap = useMemo(
    () =>
      SESSION_MUSICIAN_OPTIONS.reduce<Record<string, NamedOption>>(
        (accumulator, option) => {
          accumulator[option.id] = option;
          return accumulator;
        },
        {},
      ),
    [],
  );
  const inspirationTagMap = useMemo(
    () =>
      INSPIRATION_TAGS.reduce<Record<string, NamedOption>>(
        (accumulator, option) => {
          accumulator[option.id] = option;
          return accumulator;
        },
        {},
      ),
    [],
  );
  const moodTagMap = useMemo(
    () =>
      MOOD_TAGS.reduce<Record<string, NamedOption>>((accumulator, option) => {
        accumulator[option.id] = option;
        return accumulator;
      }, {}),
    [],
  );

  const genreOptions = useMemo(() => {
    if (!skills) {
      return GENRE_LIBRARY.slice(0, 6);
    }

    const familiarGenres = GENRE_LIBRARY.filter((genre) => {
      if (!genre.relatedSkill) return true;
      const skillScore = skills[genre.relatedSkill as keyof typeof skills];
      if (typeof skillScore !== "number") {
        return false;
      }
      return skillScore >= 25;
    });

    return (
      familiarGenres.length > 0 ? familiarGenres : GENRE_LIBRARY.slice(0, 6)
    ).map((genre) => ({
      id: genre.id,
      label: genre.label,
    }));
  }, [skills]);

  const plannedCoWriterSplits = useMemo(() => {
    const total = formState.coWriters.length;
    if (total === 0) {
      return [] as Array<{
        id: string;
        label: string;
        split: number;
        role?: string;
      }>;
    }

    const evenSplit = Math.floor(100 / total);
    const remainder = 100 - evenSplit * total;

    return formState.coWriters.map((coWriterId, index) => {
      const option = coWriterOptionMap[coWriterId];
      return {
        id: coWriterId,
        label: option?.label ?? coWriterId,
        split: evenSplit + (index === 0 ? remainder : 0),
        role: option?.role,
      };
    });
  }, [formState.coWriters, coWriterOptionMap]);

  const selectedWritingMode = useMemo(
    () =>
      WRITING_MODE_OPTIONS.find(
        (option) => option.id === formState.writingMode,
      ) ?? null,
    [formState.writingMode],
  );

  const songMap = useMemo(() => {
    return songs.reduce<Record<string, Song>>((accumulator, song) => {
      accumulator[song.id] = song;
      return accumulator;
    }, {});
  }, [songs]);

  const initializedProjectsRef = useRef<Set<string>>(new Set());
  const lastCheckRef = useRef<number>(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Auto-check for completed sessions - with abort controller support
  const abortControllerRef = useRef<AbortController | null>(null);

  const checkAutoCompletions = useCallback(
    async (force = false) => {
      const now = Date.now();
      // Check immediately on first load, then throttle to 60 seconds (reduced from 30)
      if (
        !force &&
        lastCheckRef.current > 0 &&
        now - lastCheckRef.current < 60000
      )
        return;

      // Cancel any in-flight request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      lastCheckRef.current = now;

      try {
        setIsRefreshing(true);

        // Add timeout to prevent hanging
        const timeoutId = setTimeout(() => {
          abortControllerRef.current?.abort();
        }, 10000); // 10 second timeout

        const { data, error } = await supabase.functions.invoke(
          "cleanup-songwriting",
        );

        clearTimeout(timeoutId);

        if (error) {
          console.error("Auto-complete error:", error);
          if (force) {
            toast.error("Failed to check for completed sessions");
          }
          return;
        }

        if (data?.completedSessions > 0) {
          toast.success(
            `${data.completedSessions} session(s) completed! Progress updated.`,
          );
          refetchProjects(); // Don't await - fire and forget
        } else if (force) {
          toast.info("No sessions ready to complete");
        }
      } catch (error) {
        // Ignore abort errors
        if (error instanceof Error && error.name === "AbortError") return;
        console.error("Auto-complete check failed:", error);
        if (force) {
          toast.error("Failed to refresh sessions");
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [refetchProjects],
  );

  // Check on mount and when page becomes visible - with proper cleanup
  useEffect(() => {
    let isMounted = true;

    // Delay initial check slightly to not block page render
    const initialTimeout = setTimeout(() => {
      if (isMounted) checkAutoCompletions();
    }, 500);

    const handleVisibilityChange = () => {
      if (!document.hidden && isMounted) {
        checkAutoCompletions();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Poll every 60 seconds while page is visible (increased from 30)
    const interval = setInterval(() => {
      if (!document.hidden && isMounted) {
        checkAutoCompletions();
      }
    }, 60000);

    return () => {
      isMounted = false;
      clearTimeout(initialTimeout);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(interval);
      // Abort any in-flight requests on unmount
      abortControllerRef.current?.abort();
    };
  }, [checkAutoCompletions]);

  useEffect(() => {
    const newProjects = projectsList.filter(
      (p) => !initializedProjectsRef.current.has(p.id),
    );

    if (newProjects.length === 0) return;

    setEffortSelections((previous) => {
      const nextSelections = { ...previous };

      newProjects.forEach((project) => {
        if (!project.id) return;
        const defaultEffort = SESSION_EFFORT_OPTIONS.find(
          (option) =>
            option.id ===
            (project.creative_brief?.effort_level as SessionEffortOption["id"]),
        );
        nextSelections[project.id] =
          defaultEffort?.id ?? DEFAULT_EFFORT_OPTION.id;
      });

      return nextSelections;
    });

    setSessionParticipants((previous) => {
      const nextParticipants = { ...previous };

      newProjects.forEach((project) => {
        if (!project.id) return;
        nextParticipants[project.id] = {
          coWriters:
            project.creative_brief?.co_writers?.map((writer) => writer.id) ??
            [],
          producers: project.creative_brief?.producers ?? [],
          musicians: project.creative_brief?.session_musicians ?? [],
        };
      });

      return nextParticipants;
    });

    // Track that we've initialized these projects
    newProjects.forEach((p) => initializedProjectsRef.current.add(p.id));
  }, [projectsList]);

  useEffect(() => {
    setRehearsalUnlocks((previous) => {
      let hasChanges = false;
      const nextUnlocks = { ...previous };
      projectsList.forEach((project) => {
        if (!project.id) return;
        if (
          project.creative_brief?.rating_revealed_at &&
          !previous[project.id]
        ) {
          nextUnlocks[project.id] = true;
          hasChanges = true;
        }
      });
      return hasChanges ? nextUnlocks : previous;
    });
  }, [projectsList]);

  const globalActivityLock = useMemo(() => {
    if (!activityStatus || activityStatus.status === "idle") {
      return {
        locked: false,
        endsAt: null as Date | null,
        label: null as string | null,
      };
    }

    const label = activityStatus.status.replace(/_/g, "");

    if (typeof activityStatus.duration_minutes !== "number") {
      return { locked: true, endsAt: null as Date | null, label };
    }

    const explicitEndsAt = activityStatus.ends_at
      ? new Date(activityStatus.ends_at)
      : null;
    if (explicitEndsAt && !Number.isNaN(explicitEndsAt.getTime())) {
      return {
        locked: explicitEndsAt.getTime() > Date.now(),
        endsAt: explicitEndsAt,
        label,
      };
    }

    if (!activityStatus.started_at) {
      return { locked: false, endsAt: null as Date | null, label };
    }

    const startedAt = new Date(activityStatus.started_at);
    if (Number.isNaN(startedAt.getTime())) {
      return { locked: false, endsAt: null as Date | null, label };
    }

    const computedEnds = new Date(
      startedAt.getTime() + activityStatus.duration_minutes * 60_000,
    );
    return {
      locked: computedEnds.getTime() > Date.now(),
      endsAt: computedEnds,
      label,
    };
  }, [activityStatus]);

  const globalActivityCountdown = useMemo(() => {
    if (!globalActivityLock.locked || !globalActivityLock.endsAt) {
      return null;
    }

    try {
      return formatDistanceToNowStrict(globalActivityLock.endsAt, {
        addSuffix: true,
      });
    } catch (error) {
      logger.warn("Failed to compute activity countdown", {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }, [globalActivityLock]);

  const totalProjects = projectsList.length;
  const totalSessions = projectsList.reduce(
    (sum, project) => sum + (project.total_sessions ?? 0),
    0,
  );
  const focusMinutes = projectsList.reduce((total, project) => {
    const effortOption = SESSION_EFFORT_OPTIONS.find(
      (option) =>
        option.id ===
        (project.creative_brief?.effort_level as SessionEffortOption["id"]),
    );
    const hours = effortOption?.hours ?? DEFAULT_EFFORT_OPTION.hours;
    return total + (project.total_sessions ?? 0) * hours * 60;
  }, 0);
  const deskProjects = useMemo(() => writingDeskProjects(projectsList), [projectsList]);
  const activeProjects = deskProjects.filter((project) => getSongwritingProjectStage(project) === "writing").length;
  const completedProjects = deskProjects.filter((project) => getSongwritingProjectStage(project) === "ready").length;
  const averageQualityScore = totalProjects
    ? Math.round(
        projectsList.reduce(
          (sum, project) => sum + (project.quality_score ?? 0),
          0,
        ) / totalProjects,
      )
    : 0;
  const averageQualityDescriptor =
    getSongQualityDescriptor(averageQualityScore);

  const filteredProjects = useMemo(() => {
    const search = titleSearch.trim().toLocaleLowerCase();
    return deskProjects.filter((project) => {
      if (search && !project.title.toLocaleLowerCase().includes(search)) return false;
      if (songView === "ready" && getSongwritingProjectStage(project) !== "ready") return false;
      const matchesTheme =
        themeFilter === "all" || project.theme_id === themeFilter;
      const activeSession = findActiveSession(project.songwriting_sessions);
      const matchesActive = !showActiveOnly || Boolean(activeSession);
      const lockState = computeLockState(project.locked_until ?? null);
      const matchesLocked = !showLockedOnly || lockState.locked;
      return (
        matchesTheme &&
        matchesActive &&
        matchesLocked
      );
    }).sort((a, b) => Number(getSongwritingProjectStage(b) === "ready") - Number(getSongwritingProjectStage(a) === "ready"));
  }, [
    deskProjects,
    songView,
    titleSearch,
    themeFilter,
    showActiveOnly,
    showLockedOnly,
  ]);

  const matchingSongs = useMemo(() => {
    const search = titleSearch.trim().toLocaleLowerCase();
    return search ? songs.filter((song) => song.title.toLocaleLowerCase().includes(search)) : songs;
  }, [songs, titleSearch]);

  const formatCurrency = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }),
    [],
  );

  const formatNumber = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        maximumFractionDigits: 0,
      }),
    [],
  );

  const resetForm = useCallback(() => {
    if (lyricsAutosaveTimerRef.current !== null) {
      window.clearTimeout(lyricsAutosaveTimerRef.current);
      lyricsAutosaveTimerRef.current = null;
    }
    lastPersistedLyricsRef.current = "";
    setLyricsSaveStatus("idle");
    setLyricsSavedAt(null);
    setFormState(DEFAULT_FORM_STATE);
    setSelectedProject(null);
    setFormErrors({});
  }, []);

  const toggleSelection = useCallback(
    (list: string[], id: string, checked: boolean) => {
      if (checked) {
        return Array.from(new Set([...list, id]));
      }
      return list.filter((item) => item !== id);
    },
    [],
  );

  const updateSessionParticipant = useCallback(
    (
      projectId: string,
      key: "coWriters" | "producers" | "musicians",
      value: string,
      checked: boolean,
    ) => {
      setSessionParticipants((previous) => {
        const current = previous[projectId] ?? {
          coWriters: [],
          producers: [],
          musicians: [],
        };
        return {
          ...previous,
          [projectId]: {
            ...current,
            [key]: toggleSelection(current[key], value, checked),
          },
        };
      });
    },
    [toggleSelection],
  );
  const currentLyricsDraftKey = useMemo(
    () => getLyricsDraftStorageKey(profileId, selectedProject?.id ?? null),
    [profileId, selectedProject?.id],
  );

  const persistLyricsDraft = useCallback(
    async (lyrics: string, notify = false) => {
      if (!currentLyricsDraftKey) {
        if (notify) {
          toast.error("Select an active character before saving lyrics.");
        }
        return;
      }

      writeCachedLyricsDraft(currentLyricsDraftKey, lyrics);

      const projectId = selectedProject?.id;
      if (!projectId) {
        const savedAt = new Date();
        setLyricsSaveStatus("saved_local");
        setLyricsSavedAt(savedAt);
        if (notify) {
          toast.success("Lyrics draft saved in this browser");
        }
        return;
      }

      setLyricsSaveStatus("saving");

      const queuedSave = lyricsSaveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          const { error } = await supabase
            .from("songwriting_projects")
            .update({
              lyrics: lyrics || null,
              initial_lyrics: lyrics || null,
            })
            .eq("id", projectId);

          if (error) throw error;

          lastPersistedLyricsRef.current = lyrics;
          const savedAt = new Date();
          setLyricsSavedAt(savedAt);
          setLyricsSaveStatus(
            latestLyricsRef.current === lyrics ? "saved" : "saving",
          );

          if (notify) {
            toast.success("Lyrics saved");
          }
        })
        .catch((error) => {
          setLyricsSaveStatus("error");
          logger.warn("Failed to autosave songwriting lyrics", {
            projectId,
            error: error instanceof Error ? error.message : String(error),
          });
          if (notify) {
            toast.error(
              "Could not save lyrics to the project. A browser recovery copy is still kept.",
            );
          }
          throw error;
        });

      lyricsSaveQueueRef.current = queuedSave.catch(() => undefined);
      await queuedSave;
    },
    [currentLyricsDraftKey, selectedProject?.id],
  );

  useEffect(() => {
    if (!isDialogOpen || !currentLyricsDraftKey) return;

    const lyrics = formState.initial_lyrics;
    writeCachedLyricsDraft(currentLyricsDraftKey, lyrics);

    if (!selectedProject?.id) {
      setLyricsSaveStatus("saved_local");
      setLyricsSavedAt(new Date());
      return;
    }

    if (lyrics === lastPersistedLyricsRef.current) {
      return;
    }

    setLyricsSaveStatus("saving");

    if (lyricsAutosaveTimerRef.current !== null) {
      window.clearTimeout(lyricsAutosaveTimerRef.current);
    }

    lyricsAutosaveTimerRef.current = window.setTimeout(() => {
      lyricsAutosaveTimerRef.current = null;
      void persistLyricsDraft(lyrics).catch(() => undefined);
    }, LYRICS_AUTOSAVE_DELAY_MS);

    return () => {
      if (lyricsAutosaveTimerRef.current !== null) {
        window.clearTimeout(lyricsAutosaveTimerRef.current);
        lyricsAutosaveTimerRef.current = null;
      }
    };
  }, [
    currentLyricsDraftKey,
    formState.initial_lyrics,
    isDialogOpen,
    persistLyricsDraft,
    selectedProject?.id,
  ]);

  const handleOpenCreate = () => {
    resetForm();

    const draftKey = getLyricsDraftStorageKey(profileId, null);
    const cachedDraft = readCachedLyricsDraft(draftKey);
    if (cachedDraft?.lyrics) {
      setFormState((previous) => ({
        ...previous,
        initial_lyrics: cachedDraft.lyrics,
        lyricsSections: parseLyricsToSections(cachedDraft.lyrics),
      }));
      setLyricsSaveStatus("recovered");
      const recoveredAt = new Date(cachedDraft.updatedAt);
      setLyricsSavedAt(
        Number.isNaN(recoveredAt.getTime()) ? null : recoveredAt,
      );
    }

    setIsDialogOpen(true);
  };

  const handleOpenQuickCreate = () => {
    setQuickCreateTitle("");
    setQuickCreateGenre("");
    setQuickCreateMood("auto");
    setQuickCreateError(null);
    setIsQuickCreateOpen(true);
  };

  const handleQuickCreateSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (quickCreateInFlight.current || !profileId) return;
    const startRequested = canStartFirstBasicSession && (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-start-session") === "true";
    const submittedProfile = profileId;
    const trimmed = quickCreateTitle.trim();
    if (!trimmed) {
      setQuickCreateError("Give your project a working title.");
      return;
    }
    if (!quickCreateGenre) {
      setQuickCreateError("Select a genre to continue.");
      return;
    }
    if (!canWriteGenre(quickCreateGenre, skills || {})) {
      setQuickCreateError("Learn the required genre skill before writing this song.");
      return;
    }
    setQuickCreateError(null);

    const creativeBrief = {
      genre: quickCreateGenre,
      creation_mode: "basic",
      writing_mode: "solo",
      familiarity_tags: [quickCreateGenre],
      co_writers: [],
      producers: [],
      session_musicians: [],
      inspiration_modifiers: [],
      mood_modifiers: quickCreateMood === "auto" ? [] : [quickCreateMood],
      rating_revealed_at: null,
      core_attributes: null,
    } as const;

    quickCreateInFlight.current = true;
    setQuickCreateBusy(true);
    try {
      const created = await createProject.mutateAsync({
        title: trimmed,
        theme_id: null,
        chord_progression_id: null,
        initial_lyrics: undefined,
        creative_brief: creativeBrief,
        genres: [quickCreateGenre],
        instruments: [],
      });
      // Creation has committed. Close the form even if session start fails;
      // the saved draft is the retry target, never a second project.
      setIsQuickCreateOpen(false);
      setSongView("desk");
      if (startRequested && created?.id && latestQuickProfile.current === submittedProfile) {
        try {
          await startSession.mutateAsync({ projectId: created.id, effortHours: 1, sessionType: "balanced" });
        } catch (error) {
          logger.warn("First writing session could not start after saving draft", { projectId: created.id, error: error instanceof Error ? error.message : String(error) });
          toast.info("Your song is saved. Check your writing desk before retrying the session.");
        }
        await Promise.allSettled([refetchProjects(), refreshActivityStatus()]);
      }
    } catch (error) {
      logger.error("Failed to quick-create songwriting project", {
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error("Failed to create project");
    } finally {
      quickCreateInFlight.current = false;
      setQuickCreateBusy(false);
    }
  };

  const handleEdit = (project: SongwritingProject) => {
    setSelectedProject(project);
    const creativeBrief = project.creative_brief ?? null;
    const persistedLyrics = project.lyrics ?? project.initial_lyrics ?? "";
    const draftKey = getLyricsDraftStorageKey(profileId, project.id);
    const cachedDraft = readCachedLyricsDraft(draftKey);
    const projectUpdatedAt = Date.parse(project.updated_at ?? "");
    const cachedUpdatedAt = cachedDraft
      ? Date.parse(cachedDraft.updatedAt)
      : Number.NaN;
    const shouldRecoverCachedDraft =
      Boolean(cachedDraft) &&
      cachedDraft?.lyrics !== persistedLyrics &&
      !Number.isNaN(cachedUpdatedAt) &&
      (Number.isNaN(projectUpdatedAt) || cachedUpdatedAt > projectUpdatedAt);
    const existingLyrics = shouldRecoverCachedDraft
      ? cachedDraft?.lyrics ?? persistedLyrics
      : persistedLyrics;

    lastPersistedLyricsRef.current = persistedLyrics;
    setLyricsSaveStatus(shouldRecoverCachedDraft ? "recovered" : "idle");
    setLyricsSavedAt(
      shouldRecoverCachedDraft && cachedDraft
        ? new Date(cachedDraft.updatedAt)
        : null,
    );

    setFormState({
      title: project.title,
      theme_id: project.theme_id ?? "",
      chord_progression_id: project.chord_progression_id ?? "",
      initial_lyrics: existingLyrics,
      lyricsSections: parseLyricsToSections(existingLyrics),
      additionalNotes: (creativeBrief as any)?.additional_notes ?? "",
      genre: creativeBrief?.genre ?? "",
      writingMode: creativeBrief?.writing_mode ?? "",
      coWriters: creativeBrief?.co_writers?.map((writer) => writer.id) ?? [],
      producers: creativeBrief?.producers ?? [],
      sessionMusicians: creativeBrief?.session_musicians ?? [],
      inspirationModifiers: creativeBrief?.inspiration_modifiers ?? [],
      moodModifiers: creativeBrief?.mood_modifiers ?? [],
      instruments: (project as any).instruments ?? [],
      soundProfile: creativeBrief?.sound_profile ?? {},
    });
    setFormErrors({});
    setIsDialogOpen(true);
  };

  const handleDelete = async (project: SongwritingProject) => {
    if (!confirm(`Delete songwriting project"${project.title}"?`)) {
      return;
    }

    try {
      await deleteProject.mutateAsync(project.id);
      clearCachedLyricsDraft(getLyricsDraftStorageKey(profileId, project.id));
    } catch (error) {
      logger.error("Failed to delete songwriting project", {
        projectId: project.id,
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error("Failed to delete songwriting project");
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const inviteAfterCreate = inviteAfterCreateRequested;

    const trimmedTitle = formState.title.trim();
    const validationErrors: Record<string, string> = {};

    if (!trimmedTitle) {
      validationErrors.title = "Give your project a working title.";
    }

    if (!formState.genre) {
      validationErrors.genre =
        "Select a genre focus to unlock tailored prompts.";
    }

    if (!formState.writingMode) {
      validationErrors.writingMode = "Pick how this session will unfold.";
    }

    setFormErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const totalCoWriters = formState.coWriters.length;
    const evenSplit = totalCoWriters > 0 ? Math.floor(100 / totalCoWriters) : 0;
    const remainder = totalCoWriters > 0 ? 100 - evenSplit * totalCoWriters : 0;

    const coWriterEntries = formState.coWriters.map((coWriterId, index) => {
      const option = coWriterOptionMap[coWriterId];
      return {
        id: coWriterId,
        name: option?.label ?? coWriterId,
        role: option?.role ?? null,
        familiarity: option?.familiarity ?? null,
        split: evenSplit + (index === 0 ? remainder : 0),
      };
    });

    const creativeBrief = {
      genre: formState.genre,
      creation_mode: "advanced",
      writing_mode: formState.writingMode,
      sound_profile: formState.soundProfile,
      additional_notes: formState.additionalNotes,
      familiarity_tags: formState.genre ? [formState.genre] : [],
      co_writers: coWriterEntries,
      producers: formState.producers,
      session_musicians: formState.sessionMusicians,
      inspiration_modifiers: formState.inspirationModifiers,
      mood_modifiers: formState.moodModifiers,
      rating_revealed_at:
        selectedProject?.creative_brief?.rating_revealed_at ?? null,
      core_attributes: selectedProject?.creative_brief?.core_attributes ?? null,
    } as const;

    const payload = {
      title: trimmedTitle,
      theme_id: formState.theme_id,
      chord_progression_id: formState.chord_progression_id,
      initial_lyrics: formState.initial_lyrics,
      creative_brief: creativeBrief,
    };
    const submittedDraftKey = getLyricsDraftStorageKey(
      profileId,
      selectedProject?.id ?? null,
    );

    if (lyricsAutosaveTimerRef.current !== null) {
      window.clearTimeout(lyricsAutosaveTimerRef.current);
      lyricsAutosaveTimerRef.current = null;
    }

    try {
      if (selectedProject) {
        // Drain any older autosave before the full project update so a slower
        // request cannot overwrite the lyrics the player is submitting now.
        await persistLyricsDraft(payload.initial_lyrics).catch(() => undefined);
        await updateProject.mutateAsync({
          id: selectedProject.id,
          title: payload.title,
          theme_id: payload.theme_id || null,
          chord_progression_id: payload.chord_progression_id || null,
          initial_lyrics: payload.initial_lyrics ?? null,
          lyrics: payload.initial_lyrics ?? null,
          creative_brief: payload.creative_brief,
          genres: [formState.genre],
          instruments: formState.instruments,
        });
        setIsDialogOpen(false);
        resetForm();
      } else {
        const createdProject = await createProject.mutateAsync({
          title: payload.title,
          theme_id: payload.theme_id || null,
          chord_progression_id: payload.chord_progression_id || null,
          initial_lyrics: payload.initial_lyrics ?? undefined,
          creative_brief: payload.creative_brief,
          genres: [formState.genre],
          instruments: formState.instruments,
        });
        setIsDialogOpen(false);
        resetForm();

        if (inviteAfterCreate && createdProject?.id) {
          setInviteProjectId(createdProject.id);
          setInviteDialogOpen(true);
        }
      }

      clearCachedLyricsDraft(submittedDraftKey);
      setInviteAfterCreateRequested(false);
    } catch (error) {
      setInviteAfterCreateRequested(false);
      logger.error("Failed to save songwriting project", {
        projectId: selectedProject?.id,
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error("Failed to save project");
    }
  };

  const handleStartSession = async (project: SongwritingProject, sessionType: "balanced" | "music" | "lyrics" | "arrangement" | "polish" = "balanced") => {
    const effortId = effortSelections[project.id] ?? DEFAULT_EFFORT_OPTION.id;
    const effortOption =
      SESSION_EFFORT_OPTIONS.find((option) => option.id === effortId) ??
      DEFAULT_EFFORT_OPTION;
    try {
      await startSession.mutateAsync({
        projectId: project.id,
        effortHours: effortOption.hours,
        sessionType,
      });
      await refreshActivityStatus();
    } catch (error) {
      logger.error("Failed to start songwriting session", {
        projectId: project.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const handlePauseSession = async (project: SongwritingProject) => {
    const activeSession = findActiveSession(project.songwriting_sessions);
    if (!activeSession) {
      toast.info("No active sprint to pause for this project.");
      return;
    }

    try {
      await pauseSession.mutateAsync({ sessionId: activeSession.id });
      await clearActivityStatus();
      await refreshActivityStatus();
    } catch (error) {
      logger.error("Failed to pause songwriting session", {
        projectId: project.id,
        sessionId: activeSession.id,
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error("Unable to pause session");
    }
  };

  const handleOpenCompletionDialog = (project: SongwritingProject) => {
    setCompletionProject(project);
    setCompletionNotes("");
  };

  const handleUnlockRating = async (project: SongwritingProject) => {
    if (rehearsalUnlocks[project.id]) {
      return;
    }

    const nextBrief = {
      ...(project.creative_brief ?? {}),
      rating_revealed_at: new Date().toISOString(),
    };

    setRehearsalUnlocks((previous) => ({ ...previous, [project.id]: true }));

    try {
      await updateProject.mutateAsync({
        id: project.id,
        creative_brief: nextBrief,
      });
    } catch (error) {
      setRehearsalUnlocks((previous) => ({ ...previous, [project.id]: false }));
      logger.error("Failed to unlock rating", {
        projectId: project.id,
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error(
        "Unable to reveal rating yet. Try again after saving your rehearsal notes.",
      );
    }
  };

  const handleCompleteSessionSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!completionProject) return;

    const activeSession = findActiveSession(
      completionProject.songwriting_sessions,
    );
    if (!activeSession) {
      toast.info("No active session to complete for this project.");
      return;
    }

    if (!activeSession.id) {
      toast.error("Session ID is missing - cannot complete.");
      logger.error("Active session missing ID", {
        project: completionProject.id,
      });
      return;
    }

    try {
      await completeSession.mutateAsync({
        sessionId: activeSession.id,
        notes: completionNotes,
      });

      setCompletionProject(null);
      setCompletionNotes("");
      await clearActivityStatus();
      await refreshActivityStatus();
    } catch (error) {
      logger.error("Failed to complete songwriting session", {
        projectId: completionProject.id,
        sessionId: activeSession.id,
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error("Failed to complete session");
    }
  };

  const handleConvertProject = async (
    project: SongwritingProject,
    catalogStatus: string = "private",
    bandId?: string,
  ) => {
    try {
      const result = await convertToSong.mutateAsync({
        projectId: project.id,
        catalogStatus,
        bandId,
      });
      const songId = createdSongId(result);
      if (songId) {
        handleSongCreated({ id: songId, title: project.title, genre: project.genres?.[0] });
      }
    } catch (error) {
      logger.error("Failed to convert songwriting project", {
        projectId: project.id,
        error: error instanceof Error ? error.message : String(error),
      });
      toast.error("Failed to create song from project");
    }
  };

  const handleCompletionDialogChange = (open: boolean) => {
    if (!open) {
      setCompletionProject(null);
      setCompletionNotes("");
    }
  };

  const handleHistoryDialogChange = (open: boolean) => {
    if (!open) {
      setHistoryProject(null);
    }
  };
  // Check if player can access songwriting
  if (!canWrite) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" />
              {t("songwriting.title")} - {t("songwriting.locked")}
            </CardTitle>
            <CardDescription>
              {t("songwriting.unlockGenreSkill")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              {t("songwriting.genreRequired")}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("songwriting.unlockGenreSkill")}
            </p>
            <Button asChild>
              <Link to="/skills">
                <Music className="mr-2 h-4 w-4" />
                {t("skills.title")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoadingProjects && projectsList.length === 0) {
    return (
      <div className="container mx-auto p-6">
        <PageLoadingState
          title="Loading songwriting projects"
          description="Tuning up your ideas, themes, and current writing sessions..."
        />
      </div>
    );
  }

  if (projectsError && projectsList.length === 0 && songs.length === 0) {
    return (
      <div className="container mx-auto p-6">
        <PageErrorState
          title="Songwriting could not be loaded"
          description={
            import.meta.env.DEV && (projectsError as any)?.songwritingFailure ? (
              <span>
                We could not load your writing desk. Your songs are safe — retry when the connection settles.
                <br />
                Diagnostic: failed query {(projectsError as any).songwritingFailure.queryName}
                {" | status "}{String((projectsError as any).songwritingFailure.httpStatus ?? "unknown")}
                {" | code "}{String((projectsError as any).songwritingFailure.code ?? "unknown")}
                {" | message "}{String((projectsError as any).songwritingFailure.message ?? "unknown")}
                {" | profile "}{String((projectsError as any).songwritingFailure.profileId ?? "none")}
                {" | legacy fallback "}{String(Boolean((projectsError as any).songwritingFailure.legacyUserFallbackAttempted))}
              </span>
            ) : (
              "We could not load your writing desk. Your songs are safe — retry when the connection settles."
            )
          }
          onRetry={() => {
            void refetchProjects();
            void fetchSongs();
          }}
        />
      </div>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={t("songwriting.title")}
      subtitle={t("songwriting.subtitle")}
      icon={Music}
      backTo="/hub/music"
      backLabel="Back to Music Hub"
      headerActions={
        <Button
          onClick={() => checkAutoCompletions(true)}
          variant="outline"
          size="sm"
          disabled={isRefreshing}
        >
          <CheckCircle2 className="mr-2 h-4 w-4" />
          {isRefreshing
            ? t("common.loading")
            : t("songwriting.refreshSessions")}
        </Button>
      }
    >
      <MusicWorkflowNav current="write" />
      {(themesError || chordProgressionsError) && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {themesError && <p>Song themes are temporarily unavailable.</p>}
          {chordProgressionsError && <p>Chord progressions are temporarily unavailable.</p>}
        </div>
      )}
      {uiV2Class && <WritingWorkspaceHeader
        writingCount={projectsError || isLoadingProjects ? null : activeProjects}
        readyCount={projectsError || isLoadingProjects ? null : completedProjects}
        catalogueCount={profileId && songsLoadedForProfile === profileId ? songs.length : null}
        focusTitle={!projectsError && !isLoadingProjects ? deskProjects.find(project => project.is_locked)?.title ?? deskProjects[0]?.title : undefined}
        onOpenDesk={() => { setSongView("desk"); setTitleSearch(""); setThemeFilter("all"); setShowActiveOnly(false); setShowLockedOnly(false); document.getElementById("writing-desk")?.scrollIntoView({ block: "start" }); }}
      />}
      {/* Session Info Banner */}
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="py-3 px-4">
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-2">
              <ClockIcon className="h-4 w-4 text-primary" />
              <span>
                <strong>1-hour</strong> sessions
              </span>
            </div>
            <Separator orientation="vertical" className="h-4" />
            <div className="flex items-center gap-2">
              <NotebookPen className="h-4 w-4 text-primary" />
              <span>
                Write <strong>2 songs</strong> at once
              </span>
            </div>
            <Separator orientation="vertical" className="h-4 hidden sm:block" />
            <span className="text-muted-foreground hidden sm:block">
              Sessions auto-complete when time expires
            </span>
          </div>
        </CardContent>
      </Card>

      <WeeklySongSpotlight
        key={profileId ?? "loading"}
        profileId={profileId}
        userId={userId}
        projects={projectsList}
        projectsLoading={isLoadingProjects}
      />

      <PendingCollaborationInvites />

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <div className={uiV2Class ? "flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2" : "flex items-center gap-2"}>
          {uiV2Class && <span className="mr-auto text-xs font-semibold uppercase tracking-wide text-muted-foreground">New project</span>}
          <Button
            type="button"
            variant="default"
            size="sm"
            className="md:size-default"
            onClick={handleOpenQuickCreate}
          >
            <Zap className="mr-2 h-4 w-4" />
            Basic Song
          </Button>
          <DialogTrigger asChild>
            <Button
              onClick={handleOpenCreate}
              size="sm"
              className="md:size-default"
            >
              <Plus className="mr-2 h-4 w-4" />
              Advanced Song
            </Button>
          </DialogTrigger>
        </div>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {selectedProject
                ? "Edit Songwriting Project"
                : "Advanced Songwriting"}
            </DialogTitle>
            <DialogDescription>
              {selectedProject
                ? "Update your creative plan or refresh the concept notes for this project."
                : "Define the creative direction and we'll forecast the focus sprints you'll need."}
            </DialogDescription>
          </DialogHeader>

          {/* Music Ownership Reminder */}
          {!selectedProject && <MusicOwnershipReminder />}
          <form onSubmit={handleSubmit} ref={createFormRef}>
            {(() => {
              const step1Complete =
                Boolean(formState.title.trim()) && Boolean(formState.genre);
              const step2Unlocked = step1Complete;
              const step2Complete = step2Unlocked; // creative brief has no required fields beyond step 1
              const step3Unlocked = step2Complete;
              const step3Complete =
                step3Unlocked && Boolean(formState.writingMode);
              const completedSteps = [
                step1Complete,
                step2Complete,
                step3Complete,
              ].filter(Boolean).length;

              const StepHeader = ({
                number,
                title,
                subtitle,
                icon: Icon,
                done,
                locked,
              }: {
                number: number;
                title: string;
                subtitle: string;
                icon: typeof Music2;
                done: boolean;
                locked: boolean;
              }) => (
                <div className="flex items-start gap-3 mb-4">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                      locked
                        ? "bg-muted text-muted-foreground"
                        : done
                          ? "bg-primary text-primary-foreground"
                          : "bg-primary/15 text-primary border border-primary/30"
                    }`}
                  >
                    {locked ? (
                      <Lock className="h-4 w-4" />
                    ) : done ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      number
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-base flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        {title}
                      </h3>
                      {locked && (
                        <Badge variant="outline" className="text-[10px]">
                          Complete previous step
                        </Badge>
                      )}
                      {!locked && done && (
                        <Badge variant="secondary" className="text-[10px]">
                          Done
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{subtitle}</p>
                  </div>
                </div>
              );

              return (
                <>
                  {/* Workflow progress */}
                  <div className="mb-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Workflow progress</span>
                      <span>{completedSteps} of 3 complete</span>
                    </div>
                    <Progress
                      value={(completedSteps / 3) * 100}
                      className="h-1.5"
                    />
                  </div>

                  <div className="max-h-[60vh] overflow-y-auto pr-2 space-y-6">
                    {/* Step 1: Basics */}
                    <section className="space-y-4">
                      <StepHeader
                        number={1}
                        title="Basics"
                        subtitle="Name your project and pick a genre to get started."
                        icon={Music2}
                        done={step1Complete}
                        locked={false}
                      />
                      <div className="space-y-2">
                        <Label htmlFor="project-title">Project Title *</Label>
                        <Input
                          id="project-title"
                          value={formState.title}
                          onChange={(event) =>
                            setFormState((previous) => ({
                              ...previous,
                              title: event.target.value,
                            }))
                          }
                          placeholder="e.g., Anthemic stadium rock banger"
                          aria-invalid={Boolean(formErrors.title)}
                        />
                        {formErrors.title && (
                          <p className="text-sm text-destructive">
                            {formErrors.title}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="project-genre">Primary Genre *</Label>
                        <Select
                          value={formState.genre || "none"}
                          onValueChange={(value) =>
                            setFormState((previous) => ({
                              ...previous,
                              genre: value === "none" ? "" : value,
                            }))
                          }
                        >
                          <SelectTrigger id="project-genre">
                            <SelectValue placeholder="Select a genre" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">
                              Explore something new
                            </SelectItem>
                            {MUSIC_GENRES.map((genre) => {
                              const isUnlocked = canWriteGenre(
                                genre,
                                skills || {},
                              );
                              const genreSkillSlug = getGenreSkillSlug(
                                genre,
                                "basic",
                              );
                              const skillLevel = genreSkillSlug
                                ? skills?.[genreSkillSlug] || 0
                                : 0;
                              return (
                                <SelectItem
                                  key={genre}
                                  value={genre}
                                  disabled={!isUnlocked}
                                >
                                  {genre}{" "}
                                  {isUnlocked
                                    ? "✓"
                                    : `🔒 (Need level 1, currently ${skillLevel})`}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        {formErrors.genre && (
                          <p className="text-sm text-destructive">
                            {formErrors.genre}
                          </p>
                        )}
                        {availableGenres.length === 0 && (
                          <p className="text-xs text-muted-foreground">
                            Learn genre skills through University, Books, or
                            Mentors to unlock songwriting genres.
                          </p>
                        )}
                        {availableGenres.length > 0 &&
                          availableGenres.length < MUSIC_GENRES.length && (
                            <p className="text-xs text-muted-foreground">
                              {availableGenres.length} of {MUSIC_GENRES.length}{" "}
                              genres unlocked. Learn more through University!
                            </p>
                          )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="project-theme">Song Theme</Label>
                        <Select
                          value={formState.theme_id || "none"}
                          onValueChange={(value) =>
                            setFormState((previous) => ({
                              ...previous,
                              theme_id: value === "none" ? "" : value,
                            }))
                          }
                          disabled={isLoadingThemes && themesList.length === 0}
                        >
                          <SelectTrigger id="project-theme">
                            <SelectValue placeholder="Choose a theme (optional)" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">
                              No specific theme
                            </SelectItem>
                            {themesList.map((theme) => (
                              <SelectItem key={theme.id} value={theme.id}>
                                {theme.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="project-progression">
                          Chord Progression
                        </Label>
                        <Select
                          value={formState.chord_progression_id || "none"}
                          onValueChange={(value) =>
                            setFormState((previous) => ({
                              ...previous,
                              chord_progression_id:
                                value === "none" ? "" : value,
                            }))
                          }
                          disabled={
                            isLoadingChordProgressions &&
                            progressionsList.length === 0
                          }
                        >
                          <SelectTrigger id="project-progression">
                            <SelectValue placeholder="Select a progression (optional)" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">
                              No progression yet
                            </SelectItem>
                            {progressionsList.map((progression) => (
                              <SelectItem
                                key={progression.id}
                                value={progression.id}
                              >
                                {progression.name} · {progression.progression}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Instrument Selector */}
                      <SongwritingInstrumentSelector
                        profileId={profileId}
                        selected={formState.instruments}
                        onChange={(instruments) =>
                          setFormState((previous) => ({
                            ...previous,
                            instruments,
                          }))
                        }
                      />
                      <SongSoundDesignFields
                        value={formState.soundProfile}
                        onChange={(soundProfile) => setFormState((previous) => ({ ...previous, soundProfile }))}
                      />
                    </section>

                    <Separator />

                    {/* Step 2: Creative Brief */}
                    <section
                      className={`space-y-4 ${!step2Unlocked ? "opacity-50 pointer-events-none select-none" : ""}`}
                      aria-disabled={!step2Unlocked}
                    >
                      <StepHeader
                        number={2}
                        title="Creative Brief"
                        subtitle="Sketch the lyrics, mood, and inspiration."
                        icon={Pen}
                        done={step2Complete && step2Unlocked}
                        locked={!step2Unlocked}
                      />
                      {/* Song Notes - Auto-populated */}
                      <SongNotesDisplay
                        genre={formState.genre}
                        theme={selectedProject?.song_themes}
                        chordProgression={selectedProject?.chord_progressions}
                        creativeBrief={{
                          genre: formState.genre,
                          writing_mode: formState.writingMode,
                          co_writers: formState.coWriters.map((id) => {
                            const opt = CO_WRITER_OPTIONS.find(
                              (o) => o.id === id,
                            );
                            return {
                              id,
                              name: opt?.label || id,
                              role: opt?.role,
                            };
                          }),
                          producers: formState.producers,
                          session_musicians: formState.sessionMusicians,
                          inspiration_modifiers: formState.inspirationModifiers,
                          mood_modifiers: formState.moodModifiers,
                        }}
                        additionalNotes={formState.additionalNotes}
                        onAdditionalNotesChange={(notes) =>
                          setFormState((prev) => ({
                            ...prev,
                            additionalNotes: notes,
                          }))
                        }
                      />

                      <Separator />

                      {/* Structured Lyrics Editor */}
                      <LyricsEditor
                        sections={formState.lyricsSections}
                        onChange={(sections) => {
                          setFormState((prev) => ({
                            ...prev,
                            lyricsSections: sections,
                            initial_lyrics: sectionsToLyrics(sections),
                          }));
                        }}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2">
                        <p
                          className={`text-xs ${
                            lyricsSaveStatus === "error"
                              ? "text-destructive"
                              : "text-muted-foreground"
                          }`}
                          aria-live="polite"
                        >
                          {lyricsSaveStatus === "saving"
                            ? "Saving lyrics…"
                            : lyricsSaveStatus === "saved"
                              ? `Lyrics autosaved${
                                  lyricsSavedAt
                                    ? ` at ${lyricsSavedAt.toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}`
                                    : ""
                                }.`
                              : lyricsSaveStatus === "saved_local"
                                ? "Draft saved in this browser. It will be kept if the page refreshes."
                                : lyricsSaveStatus === "recovered"
                                  ? "Recovered a newer lyrics draft after the last page load."
                                  : lyricsSaveStatus === "error"
                                    ? "Project autosave failed. A browser recovery copy is still kept."
                                    : selectedProject
                                      ? "Lyrics autosave to this project while you type."
                                      : "Lyrics are kept as a browser recovery draft until this project is created."}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (lyricsAutosaveTimerRef.current !== null) {
                              window.clearTimeout(
                                lyricsAutosaveTimerRef.current,
                              );
                              lyricsAutosaveTimerRef.current = null;
                            }
                            void persistLyricsDraft(
                              formState.initial_lyrics,
                              true,
                            ).catch(() => undefined);
                          }}
                        >
                          {lyricsSaveStatus === "saving" ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="mr-2 h-4 w-4" />
                          )}
                          Save lyrics
                        </Button>
                      </div>

                      {/* AI Lyrics Generator */}
                      <div className="pt-2">
                        <AILyricsGenerator
                          title={selectedProject?.title || formState.title}
                          theme={selectedProject?.song_themes?.name || ""}
                          genre={formState.genre}
                          chordProgression={
                            selectedProject?.chord_progressions?.progression ||
                            ""
                          }
                          creativeBrief={{
                            inspirationModifiers:
                              formState.inspirationModifiers,
                            moodModifiers: formState.moodModifiers,
                            writingMode: formState.writingMode,
                          }}
                          additionalNotes={formState.additionalNotes}
                          existingLyrics={formState.lyricsSections?.map((section: any) => section.content ?? "").join("\n") ?? ""}
                          onLyricsGenerated={(lyrics) => {
                            const newSections = parseLyricsToSections(lyrics);
                            setFormState((prev) => ({
                              ...prev,
                              lyricsSections: newSections,
                              initial_lyrics: lyrics,
                            }));
                          }}
                        />
                      </div>

                      <div className="space-y-3">
                        <div>
                          <Label className="flex items-center gap-2 mb-2">
                            <Lightbulb className="h-4 w-4 text-amber-500" />
                            Inspiration Anchors
                          </Label>
                          <div className="flex flex-wrap gap-2">
                            {INSPIRATION_TAGS.map((tag) => {
                              const selected =
                                formState.inspirationModifiers.includes(tag.id);
                              return (
                                <Button
                                  type="button"
                                  key={tag.id}
                                  size="sm"
                                  variant={selected ? "default" : "outline"}
                                  onClick={() =>
                                    setFormState((previous) => ({
                                      ...previous,
                                      inspirationModifiers: toggleSelection(
                                        previous.inspirationModifiers,
                                        tag.id,
                                        !selected,
                                      ),
                                    }))
                                  }
                                >
                                  {tag.label}
                                </Button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          <Label className="flex items-center gap-2 mb-2">
                            <Sparkles className="h-4 w-4 text-purple-500" />
                            Mood Palette
                          </Label>
                          <div className="flex flex-wrap gap-2">
                            {MOOD_TAGS.map((tag) => {
                              const selected = formState.moodModifiers.includes(
                                tag.id,
                              );
                              return (
                                <Button
                                  type="button"
                                  key={tag.id}
                                  size="sm"
                                  variant={selected ? "default" : "outline"}
                                  onClick={() =>
                                    setFormState((previous) => ({
                                      ...previous,
                                      moodModifiers: toggleSelection(
                                        previous.moodModifiers,
                                        tag.id,
                                        !selected,
                                      ),
                                    }))
                                  }
                                >
                                  {tag.label}
                                </Button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </section>

                    <Separator />

                    {/* Step 3: Collaborators */}
                    <section
                      className={`space-y-4 ${!step3Unlocked ? "opacity-50 pointer-events-none select-none" : ""}`}
                      aria-disabled={!step3Unlocked}
                    >
                      <StepHeader
                        number={3}
                        title="Collaborators"
                        subtitle="Choose your writing mode and invite co-writers."
                        icon={UserPlus}
                        done={step3Complete}
                        locked={!step3Unlocked}
                      />
                      <div className="space-y-2">
                        <Label htmlFor="project-writing-mode">
                          Writing Mode *
                        </Label>
                        <Select
                          value={formState.writingMode || "none"}
                          onValueChange={(value) =>
                            setFormState((previous) => ({
                              ...previous,
                              writingMode: value === "none" ? "" : value,
                            }))
                          }
                        >
                          <SelectTrigger id="project-writing-mode">
                            <SelectValue placeholder="How will this sprint run?" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Decide later</SelectItem>
                            {WRITING_MODE_OPTIONS.map((option) => (
                              <SelectItem key={option.id} value={option.id}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          {selectedWritingMode?.description ??
                            "Pick a mode to set expectations for collaborators."}
                        </p>
                        {formErrors.writingMode && (
                          <p className="text-sm text-destructive">
                            {formErrors.writingMode}
                          </p>
                        )}
                      </div>

                      <div className="space-y-3">
                        <div>
                          <Label className="text-sm font-semibold mb-2 block">
                            Co-writers
                          </Label>
                          <p className="text-xs text-muted-foreground mb-3">
                            Invite collaborators to shape the song. Royalty
                            splits will be calculated automatically.
                          </p>
                          <div className="space-y-2">
                            {CO_WRITER_OPTIONS.map((option) => (
                              <label
                                key={option.id}
                                className="flex items-start gap-2 p-2 rounded-md border hover:bg-muted/50 cursor-pointer"
                              >
                                <Checkbox
                                  checked={formState.coWriters.includes(
                                    option.id,
                                  )}
                                  onCheckedChange={(checked) =>
                                    setFormState((previous) => ({
                                      ...previous,
                                      coWriters: toggleSelection(
                                        previous.coWriters,
                                        option.id,
                                        Boolean(checked),
                                      ),
                                    }))
                                  }
                                />
                                <div className="space-y-1">
                                  <p className="text-sm font-medium">
                                    {option.label}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {option.description ?? option.familiarity}
                                  </p>
                                </div>
                              </label>
                            ))}
                          </div>
                          {plannedCoWriterSplits.length > 0 && (
                            <div className="mt-3 rounded-md bg-muted p-3">
                              <p className="text-xs font-semibold mb-2 flex items-center gap-1">
                                <Users className="h-3.5 w-3.5" /> Royalty Split
                                Preview
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {plannedCoWriterSplits.map((entry) => (
                                  <Badge key={entry.id} variant="secondary">
                                    {entry.label}: {entry.split}%
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div>
                          <Label className="text-sm font-semibold mb-2 block">
                            Producer Leadership
                          </Label>
                          <div className="space-y-2">
                            {PRODUCER_OPTIONS.map((option) => (
                              <label
                                key={option.id}
                                className="flex items-start gap-2 p-2 rounded-md border hover:bg-muted/50 cursor-pointer"
                              >
                                <Checkbox
                                  checked={formState.producers.includes(
                                    option.id,
                                  )}
                                  onCheckedChange={(checked) =>
                                    setFormState((previous) => ({
                                      ...previous,
                                      producers: toggleSelection(
                                        previous.producers,
                                        option.id,
                                        Boolean(checked),
                                      ),
                                    }))
                                  }
                                />
                                <div className="space-y-1">
                                  <p className="text-sm font-medium">
                                    {option.label}
                                  </p>
                                  {option.description && (
                                    <p className="text-xs text-muted-foreground">
                                      {option.description}
                                    </p>
                                  )}
                                </div>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div>
                          <Label className="text-sm font-semibold mb-2 block">
                            Session Musicians
                          </Label>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {SESSION_MUSICIAN_OPTIONS.map((option) => (
                              <label
                                key={option.id}
                                className="flex items-center gap-2 text-sm p-2 rounded-md border hover:bg-muted/50 cursor-pointer"
                              >
                                <Checkbox
                                  checked={formState.sessionMusicians.includes(
                                    option.id,
                                  )}
                                  onCheckedChange={(checked) =>
                                    setFormState((previous) => ({
                                      ...previous,
                                      sessionMusicians: toggleSelection(
                                        previous.sessionMusicians,
                                        option.id,
                                        Boolean(checked),
                                      ),
                                    }))
                                  }
                                />
                                <span>{option.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>
                </>
              );
            })()}

            <div className="flex justify-end gap-2 mt-6 pt-4 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
              >
                Cancel
              </Button>
              {!selectedProject && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={createProject.isPending}
                  onClick={() => {
                    setInviteAfterCreateRequested(true);
                    createFormRef.current?.requestSubmit();
                  }}
                >
                  Create & Invite Collaborators
                </Button>
              )}
              <Button
                type="submit"
                disabled={createProject.isPending || updateProject.isPending}
              >
                {selectedProject ? "Update Project" : "Create Project"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Tabs id={uiV2Class ? "writing-desk" : undefined} value={songView} onValueChange={(value) => {
        setSongView(value as typeof songView);
        setThemeFilter("all");
        setShowActiveOnly(false);
        setShowLockedOnly(false);
      }}>
        <SummaryTabsList label="Songwriting sections" className="mb-3 lg:grid-cols-3">
          <SummaryTab tab="desk" title="Writing desk" icon={NotebookPen}
            value={isLoadingProjects ? "Loading…" : projectsError ? "Unavailable" : deskProjects.length}
            description={projectsError || isLoadingProjects ? "Manage writing projects" : `${activeProjects} still writing`} />
          <SummaryTab tab="ready" title="Ready to finish" icon={Sparkles}
            value={isLoadingProjects ? "Loading…" : projectsError ? "Unavailable" : completedProjects}
            description="Writing complete · finish to add to catalogue" />
          <SummaryTab tab="catalog" title="Finished songs" icon={Music}
            value={songsLoadedForProfile === profileId && profileId ? songs.length : "Unavailable"}
            description="Saved songs · rehearse or record" />
        </SummaryTabsList>
        <details className="mb-3 rounded-xl border bg-card p-3">
          <summary className="min-h-8 cursor-pointer text-sm font-medium">Writing statistics</summary>
          {projectsError || isLoadingProjects ? <p className="mt-2 text-sm text-muted-foreground">Writing statistics unavailable until projects are loaded.</p> : (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div><p className="text-sm text-muted-foreground">Focus minutes logged</p><p className="text-lg font-semibold tabular-nums">{formatNumber.format(focusMinutes)}</p></div>
              <div><p className="text-sm text-muted-foreground">Average quality</p><p className="text-lg font-semibold">{averageQualityDescriptor.label}</p><p className="text-xs text-muted-foreground">{averageQualityDescriptor.hint}</p></div>
            </div>
          )}
        </details>

        <div className="mb-3 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor="songwriting-title-search">Find a song by title</Label>
            <Input id="songwriting-title-search" value={titleSearch} onChange={(event) => setTitleSearch(event.target.value)} placeholder="Search song titles..." />
          </div>
          {titleSearch && <Button variant="outline" onClick={() => setTitleSearch("")}>Clear search</Button>}
        </div>
        <TabsContent value={songView === "catalog" ? "desk" : songView}>
          {!projectsError && completedProjects > 0 && songView === "desk" && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4" role="status">
              <div>
                <p className="font-semibold">{completedProjects} song{completedProjects === 1 ? " is" : "s are"} waiting to be finished</p>
                <p className="text-sm text-muted-foreground">Writing is complete. Choose Finish song to add each one to your catalogue.</p>
              </div>
              <Button variant="outline" onClick={() => { setSongView("ready"); setThemeFilter("all"); setShowActiveOnly(false); setShowLockedOnly(false); }}>Show ready songs</Button>
            </div>
          )}
      <details className="rounded-xl border bg-card p-3" open={themeFilter !== "all" || showActiveOnly || showLockedOnly ? true : undefined}>
        <summary className="cursor-pointer font-medium text-sm"><Filter className="inline h-4 w-4 mr-2" />Optional filters</summary>
        <div className="mt-3">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label>Theme</Label>
              <Select value={themeFilter} onValueChange={setThemeFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All themes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All themes</SelectItem>
                  {themesList.map((theme) => (
                    <SelectItem key={theme.id} value={theme.id}>
                      {theme.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 border rounded-md p-3">
              <Checkbox
                id="filter-active"
                checked={showActiveOnly}
                onCheckedChange={(checked) =>
                  setShowActiveOnly(Boolean(checked))
                }
              />
              <Label htmlFor="filter-active" className="text-sm font-medium">
                Active sprint in progress
              </Label>
            </div>
            <div className="flex items-center gap-2 border rounded-md p-3">
              <Checkbox
                id="filter-locked"
                checked={showLockedOnly}
                onCheckedChange={(checked) =>
                  setShowLockedOnly(Boolean(checked))
                }
              />
              <Label htmlFor="filter-locked" className="text-sm font-medium">
                Currently locked for recovery
              </Label>
            </div>
          </div>
        </div>
      </details>

      {globalActivityLock.locked && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          You're currently focused on{" "}
          {globalActivityLock.label ?? "another activity"}.{""}
          {globalActivityCountdown
            ? `You'll be free ${globalActivityCountdown}.`
            : "Wrap up your current activity to start a new sprint."}
        </div>
      )}

      {projectsError && songs.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Current songwriting projects could not be refreshed. Your saved songs are available in Finished songs.
        </div>
      )}

      {filteredProjects.length === 0 ? (
        <PageEmptyState
          title={projectsError ? "Writing projects unavailable" : songView === "ready" && completedProjects === 0 ? "No songs ready to finish" : deskProjects.length === 0 ? "No songs are waiting on your writing desk" : "No projects match these filters"}
          description={
            projectsError ? "Refresh projects before assuming your writing desk is empty." : songView === "ready" && completedProjects === 0 ? "Continue your writing projects until they are ready to finish." : deskProjects.length === 0
              ? "Start writing a song, or open Finished songs to view your catalogue."
              : "Clear the optional filters or switch to Writing desk to find other projects."
          }
          action={
            projectsError ? <Button onClick={() => void refetchProjects()}>Retry projects</Button> : songView === "ready" && completedProjects === 0 ? <Button onClick={() => setSongView("desk")}>Open writing desk</Button> : deskProjects.length === 0 ? (
              <Button onClick={handleOpenCreate}>
                <Plus className="h-4 w-4 mr-2" />
                Start your first project
              </Button>
            ) : <Button variant="outline" onClick={() => { setTitleSearch(""); setThemeFilter("all"); setShowActiveOnly(false); setShowLockedOnly(false); }}>Clear search and filters</Button>
          }
        />
      ) : (
        <div className={uiV2Class ? "grid items-start gap-3 lg:grid-cols-2" : "grid gap-4 md:grid-cols-2 xl:grid-cols-3"}>
          {filteredProjects.map((project) => {
            const isLocked =
              project.is_locked;

            return (
              <SimplifiedProjectCard
                key={project.id}
                project={project}
                isLocked={!!isLocked}
                userBandId={primaryBand?.band_id}
                onStartSession={(focus) => handleStartSession(project, focus)}
                onEdit={() => handleEdit(project)}
                onDelete={() => handleDelete(project)}
                onViewHistory={() => {
                  setHistoryProject(project);
                  setIsHistoryOpen(true);
                }}
                onComplete={() => { void refetchProjects(); void fetchSongs(); }}
                onSongCreated={handleSongCreated}
                onSchedule={() => {
                  setScheduleProject(project);
                  setScheduleDialogOpen(true);
                }}
              />
            );
          })}
        </div>
      )}

        </TabsContent>
        <TabsContent value="catalog">
          <Card>
            <CardHeader>
              <CardTitle>Finished songs</CardTitle>
              <CardDescription>These are saved songs in your catalogue. Completing the writing stage alone does not add a song here.</CardDescription>
              <div className="flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link to="/song-manager">Open song catalogue</Link></Button><Button asChild size="sm" variant="outline"><Link to="/rehearsals">Rehearse songs</Link></Button><Button asChild size="sm"><Link to="/recording-studio">Record songs</Link></Button></div>
            </CardHeader>
            <CardContent>
              {songsLoadedForProfile !== profileId || (uiV2Class && !profileId) ? (
                <div role="status" className="space-y-2 text-sm text-muted-foreground"><p>Your catalogue could not be confirmed. Refresh before assuming songs are missing.</p><Button size="sm" variant="outline" onClick={() => void fetchSongs()}>Refresh catalogue</Button></div>
              ) : songs.length === 0 ? (
                <p className="text-sm text-muted-foreground">No catalogue songs yet. Finish a song from the Ready to finish tab to add it here.</p>
              ) : matchingSongs.length === 0 ? (
                <PageEmptyState title="No matching songs" description="Try another title or clear the search." action={<Button variant="outline" onClick={() => setTitleSearch("")}>Clear search</Button>} />
              ) : (
                <div className={uiV2Class ? "divide-y rounded-md border" : "grid gap-2 md:grid-cols-2 xl:grid-cols-3"}>
                  {matchingSongs.map((song) => (
                    <div key={song.id} className={uiV2Class ? "flex flex-wrap items-center gap-x-4 gap-y-1 p-2" : "rounded-md border p-3"}>
                      <div className={uiV2Class ? "min-w-0 flex-1" : undefined}>
                        <p className="font-medium">{song.title}</p>
                        <p className="text-sm text-muted-foreground">{[song.genre, song.status].filter(Boolean).join(" • ")}</p>
                      </div>
                      {uiV2Class && <span className="text-xs text-muted-foreground">Quality: {song.quality_score ?? "—"}</span>}
                      {isWrittenSong(song.id, projectsList) && (
                        <Button size="sm" variant="outline" className={uiV2Class ? undefined : "mt-3"} onClick={() => void handleShareSongMilestone({
                          id: song.id, title: song.title, genre: song.genre, isFirstSong: songs.length === 1,
                        })}>
                          <Share2 className="mr-2 h-4 w-4" /> Share achievement
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Sharing creates a milestone poster. Private songs and their audio remain private.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(completionProject)}
        onOpenChange={handleCompletionDialogChange}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log your sprint notes</DialogTitle>
            <DialogDescription>
              Capture the breakthroughs from this focus session before marking
              it complete.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleCompleteSessionSubmit}>
            <div className="space-y-2">
              <Label htmlFor="completion-notes">What did you accomplish?</Label>
              <Textarea
                id="completion-notes"
                value={completionNotes}
                onChange={(event) => setCompletionNotes(event.target.value)}
                placeholder="Captured a new chorus hook, refined verse lyrics..."
              />
              <p className="text-xs text-muted-foreground text-right">
                {formatWordCount(completionNotes)}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCompletionDialogChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!completionProject || completeSession.isPending}
              >
                Complete Sprint
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Create Dialog */}
      <Dialog open={isQuickCreateOpen} onOpenChange={open => { if (!quickCreateBusy) setIsQuickCreateOpen(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" />
              Basic Songwriting
            </DialogTitle>
            <DialogDescription>
              Start with a title and genre. RockMundo handles the sound and arrangement automatically.
              You can open the Advanced editor later if you want more creative control.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickCreateSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="quick-title">Project Title *</Label>
              <Input
                id="quick-title"
                value={quickCreateTitle}
                onChange={(e) => setQuickCreateTitle(e.target.value)}
                placeholder="e.g., Late night demo"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-genre">Genre *</Label>
              <Select
                value={quickCreateGenre || "none"}
                onValueChange={(v) =>
                  setQuickCreateGenre(v === "none" ? "" : v)
                }
              >
                <SelectTrigger id="quick-genre">
                  <SelectValue placeholder="Select a genre" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select a genre</SelectItem>
                  {MUSIC_GENRES.map((genre) => (
                    <SelectItem key={genre} value={genre} disabled={!canWriteGenre(genre, skills || {})}>
                      {genre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-mood">Mood (optional)</Label>
              <Select value={quickCreateMood} onValueChange={setQuickCreateMood}>
                <SelectTrigger id="quick-mood"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Let the AI choose</SelectItem>
                  <SelectItem value="uplifting">Happy / uplifting</SelectItem>
                  <SelectItem value="moody">Sad / emotional</SelectItem>
                  <SelectItem value="urgent">Energetic / urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {quickCreateError && (
              <p className="text-sm text-destructive">{quickCreateError}</p>
            )}
            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              <strong className="text-foreground">Defaults applied:</strong>{" "}
              Solo writing mode · AI chooses the instruments, vocals, tempo and arrangement. Advanced details can be added later.
              {canStartFirstBasicSession && <p className="mt-2">Start a one-hour balanced session now, or save a draft for later. Eligible new accounts can finish their first song in that session; normal activity and eligibility rules still apply.</p>}
            </div>
            <div className="flex flex-col gap-2 pt-2 border-t">
              {canStartFirstBasicSession && <Button type="submit" data-start-session="true" disabled={quickCreateBusy || createProject.isPending || startSession.isPending}>
                <Zap className="mr-2 h-4 w-4" />{quickCreateBusy ? "Saving and starting…" : "Create & start 1-hour session"}
              </Button>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsQuickCreateOpen(false)} disabled={quickCreateBusy || createProject.isPending}>Cancel</Button>
                <Button type="submit" variant={canStartFirstBasicSession ? "outline" : "default"} disabled={quickCreateBusy || createProject.isPending || startSession.isPending}>
                  {quickCreateBusy ? "Saving…" : canStartFirstBasicSession ? "Save draft only" : "Create Project"}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {inviteProjectId && (
        <CollaboratorInviteDialog
          open={inviteDialogOpen}
          onOpenChange={(open) => {
            setInviteDialogOpen(open);
            if (!open) {
              setInviteProjectId(null);
            }
          }}
          projectId={inviteProjectId}
          userBandId={primaryBand?.band_id}
        />
      )}

      {/* Song Completion Dialog */}
      <SongCompletionDialog
        open={showCompletionDialog}
        onOpenChange={(open) => {
          setShowCompletionDialog(open);
          if (!open) {
            setCompletedProject(null);
            setCompletionQuality(null);
            setCompletionXp(0);
          }
        }}
        quality={completionQuality}
        xpEarned={completionXp}
        isInBand={!!primaryBand?.bands?.id}
        onKeepPrivate={() => {
          if (completedProject) {
            handleConvertProject(completedProject, "private");
            setShowCompletionDialog(false);
          }
        }}
        onAddToBand={async () => {
          if (completedProject && primaryBand?.bands?.id) {
            // First convert the project to a song
            await handleConvertProject(
              completedProject,
              "private",
              primaryBand.bands.id,
            );
            setShowCompletionDialog(false);
            toast.success(
              `Song added to ${primaryBand.bands.name}'s repertoire!`,
            );
          }
        }}
        onListForSale={() => {
          if (completedProject) {
            handleConvertProject(completedProject, "for_sale");
            setShowCompletionDialog(false);
            toast.success("Song listed on marketplace!");
          }
        }}
        onGift={() => {
          if (completedProject) {
            toast.info("Gifting feature coming soon!");
            setShowCompletionDialog(false);
          }
        }}
      />

      <Dialog open={!!celebrationSong} onOpenChange={(open) => { if (!open) setCelebrationSong(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" />
              {celebrationSong?.isFirstSong ? "Your first song is finished!" : "Song finished!"}
            </DialogTitle>
            <DialogDescription>
              {celebrationSong?.title} is safely saved in your private song catalog. That's a real step forward in your music career.
            </DialogDescription>
          </DialogHeader>
          {celebrationSong && starterRewards.data?.songId === celebrationSong.id && (starterRewards.data.drinkAvailable || starterRewards.data.passAvailable) && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-2 text-sm">
              <p className="font-semibold">Your first-song starter rewards are ready!</p>
              {starterRewards.data.drinkAvailable && <>
                <p>Use your Backstage Energy Drink to instantly rehearse this song to 100%.</p>
                <Button className="w-full" disabled={redeemStarterDrink.isPending} onClick={() => redeemStarterDrink.mutate(celebrationSong.id)}>{redeemStarterDrink.isPending ? "Using drink…" : "Use Backstage Energy Drink"}</Button>
              </>}
              {redeemStarterDrink.isError && <p role="alert" className="text-destructive">{redeemStarterDrink.error.message}</p>}
              {starterRewards.data.passAvailable && <>
                <p>100% rehearsed. Your Starter Studio Pass covers a four-hour solo recording.</p>
                <Button asChild className="w-full"><Link to="/recording-studio" onClick={() => setCelebrationSong(null)}>Book your free recording</Link></Button>
              </>}
            </div>
          )}
          <div className="rounded-lg border bg-primary/5 p-4 text-sm">
            <p className="font-medium">Celebrate your songwriting milestone</p>
            <p className="mt-1 text-muted-foreground">Share an achievement poster with friends or bandmates. It does not publish your private song or audio.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button disabled={!celebrationSong} onClick={() => { if (celebrationSong) void handleShareSongMilestone(celebrationSong); }}>
              <Share2 className="mr-2 h-4 w-4" /> Share milestone
            </Button>
            <Button variant="outline" asChild>
              <Link to="/recording-studio" onClick={() => setCelebrationSong(null)}>Explore recording</Link>
            </Button>
            <Button variant="ghost" onClick={() => setCelebrationSong(null)}>Not now</Button>
          </div>
        </DialogContent>
      </Dialog>
      {shareMoment && <AvatarShareStudio moment={shareMoment} open={true} onOpenChange={(open) => { if (!open) setShareMoment(null); }} />}

      <Dialog open={isHistoryOpen} onOpenChange={handleHistoryDialogChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {historyProject
                ? `Sprint history · ${historyProject.title}`
                : "Sprint history"}
            </DialogTitle>
            <DialogDescription>
              Review every focus sprint, including timestamps, gains, and notes
              captured along the way.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-72 pr-4">
            <div className="space-y-4">
              {historyProject?.songwriting_sessions &&
              historyProject.songwriting_sessions.length > 0 ? (
                [...historyProject.songwriting_sessions]
                  .sort(
                    (a, b) =>
                      new Date(b.session_start).getTime() -
                      new Date(a.session_start).getTime(),
                  )
                  .map((session) => {
                    const started = session.session_start;
                    const ended = session.completed_at ?? session.session_end;
                    return (
                      <div
                        key={session.id}
                        className="rounded-md border p-3 text-sm space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium">
                              {new Date(started).toLocaleString()}
                            </p>
                          </div>
                          <Badge
                            variant={
                              session.completed_at ? "default" : "secondary"
                            }
                          >
                            {session.completed_at ? "Completed" : "In progress"}
                          </Badge>
                        </div>
                        {ended && (
                          <p className="text-xs text-muted-foreground">
                            Completed {new Date(ended).toLocaleString()}
                          </p>
                        )}
                        <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                          <div>
                            <p>Music +</p>
                            <p className="font-semibold text-foreground">
                              {session.music_progress_gained ?? 0}
                            </p>
                          </div>
                          <div>
                            <p>Lyrics +</p>
                            <p className="font-semibold text-foreground">
                              {session.lyrics_progress_gained ?? 0}
                            </p>
                          </div>
                          <div>
                            <p>XP</p>
                            <p className="font-semibold text-foreground">
                              {session.xp_earned ?? 0}
                            </p>
                          </div>
                        </div>
                        {session.notes && (
                          <div className="rounded-md bg-muted/40 p-2">
                            <p className="text-xs text-muted-foreground mb-1">
                              Session notes
                            </p>
                            <p>{session.notes}</p>
                          </div>
                        )}
                      </div>
                    );
                  })
              ) : (
                <div className="text-sm text-muted-foreground">
                  No sprint history recorded yet. Complete a sprint to see it
                  here.
                </div>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <SongwritingScheduleDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        projectId={scheduleProject?.id}
        projectTitle={scheduleProject?.title}
        projectStatus={scheduleProject?.status}
        profileId={profileId}
      />
    </FMPageScaffold>
  );
};

export default Songwriting;
