// Metadata only. Importing the registry never downloads an image.
type Category = 'music' | 'live' | 'life' | 'education' | 'business' | 'world';

function scene(id: string, category: Category, alt: string, x = 50, y = 50) {
  const path = '/art/v2/' + id;
  return {
    id, category, alt, position: x + '% ' + y + '%', ratio: '3 / 2',
    src: path + '-504.webp', srcSet: path + '-168.webp 168w, ' + path + '-504.webp 504w',
    sizes: '(max-width: 540px) 100vw, 504px',
    attribution: 'RockMundo · OpenAI ImageGen', license: 'Original generated project asset',
    fallback: 'surface',
  } as const;
}

export const scenes = {
  wardrobe: scene('wardrobe', 'life', 'Jacket and folded clothes in a wardrobe', 64),
  restaurant: scene('restaurant', 'life', 'Dining table by candlelight'),
  nightclub: scene('nightclub', 'life', 'DJ decks facing a dance floor', 50, 68),
  pets: scene('pets', 'life', 'Cat curled up beside a guitar', 65),
  relationships: scene('relationships', 'life', 'Two cups and a vase of roses'),
  garage: scene('garage', 'life', 'Car in a garage'),
  bank: scene('bank', 'business', 'Teller counters in a bank lobby'),
  boutique: scene('boutique', 'business', 'Clothing store with streetwear on display'),
  award: scene('award', 'world', 'Gold music trophy in a theatre'),
  mastering: scene('mastering', 'music', 'Mastering desk with studio monitors'),
  streaming: scene('streaming', 'music', 'Headphones and an audio waveform'),
  lesson: scene('lesson', 'education', 'Guitar lesson on a tablet'),
  newsroom: scene('newsroom', 'world', 'Broadcast newsroom'),
  office: scene('office', 'business', 'Music company boardroom'),
  reception: scene('reception', 'business', 'Recording business reception'),
  advertising: scene('advertising', 'business', 'Headphones in a product photo shoot'),
  community: scene('community', 'world', 'Music fair in a park'),
  training: scene('training', 'education', 'Guitar chord demonstration'),
  label: scene('label', 'business', 'Record label office with gold discs'),
  workshop: scene('workshop', 'business', 'Unfinished guitar on a workbench', 52, 65),
  merch: scene('merch', 'business', 'Screen printing press and tour shirts'),
  apartment: scene('apartment', 'life', 'Loft apartment with guitar'),
  hotel: scene('hotel', 'life', 'Suitcase in a hotel suite'),
  gym: scene('gym', 'life', 'Weight training room'),
  radio: scene('radio', 'world', 'Broadcast studio microphone', 62),
  interview: scene('interview', 'world', 'Television interview set'),
  video: scene('video', 'music', 'Camera facing a guitar on a soundstage', 60),
  writing: scene('writing', 'music', 'Open notebook beside an acoustic guitar', 72, 66),
  studio: scene('studio', 'music', 'Recording console facing a vocal booth', 58, 42),
  rehearsal: scene('rehearsal', 'music', 'Drum kit and amplifiers in a rehearsal room', 60),
  club: scene('club', 'live', 'Microphone on a small club stage', 70, 36),
  arena: scene('arena', 'live', 'Concert crowd beneath an arena lighting rig', 50, 55),
  festival: scene('festival', 'live', 'Outdoor festival stage at sunset', 76),
  backstage: scene('backstage', 'live', 'Instrument cases in the wings', 38),
  coach: scene('coach', 'live', 'Tour coach at night', 64),
  vinyl: scene('vinyl', 'music', 'Record on a turntable', 72, 67),
  theatre: scene('theatre', 'live', 'Theatre balconies seen from the stage'),
  stadium: scene('stadium', 'live', 'Open stadium ready for a concert'),
  soundcheck: scene('soundcheck', 'live', 'Front of house mixing console', 40, 63),
  campus: scene('campus', 'education', 'University campus at sunset'),
  classroom: scene('classroom', 'education', 'Piano in a music classroom'),
  library: scene('library', 'education', 'Reading desk in a library'),
  airport: scene('airport', 'world', 'Aircraft at a terminal gate', 62),
  train: scene('train', 'world', 'Train at a station platform', 38),
  city: scene('city', 'world', 'City skyline at dusk'),
};

export type SceneId = keyof typeof scenes;

// Never interpolate a route, database value or user input into an asset URL.
export function lookup(map: Readonly<Record<string, SceneId>>, key?: string | null): SceneId | undefined {
  return key && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

const tiles = {
  awards: 'award', 'clothing-shop': 'boutique', 'clothing-designer': 'wardrobe',
  nightclubs: 'nightclub', relationships: 'relationships', 'family-timeline': 'relationships',
  'personal-vehicles': 'garage', finances: 'bank', 'streaming-platforms': 'streaming',
  'my-companies': 'office', employment: 'office', 'media-newspapers': 'newsroom',
  'media-films': 'video', sponsorships: 'advertising', 'seasonal-events': 'community',
  'media-self-promotion': 'advertising', 'media-podcasts': 'radio',
  labels: 'label', merchandise: 'merch', housing: 'apartment', wellness: 'gym',
  'media-radio': 'radio', 'media-tv-shows': 'interview', 'music-videos': 'video',
  songwriting: 'writing', 'recording-studio': 'studio', rehearsals: 'rehearsal',
  'gig-booking': 'club', gigs: 'arena', festivals: 'festival', 'open-mic': 'club',
  'current-city': 'city', cities: 'city', 'tour-manager': 'coach', 'band-vehicles': 'coach',
  'release-manager': 'vinyl', 'stage-equipment': 'soundcheck', 'stage-practice': 'soundcheck',
  education: 'campus', teaching: 'classroom', band: 'backstage', venues: 'theatre',
  'producer-career': 'studio', 'jam-sessions': 'rehearsal',
} as const;

export const tileScene = (key: string) => lookup(tiles, key);
export const actionScene = (path: string) => lookup({
  '/finances': 'bank', '/media/self-promotion': 'advertising',
  '/music-videos': 'video', '/merchandise': 'merch', '/labels': 'label',
  '/music/songwriting': 'writing', '/music/recording': 'studio', '/music/releases': 'vinyl',
  '/band/rehearsals': 'rehearsal', '/gig-booking': 'club', '/open-mic': 'club',
  '/tour-manager': 'coach', '/education': 'campus', '/world/current-city': 'city',
}, path);

export const activityScene = (type: string) => lookup({
  restaurant: 'restaurant', pet_care: 'pets', dj_set: 'nightclub', work: 'office',
  youtube_video: 'lesson', training: 'training', streaming: 'streaming', recording_business: 'reception',
  radio_interview: 'radio', tv_interview: 'interview', gym: 'gym', hotel: 'hotel',
  music_video: 'video', luthiery: 'workshop',
  recording: 'studio', songwriting: 'writing', mixing: 'mastering', mastering: 'mastering',
  rehearsal: 'rehearsal', jam_session: 'rehearsal', gig: 'soundcheck', open_mic: 'club',
  festival_performance: 'festival', festival_attendance: 'festival', reading: 'library',
  university: 'campus', teaching: 'classroom', mentorship: 'training', skill_practice: 'rehearsal',
  tour: 'coach', travel: 'city', soundcheck: 'soundcheck',
}, type);

export const venueScene = (type?: string | null) => lookup({
  bar: 'club', pub: 'club', small_venue: 'club', club: 'club', nightclub: 'nightclub',
  theatre: 'theatre', theater: 'theatre', concert_hall: 'theatre', festival: 'festival',
  outdoor: 'festival', stadium: 'stadium', arena: 'arena',
}, type?.trim().toLowerCase().replaceAll(' ', '_')) ?? 'soundcheck';

export const transportScene = (type: string) => lookup({
  plane: 'airport', flight: 'airport', train: 'train', tour_bus: 'coach',
}, type.toLowerCase());

// Empty environments only. A band genre must never imply membership or ticket sales.
export function bandScene(genre?: string | null): SceneId {
  return lookup({
    blues: 'club', jazz: 'club', soul: 'club', folk: 'writing', country: 'writing',
    classical: 'theatre', opera: 'theatre', electronic: 'nightclub', edm: 'nightclub',
    techno: 'nightclub', house: 'nightclub', pop: 'studio', 'hip hop': 'studio',
    'r&b': 'studio', rap: 'studio', rock: 'rehearsal', metal: 'rehearsal',
    punk: 'rehearsal', 'hard rock': 'rehearsal', 'heavy metal': 'rehearsal',
  }, genre?.trim().toLowerCase().replace(/[-_]+/g, ' ')) ?? 'backstage';
}
