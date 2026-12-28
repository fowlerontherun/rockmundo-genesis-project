-- Read-only explicit catalogue row projection. No arbitrary table parameters.
-- Keep extraction private until reviewed; these statements return data tuples,
-- not executable database writes. Run in a consistent read-only snapshot.
SELECT id::text AS id, format('(%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L,%L)',id,name,country,population,cost_of_living,music_scene,local_bonus,dominant_genre,cultural_events,venues,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US')||'+00',to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US')||'+00',latitude,longitude,region,timezone,is_coastal,has_train_network,climate_type) AS tuple FROM public.cities ORDER BY id;

SELECT id::text AS id, format('(%L,%L,%L,%L,%L,%L,%L)',id,slug,display_name,description,tier_caps,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US')||'+00',to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US')||'+00') AS tuple FROM public.skill_definitions ORDER BY id;
