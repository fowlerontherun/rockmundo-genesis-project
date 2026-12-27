/** Validate immutable recorded-take provenance before reusing a partial completion. */
export interface RecordingTakeIdentity {
  id: string;
  source_recording_session_id: string | null;
  parent_song_id: string | null;
  version: string | null;
  user_id: string | null;
  profile_id: string | null;
  band_id: string | null;
  genre: string | null;
}
export function matchesRecordingTakeIdentity(take: RecordingTakeIdentity, expected: {
  sessionId: string; parentSongId: string; version: string;
  userId: string | null; profileId: string | null; bandId: string | null; genre: string | null;
}): boolean {
  return Boolean(take.id && expected.sessionId && expected.parentSongId && expected.userId)
    && take.id !== expected.parentSongId
    && take.source_recording_session_id === expected.sessionId
    && take.parent_song_id === expected.parentSongId
    && take.version === expected.version
    && take.user_id === expected.userId
    && take.profile_id === expected.profileId
    && take.band_id === expected.bandId
    && take.genre === expected.genre;
}
