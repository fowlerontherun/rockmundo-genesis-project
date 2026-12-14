CREATE UNIQUE INDEX idx_chart_entries_album_country_identity ON public.chart_entries(release_id,chart_type,chart_date,country) NULLS NOT DISTINCT WHERE release_id IS NOT NULL AND entry_type='album';
CREATE UNIQUE INDEX idx_chart_entries_no_song_country_identity ON public.chart_entries(release_id,chart_type,chart_date,country) NULLS NOT DISTINCT WHERE release_id IS NOT NULL AND song_id IS NULL;
CREATE UNIQUE INDEX idx_chart_entries_song_country_identity ON public.chart_entries(song_id,chart_type,chart_date,country) NULLS NOT DISTINCT WHERE song_id IS NOT NULL AND entry_type IS DISTINCT FROM 'album';
DROP INDEX public.idx_chart_entries_unique_album_date;
DROP INDEX public.chart_entries_album_unique;
DROP INDEX public.idx_chart_entries_unique_song_date;
