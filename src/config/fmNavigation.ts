import { uiV2Class } from "./uiV2";
import { matchPath } from "react-router-dom";
import {
  LayoutDashboard, Music, Users, Mic2, Briefcase, Globe, MessageSquare,
  Building2, Shield, BookOpen, DollarSign, Calendar, Trophy, Radio,
  Disc3, ListMusic, BarChart3, Guitar, MapPin, Plane, Heart, Sparkles,
  Newspaper, Tv, Hammer, GraduationCap, Award, Mic, Video, Film,
  Star, ShoppingBag, Package, Home, Car, Palette, Scissors, Dices,
  Ticket, Skull, Vote, Flag, Handshake, Megaphone, Headphones, HandHeart,
  Crown, Store, ChefHat, Inbox as InboxIcon, Share2, type LucideIcon,
} from "lucide-react";

export type FMSubLink = { label: string; path: string; icon?: LucideIcon };
export type FMQuickAction = { label: string; path: string; icon?: LucideIcon; description?: string };
export type FMModule = {
  id: string;
  label: string;
  icon: LucideIcon;
  rootPath: string;
  matchPaths: string[];
  subTabs: FMSubLink[];
  sidebar: { label: string; items: FMSubLink[] }[];
  /** Common "create / start something new" shortcuts surfaced in the FM-style
   *  quick actions bar on every page in this module. */
  quickActions?: FMQuickAction[];
  /** Hide compatibility-only route groups from the primary top-level nav. */
  primary?: boolean;
};

const legacyModules: FMModule[] = [
  // 1. OVERVIEW — the "look back & plan" surface
  {
    id: "overview",
    label: "Home",
    icon: Home,
    rootPath: "/home",
    matchPaths: ["/home", "/dashboard", "/hub", "/inbox", "/my-bug-reports", "/journal", "/todays-news", "/statistics", "/advisor", "/version-history"],
    subTabs: [
      { label: "Home", path: "/home", icon: Home },
      { label: "Inbox", path: "/inbox", icon: InboxIcon },
      { label: "Schedule", path: "/schedule", icon: Calendar },
      { label: "News", path: "/todays-news", icon: Newspaper },
      { label: "Statistics", path: "/statistics", icon: BarChart3 },
    ],
    sidebar: [
      {
        label: "Today",
        items: [
          { label: "Home", path: "/home", icon: LayoutDashboard },
          { label: "Inbox", path: "/inbox", icon: InboxIcon },
          { label: "Schedule", path: "/schedule", icon: Calendar },
          { label: "Today's News", path: "/todays-news", icon: Newspaper },
          { label: "Advisor", path: "/advisor", icon: Sparkles },
        ],
      },
      {
        label: "Look Back",
        items: [
          { label: "Statistics", path: "/statistics", icon: BarChart3 },
          { label: "Journal", path: "/journal", icon: BookOpen },
        ],
      },
    ],
    quickActions: [
      { label: "Open Schedule", path: "/schedule", icon: Calendar, description: "Plan today" },
      { label: "Read Inbox", path: "/inbox", icon: InboxIcon, description: "Unread messages" },
      { label: "Today's News", path: "/todays-news", icon: Newspaper },
    ],
  },
  // 2. CHARACTER — identity, body, property
  {
    id: "character",
    label: "Character",
    icon: Users,
    rootPath: "/character",
    matchPaths: [
      "/character", "/hub/character", "/characters", "/my-character", "/avatar-designer",
      "/wellness", "/skin-store", "/tattoo-parlour", "/gear", "/gear-shop",
      "/inventory", "/clothing-shop", "/housing", "/personal-vehicles",
      "/family", "/legacy", "/hall-of-immortals", "/skills",
      "/onboarding", "/education", "/progression",
      "/prison", "/gear-history",
    ],
    subTabs: [
      { label: "Overview", path: "/character", icon: Users },
      { label: "Skills & Education", path: "/education", icon: GraduationCap },
      { label: "Wellness", path: "/wellness", icon: Heart },
      { label: "Gear", path: "/gear", icon: Guitar },
      { label: "Housing", path: "/housing", icon: Home },
      { label: "Legacy", path: "/legacy", icon: BookOpen },
    ],
    sidebar: [
      {
        label: "Identity",
        items: [
          { label: "Overview", path: "/character", icon: Users },
          { label: "Characters", path: "/characters", icon: Users },
          { label: "Edit Character", path: "/my-character", icon: Users },
          { label: "Avatar Designer", path: "/avatar-designer", icon: Sparkles },
          { label: "Skin Store", path: "/skin-store", icon: ShoppingBag },
          { label: "Tattoo Parlour", path: "/tattoo-parlour", icon: Palette },
          { label: "Clothing Shop", path: "/clothing-shop", icon: Scissors },
          { label: "Wellness", path: "/wellness", icon: Heart },
        ],
      },
      {
        label: "Learning",
        items: [
          { label: "Skills", path: "/skills", icon: BookOpen },
          { label: "Education", path: "/education", icon: GraduationCap },
          { label: "Progression", path: "/progression", icon: Award },
        ],
      },
      {
        label: "Property",
        items: [
          { label: "Gear / Equipment", path: "/gear", icon: Guitar },
          { label: "Inventory", path: "/inventory", icon: Package },
          { label: "Housing", path: "/housing", icon: Home },
          { label: "Personal Vehicles", path: "/personal-vehicles", icon: Car },
        ],
      },
      {
        label: "Legacy",
        items: [
          { label: "Family", path: "/family/timeline", icon: Heart },
          { label: "Career Legacy", path: "/legacy", icon: BookOpen },
          { label: "Hall of Immortals", path: "/hall-of-immortals", icon: Skull },
        ],
      },
    ],
    quickActions: [
      { label: "New Avatar", path: "/avatar-designer", icon: Sparkles, description: "Design a look" },
      { label: "Visit Wellness", path: "/wellness", icon: Heart },
      { label: "Buy Gear", path: "/gear-shop", icon: ShoppingBag },
      { label: "Switch Character", path: "/characters", icon: Users },
    ],
  },
  // 3. MUSIC — create, release, chart
  {
    id: "music",
    label: "Music",
    icon: Music,
    rootPath: "/music",
    matchPaths: [
      "/hub/music", "/music", "/music-hub",
      "/songwriting", "/stage-practice", "/recording-studio",
      "/release-manager", "/release", "/music-videos",
      "/streaming-platforms", "/streaming",
      "/music/charts", "/country-charts", "/christmas-charts", "/top-of-the-pops",
      "/competitive-charts", "/song-rankings", "/song-market", "/song-manager",
      "/cover-songs", "/music-studio",
    ],
    subTabs: [
      { label: "Overview", path: "/music", icon: Music },
      { label: "Songwriting", path: "/music/songwriting", icon: ListMusic },
      { label: "Recording", path: "/music/recording", icon: Disc3 },
      { label: "Releases", path: "/music/releases", icon: Disc3 },
      { label: "Videos", path: "/music-videos", icon: Video },
      { label: "Charts", path: "/music/charts", icon: BarChart3 },
    ],
    sidebar: [
      {
        label: "Create",
        items: [
          { label: "Songwriting", path: "/music/songwriting", icon: ListMusic },
          { label: "Stage Practice", path: "/stage-practice", icon: Guitar },
          { label: "Recording Studio", path: "/recording-studio", icon: Disc3 },
          { label: "Song Manager", path: "/song-manager", icon: ListMusic },
        ],
      },
      {
        label: "Release & Distribute",
        items: [
          { label: "Release Manager", path: "/release-manager", icon: Disc3 },
          { label: "Music Videos", path: "/music-videos", icon: Video },
          { label: "Streaming Platforms", path: "/streaming-platforms", icon: Radio },
        ],
      },
      {
        label: "Charts & Market",
        items: [
          { label: "Global Charts", path: "/music/charts", icon: BarChart3 },
          { label: "Country Charts", path: "/country-charts", icon: BarChart3 },
          { label: "Top of the Pops", path: "/top-of-the-pops", icon: Tv },
          { label: "Christmas Charts", path: "/christmas-charts", icon: BarChart3 },
          { label: "Competitive Charts", path: "/competitive-charts", icon: Trophy },
          { label: "Song Rankings", path: "/song-rankings", icon: Trophy },
          { label: "Song Market", path: "/song-market", icon: ShoppingBag },
        ],
      },
    ],
    quickActions: [
      { label: "Write Song", path: "/music/songwriting", icon: ListMusic, description: "Start a new project" },
      { label: "Record Track", path: "/music/recording", icon: Disc3 },
      { label: "Plan Release", path: "/music/releases", icon: Disc3 },
      { label: "Create Music Video", path: "/music-videos", icon: Video },
    ],
  },
  // 4. BAND & LIVE — merged
  {
    id: "band-live",
    label: "Band",
    icon: Mic2,
    rootPath: "/band",
    matchPaths: [
      "/hub/band-live", "/hub/band", "/hub/live", "/hub/events",
      "/band", "/band-crew", "/band-riders", "/chemistry", "/bands", "/setlists", "/rehearsals",
      "/band-vehicles", "/band-rankings",
      "/band-fame-map", "/gigs", "/gig-booking", "/open-mic",
      "/jam-sessions", "/jams", "/busking", "/tour-manager",
      "/festival-opportunities", "/events/eurovision",
      "/awards", "/stage-setup", "/stage-equipment",
      "/battle-of-the-bands", "/performance/gig",
    ],
    subTabs: [
      { label: "Overview", path: "/band", icon: Users },
      { label: "Book Gigs", path: "/gig-booking", icon: Calendar },
      { label: "Tours", path: "/tour-manager", icon: Plane },
      { label: "Festivals", path: "/festival-opportunities", icon: Trophy },
      { label: "Awards", path: "/awards", icon: Award },
    ],
    sidebar: [
      {
        label: "Your Band",
        items: [
          { label: "Overview", path: "/band", icon: Users },
          { label: "Repertoire", path: "/band/repertoire", icon: ListMusic },
          { label: "Chemistry", path: "/band/chemistry", icon: Sparkles },
          { label: "Setlists", path: "/band/setlists", icon: ListMusic },
          { label: "Rehearsals", path: "/band/rehearsals", icon: Guitar },
          { label: "Equipment & Crew", path: "/band/equipment", icon: Users },
          { label: "Riders", path: "/band-riders", icon: ListMusic },
          { label: "Vehicles", path: "/band-vehicles", icon: Plane },
        ],
      },
      {
        label: "Discover Bands",
        items: [
          { label: "Browse", path: "/bands/browse", icon: Users },
          { label: "Band Finder", path: "/bands/finder", icon: Users },
          { label: "Rankings", path: "/band-rankings", icon: Trophy },
          { label: "Fame Map", path: "/band-fame-map", icon: MapPin },
        ],
      },
      {
        label: "Perform",
        items: [
          { label: "Book Gigs", path: "/gig-booking", icon: Calendar },
          { label: "My Gigs", path: "/band/gigs", icon: Mic2 },
          { label: "Open Mic", path: "/open-mic", icon: Mic },
          { label: "Battle of the Bands", path: "/battle-of-the-bands", icon: Trophy },
          { label: "Jam Sessions", path: "/jam-sessions", icon: Music },
          { label: "Busking", path: "/busking", icon: Music },
          { label: "Stage Setup", path: "/stage-setup", icon: Guitar },
          { label: "Stage Equipment", path: "/stage-equipment", icon: Hammer },
        ],
      },
      {
        label: "Tours & Events",
        items: [
          { label: "Tour Manager", path: "/tour-manager", icon: Plane },
          { label: "Festival Opportunities", path: "/festival-opportunities", icon: Trophy },
          { label: "Festival Directory", path: "/world/festivals", icon: Calendar },
          { label: "Major Events", path: "/major-events", icon: Star },
          { label: "Eurovision", path: "/events/eurovision", icon: Star },
          { label: "Awards", path: "/awards", icon: Award },
        ],
      },
    ],
    quickActions: [
      { label: "Book a Gig", path: "/gig-booking", icon: Calendar, description: "Find a venue" },
      { label: "Start a Tour", path: "/tour-manager", icon: Plane },
      { label: "Hit Open Mic", path: "/open-mic", icon: Mic },
      { label: "Find Bandmates", path: "/bands/finder", icon: Users },
      { label: "Rehearse", path: "/band/rehearsals", icon: Guitar },
    ],
  },
  // 5. CAREER — money, work, companies, creative side-careers
  {
    id: "career",
    label: "Career",
    icon: Briefcase,
    rootPath: "/career",
    matchPaths: [
      "/career", "/career/overview", "/career/employment", "/career/finances", "/career/fame", "/career/charts", "/career/awards", "/career/achievements", "/career/discography", "/career/history", "/hub/career-business", "/hub/career",
      "/finances", "/sponsorships", "/employment", "/teaching",
      "/offers-dashboard", "/finance", "/jobs", "/university",
      "/achievements",
      "/public-relations", "/pr",
      "/producer-career", "/modeling", "/luthier", "/cooking", "/acting", "/clothing-designer",
    ],
    subTabs: [
      { label: "Overview", path: "/career", icon: Trophy },
      { label: "Finances", path: "/finances", icon: DollarSign },
      { label: "Employment", path: "/career/employment", icon: Briefcase },
      { label: "Awards", path: "/career/awards", icon: Award },
      { label: "Charts", path: "/career/charts", icon: BarChart3 },
      { label: "Offers", path: "/offers-dashboard", icon: Handshake },
    ],
    sidebar: [
      {
        label: "Money",
        items: [
          { label: "Finances", path: "/finances", icon: DollarSign },
          { label: "Sponsorships", path: "/sponsorships", icon: Handshake },
          { label: "Offers", path: "/offers-dashboard", icon: Handshake },
        ],
      },
      {
        label: "Work & Learn",
        items: [
          { label: "Employment", path: "/employment", icon: Briefcase },
          { label: "Education", path: "/education", icon: GraduationCap },
          { label: "Teaching", path: "/teaching", icon: BookOpen },
          { label: "Book Education", path: "/booking/education", icon: GraduationCap },
          { label: "Book Work", path: "/booking/work", icon: Briefcase },
        ],
      },
      {
        label: "Creative Industries",
        items: [
          { label: "Public Relations", path: "/pr", icon: Megaphone },
          { label: "Producer Career", path: "/producer-career", icon: Headphones },
          { label: "Modeling", path: "/modeling", icon: Sparkles },
          { label: "Luthier", path: "/luthier", icon: Hammer },
          { label: "Cooking", path: "/cooking", icon: ChefHat },
          { label: "Acting", path: "/acting", icon: Film },
          { label: "Clothing Designer", path: "/clothing-designer", icon: Scissors },
        ],
      },
    ],
    quickActions: [
      { label: "View Finances", path: "/finances", icon: DollarSign, description: "Cash flow & ledger" },
      { label: "Find a Job", path: "/employment", icon: Briefcase },
      { label: "Review Offers", path: "/offers-dashboard", icon: Handshake },
      { label: "Sign Sponsors", path: "/sponsorships", icon: Handshake },
    ],
  },

  // 6. BUSINESS — company ownership and operations
  {
    id: "business",
    label: "Business",
    icon: Building2,
    rootPath: "/business",
    matchPaths: [
      "/business", "/business/overview", "/business/companies", "/business/staff",
      "/business/recruitment", "/business/job-adverts", "/business/finances",
      "/business/advertising", "/business/labels", "/business/reports", "/hub/commerce",
      "/labels", "/record-label", "/my-companies", "/company",
      "/venue-business", "/recording-studio-business",
      "/rehearsal-studio-business", "/merch-factory", "/logistics-company",
      "/security-firm", "/merchandise",
      "/festival-company", "/companies/festivals", "/crafting",
    ],
    subTabs: [
      { label: "Overview", path: "/business", icon: Building2 },
      { label: "Companies", path: "/business/companies", icon: Building2 },
      { label: "Recruitment", path: "/business/recruitment", icon: Briefcase },
      { label: "Finances", path: "/business/finances", icon: DollarSign },
      { label: "Advertising", path: "/business/advertising", icon: Megaphone },
      { label: "Labels", path: "/business/labels", icon: Disc3 },
      { label: "Luthiery", path: "/crafting", icon: Hammer },
    ],
    sidebar: [
      { label: "Operations", items: [
        { label: "Companies", path: "/business/companies", icon: Building2 },
        { label: "Staff", path: "/business/staff", icon: Users },
        { label: "Recruitment", path: "/business/recruitment", icon: Briefcase },
        { label: "Advertising", path: "/business/advertising", icon: Megaphone },
      ] },
      { label: "Finance & reports", items: [
        { label: "Finances", path: "/business/finances", icon: DollarSign },
        { label: "Reports", path: "/business/reports", icon: BarChart3 },
      ] },
      { label: "Business types", items: [
        { label: "Record Labels", path: "/business/labels", icon: Disc3 },
        { label: "Venues", path: "/venues", icon: Building2 },
        { label: "Merchandise", path: "/merchandise", icon: ShoppingBag },
      ] },
    ],
    quickActions: [
      { label: "Manage Companies", path: "/business/companies", icon: Building2 },
      { label: "Review Finances", path: "/business/finances", icon: DollarSign },
      { label: "Create Job Advert", path: "/business/recruitment", icon: Briefcase },
      { label: "Browse Public Companies", path: "/world/companies", icon: Globe },
    ],
  },
  // 7. MEDIA — consumer media browsing
  {
    id: "media",
    label: "Media",
    primary: true,
    icon: Newspaper,
    rootPath: "/media",
    matchPaths: [
      "/media", "/hub/media",
      "/media/radio", "/radio", "/radio-stations",
      "/media/tv-shows",
      "/media/newspapers",
      "/media/magazines",
      "/media/podcasts",
      "/media/films",
      "/media/websites",
      "/media/self-promotion",
      "/media/pr-history",
      "/media/acting",
      "/broadcast-consent",
    ],
    subTabs: [
      { label: "Hub", path: "/media", icon: Newspaper },
      { label: "Radio", path: "/media/radio", icon: Radio },
      { label: "TV", path: "/media/tv-shows", icon: Tv },
      { label: "Press", path: "/media/newspapers", icon: Newspaper },
      { label: "Film", path: "/media/films", icon: Film },
    ],
    sidebar: [
      {
        label: "Broadcast",
        items: [
          { label: "Radio Stations", path: "/media/radio", icon: Radio },
          { label: "TV Shows", path: "/media/tv-shows", icon: Tv },
          { label: "Podcasts", path: "/media/podcasts", icon: Mic },
        ],
      },
      {
        label: "Press",
        items: [
          { label: "Newspapers", path: "/media/newspapers", icon: Newspaper },
          { label: "Magazines", path: "/media/magazines", icon: BookOpen },
          { label: "Websites", path: "/media/websites", icon: Globe },
        ],
      },
      {
        label: "Screen",
        items: [
          { label: "Films", path: "/media/films", icon: Film },
        ],
      },
      {
        label: "Outbound",
        items: [
          { label: "Self-Promotion", path: "/media/self-promotion", icon: Megaphone },
          { label: "PR History", path: "/media/pr-history", icon: BookOpen },
        ],
      },
    ],
    quickActions: [
      { label: "Plan Self-Promotion", path: "/media/self-promotion", icon: Megaphone, description: "Push a campaign" },
      { label: "Pitch to Radio", path: "/media/radio", icon: Radio },
      { label: "Pitch to TV", path: "/media/tv-shows", icon: Tv },
      { label: "Read PR History", path: "/media/pr-history", icon: BookOpen },
    ],
  },
  // 7. WORLD — places, travel, politics
  {
    id: "world",
    label: "World",
    icon: Globe,
    rootPath: "/world-map",
    matchPaths: [
      "/world", "/world/*", "/hub/world", "/hub/world-social",
      "/world-map", "/world-pulse", "/world-environment",
      "/cities", "/travel", "/venues", "/world-companies", "/companies/directory", "/festivals", "/major-events", "/events/narratives", "/landmarks", "/seasonal-events",
      "/world-parliament", "/political-party", "/politics-career",
    ],
    subTabs: [
      { label: "Map", path: "/world-map", icon: Globe },
      { label: "Cities", path: "/world/cities", icon: MapPin },
      { label: "Travel", path: "/world/travel", icon: Plane },
      { label: "Pulse", path: "/world/pulse", icon: Radio },
      { label: "Politics", path: "/political-party", icon: Vote },
    ],
    sidebar: [
      {
        label: "Explore",
        items: [
          { label: "Location", path: "/world/current-city", icon: MapPin },
          { label: "Cities", path: "/world/cities", icon: MapPin },
          { label: "Travel", path: "/world/travel", icon: Plane },
          { label: "Venues", path: "/world/venues", icon: Building2 },
          { label: "Companies", path: "/world/companies", icon: Building2 },
          { label: "Festivals", path: "/world/festivals", icon: Calendar },
          { label: "Found a Festival", path: "/festival-company/new", icon: Star },
          { label: "World Pulse", path: "/world/pulse", icon: Radio },
          { label: "Landmarks", path: "/landmarks", icon: Star },
          { label: "Seasonal Events", path: "/seasonal-events", icon: Calendar },
        ],
      },
      {
        label: "Politics",
        items: [
          { label: "World Parliament", path: "/world-parliament", icon: Hammer },
          { label: "Political Party", path: "/political-party", icon: Flag },
          { label: "Party Standings", path: "/political-party/standings", icon: BarChart3 },
          { label: "Politics Career", path: "/politics-career", icon: Vote },
        ],
      },
    ],
    quickActions: [
      { label: "Travel Somewhere", path: "/world/travel", icon: Plane, description: "Move between cities" },
      { label: "Explore Cities", path: "/world/cities", icon: MapPin },
      { label: "Check World Pulse", path: "/world/pulse", icon: Radio },
      { label: "View Politics", path: "/political-party", icon: Vote },
    ],
  },
  // 8. SOCIAL — people, peer platforms, nightlife
  {
    id: "social",
    label: "Social",
    icon: MessageSquare,
    rootPath: "/social",
    matchPaths: [
      "/hub/social", "/social", "/social/share-studio",
      "/community", "/relationships", "/player", "/players",
      "/settings/privacy/blocked-players", "/settings/safety/reports",
      "/twaater", "/dikcok", "/gettit",
      "/nightclubs", "/nightclub", "/nightclub-management",
      "/casino", "/lottery", "/underworld",
    ],
    subTabs: [
      { label: "Overview", path: "/social", icon: MessageSquare },
      { label: "Twaater", path: "/twaater", icon: Newspaper },
      { label: "DikCok", path: "/dikcok", icon: Tv },
      { label: "Nightlife", path: "/nightclubs", icon: Sparkles },
    ],
    sidebar: [
      {
        label: "People",
        items: [
          { label: "Social Hub", path: "/social", icon: MessageSquare },
          { label: "Friends", path: "/social/friends", icon: Heart },
          { label: "Players", path: "/social/players", icon: Users },
          { label: "Messages", path: "/social/messages", icon: MessageSquare },
          { label: "Recruitment", path: "/social/recruitment", icon: Users },
          { label: "Invitations", path: "/social/invitations", icon: InboxIcon },
          { label: "Share Studio", path: "/social/share-studio", icon: Share2 },
        ],
      },
      {
        label: "Platforms",
        items: [
          { label: "Twaater", path: "/twaater", icon: Newspaper },
          { label: "Twaater Messages", path: "/twaater/messages", icon: MessageSquare },
          { label: "DikCok", path: "/dikcok", icon: Tv },
          { label: "Gettit", path: "/gettit", icon: HandHeart },
        ],
      },
      {
        label: "Nightlife & Vice",
        items: [
          { label: "Nightclubs", path: "/nightclubs", icon: Sparkles },
          { label: "Casino", path: "/casino", icon: Dices },
          { label: "Lottery", path: "/lottery", icon: Ticket },
          { label: "Underworld", path: "/underworld", icon: Skull },
        ],
      },
    ],
    quickActions: [
      { label: "Share Studio", path: "/social/share-studio", icon: Share2, description: "Create a shareable RockMundo graphic" },
      { label: "Post on Twaater", path: "/twaater", icon: Newspaper, description: "Share with fans" },
      { label: "Open Messages", path: "/social/messages", icon: MessageSquare },
    ],
  },
  // 9. SCHEDULE — daily planning and activity booking
  {
    id: "schedule",
    label: "Schedule",
    icon: Calendar,
    rootPath: "/schedule",
    matchPaths: ["/schedule", "/booking"],
    subTabs: [
      { label: "Today", path: "/schedule", icon: Calendar },
      { label: "Week", path: "/schedule/week", icon: Calendar },
      { label: "Current Activity", path: "/schedule/current", icon: Sparkles },
      { label: "Book Activity", path: "/schedule/book", icon: Ticket },
      { label: "History", path: "/schedule/history", icon: BookOpen },
    ],
    sidebar: [
      {
        label: "Plan",
        items: [
          { label: "Today", path: "/schedule", icon: Calendar },
          { label: "Week", path: "/schedule/week", icon: Calendar },
          { label: "Current Activity", path: "/schedule/current", icon: Sparkles },
          { label: "Book Activity", path: "/schedule/book", icon: Ticket },
          { label: "History", path: "/schedule/history", icon: BookOpen },
        ],
      },
    ],
    quickActions: [
      { label: "Book Activity", path: "/schedule/book", icon: Ticket, description: "Plan your next activity" },
      { label: "View Week", path: "/schedule/week", icon: Calendar },
      { label: "Current Activity", path: "/schedule/current", icon: Sparkles },
    ],
  },
  // 10. SHOP — real-money store, VIP and project support
  {
    id: "shop",
    label: "Shop",
    icon: ShoppingBag,
    rootPath: "/shop",
    matchPaths: [
      "/shop", "/premium-store", "/blind-boxes", "/vip-subscribe", "/vip-success",
      "/subscription", "/subscription-status",
      "/donation-success", "/buy-character-slot", "/slot-purchase-success", "/checkout-receipt",
    ],
    subTabs: [
      { label: "Shop", path: "/shop", icon: ShoppingBag },
      { label: "VIP", path: "/vip-subscribe", icon: Crown },
      { label: "Characters", path: "/buy-character-slot", icon: Users },
      { label: "Skins", path: "/skin-store", icon: Sparkles },
      { label: "Blind Boxes", path: "/blind-boxes", icon: Package },
    ],
    sidebar: [
      {
        label: "Store",
        items: [
          { label: "Shop Home", path: "/shop", icon: ShoppingBag },
          { label: "VIP Membership", path: "/vip-subscribe", icon: Crown },
          { label: "Character Slots", path: "/buy-character-slot", icon: Users },
        ],
      },
      {
        label: "Cosmetics",
        items: [
          { label: "Skin Store", path: "/skin-store", icon: Sparkles },
          { label: "Blind Boxes", path: "/blind-boxes", icon: Package },
          { label: "Cosmetics & Boosts", path: "/premium-store", icon: Star },
        ],
      },
      {
        label: "Support",
        items: [
          { label: "Donate to Rockmundo", path: "/shop", icon: HandHeart },
        ],
      },
    ],
    quickActions: [
      { label: "Get VIP", path: "/vip-subscribe", icon: Crown, description: "Unlock premium systems" },
      { label: "Buy Character Slot", path: "/buy-character-slot", icon: Users },
      { label: "Donate", path: "/shop", icon: HandHeart, description: "Support development" },
    ],
  },
  // 11. ADMIN — gated
  {
    id: "admin",
    label: "Admin",
    icon: Shield,
    rootPath: "/admin",
    matchPaths: ["/admin"],
    subTabs: [
      { label: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard },
      { label: "Players", path: "/admin/user-roles", icon: Users },
      { label: "Analytics", path: "/admin/analytics", icon: BarChart3 },
      { label: "Debug", path: "/admin/debug-panel", icon: Hammer },
    ],
    sidebar: [
      {
        label: "Admin",
        items: [
          { label: "Admin Panel", path: "/admin", icon: Shield },
          { label: "Dashboard", path: "/admin/dashboard", icon: LayoutDashboard },
          { label: "World Reset", path: "/admin/world-reset", icon: Hammer },
          { label: "Debug Panel", path: "/admin/debug-panel", icon: Hammer },
        ],
      },
    ],
  },
];

// Retain stable module IDs (including stored preferences and module artwork).
const playerOrder = ["overview", "character", "band-live", "music", "career", "business", "world", "social", "media"];
const byId = (id: string) => legacyModules.find(module => module.id === id);
const mergedSections: Record<string, string> = { overview: "schedule", character: "shop" };
const labels: Record<string, string> = { overview: "Dashboard", character: "My Life" };

// These specific destinations take precedence over the older hub prefixes.
const ownership: Record<string, string[]> = {
  "band-live": ["/music/setlists", "/music/rehearsals", "/music/jam-sessions", "/booking/performance", "/world/leaderboards"],
  career: ["/awards", "/legacy", "/statistics", "/booking/work", "/business/recruitment", "/business/job-adverts"],
  music: ["/career/discography", "/career/charts", "/world/studios", "/booking/songwriting"],
  character: ["/university", "/booking/education"],
  media: ["/pr", "/public-relations", "/business/advertising"],
};

const contextualLinks: Record<string, FMSubLink[]> = {
  career: [
    { label: "Statistics", path: "/statistics", icon: BarChart3 },
    { label: "Career Legacy", path: "/legacy", icon: BookOpen },
  ],
  media: [{ label: "Public Relations", path: "/pr", icon: Megaphone }],
};

export const shellModules: FMModule[] = [...playerOrder, "admin"].map(id => {
  const base = byId(id)!;
  const section = byId(mergedSections[id]);
  const extras = ownership[id] ?? [];
  return {
    ...base,
    label: labels[id] ?? base.label,
    matchPaths: [
      ...base.matchPaths.filter(path => !Object.values(ownership).some(paths => paths.includes(path))),
      ...extras,
      ...(section?.matchPaths ?? []),
    ],
    sidebar: [...base.sidebar, ...(section?.sidebar ?? [])],
    subTabs: [...base.subTabs, ...(section?.subTabs ?? []), ...(contextualLinks[id] ?? [])],
  };
});

export const FM_MODULES = uiV2Class ? shellModules : legacyModules;

export function contextualActions(mod: FMModule, pathname: string) {
  const section = byId(mergedSections[mod.id]);
  return uiV2Class && section?.matchPaths.some(path => matchPath({ path, end: false }, pathname))
    ? section.quickActions : mod.quickActions;
}

export function resolveModuleForPath(pathname: string, modules = FM_MODULES): FMModule | null {
  const normalisedPath = pathname.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  let best: { mod: FMModule; len: number } | null = null;
  for (const mod of modules) {
    for (const p of mod.matchPaths) {
      if (matchPath({ path: p, end: false }, normalisedPath) || normalisedPath === p || normalisedPath.startsWith(p + "/")) {
        if (!best || p.length > best.len) best = { mod, len: p.length };
      }
    }
  }
  return best?.mod ?? null;
}

export function findModuleForPath(pathname: string): FMModule {
  return resolveModuleForPath(pathname) ?? FM_MODULES[0];
}

// Keep daily gameplay visible; specialist modules remain one menu selection away.
export const OVERFLOW_MODULE_IDS = new Set(["business", "media", "shop", "admin"]);
export function partitionFMModules(isAdmin: boolean) {
  if (uiV2Class) return { primary: shellModules.filter(m => m.id !== "admin"), overflow: [] as FMModule[] };
  const visible = FM_MODULES.filter((module) => (module.primary ?? true) && (module.id !== "admin" || isAdmin));
  return {
    primary: visible.filter((module) => !OVERFLOW_MODULE_IDS.has(module.id)),
    overflow: visible.filter((module) => OVERFLOW_MODULE_IDS.has(module.id)),
  };
}

export function mostSpecificNavigationPath(pathname: string, paths: string[]): string | undefined {
  const normalized = pathname.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return paths.filter((path) => normalized === path || normalized.startsWith(path + "/"))
    .sort((a, b) => b.length - a.length)[0];
}
