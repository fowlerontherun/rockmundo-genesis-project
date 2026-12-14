# RockMundo UI/UX overhaul

## Goals
Task-first navigation, consistent page hierarchy, authoritative data, guided workflows, accessible desktop UI and a focused mobile companion. Preserve legacy URLs, role gates, query strings, player data and game rules. No database migrations in the navigation batch.

## Delivery sequence
1. Route inventory and navigation correctness; expose learning under Character; keep Career shortcuts.
2. Consolidate FM/hub destination metadata and reduce permanent menu clutter without hiding features. Reuse existing command palette, favourites and recents rather than rebuilding them.
3. Shared page headers, primary actions, empty/loading/error states, accessible tabs, compact tables and design tokens.
4. Home action centre, schedule and inbox; consolidate login recap and noncritical announcements.
5. Music workflow: songwriting, practice, recording, releases, promotion, charts.
6. Band/live: roster, rehearsals, setlists, gig readiness, tours, festivals.
7. Character: skills, education, inventory, wellness, appearance, family and pets.
8. Career/business: explicit personal/band/company finance scopes; shared authoritative data, employment and company management.
9. World, travel, media, social, side careers; mobile companion alignment.
10. Accessibility, performance, regression and authenticated end-to-end journey verification.

## Per-page audit rubric
Record route, canonical destination, audience/permissions, primary task, next action, data source and scope, freshness, loading/empty/error states, navigation entry and return path, keyboard/focus behavior, mobile support, duplicates, test evidence and severity. Distinguish verified defects from proposals. Never mark a page audited based on router inventory alone.

## Acceptance gates
- Preserve old bookmarks, authorization, profile selection, festival mode and mobile bridge.
- One selected sidebar destination where possible; direct route and alias tests.
- Primary tasks discoverable in two clicks; start common activities in three where feasible.
- No conflicting balances, status, XP or chart periods for identical scope; verify backend contracts before changes.
- Run typecheck, lint, targeted unit tests and browser journeys; no claim of live verification without evidence.

## Validation checkpoint — 14 December 2026

- Implementation PRs #4947, #4950, #4952, #4954, #4958, #4960, #4964, #4968, #4971, #4976, #4981 and #4985 have merged (verified via GitHub).
- Static navigation check: 355 configured path occurrences across FM/hub navigation and five workflow shortcut components. All 29 workflow shortcuts matched literal route declarations; the two distinct festival exceptions matched the imported festival route patterns. This is not a browser or permission audit.
- Shared hub selection corrected to prefer specific destinations and query aliases. Heading association and duplicate main landmark corrected. Five regression cases added; execution pending.
- Mobile PR CI: Education UX checks in progress; CI, Finance verification, Festival Appearance Gate and Phase 5 Live Gig Release Gate queued at the time of inspection. Merge does not prove tests passed.
- The route inventory below remains pending for full individual page audit; do not convert these entries to passed on the basis of the static check.
- Remaining gates: typecheck, lint, targeted tests, authenticated desktop/mobile journeys, authoritative personal/band/company balance reconciliation, XP and gig outcome reconciliation, accessibility and performance checks.

## Detailed validation checkpoint — 14 December 2026

Merged targeted validation PRs: #4991, #4997, #5001, #5008, #5015, #5023, #5032, #5037, #5042, #5049, #5059 and #5063. These address shared navigation, music, charts, gigs, tours, education, finance, company management, inventory, wellness, travel and media. They do not establish full page coverage.

Final static scan: 469 literal route declarations including admin and mobile; 78 literal redirects, no direct self-redirects. Three unmatched targets use festivalRoutePatterns.admin, verified in App.tsx and festivals/routes.ts. Nested, dynamic and authenticated routing still requires browser verification.

Final navigation regression branch: prefer specific hub destinations, preserve mobile notification query/fragment, reject unknown mobile notification actions. Regression cases added; not executed.

Outstanding high-priority backend work: atomic equipment maintenance and clothing purchase/payment; reconcile live XP, gig, travel, media rewards, payroll, tax and treasury records. Pets, properties and remaining individual pages still require inspection. Do not treat merged PRs as passing CI or completed page audits. No database changes in these UI batches.

## Initial static route inventory
Generated from literal inline route declarations in App.tsx (364 non-admin declarations, including aliases and mobile routes). Relative paths are not fully resolved; duplicates are retained. Dynamic expressions, multiline declarations and nested route context need manual expansion. This is an inventory, not a completed page audit.

| Declared path | Element | Audit status |
|---|---|---|
| `/` | Landing | Pending |
| `/auth` | Auth | Pending |
| `/about` | About | Pending |
| `/internal/totp-render-frame` | TotpRenderFrame | Pending |
| `/song/:songId` | PublicSong | Pending |
| `/mobile` | MobileLayout | Pending |
| `inbox` | MobileSocial | Pending |
| `chat` | MobileSocial | Pending |
| `social-checkin` | MobileSocialCheckin | Pending |
| `conversation/:friendProfileId` | MobileConversation | Pending |
| `results` | MobileResults | Pending |
| `band` | MobileBand | Pending |
| `gig-day` | MobileGigDay | Pending |
| `music-progress` | MobileMusicProgress | Pending |
| `feedback` | MobileFeedback | Pending |
| `share` | MobileShare | Pending |
| `alerts` | MobileAlerts | Pending |
| `progression` | MobileProgression | Pending |
| `education` | MobileEducation | Pending |
| `festivals` | MobileFestivals | Pending |
| `festivals/:festivalCompanyIdentifier` | MobileFestivalDetail | Pending |
| `university/:id` | UniversityDetail | Pending |
| `home` | Dashboard | Pending |
| `inbox` | Inbox | Pending |
| `my-bug-reports` | MyBugReportsPage | Pending |
| `broadcast-consent` | BroadcastConsentPage | Pending |
| `todays-news` | TodaysNewsPage | Pending |
| `character` | CharacterOverview | Pending |
| `character/overview` | PreserveQueryRedirect | Pending |
| `character/profile/edit` | PlayerProfileEdit | Pending |
| `character/agreements` | CharacterAgreementsPage | Pending |
| `character/wellness` | PreserveQueryRedirect | Pending |
| `character/skills` | PreserveQueryRedirect | Pending |
| `character/inventory` | PreserveQueryRedirect | Pending |
| `character/wardrobe` | PreserveQueryRedirect | Pending |
| `wellness` | WellnessPage | Pending |
| `underworld` | UnderworldNew | Pending |
| `dikcok` | DikCok | Pending |
| `tour-manager` | TourManager | Pending |
| `streaming` | Navigate | Pending |
| `streaming/dashboard` | StreamingRevenueDashboard | Pending |
| `music/charts` | ChartsPage | Pending |
| `top-of-the-pops` | TopOfThePops | Pending |
| `christmas-charts` | ChristmasCharts | Pending |
| `seasonal-events` | SeasonalEventsCalendar | Pending |
| `dashboard` | PreserveQueryRedirect | Pending |
| `offers-dashboard` | OffersDashboard | Pending |
| `vip-subscribe` | VipSubscribe | Pending |
| `vip-success` | VipSuccess | Pending |
| `checkout-receipt` | CheckoutReceipt | Pending |
| `subscription` | SubscriptionStatus | Pending |
| `subscription-status` | Navigate | Pending |
| `shop` | Shop | Pending |
| `premium-store` | PremiumStoreHub | Pending |
| `blind-boxes` | BlindBoxStore | Pending |
| `blind-boxes/analytics` | BlindBoxAnalytics | Pending |
| `blind-boxes/inventory` | BlindBoxInventory | Pending |
| `family/child/:childId` | ChildDetail | Pending |
| `family/timeline` | FamilyTimeline | Pending |
| `buy-character-slot` | BuyCharacterSlot | Pending |
| `characters` | Characters | Pending |
| `characters/new` | CreateCharacter | Pending |
| `slot-purchase-success` | SlotPurchaseSuccess | Pending |
| `onboarding` | Onboarding | Pending |
| `band` | BandManager | Pending |
| `band/overview` | PreserveQueryRedirect | Pending |
| `band/members` | BandManager | Pending |
| `band/fame` | BandManager | Pending |
| `band/repertoire` | BandManager | Pending |
| `band/history` | BandManager | Pending |
| `band/finances` | BandManager | Pending |
| `band/chemistry` | BandManager | Pending |
| `band/settings` | BandManager | Pending |
| `band/rehearsals` | PreserveQueryRedirect | Pending |
| `band/setlists` | PreserveQueryRedirect | Pending |
| `band/gigs` | PreserveQueryRedirect | Pending |
| `band/tours` | PreserveQueryRedirect | Pending |
| `band/equipment` | PreserveQueryRedirect | Pending |
| `bands/:bandId/management` | BandManagementPage | Pending |
| `bands/:bandId/chemistry` | BandChemistry | Pending |
| `bands/:bandId/manage/roles` | BandManagementPage | Pending |
| `bands/:bandId/recruitment` | BandRecruitmentManagement | Pending |
| `bands/:bandId/recruitment/new` | BandRecruitmentManagement | Pending |
| `bands/:bandId/governance` | BandGovernanceDashboard | Pending |
| `bands/:bandId/agreements` | BandAgreementsDashboard | Pending |
| `bands/:bandId/agreements/new` | NewBandAgreementPage | Pending |
| `bands/:bandId/leave` | BandLeavePage | Pending |
| `bands/:bandId/governance/proposals/new` | NewBandProposalPage | Pending |
| `bands/:bandId/governance/proposals/:proposalId` | BandProposalDetailPage | Pending |
| `gigs` | GigBooking | Pending |
| `jams` | JamSessions | Pending |
| `gigs/perform/:gigId` | PerformGig | Pending |
| `gigs/live` | LiveGigs | Pending |
| `busking` | Busking | Pending |
| `song-manager` | SongManager | Pending |
| `cover-songs` | CoverSongs | Pending |
| `music/overview` | PreserveQueryRedirect | Pending |
| `music/songs` | PreserveQueryRedirect | Pending |
| `music/songwriting` | PreserveQueryRedirect | Pending |
| `music/practice` | PreserveQueryRedirect | Pending |
| `music/rehearsals` | PreserveQueryRedirect | Pending |
| `music/jam-sessions` | PreserveQueryRedirect | Pending |
| `music/recording` | PreserveQueryRedirect | Pending |
| `music/releases` | PreserveQueryRedirect | Pending |
| `music/setlists` | PreserveQueryRedirect | Pending |
| `streaming-platforms` | StreamingPlatforms | Pending |
| `streaming/:platformId` | StreamingPlatformDetail | Pending |
| `advisor` | AdvisorPage | Pending |
| `competitive-charts` | CompetitiveCharts | Pending |
| `country-charts` | CountryCharts | Pending |
| `schedule` | Schedule | Pending |
| `schedule/overview` | PreserveQueryRedirect | Pending |
| `schedule/today` | Schedule | Pending |
| `schedule/week` | Schedule | Pending |
| `schedule/calendar` | Schedule | Pending |
| `schedule/current` | Schedule | Pending |
| `schedule/book` | Schedule | Pending |
| `schedule/upcoming` | Schedule | Pending |
| `schedule/history` | Schedule | Pending |
| `booking/education` | EducationBooking | Pending |
| `booking/performance` | PerformanceBooking | Pending |
| `booking/work` | WorkBooking | Pending |
| `booking/songwriting` | SongwritingBooking | Pending |
| `world-pulse` | WorldPulsePage | Pending |
| `gettit` | Gettit | Pending |
| `community/feed` | Navigate | Pending |
| `gig-booking` | GigBooking | Pending |
| `jam-sessions` | JamSessions | Pending |
| `rehearsals` | Rehearsals | Pending |
| `open-mic` | OpenMicNights | Pending |
| `battle-of-the-bands` | BattleOfTheBands | Pending |
| `open-mic/perform/:performanceId` | PerformOpenMic | Pending |
| `major-events` | MajorEvents | Pending |
| `major-events/perform/:performanceId` | PerformMajorEvent | Pending |
| `band-riders` | BandRiders | Pending |
| `radio` | Navigate | Pending |
| `radio-stations` | Navigate | Pending |
| `media/radio` | RadioBrowser | Pending |
| `radio/:stationId` | RadioStationDetail | Pending |
| `music-videos` | MusicVideos | Pending |
| `media/tv-shows` | TVShowsBrowser | Pending |
| `media/newspapers` | NewspapersBrowser | Pending |
| `media/newspapers/:id` | NewspaperDetail | Pending |
| `media/magazines` | MagazinesBrowser | Pending |
| `media/magazines/:id` | MagazineDetail | Pending |
| `media/podcasts` | PodcastsBrowser | Pending |
| `media/podcasts/:id` | PodcastDetail | Pending |
| `media/films` | FilmsBrowser | Pending |
| `media/films/:id` | FilmDetail | Pending |
| `acting` | ActingCareer | Pending |
| `media/acting` | ActingCareer | Pending |
| `media/websites` | WebsitesBrowser | Pending |
| `media/self-promotion` | SelfPromotionBrowser | Pending |
| `media/pr-history` | PRSubmissionsHistory | Pending |
| `world` | PreserveQueryRedirect | Pending |
| `world/overview` | PreserveQueryRedirect | Pending |
| `world/current-city` | CurrentCityRedirect | Pending |
| `world/travel` | PreserveQueryRedirect | Pending |
| `world/cities` | PreserveQueryRedirect | Pending |
| `world/cities/:cityId` | City | Pending |
| `world/treasuries` | PreserveQueryRedirect | Pending |
| `world/venues` | PreserveQueryRedirect | Pending |
| `world/studios` | PreserveQueryRedirect | Pending |
| `world/companies` | PreserveQueryRedirect | Pending |
| `world/events` | PreserveQueryRedirect | Pending |
| `world/pulse` | PreserveQueryRedirect | Pending |
| `world/leaderboards` | PreserveQueryRedirect | Pending |
| `cities` | WorldEnvironment | Pending |
| `cities/treasury` | CitiesTreasury | Pending |
| `cities/:cityId` | City | Pending |
| `cities/:cityId/scene-challenges` | CitySceneChallenges | Pending |
| `cities/:cityId/election` | CityElection | Pending |
| `cities/:cityId/mayor-dashboard` | MayorDashboard | Pending |
| `world-parliament` | WorldParliament | Pending |
| `political-party` | PoliticalParty | Pending |
| `political-party/standings` | PartyStandings | Pending |
| `politics-career` | PoliticsCareer | Pending |
| `setlists` | SetlistManager | Pending |
| `travel` | Travel | Pending |
| `band-vehicles` | BandVehicles | Pending |
| `relationships` | PreserveQueryRedirect | Pending |
| `public-relations` | PublicRelations | Pending |
| `pr` | PublicRelations | Pending |
| `legacy` | Legacy | Pending |
| `journal` | Journal | Pending |
| `version-history` | VersionHistory | Pending |
| `donation-success` | DonationSuccess | Pending |
| `business` | BusinessOverview | Pending |
| `business/overview` | PreserveQueryRedirect | Pending |
| `business/companies` | MyCompanies | Pending |
| `business/staff` | PreserveQueryRedirect | Pending |
| `business/recruitment` | Navigate | Pending |
| `business/job-adverts` | Navigate | Pending |
| `business/finances` | Navigate | Pending |
| `business/advertising` | PreserveQueryRedirect | Pending |
| `business/labels` | PreserveQueryRedirect | Pending |
| `business/reports` | Navigate | Pending |
| `career` | CareerOverviewPage | Pending |
| `career/overview` | PreserveQueryRedirect | Pending |
| `career/employment` | Employment | Pending |
| `career/finances` | PreserveQueryRedirect | Pending |
| `career/fame` | PreserveQueryRedirect | Pending |
| `career/charts` | PreserveQueryRedirect | Pending |
| `career/awards` | Awards | Pending |
| `career/achievements` | AchievementsProgress | Pending |
| `achievements` | AchievementsProgress | Pending |
| `career/discography` | PreserveQueryRedirect | Pending |
| `career/history` | PreserveQueryRedirect | Pending |
| `my-companies` | MyCompanies | Pending |
| `companies/festivals/:festivalCompanyId/setup` | LegacyFestivalSetupRedirect | Pending |
| `festival-opportunities` | FestivalArtistOpportunitiesPage | Pending |
| `venues` | VenueManagement | Pending |
| `festivals` | PreserveQueryRedirect | Pending |
| `festivals/marketplace` | PreserveQueryRedirect | Pending |
| `festivals/directory` | PreserveQueryRedirect | Pending |
| `festivals/results` | FestivalLegacyPage | Pending |
| `festivals/results/:resultId` | FestivalLegacyPage | Pending |
| `festivals/history` | FestivalLegacyPage | Pending |
| `festivals/awards` | FestivalLegacyPage | Pending |
| `festivals/hall-of-fame` | FestivalLegacyPage | Pending |
| `festivals/records` | FestivalLegacyPage | Pending |
| `festivals/statistics` | FestivalLegacyPage | Pending |
| `festivals/:festivalId` | LegacyFestivalRedirect | Pending |
| `festivals/simulation` | PreserveQueryRedirect | Pending |
| `festivals/perform/:participationId` | PreserveQueryRedirect | Pending |
| `festivals/:festivalId/manage` | LegacyFestivalRedirect | Pending |
| `festivals/:festivalId/manage/editions/:editionId` | LegacyFestivalRedirect | Pending |
| `festivals/sessions/:sessionId` | PreserveQueryRedirect | Pending |
| `festivals/:festivalId/calendar` | LegacyFestivalRedirect | Pending |
| `festivals/:festivalId/run` | LegacyFestivalRedirect | Pending |
| `awards` | Awards | Pending |
| `chemistry` | BandChemistry | Pending |
| `bands/finder` | BandFinder | Pending |
| `stage-setup` | StageSetup | Pending |
| `stage-equipment` | StageEquipmentSystem | Pending |
| `band-crew` | BandCrewManagement | Pending |
| `finances` | Finances | Pending |
| `finance/banking` | Banking | Pending |
| `finance/properties` | PropertyHub | Pending |
| `finance/properties/:propertyId` | PropertyDetailPage | Pending |
| `finance/properties/:propertyId/mortgage` | MortgageApplicationPage | Pending |
| `finance/mortgage-applications/:applicationId` | MortgageApplicationResultPage | Pending |
| `finance/mortgage-offers/:offerId` | MortgageOfferPage | Pending |
| `finance/mortgages` | MortgagesPage | Pending |
| `finance/mortgages/:mortgageId` | MortgageDashboardPage | Pending |
| `finance/banking/apply` | BankingApply | Pending |
| `finance/banking/loans/:loanId` | BankingLoanDetail | Pending |
| `sponsorships` | Sponsorships | Pending |
| `gear` | Gear | Pending |
| `education` | Education | Pending |
| `teaching` | Teaching | Pending |
| `songwriting` | Songwriting | Pending |
| `stage-practice` | StagePractice | Pending |
| `song-market` | SongMarket | Pending |
| `song-rankings` | SongRankings | Pending |
| `recording-studio` | RecordingStudio | Pending |
| `release-manager` | ReleaseManager | Pending |
| `music-hub` | PreserveQueryRedirect | Pending |
| `music` | MusicOverview | Pending |
| `music-studio` | MusicStudio | Pending |
| `skills` | SkillsPage | Pending |
| `prison` | Prison | Pending |
| `jobs` | Jobs | Pending |
| `release/:id` | ReleaseDetail | Pending |
| `twaater` | Twaater | Pending |
| `social/overview` | PreserveQueryRedirect | Pending |
| `social/friends` | FriendsPage | Pending |
| `social/players` | PlayersBrowser | Pending |
| `social/players/discover` | PlayerDiscovery | Pending |
| `social/messages` | SocialHubUnified | Pending |
| `social/invitations` | SocialHubUnified | Pending |
| `social/referrals` | SocialHubUnified | Pending |
| `social/contracts` | SocialHubUnified | Pending |
| `social/activities` | SocialActivities | Pending |
| `social/activities/new` | NewSocialActivity | Pending |
| `social/activities/:activityId` | SocialActivityDetail | Pending |
| `social/recruitment` | BandRecruitmentDiscovery | Pending |
| `social/share-studio` | ShareStudio | Pending |
| `social/roleplay` | RoleplayHub | Pending |
| `social/twaater` | PreserveQueryRedirect | Pending |
| `twaater/notifications` | TwaaterNotifications | Pending |
| `twaater/analytics` | TwaaterAnalytics | Pending |
| `twaater/tag/:hashtag` | TwaaterHashtagView | Pending |
| `twaater/twaat/:twaatId` | TwaaterTwaatView | Pending |
| `twaater/messages` | TwaaterMessagesPage | Pending |
| `twaater/:handle` | TwaaterProfileView | Pending |
| `events/eurovision` | EurovisionPage | Pending |
| `events/narratives/:storyId` | NarrativeStoryPage | Pending |
| `employment` | Employment | Pending |
| `inventory` | InventoryManager | Pending |
| `players/search` | PreserveQueryRedirect | Pending |
| `community/friends` | PreserveQueryRedirect | Pending |
| `settings/privacy/blocked-players` | BlockedPlayersPage | Pending |
| `settings/safety/reports` | MyReportsPage | Pending |
| `community/players` | PreserveQueryRedirect | Pending |
| `community/bands/recruitment` | PreserveQueryRedirect | Pending |
| `community/invitations` | PreserveQueryRedirect | Pending |
| `player/:playerId` | PlayerProfile | Pending |
| `players/:playerId` | PlayerProfile | Pending |
| `bands/browse` | BandBrowser | Pending |
| `bands/search` | BandSearch | Pending |
| `band-rankings` | BandRankings | Pending |
| `band-fame-map` | BandFameMap | Pending |
| `band/:bandId` | BandProfile | Pending |
| `merchandise` | Merchandise | Pending |
| `avatar-designer` | AvatarDesigner | Pending |
| `skin-store` | SkinStore | Pending |
| `labels` | RecordLabel | Pending |
| `labels/:labelId/manage` | LabelManagement | Pending |
| `world-companies` | WorldCompanies | Pending |
| `companies/directory` | WorldCompanies | Pending |
| `security-firm/:companyId` | SecurityFirmManagement | Pending |
| `merch-factory/:companyId` | MerchFactoryManagement | Pending |
| `logistics-company/:companyId` | LogisticsCompanyManagement | Pending |
| `venue-business/:venueId` | VenueBusinessManagement | Pending |
| `rehearsal-studio-business/:studioId` | RehearsalStudioBusinessManagement | Pending |
| `recording-studio-business/:studioId` | RecordingStudioBusinessManagement | Pending |
| `lottery` | Lottery | Pending |
| `housing` | Housing | Pending |
| `personal-vehicles` | PersonalVehicles | Pending |
| `casino` | CasinoLobby | Pending |
| `casino/blackjack` | CasinoBlackjack | Pending |
| `casino/roulette` | CasinoRoulette | Pending |
| `casino/slots` | CasinoSlots | Pending |
| `hub/character` | CharacterHub | Pending |
| `hub/music` | PreserveQueryRedirect | Pending |
| `hub/band-live` | BandLiveHub | Pending |
| `hub/career-business` | PreserveQueryRedirect | Pending |
| `social` | SocialHubUnified | Pending |
| `landmarks` | CityLandmarks | Pending |
| `hub` | Navigate | Pending |
| `hub/world` | PreserveQueryRedirect | Pending |
| `hub/social` | PreserveQueryRedirect | Pending |
| `media` | MediaHub | Pending |
| `hub/media` | PreserveQueryRedirect | Pending |
| `hub/band` | Navigate | Pending |
| `hub/live` | Navigate | Pending |
| `hub/events` | Navigate | Pending |
| `hub/world-social` | PreserveQueryRedirect | Pending |
| `hub/career` | PreserveQueryRedirect | Pending |
| `hub/commerce` | PreserveQueryRedirect | Pending |
| `modeling` | Modeling | Pending |
| `luthier` | LuthierCareer | Pending |
| `cooking` | CookingCareer | Pending |
| `producer-career` | ProducerCareer | Pending |
| `clothing-designer` | ClothingDesigner | Pending |
| `clothing-shop` | ClothingShop | Pending |
| `record-label` | Navigate | Pending |
| `gigs/advanced/:gigId` | AdvancedGigSystem | Pending |
| `university/:id` | UniversityDetail | Pending |
| `performance/gig/:gigId` | PerformGig | Pending |
| `world-map` | WorldMap | Pending |
| `nightclubs` | NightclubHub | Pending |
| `nightclub/:clubId` | NightClubDetail | Pending |
| `nightclub-management` | NightclubManagement | Pending |
| `crafting` | CraftingWorkshop | Pending |
| `tattoo-parlour` | TattooParlour | Pending |
| `gear-shop` | EnhancedEquipmentStore | Pending |
| `statistics` | PlayerStatistics | Pending |
| `progression` | ProgressionPanel | Pending |
| `hall-of-immortals` | HallOfImmortals | Pending |
| `my-character` | MyCharacterEdit | Pending |
| `my-character/edit` | MyCharacterEdit | Pending |
| `gear-history/:kind/:id` | GearHistoryPublic | Pending |
