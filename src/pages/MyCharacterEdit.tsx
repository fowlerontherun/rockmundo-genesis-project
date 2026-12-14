import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Upload, User } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/use-auth-context";
import { useGameData, type PlayerAttributes } from "@/hooks/useGameData";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/lib/supabase-types";
import { Link, useNavigate } from "react-router-dom";
import { useGameCalendar } from "@/hooks/useGameCalendar";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { calculateCharacterAgeFromAnchor } from "@/utils/gameCalendar";

type AttributeKey = keyof PlayerAttributes;

const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  creativity: "Creativity",
  technical: "Technical",
  charisma: "Charisma",
  looks: "Looks",
  mental_focus: "Mental Focus",
  musicality: "Musicality",
  musical_ability: "Musical Ability",
  physical_endurance: "Physical Endurance",
  stage_presence: "Stage Presence",
  crowd_engagement: "Crowd Engagement",
  social_reach: "Social Reach",
  creative_insight: "Creative Insight",
  technical_mastery: "Technical Mastery",
  vocal_talent: "Vocal Talent",
  rhythm_sense: "Rhythm Sense",
};

const ATTRIBUTE_KEYS = Object.keys(ATTRIBUTE_LABELS) as AttributeKey[];
type XpWalletRow = Database["public"]["Tables"]["player_xp_wallet"]["Row"];
type XpWalletUpdateInput = Database["public"]["Tables"]["player_xp_wallet"]["Update"];

const clampAttributeScore = (value: number) => {
  if (!Number.isFinite(value)) {
    return 5;
  }

  return Math.max(5, Math.min(1000, Math.round(value)));
};

const createEmptyAllocation = () =>
  ATTRIBUTE_KEYS.reduce((accumulator, key) => {
    accumulator[key] = "";
    return accumulator;
  }, {} as Record<AttributeKey, string>);

const formatNumber = (value: number) => new Intl.NumberFormat().format(value);

const PROFILE_GENDER_VALUES = new Set(["male", "female", "non-binary", "other", "unspecified"]);

const normalizeProfileGender = (value: unknown): string => {
  if (typeof value !== "string") {
    return "unspecified";
  }

  const normalized = value.trim().toLowerCase().replace(/_/g, "-");
  if (normalized === "prefer-not-to-say" || normalized === "prefer not to say") {
    return "unspecified";
  }

  return PROFILE_GENDER_VALUES.has(normalized) ? normalized : "unspecified";
};

const createUsernameCandidate = (requestedUsername: string, profile: { id: string; slot_number?: number | null }) => {
  const slug = requestedUsername
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const safeBase = slug.length > 0 ? slug : `player-${profile.id.slice(0, 8)}`;
  const suffix = String(profile.slot_number ?? profile.id.slice(0, 4));
  const trimmedBase = safeBase.slice(0, Math.max(1, 49 - suffix.length));
  return `${trimmedBase}-${suffix}`;
};

const resolveAvailableUsername = async (
  requestedUsername: string,
  profile: { id: string; username?: string | null; slot_number?: number | null },
) => {
  const candidates = Array.from(
    new Set([
      requestedUsername.slice(0, 50),
      createUsernameCandidate(requestedUsername, profile),
      `${createUsernameCandidate(requestedUsername, profile).slice(0, 45)}-${profile.id.slice(0, 4)}`,
    ]),
  );

  for (const candidate of candidates) {
    if (candidate === profile.username) {
      return { username: candidate, adjusted: candidate !== requestedUsername };
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", candidate)
      .neq("id", profile.id)
      .limit(1)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data?.id) {
      return { username: candidate, adjusted: candidate !== requestedUsername };
    }
  }

  throw new Error("That username is already taken. Try a more distinctive username.");
};

const getProfileUpdateMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "object" && error !== null) {
    const candidate = error as { code?: string; message?: string; details?: string };
    const details = `${candidate.message ?? ""} ${candidate.details ?? ""}`.toLowerCase();

    if (candidate.code === "23505" && details.includes("username")) {
      return "That username is already taken. Try a more distinctive username.";
    }

    if (candidate.code === "23514" && details.includes("gender")) {
      return "Choose one of the listed gender options before saving.";
    }

    if (candidate.message) {
      return candidate.message;
    }
  }

  return "We couldn't update your profile right now.";
};

const MyCharacterEdit = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { profile, attributes, xpWallet, loading, updateProfile, updateAttributes, updateXpWallet, refetch } =
    useGameData();
  const [showCharacterCreator, setShowCharacterCreator] = useState(false);

  const [allocationInputs, setAllocationInputs] = useState<Record<AttributeKey, string>>(createEmptyAllocation);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  const [isAllocating, setIsAllocating] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [usernameInput, setUsernameInput] = useState(profile?.username ?? "");
  const [displayNameInput, setDisplayNameInput] = useState(profile?.display_name ?? "");
  const [bioInput, setBioInput] = useState(profile?.bio ?? "");
  const [genderInput, setGenderInput] = useState<string>(normalizeProfileGender((profile as any)?.gender));
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const availableXp = useMemo(() => {
    const rawValue = (xpWallet as XpWalletRow | null)?.xp_balance ?? 0;
    const numericValue = Number(rawValue ?? 0);
    return Number.isFinite(numericValue) ? Math.max(0, numericValue) : 0;
  }, [xpWallet]);

  const totalAllocated = useMemo(
    () =>
      ATTRIBUTE_KEYS.reduce((sum, key) => {
        const rawValue = allocationInputs[key];
        if (!rawValue) {
          return sum;
        }

        const parsed = Number.parseInt(rawValue, 10);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return sum;
        }

        return sum + parsed;
      }, 0),
    [allocationInputs],
  );

  const remainingXp = Math.max(0, availableXp - totalAllocated);

  const readAttributeValue = (key: AttributeKey) => {
    const value = attributes?.[key] ?? 0;
    const numericValue = Number(value ?? 0);
    return Number.isFinite(numericValue) ? numericValue : 0;
  };

  const handleAllocationChange = (key: AttributeKey, value: string) => {
    if (!value || value.trim().length === 0) {
      setAllocationInputs((previous) => ({ ...previous, [key]: "" }));
      return;
    }

    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return;
    }

    setAllocationInputs((previous) => ({ ...previous, [key]: String(parsed) }));
  };

  const resetAllocation = () => {
    setAllocationInputs(createEmptyAllocation());
    setAllocationError(null);
  };

  const resetProfileForm = useCallback(() => {
    setUsernameInput(profile?.username ?? "");
    setDisplayNameInput(profile?.display_name ?? "");
    setBioInput(profile?.bio ?? "");
    setGenderInput(normalizeProfileGender((profile as any)?.gender));
    setProfileError(null);
  }, [profile]);

  useEffect(() => {
    resetProfileForm();
  }, [resetProfileForm]);

  const handleAllocationSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!attributes) {
      setAllocationError("No attributes available to update yet.");
      return;
    }

    if (!xpWallet || availableXp <= 0) {
      setAllocationError("You don't have any available XP to allocate right now.");
      return;
    }

    if (totalAllocated <= 0) {
      setAllocationError("Enter how much XP you want to allocate before saving.");
      return;
    }

    if (totalAllocated > availableXp) {
      setAllocationError("You can't allocate more XP than you currently have available.");
      return;
    }

    const attributeUpdates: Partial<PlayerAttributes> = {};
    let hasUpdates = false;

    for (const key of ATTRIBUTE_KEYS) {
      const rawValue = allocationInputs[key];
      if (!rawValue) {
        continue;
      }

      const parsed = Number.parseInt(rawValue, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        continue;
      }

      const currentValue = readAttributeValue(key);
      const nextValue = clampAttributeScore(currentValue + parsed);
      attributeUpdates[key] = nextValue;
      hasUpdates = true;
    }

    if (!hasUpdates) {
      setAllocationError("Nothing to update yet — try adding XP to at least one attribute.");
      return;
    }

    setIsAllocating(true);
    setAllocationError(null);

    try {
      await updateAttributes(attributeUpdates);

      const currentWallet = xpWallet as XpWalletRow | null;
      const walletBalance = Number(currentWallet?.xp_balance ?? 0);
      const walletSpent = Number(currentWallet?.xp_spent ?? 0);

      const nextWallet: XpWalletUpdateInput = {
        xp_balance: Math.max(0, walletBalance - totalAllocated),
        xp_spent: Math.max(0, walletSpent + totalAllocated),
      };

      await updateXpWallet(nextWallet);
      await refetch();

      resetAllocation();
      toast({
        title: "Attributes updated",
        description: `Allocated ${formatNumber(totalAllocated)} XP across your attributes.`,
      });
    } catch (allocationError) {
      const message =
        allocationError instanceof Error
          ? allocationError.message
          : "We couldn't update your attributes right now.";

      setAllocationError(message);
      toast({
        variant: "destructive",
        title: "Attribute update failed",
        description: message,
      });
    } finally {
      setIsAllocating(false);
    }
  };

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!profile) {
      setProfileError("No profile available to update yet.");
      return;
    }

    const nextUsername = usernameInput.trim();
    const nextDisplayName = displayNameInput.trim() || nextUsername;
    const nextBio = bioInput.trim();

    if (nextUsername.length === 0) {
      setProfileError("Username is required.");
      return;
    }


    setIsSavingProfile(true);
    setProfileError(null);

    try {
      const { username: resolvedUsername, adjusted: usernameAdjusted } = await resolveAvailableUsername(
        nextUsername,
        profile as any,
      );
      const resolvedGender = normalizeProfileGender(genderInput);

      await updateProfile({
        username: resolvedUsername,
        display_name: nextDisplayName,
        bio: nextBio.length > 0 ? nextBio : null,
        gender: resolvedGender,
      } as any);
      await refetch();

      setUsernameInput(resolvedUsername);
      setDisplayNameInput(nextDisplayName);
      setBioInput(nextBio);
      setGenderInput(resolvedGender);

      toast({
        title: "Profile updated",
        description: usernameAdjusted
          ? `Your character details were saved. Username was set to ${resolvedUsername} because ${nextUsername} is already in use.`
          : "Your character details have been saved.",
      });
    } catch (profileUpdateError) {
      const message = getProfileUpdateMessage(profileUpdateError);

      setProfileError(message);
      toast({
        variant: "destructive",
        title: "Update failed",
        description: message,
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!user || !profile) {
      setUploadError("You need to be signed in to upload a profile image.");
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    const fileExtension = file.name.split(".").pop()?.toLowerCase() ?? "png";
    const fileName = `avatar-${Date.now()}.${fileExtension}`;
    const filePath = `${user.id}/${fileName}`;

    try {
      // Upload to storage
      const { data, error } = await supabase.storage.from("avatars").upload(filePath, file, {
        upsert: true,
      });

      if (error) {
        throw error;
      }

      setUploadProgress(50);

      // Get public URL
      const { data: publicUrlData } = supabase.storage
        .from("avatars")
        .getPublicUrl(data?.path ?? filePath);

      const avatarUrl = publicUrlData.publicUrl;
      
      setUploadProgress(75);

      // Update profile with avatar_url using profile id
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl } as any)
        .eq("id", profile.id);

      if (updateError) {
        throw updateError;
      }

      setUploadProgress(100);
      await refetch();

      toast({
        title: "Profile image updated",
        description: "Your avatar is looking sharp!",
      });
    } catch (uploadProblem) {
      const message =
        uploadProblem instanceof Error
          ? uploadProblem.message
          : "We couldn't upload your image. Please try again.";

      setUploadError(message);
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: message,
      });
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadProgress(null), 500);
      event.target.value = "";
    }
  };

  const { data: calendarData } = useGameCalendar();

  if (loading) {
    return (
      <div className="flex h-[60vh] w-full items-center justify-center">
        <Loader2 className="mr-2 h-6 w-6 animate-spin" />
        <span className="text-muted-foreground">Loading your character...</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <FMPageScaffold
        title="My Character"
        subtitle="You don't have an active character yet."
        icon={User}
        backTo="/hub/character"
      >
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <CardTitle>No active character</CardTitle>
            <CardDescription>
              You don't have an active character on this account yet. Create one to start playing Rockmundo.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Button onClick={() => navigate("/characters/new")} className="flex-1">
              Create new character
            </Button>
            <Button variant="outline" onClick={() => navigate("/characters")} className="flex-1">
              Manage character slots
            </Button>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  const displayName = profile?.display_name || profile?.username || "Performer";
  const avatarUrl = (profile as any)?.avatar_url ?? undefined;
  const lifetimeXp = Number((xpWallet as XpWalletRow | null)?.lifetime_xp ?? 0);
  const xpSpent = Number((xpWallet as XpWalletRow | null)?.xp_spent ?? 0);
  const ageProfile = profile as any;
  const characterAge = calendarData ? calculateCharacterAgeFromAnchor(ageProfile, calendarData) : Math.max(16, Number(ageProfile.age_anchor_age ?? ageProfile.age ?? 16));


  return (
    <FMPageScaffold
      title="My Character"
      subtitle="Manage your profile image and allocate your hard-earned XP."
      icon={User}
      backTo="/hub/character"
    >

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr),minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile details</CardTitle>
              <CardDescription>Update your username, display name, and bio.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="profile-username">Username</Label>
                  <Input
                    id="profile-username"
                    value={usernameInput}
                    onChange={(event) => setUsernameInput(event.target.value)}
                    placeholder="rockstar123"
                    autoComplete="username"
                    disabled={isSavingProfile}
                  />
                  <p className="text-xs text-muted-foreground">
                    Usernames help fans find you — keep it short and memorable.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-display-name">Display name</Label>
                  <Input
                    id="profile-display-name"
                    value={displayNameInput}
                    onChange={(event) => setDisplayNameInput(event.target.value)}
                    placeholder="The Midnight Echo"
                    autoComplete="name"
                    disabled={isSavingProfile}
                  />
                  <p className="text-xs text-muted-foreground">
                    This is the name shown throughout Rockmundo.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-gender">Gender</Label>
                  <Select
                    value={genderInput}
                    onValueChange={setGenderInput}
                    disabled={isSavingProfile}
                  >
                    <SelectTrigger id="profile-gender">
                      <SelectValue placeholder="Select gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="non-binary">Non-binary</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                      <SelectItem value="unspecified">Prefer not to say</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    This affects how your character appears in the game world.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-bio">Bio</Label>
                  <Textarea
                    id="profile-bio"
                    value={bioInput}
                    onChange={(event) => setBioInput(event.target.value)}
                    placeholder="Share your origin story, influences, and aspirations."
                    rows={4}
                    disabled={isSavingProfile}
                  />
                  <p className="text-xs text-muted-foreground">
                    A compelling bio helps labels and fans connect with your journey.
                  </p>
                </div>

                {profileError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Profile update issue</AlertTitle>
                    <AlertDescription>{profileError}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex items-center justify-end gap-2">
                  <Button type="button" variant="outline" onClick={resetProfileForm} disabled={isSavingProfile}>
                    Reset
                  </Button>
                  <Button type="submit" disabled={isSavingProfile}>
                    {isSavingProfile ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save changes"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Attribute allocation</CardTitle>
              <CardDescription>Distribute available XP to grow your core attributes.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAllocationSubmit} className="space-y-6">
                <div className="rounded-md border bg-muted/30 p-4">
                  <p className="text-sm text-muted-foreground">Available XP</p>
                  <p className="text-2xl font-semibold">{xpWallet ? formatNumber(availableXp) : "Unavailable"}</p>
                  <div className="mt-2 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                    <span>Allocated: {formatNumber(totalAllocated)}</span>
                    <span>Remaining: {formatNumber(remainingXp)}</span>
                  </div>
                </div>

                <div className="grid gap-4">
                {ATTRIBUTE_KEYS.map((key) => {
                    const currentValue = readAttributeValue(key);
                    const progressPercentage = ((currentValue - 5) / (1000 - 5)) * 100;
                    return (
                      <div
                        key={key}
                        className="grid gap-3 rounded-md border p-3"
                      >
                        <div className="flex items-center justify-between">
                          <Label htmlFor={`attribute-${key}`}>{ATTRIBUTE_LABELS[key]}</Label>
                          <div className="flex items-center gap-2">
                            <Input
                              id={`attribute-${key}`}
                              type="number"
                              inputMode="numeric"
                              min={0}
                              step={1}
                              value={allocationInputs[key]}
                              onChange={(event) => handleAllocationChange(key, event.target.value)}
                              className="w-24"
                            />
                            <span className="text-sm text-muted-foreground">XP</span>
                          </div>
                        </div>
                        <Progress value={progressPercentage} className="h-2" />
                      </div>
                    );
                  })}
                </div>

                {allocationError ? (
                  <Alert variant="destructive">
                    <AlertTitle>Allocation issue</AlertTitle>
                    <AlertDescription>{allocationError}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Updates take effect immediately after saving.</span>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={resetAllocation} disabled={isAllocating}>
                      Reset
                    </Button>
                    <Button
                      type="submit"
                      disabled={isAllocating || totalAllocated === 0 || totalAllocated > availableXp}
                    >
                      {isAllocating ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        "Allocate XP"
                      )}
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="order-first min-w-0 space-y-6 lg:order-none">
          <Card>
            <CardHeader>
              <CardTitle>Profile overview</CardTitle>
              <CardDescription>Keep track of your character at a glance.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border bg-muted">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={`${displayName} avatar`} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-2xl font-semibold">
                      {displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-semibold break-words">{displayName}</h2>
                  <p className="text-sm text-muted-foreground">Age: {characterAge}</p>
                  <p className="text-sm text-muted-foreground">Lifetime XP: {xpWallet ? formatNumber(lifetimeXp) : "Unavailable"}</p>
                  <p className="text-sm text-muted-foreground">XP spent: {xpWallet ? formatNumber(Math.max(0, xpSpent)) : "Unavailable"}</p>
                </div>
              </div>

              <Separator />

              <details className="text-sm text-muted-foreground"><summary className="cursor-pointer">Account details</summary><p className="mt-2 break-all">Profile ID: {profile?.id ?? "N/A"}</p><p>Username: {profile?.username ?? "N/A"}</p></details>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Profile image</CardTitle>
              <CardDescription>Upload a new avatar to personalize your character.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Label htmlFor="avatar-upload" className="flex items-center gap-2">
                <Upload className="h-4 w-4" /> Choose an image
              </Label>
              <Input
                id="avatar-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarUpload}
                disabled={isUploading}
              />

              {uploadProgress !== null ? <Progress value={uploadProgress} className="h-2" /> : null}

              {uploadError ? (
                <Alert variant="destructive">
                  <AlertTitle>Upload issue</AlertTitle>
                  <AlertDescription>{uploadError}</AlertDescription>
                </Alert>
              ) : null}

              {isUploading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Uploading image...
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Character appearance
              </CardTitle>
              <CardDescription>Customize your performer.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Design your personalized punk character with our sprite-based creator.
                </p>
                <Button 
                  onClick={() => navigate('/avatar-designer')}
                  className="w-full"
                >
                  <User className="mr-2 h-4 w-4" />
                  Open Character Creator
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </FMPageScaffold>
  );
};

export default MyCharacterEdit;

