import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Headphones, Music, RadioTower } from "lucide-react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Music2, Radio, Video, TrendingUp, DollarSign, Megaphone, MessageSquare, Clapperboard, Newspaper, Flame } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { PromotionalCampaignCard } from "@/components/releases/PromotionalCampaignCard";
import { PromoTourCard } from "@/components/releases/PromoTourCard";
import { usePromoTourCompletion } from "@/hooks/usePromoTourCompletion";
import { HypeMeter } from "@/components/releases/HypeMeter";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { Disc3 } from "lucide-react";

export default function ReleaseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "songs";
  const { profile: activeProfile, profileId, userId } = useActiveProfile();

  // Fetch current user + profile for promo tour
  const { data: userData } = useQuery({
    queryKey: ["current-user-profile-release", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const { data: bandMember } = await supabase
        .from("band_members")
        .select("band_id, bands(fame)")
        .eq("profile_id", profileId)
        .eq("role", "leader")
        .maybeSingle();
      return {
        userId: userId ?? undefined,
        cash: activeProfile?.cash ?? 0,
        health: activeProfile?.health ?? 100,
        energy: activeProfile?.energy ?? 100,
        bandId: (bandMember as any)?.band_id || "",
        bandFame: (bandMember as any)?.bands?.fame || 0,
      };
    },
    enabled: !!profileId && !!userId,
  });

  usePromoTourCompletion(userData?.userId);

  const { data: release, isLoading } = useQuery({
    queryKey: ["release-detail", id],
    queryFn: async () => {
      // Fetch release + songs (no ambiguous FKs)
      const { data, error } = await supabase
        .from("releases")
        .select(`*, songs:release_songs!release_songs_release_id_fkey(song:songs(*))`)
        .eq("id", id)
        .single();
      if (error) throw error;

      // Fetch related data separately to avoid FK ambiguity with chart_albums view
      const [streamingRes, videosRes, radioRes] = await Promise.all([
        supabase.from("song_releases").select("*, platform:streaming_platforms(*)").eq("release_id", id!),
        supabase.from("music_videos").select("*").eq("release_id", id!),
        supabase.from("radio_submissions").select("*").eq("release_id", id!),
      ]);

      return {
        ...data,
        streaming: streamingRes.data || [],
        videos: videosRes.data || [],
        radio: radioRes.data || [],
      };
    },
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <p className="text-center text-muted-foreground">Loading release...</p>
      </div>
    );
  }

  if (!release) {
    return (
      <div className="container mx-auto p-6">
        <p className="text-center text-muted-foreground">Release not found</p>
      </div>
    );
  }

  const totalStreams = release.streaming?.reduce((sum: number, s: any) => sum + (s.total_streams || 0), 0) || 0;
  const totalRevenue = release.streaming?.reduce((sum: number, s: any) => sum + (s.total_revenue || 0), 0) || 0;
  const videoViews = release.videos?.reduce((sum: number, v: any) => sum + (v.views || 0), 0) || 0;
  const radioPlays = release.radio?.reduce((sum: number, r: any) => sum + (r.play_count || 0), 0) || 0;

  return (
    <FMPageScaffold
      title={release.title}
      subtitle={`${release.release_type} · ${release.release_status}`}
      icon={Disc3}
      backTo="/release-manager"
      backLabel="Back to Release Manager"
    >

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Total Streams
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{totalStreams.toLocaleString()}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">${totalRevenue.toFixed(2)}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Video className="h-4 w-4" />
              Video Views
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{videoViews.toLocaleString()}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Radio className="h-4 w-4" />
              Radio Plays
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{radioPlays.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={initialTab} className="w-full">
        <SummaryTabsList label="Release sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          <SummaryTab tab="songs" title="Songs" icon={Music} description="Track list" />
          <SummaryTab tab="streaming" title="Streaming" icon={Headphones} description="Plays by platform" />
          <SummaryTab tab="videos" title="Music videos" icon={Video} description="Videos for this release" />
          <SummaryTab tab="radio" title="Radio" icon={RadioTower} description="Airplay" />
          <SummaryTab tab="promotion" title="Promotion" icon={Megaphone} description="Campaigns and hype" />
        </SummaryTabsList>

        <TabsContent value="songs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Tracklist</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {release.songs?.map((rs: any, idx: number) => (
                  <div key={rs.song.id} className="flex items-center gap-4 p-3 border rounded-lg">
                    <span className="text-muted-foreground w-8">{idx + 1}</span>
                    <Music2 className="h-4 w-4" />
                    <div className="flex-1">
                      <p className="font-medium">{rs.song.title}</p>
                      <p className="text-sm text-muted-foreground">{rs.song.genre}</p>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {Math.floor(rs.song.duration_seconds / 60)}:{String(rs.song.duration_seconds % 60).padStart(2, '0')}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="streaming" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Streaming Platforms</CardTitle>
                <Button onClick={() => navigate("/streaming-platforms")}>Manage Streaming</Button>
              </div>
            </CardHeader>
            <CardContent>
              {release.streaming && release.streaming.length > 0 ? (
                <div className="space-y-2">
                  {release.streaming.map((stream: any) => (
                    <div key={stream.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">{stream.platform?.name || "Unknown Platform"}</p>
                        <p className="text-sm text-muted-foreground">
                          Released: {new Date(stream.release_date).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{stream.total_streams?.toLocaleString() || 0} streams</p>
                        <p className="text-sm text-green-500">${stream.total_revenue?.toFixed(2) || "0.00"}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">Not on any streaming platforms yet</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="videos" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Music Videos</CardTitle>
                <Button onClick={() => navigate("/music-videos")}>Create Video</Button>
              </div>
            </CardHeader>
            <CardContent>
              {release.videos && release.videos.length > 0 ? (
                <div className="space-y-2">
                  {release.videos.map((video: any) => (
                    <div key={video.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">{video.title}</p>
                        <Badge variant="outline">{video.status}</Badge>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{video.views?.toLocaleString() || 0} views</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No music videos created yet</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="radio" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Radio Submissions</CardTitle>
                <Button onClick={() => navigate("/radio")}>Submit to Radio</Button>
              </div>
            </CardHeader>
            <CardContent>
              {release.radio && release.radio.length > 0 ? (
                <div className="space-y-2">
                  {release.radio.map((radio: any) => (
                    <div key={radio.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">Radio Submission</p>
                        <Badge variant="outline">{radio.status}</Badge>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{radio.play_count || 0} plays</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">Not submitted to radio yet</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="promotion" className="space-y-4">
          {/* Hype Score Banner */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3 mb-3">
                <Flame className="h-5 w-5 text-orange-500" />
                <h3 className="font-semibold text-lg">Release Promotion</h3>
                <Badge variant="outline" className="ml-auto text-sm">
                  {(release as any).hype_score ?? 0} / 1000 hype
                </Badge>
              </div>
              <HypeMeter hypeScore={(release as any).hype_score ?? 0} />
              <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                <div className="rounded border p-2">
                  <p className="text-muted-foreground">PR reach</p>
                  <p className="font-semibold">{Math.round(Number((release as any).pr_reach_power ?? 0))} / 100</p>
                </div>
                <div className="rounded border p-2">
                  <p className="text-muted-foreground">Paid label reach</p>
                  <p className="font-semibold">{Math.round(Number((release as any).label_marketing_power ?? 0))} / 100</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                PR reach comes from media, social and promo activity and fades over time. Paid label reach is funded separately by the record label. Both expand discovery; song quality still determines breakout strength.
              </p>
            </CardContent>
          </Card>

          {/* Quick Promotion Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quick Promotion Channels</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => navigate(`/twaater?link_type=${release.release_type === 'single' ? 'single' : 'album'}&link_id=${id}`)}
                >
                  <MessageSquare className="h-5 w-5 text-blue-500" />
                  <span className="text-sm font-medium">Post on Twaater</span>
                  <span className="text-xs text-muted-foreground">+5-15 hype per post</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => navigate(`/dikcok?release_id=${id}`)}
                >
                  <Clapperboard className="h-5 w-5 text-pink-500" />
                  <span className="text-sm font-medium">Create DikCok Video</span>
                  <span className="text-xs text-muted-foreground">+10-25 hype per video</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => navigate("/hub/media")}
                >
                  <Newspaper className="h-5 w-5 text-amber-500" />
                  <span className="text-sm font-medium">Submit to Media</span>
                  <span className="text-xs text-muted-foreground">+8-20 hype per feature</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-auto py-4 flex flex-col items-center gap-2"
                  onClick={() => navigate("/radio")}
                >
                  <Radio className="h-5 w-5 text-green-500" />
                  <span className="text-sm font-medium">Radio Push</span>
                  <span className="text-xs text-muted-foreground">Boost radio plays</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Existing Promo Tour + Campaigns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {userData && id && (
              <PromoTourCard
                releaseId={id}
                releaseTitle={release.title}
                bandId={userData.bandId}
                bandFame={userData.bandFame}
                playerCash={userData.cash}
                playerHealth={userData.health}
                playerEnergy={userData.energy}
                userId={userData.userId}
              />
            )}
            {id && userData && (
              <PromotionalCampaignCard
                releaseId={id}
                releaseTitle={release.title}
                bandBalance={userData.cash}
              />
            )}
          </div>
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
}
