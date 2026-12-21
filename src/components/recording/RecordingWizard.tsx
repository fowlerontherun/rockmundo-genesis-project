import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StudioSelector } from "./StudioSelector";
import { RecordingTypeSelector } from "./RecordingTypeSelector";
import { SongSelector } from "./SongSelector";
import { ProducerSelector } from "./ProducerSelector";
import { SessionConfigurator } from "./SessionConfigurator";
import { RecordingVersionSelector } from "./RecordingVersionSelector";
import { Music, Mic2, Settings, CheckCircle, Disc3, Layers } from "lucide-react";
import type { RecordingProducer } from "@/hooks/useRecordingData";

interface RecordingWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBookingComplete?: () => void | Promise<void>;
  userId: string;
  profileId?: string | null;
  currentCityId: string;
  bandId?: string | null;
  labelCompanyId?: string | null;
}

export const RecordingWizard = ({ open, onOpenChange, onBookingComplete, userId, profileId, currentCityId, bandId, labelCompanyId }: RecordingWizardProps) => {
  const [activeTab, setActiveTab] = useState("studio");
  const [selectedStudio, setSelectedStudio] = useState<any>(null);
  const [recordingType, setRecordingType] = useState<'demo' | 'professional' | null>(null);
  const [selectedSong, setSelectedSong] = useState<any>(null);
  const [selectedProducer, setSelectedProducer] = useState<RecordingProducer | null>(null);
  const [recordingVersion, setRecordingVersion] = useState<'standard' | 'remix' | 'acoustic' | null>(null);

  const canProceedToType = !!selectedStudio;
  const canProceedToSong = canProceedToType && !!recordingType;
  const canProceedToVersion = canProceedToSong && !!selectedSong && selectedSong.status === 'recorded';
  const canProceedToProducer = (canProceedToSong && !!selectedSong && selectedSong.status !== 'recorded') || 
                                (canProceedToVersion && !!recordingVersion);
  const canProceedToConfig = canProceedToProducer && !!selectedProducer;

  const handleStudioSelect = (studio: any) => {
    setSelectedStudio(studio);
    setActiveTab("type");
  };

  const handleTypeSelect = (type: 'demo' | 'professional') => {
    setRecordingType(type);
    setActiveTab("song");
  };

  const handleSongSelect = (song: any) => {
    setSelectedSong(song);
    if (song.status === 'recorded') {
      setActiveTab("version");
    } else {
      setActiveTab("producer");
    }
  };

  const handleVersionSelect = (version: 'standard' | 'remix' | 'acoustic') => {
    setRecordingVersion(version);
    setActiveTab("producer");
  };

  const handleProducerSelect = (producer: RecordingProducer) => {
    setSelectedProducer(producer);
    setActiveTab("config");
  };

  const handleSessionComplete = () => {
    // Called only after the new booking succeeds. No cancellation on wizard dismissal.
    void onBookingComplete?.();
    onOpenChange(false);
    setSelectedStudio(null);
    setRecordingType(null);
    setSelectedSong(null);
    setSelectedProducer(null);
    setRecordingVersion(null);
    setActiveTab("studio");
  };

  const tabCount = selectedSong?.status === 'recorded' ? 6 : 5;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={uiV2Class ? `${uiV2Class} max-w-5xl max-h-[90dvh] overflow-hidden flex flex-col p-3 sm:p-5` : "max-w-5xl max-h-[90vh] overflow-hidden flex flex-col"}>
        <DialogHeader>
          <DialogTitle className="text-2xl flex items-center gap-2">
            <Music className="h-6 w-6 text-primary" />
            Record a Song
          </DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
          {uiV2Class && <p className="text-xs text-muted-foreground" role="status">Choose studio, recording type, song and producer. Review the booking and its actual cost before confirming.</p>}
          <TabsList className={uiV2Class ? (tabCount === 6 ? "grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-6" : "grid h-auto w-full grid-cols-3 gap-1 sm:grid-cols-5") : `grid w-full grid-cols-${tabCount}`}>
            <TabsTrigger value="studio" className={uiV2Class ? "min-h-10 flex-wrap gap-1 px-1" : "gap-2"}>
              <Music className="h-4 w-4" />
              <span className={uiV2Class ? "text-xs" : "hidden sm:inline"}>Studio</span>
              {selectedStudio && <CheckCircle className="h-3 w-3 text-green-500" />}
            </TabsTrigger>
            <TabsTrigger value="type" disabled={!canProceedToType} className={uiV2Class ? "min-h-10 flex-wrap gap-1 px-1" : "gap-2"}>
              <Layers className="h-4 w-4" />
              <span className={uiV2Class ? "text-xs" : "hidden sm:inline"}>Type</span>
              {recordingType && <CheckCircle className="h-3 w-3 text-green-500" />}
            </TabsTrigger>
            <TabsTrigger value="song" disabled={!canProceedToSong} className={uiV2Class ? "min-h-10 flex-wrap gap-1 px-1" : "gap-2"}>
              <Mic2 className="h-4 w-4" />
              <span className={uiV2Class ? "text-xs" : "hidden sm:inline"}>Song</span>
              {selectedSong && <CheckCircle className="h-3 w-3 text-green-500" />}
            </TabsTrigger>
            {selectedSong?.status === 'recorded' && (
              <TabsTrigger value="version" disabled={!canProceedToVersion} className={uiV2Class ? "min-h-10 flex-wrap gap-1 px-1" : "gap-2"}>
                <Disc3 className="h-4 w-4" />
                <span className={uiV2Class ? "text-xs" : "hidden sm:inline"}>Version</span>
                {recordingVersion && <CheckCircle className="h-3 w-3 text-green-500" />}
              </TabsTrigger>
            )}
            <TabsTrigger value="producer" disabled={!canProceedToProducer} className={uiV2Class ? "min-h-10 flex-wrap gap-1 px-1" : "gap-2"}>
              <Music className="h-4 w-4" />
              <span className={uiV2Class ? "text-xs" : "hidden sm:inline"}>Producer</span>
              {selectedProducer && <CheckCircle className="h-3 w-3 text-green-500" />}
            </TabsTrigger>
            <TabsTrigger value="config" disabled={!canProceedToConfig} className={uiV2Class ? "min-h-10 flex-wrap gap-1 px-1" : "gap-2"}>
              <Settings className="h-4 w-4" />
              <span className={uiV2Class ? "text-xs" : "hidden sm:inline"}>Configure</span>
            </TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto mt-4">
            <TabsContent value="studio" className="mt-0">
              <StudioSelector
                cityId={currentCityId}
                selectedStudio={selectedStudio}
                onSelect={handleStudioSelect}
                labelCompanyId={labelCompanyId}
              />
            </TabsContent>

            <TabsContent value="type" className="mt-0">
              {selectedStudio && (
                <RecordingTypeSelector
                  studio={selectedStudio}
                  bandId={bandId}
                  userId={userId}
                  selectedType={recordingType}
                  onSelect={handleTypeSelect}
                />
              )}
            </TabsContent>

            <TabsContent value="song" className="mt-0">
              <SongSelector
                userId={userId}
                profileId={profileId}
                bandId={bandId || undefined}
                selectedSong={selectedSong}
                onSelect={handleSongSelect}
              />
            </TabsContent>

            {selectedSong?.status === 'recorded' && (
              <TabsContent value="version" className="mt-0">
                <RecordingVersionSelector
                  song={selectedSong}
                  onSelectVersion={handleVersionSelect}
                  selectedVersion={recordingVersion || undefined}
                />
              </TabsContent>
            )}

            <TabsContent value="producer" className="mt-0">
              <ProducerSelector
                selectedProducer={selectedProducer}
                onSelect={handleProducerSelect}
                songGenre={selectedSong?.genre}
              />
            </TabsContent>

            <TabsContent value="config" className="mt-0">
              {selectedStudio && selectedSong && selectedProducer && recordingType && (
                <SessionConfigurator
                  userId={userId}
                  profileId={profileId}
                  bandId={bandId}
                  studio={selectedStudio}
                  song={selectedSong}
                  producer={selectedProducer}
                  recordingType={recordingType}
                  recordingVersion={recordingVersion || undefined}
                  onComplete={handleSessionComplete}
                />
              )}
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
