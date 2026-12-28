/** Only a confirmed, unstarted song may reach the separate attempt-history check. */
export function canRequestInitialAudio(song: {
  audio_url?: string | null;
  audio_generation_status?: string | null;
} | null): boolean {
  return song !== null && song.audio_url === null &&
    (song.audio_generation_status === null || song.audio_generation_status === 'pending');
}
