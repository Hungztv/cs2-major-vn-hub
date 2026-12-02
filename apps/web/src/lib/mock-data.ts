import type {
  Caster,
  Match,
  MatchStream,
  MatchWithRelations,
  PlayoffsBracket,
  PlayoffsSlot,
  StreamWithCaster,
  SwissStandingEntry,
  Team,
  Tournament,
} from "@/types/database";

const BASE_CREATED_AT = "2026-11-28T08:00:00Z";

export const MOCK_TOURNAMENT: Tournament = {
  id: "11111111-1111-4111-8111-111111111101",
  slug: "pgl-major-singapore-2026",
  name: "PGL Major Singapore 2026",
  short_name: "Singapore Major 2026",
  tier: "major",
  location: "Singapore Indoor Stadium",
  organizer: "PGL",
  current_stage: "Stage 3 (Swiss)",
  status: "ongoing",
  start_at: "2026-12-01T04:00:00Z",
  end_at: "2026-12-13T15:00:00Z",
  logo_url: null,
  pandascore_id: 202601,
  liquipedia_page: "PGL/2026/Singapore",
  source_attribution: "PandaScore / Liquipedia (CC-BY-SA 3.0)",
  created_at: BASE_CREATED_AT,
  updated_at: "2026-12-02T16:15:00Z",
};

/** Visual accent colors for crisp SVG monogram emblems (no unauthorized image hotlinks). */
export const TEAM_BRAND_COLORS: Readonly<
  Record<string, { bg: string; fg: string; ring: string }>
> = {
  NAVI: { bg: "#292308", fg: "#facc15", ring: "#eab308" },
  VIT: { bg: "#26230d", fg: "#fde047", ring: "#ca8a04" },
  TS: { bg: "#1c222d", fg: "#e2e8f0", ring: "#64748b" },
  FLC: { bg: "#0d261d", fg: "#34d399", ring: "#10b981" },
  G2: { bg: "#2b1317", fg: "#f87171", ring: "#dc2626" },
  MOUZ: { bg: "#2a1215", fg: "#fb7185", ring: "#e11d48" },
  FUR: { bg: "#171d29", fg: "#93c5fd", ring: "#3b82f6" },
  AST: { bg: "#2b1116", fg: "#fca5a5", ring: "#ef4444" },
};

export const MOCK_TEAMS: readonly Team[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    slug: "natus-vincere",
    name: "Natus Vincere",
    acronym: "NAVI",
    country_code: "UA",
    region: "Europe",
    logo_url: null,
    pandascore_id: 3216,
    liquipedia_slug: "Natus_Vincere",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    slug: "team-vitality",
    name: "Team Vitality",
    acronym: "VIT",
    country_code: "FR",
    region: "Europe",
    logo_url: null,
    pandascore_id: 3455,
    liquipedia_slug: "Team_Vitality",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    slug: "team-spirit",
    name: "Team Spirit",
    acronym: "TS",
    country_code: "RU",
    region: "Europe",
    logo_url: null,
    pandascore_id: 124523,
    liquipedia_slug: "Team_Spirit",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222204",
    slug: "team-falcons",
    name: "Team Falcons",
    acronym: "FLC",
    country_code: "SA",
    region: "Europe",
    logo_url: null,
    pandascore_id: 130342,
    liquipedia_slug: "Team_Falcons",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222205",
    slug: "g2-esports",
    name: "G2 Esports",
    acronym: "G2",
    country_code: "DE",
    region: "Europe",
    logo_url: null,
    pandascore_id: 3210,
    liquipedia_slug: "G2_Esports",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222206",
    slug: "mouz",
    name: "MOUZ",
    acronym: "MOUZ",
    country_code: "DE",
    region: "Europe",
    logo_url: null,
    pandascore_id: 3240,
    liquipedia_slug: "MOUZ",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222207",
    slug: "furia",
    name: "FURIA",
    acronym: "FUR",
    country_code: "BR",
    region: "Americas",
    logo_url: null,
    pandascore_id: 124530,
    liquipedia_slug: "FURIA",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "22222222-2222-4222-8222-222222222208",
    slug: "astralis",
    name: "Astralis",
    acronym: "AST",
    country_code: "DK",
    region: "Europe",
    logo_url: null,
    pandascore_id: 3209,
    liquipedia_slug: "Astralis",
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
];

export const MOCK_CASTERS: readonly Caster[] = [
  {
    id: "44444444-4444-4444-8444-444444444401",
    name: "500Bros CS2 (Tiếng Việt)",
    slug: "500bros-cs2-vn",
    platform: "youtube",
    language: "vi",
    channel_id: "UC500BrosCS2VN",
    channel_handle: "@500BrosCS2",
    channel_url: "https://www.youtube.com/@500BrosCS2",
    youtube_uploads_playlist_id: "UU500BrosCS2VN",
    avatar_url: null,
    is_official: false,
    is_active: true,
    priority: 10,
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "44444444-4444-4444-8444-444444444402",
    name: "Lão Hạc & Minh Khôi CS2",
    slug: "lao-hac-minh-khoi-vn",
    platform: "youtube",
    language: "vi",
    channel_id: "UCLaoHacCS2VN",
    channel_handle: "@LaoHacCS2VN",
    channel_url: "https://www.youtube.com/@LaoHacCS2VN",
    youtube_uploads_playlist_id: "UULaoHacCS2VN",
    avatar_url: null,
    is_official: false,
    is_active: true,
    priority: 20,
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "44444444-4444-4444-8444-444444444403",
    name: "PGL Official (Twitch A)",
    slug: "pgl-official-twitch",
    platform: "twitch",
    language: "en",
    channel_id: "pgl",
    channel_handle: "pgl",
    channel_url: "https://www.twitch.tv/pgl",
    youtube_uploads_playlist_id: null,
    avatar_url: null,
    is_official: true,
    is_active: true,
    priority: 50,
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
  {
    id: "44444444-4444-4444-8444-444444444404",
    name: "PGL Official (YouTube 4K)",
    slug: "pgl-official-youtube",
    platform: "youtube",
    language: "en",
    channel_id: "UC2PGLOfficial",
    channel_handle: "@PGL",
    channel_url: "https://www.youtube.com/@PGL",
    youtube_uploads_playlist_id: "UU2PGLOfficial",
    avatar_url: null,
    is_official: true,
    is_active: true,
    priority: 60,
    created_at: BASE_CREATED_AT,
    updated_at: BASE_CREATED_AT,
  },
];

const TEAM_IDS = {
  NAVI: MOCK_TEAMS[0]!.id,
  VIT: MOCK_TEAMS[1]!.id,
  TS: MOCK_TEAMS[2]!.id,
  FLC: MOCK_TEAMS[3]!.id,
  G2: MOCK_TEAMS[4]!.id,
  MOUZ: MOCK_TEAMS[5]!.id,
  FUR: MOCK_TEAMS[6]!.id,
  AST: MOCK_TEAMS[7]!.id,
} as const;

const CASTER_IDS = {
  VN_500BROS: MOCK_CASTERS[0]!.id,
  VN_LAOHAC: MOCK_CASTERS[1]!.id,
  PGL_TWITCH: MOCK_CASTERS[2]!.id,
  PGL_YT: MOCK_CASTERS[3]!.id,
} as const;

export const MOCK_MATCHES: readonly Match[] = [
  // LIVE 1: Advancement BO3 (2-1)
  {
    id: "33333333-3333-4333-8333-333333333301",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.NAVI,
    team_b_id: TEAM_IDS.MOUZ,
    winner_id: null,
    slug: "navi-vs-mouz-stage3-2-1",
    stage: "elimination",
    round_label: "Tranh vé đi tiếp",
    swiss_record: "2-1",
    best_of: 3,
    status: "live",
    scheduled_at: "2026-12-02T15:00:00Z", // 22:00 GMT+7
    started_at: "2026-12-02T15:08:00Z",
    finished_at: null,
    team_a_score: 1,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_mirage",
        team_a_rounds: 13,
        team_b_rounds: 9,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_nuke",
        team_a_rounds: 9,
        team_b_rounds: 7,
        status: "live",
      },
      {
        map_number: 3,
        map_name: "de_ancient",
        team_a_rounds: 0,
        team_b_rounds: 0,
        status: "scheduled",
      },
    ],
    is_featured: true,
    pandascore_id: 990001,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  // LIVE 2: Elimination BO3 (1-2)
  {
    id: "33333333-3333-4333-8333-333333333302",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.G2,
    team_b_id: TEAM_IDS.FLC,
    winner_id: null,
    slug: "g2-vs-falcons-stage3-1-2",
    stage: "elimination",
    round_label: "Trận sinh tử",
    swiss_record: "1-2",
    best_of: 3,
    status: "live",
    scheduled_at: "2026-12-02T15:30:00Z", // 22:30 GMT+7
    started_at: "2026-12-02T15:36:00Z",
    finished_at: null,
    team_a_score: 0,
    team_b_score: 1,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_inferno",
        team_a_rounds: 11,
        team_b_rounds: 13,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_anubis",
        team_a_rounds: 10,
        team_b_rounds: 8,
        status: "live",
      },
      {
        map_number: 3,
        map_name: "de_dust2",
        team_a_rounds: 0,
        team_b_rounds: 0,
        status: "scheduled",
      },
    ],
    is_featured: true,
    pandascore_id: 990002,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:30Z",
  },
  // UPCOMING 1: Seeding / Top Clash BO3 (tonight)
  {
    id: "33333333-3333-4333-8333-333333333303",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.VIT,
    team_b_id: TEAM_IDS.TS,
    winner_id: null,
    slug: "vitality-vs-spirit-seeding-bo3",
    stage: "elimination",
    round_label: "Phân hạt giống 3-0",
    swiss_record: "3-0",
    best_of: 3,
    status: "scheduled",
    scheduled_at: "2026-12-02T17:30:00Z", // 00:30 GMT+7 (03/12)
    started_at: null,
    finished_at: null,
    team_a_score: 0,
    team_b_score: 0,
    map_scores: [],
    is_featured: true,
    pandascore_id: 990003,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:00:00Z",
  },
  // UPCOMING 2: Stage 3 Decider BO3 (tomorrow afternoon VN)
  {
    id: "33333333-3333-4333-8333-333333333304",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.MOUZ,
    team_b_id: TEAM_IDS.G2,
    winner_id: null,
    slug: "mouz-vs-g2-stage3-decider",
    stage: "elimination",
    round_label: "Trận sinh tử",
    swiss_record: "2-2",
    best_of: 3,
    status: "scheduled",
    scheduled_at: "2026-12-03T10:00:00Z", // 17:00 GMT+7 (03/12)
    started_at: null,
    finished_at: null,
    team_a_score: 0,
    team_b_score: 0,
    map_scores: [],
    is_featured: false,
    pandascore_id: 990004,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:00:00Z",
  },
  // FINISHED 1: Vitality qualifies 3-0 (BO3)
  {
    id: "33333333-3333-4333-8333-333333333305",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.VIT,
    team_b_id: TEAM_IDS.MOUZ,
    winner_id: TEAM_IDS.VIT,
    slug: "vitality-vs-mouz-stage3-2-0",
    stage: "elimination",
    round_label: "Tranh vé đi tiếp",
    swiss_record: "2-0",
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-02T10:00:00Z", // 17:00 GMT+7
    started_at: "2026-12-02T10:05:00Z",
    finished_at: "2026-12-02T12:12:00Z",
    team_a_score: 2,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_mirage",
        team_a_rounds: 13,
        team_b_rounds: 7,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_dust2",
        team_a_rounds: 13,
        team_b_rounds: 8,
        status: "finished",
      },
    ],
    is_featured: false,
    pandascore_id: 990005,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T12:15:00Z",
  },
  // FINISHED 2: Spirit qualifies 3-0 over NAVI (BO3)
  {
    id: "33333333-3333-4333-8333-333333333306",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.TS,
    team_b_id: TEAM_IDS.NAVI,
    winner_id: TEAM_IDS.TS,
    slug: "spirit-vs-navi-stage3-2-0",
    stage: "elimination",
    round_label: "Tranh vé đi tiếp",
    swiss_record: "2-0",
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-02T12:30:00Z", // 19:30 GMT+7
    started_at: "2026-12-02T12:35:00Z",
    finished_at: "2026-12-02T14:52:00Z",
    team_a_score: 2,
    team_b_score: 1,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_anubis",
        team_a_rounds: 13,
        team_b_rounds: 10,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_ancient",
        team_a_rounds: 9,
        team_b_rounds: 13,
        status: "finished",
      },
      {
        map_number: 3,
        map_name: "de_nuke",
        team_a_rounds: 13,
        team_b_rounds: 8,
        status: "finished",
      },
    ],
    is_featured: false,
    pandascore_id: 990006,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T14:55:00Z",
  },
  // FINISHED 3: Falcons eliminates FURIA (0-2 Elimination BO3)
  {
    id: "33333333-3333-4333-8333-333333333307",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.FLC,
    team_b_id: TEAM_IDS.FUR,
    winner_id: TEAM_IDS.FLC,
    slug: "falcons-vs-furia-stage3-0-2",
    stage: "elimination",
    round_label: "Trận sinh tử",
    swiss_record: "0-2",
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-02T07:00:00Z", // 14:00 GMT+7
    started_at: "2026-12-02T07:04:00Z",
    finished_at: "2026-12-02T09:10:00Z",
    team_a_score: 2,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_inferno",
        team_a_rounds: 13,
        team_b_rounds: 6,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_mirage",
        team_a_rounds: 13,
        team_b_rounds: 9,
        status: "finished",
      },
    ],
    is_featured: false,
    pandascore_id: 990007,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T09:15:00Z",
  },
  // FINISHED 4: G2 eliminates Astralis (0-2 Elimination BO3)
  {
    id: "33333333-3333-4333-8333-333333333308",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.G2,
    team_b_id: TEAM_IDS.AST,
    winner_id: TEAM_IDS.G2,
    slug: "g2-vs-astralis-stage3-0-2",
    stage: "elimination",
    round_label: "Trận sinh tử",
    swiss_record: "0-2",
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-02T05:00:00Z", // 12:00 GMT+7
    started_at: "2026-12-02T05:03:00Z",
    finished_at: "2026-12-02T06:48:00Z",
    team_a_score: 2,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_nuke",
        team_a_rounds: 13,
        team_b_rounds: 5,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_ancient",
        team_a_rounds: 13,
        team_b_rounds: 7,
        status: "finished",
      },
    ],
    is_featured: false,
    pandascore_id: 990008,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T06:52:00Z",
  },
  // FINISHED 5: Round 2 BO1 Showcase
  {
    id: "33333333-3333-4333-8333-333333333309",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.NAVI,
    team_b_id: TEAM_IDS.FUR,
    winner_id: TEAM_IDS.NAVI,
    slug: "navi-vs-furia-stage3-round2-bo1",
    stage: "elimination",
    round_label: "Vòng 2 Swiss",
    swiss_record: "1-0",
    best_of: 1,
    status: "finished",
    scheduled_at: "2026-12-01T13:00:00Z", // 20:00 GMT+7 (01/12)
    started_at: "2026-12-01T13:04:00Z",
    finished_at: "2026-12-01T13:54:00Z",
    team_a_score: 1,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_mirage",
        team_a_rounds: 13,
        team_b_rounds: 9,
        status: "finished",
      },
    ],
    is_featured: false,
    pandascore_id: 990009,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-01T13:58:00Z",
  },
];

export const MOCK_STREAMS: readonly MatchStream[] = [
  // Streams for LIVE Match 1: NAVI vs MOUZ
  {
    id: "55555555-5555-4555-8555-555555555501",
    match_id: MOCK_MATCHES[0]!.id,
    caster_id: CASTER_IDS.VN_500BROS,
    platform: "youtube",
    external_stream_id: "jfKfPfyJRdk",
    title: "[TRỰC TIẾP] NAVI vs MOUZ (BO3) | Tranh vé Playoffs — PGL Major Singapore 2026",
    stream_url: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
    embed_url: "https://www.youtube.com/embed/jfKfPfyJRdk",
    is_embeddable: true,
    status: "live",
    viewer_count: 28400,
    scheduled_start_at: "2026-12-02T14:50:00Z",
    started_at: "2026-12-02T14:55:00Z",
    match_confidence: 0.99,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555502",
    match_id: MOCK_MATCHES[0]!.id,
    caster_id: CASTER_IDS.VN_LAOHAC,
    platform: "youtube",
    external_stream_id: "5qap5aO4i9A",
    title: "CO-STREAM VN: NAVI vs MOUZ BO3 — Bình luận chiến thuật Stage 3",
    stream_url: "https://www.youtube.com/watch?v=5qap5aO4i9A",
    embed_url: "https://www.youtube.com/embed/5qap5aO4i9A",
    is_embeddable: false, // Demonstrates official Fallback Card when creator disables embedding
    status: "live",
    viewer_count: 9600,
    scheduled_start_at: "2026-12-02T14:55:00Z",
    started_at: "2026-12-02T15:00:00Z",
    match_confidence: 0.94,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555503",
    match_id: MOCK_MATCHES[0]!.id,
    caster_id: CASTER_IDS.PGL_TWITCH,
    platform: "twitch",
    external_stream_id: "pgl",
    title: "LIVE: NAVI vs MOUZ | PGL Major Singapore 2026 — Stage 3 (2-1 Pool)",
    stream_url: "https://www.twitch.tv/pgl",
    embed_url: "https://player.twitch.tv/?channel=pgl",
    is_embeddable: true,
    status: "live",
    viewer_count: 142800,
    scheduled_start_at: "2026-12-02T14:45:00Z",
    started_at: "2026-12-02T14:45:00Z",
    match_confidence: 1.0,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555504",
    match_id: MOCK_MATCHES[0]!.id,
    caster_id: CASTER_IDS.PGL_YT,
    platform: "youtube",
    external_stream_id: "4xDzrJKXOOY",
    title: "PGL Major Singapore 2026 — Main Stream A (4K 60fps)",
    stream_url: "https://www.youtube.com/watch?v=4xDzrJKXOOY",
    embed_url: "https://www.youtube.com/embed/4xDzrJKXOOY",
    is_embeddable: true,
    status: "live",
    viewer_count: 68200,
    scheduled_start_at: "2026-12-02T14:45:00Z",
    started_at: "2026-12-02T14:46:00Z",
    match_confidence: 1.0,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  // Streams for LIVE Match 2: G2 vs Falcons
  {
    id: "55555555-5555-4555-8555-555555555505",
    match_id: MOCK_MATCHES[1]!.id,
    caster_id: CASTER_IDS.VN_LAOHAC,
    platform: "youtube",
    external_stream_id: "DWcJFNfaw9c",
    title: "[TRỰC TIẾP] G2 vs Falcons — Trận sinh tử 1-2 | PGL Major Singapore",
    stream_url: "https://www.youtube.com/watch?v=DWcJFNfaw9c",
    embed_url: "https://www.youtube.com/embed/DWcJFNfaw9c",
    is_embeddable: true,
    status: "live",
    viewer_count: 15900,
    scheduled_start_at: "2026-12-02T15:20:00Z",
    started_at: "2026-12-02T15:25:00Z",
    match_confidence: 0.97,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555506",
    match_id: MOCK_MATCHES[1]!.id,
    caster_id: CASTER_IDS.PGL_TWITCH,
    platform: "twitch",
    external_stream_id: "pgl_cs2",
    title: "LIVE: G2 vs Falcons | Elimination Match (1-2) — PGL Stream B",
    stream_url: "https://www.twitch.tv/pgl_cs2",
    embed_url: "https://player.twitch.tv/?channel=pgl_cs2",
    is_embeddable: true,
    status: "live",
    viewer_count: 89300,
    scheduled_start_at: "2026-12-02T15:20:00Z",
    started_at: "2026-12-02T15:22:00Z",
    match_confidence: 0.99,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  // Streams for UPCOMING Match 3: Vitality vs Spirit
  {
    id: "55555555-5555-4555-8555-555555555507",
    match_id: MOCK_MATCHES[2]!.id,
    caster_id: CASTER_IDS.VN_500BROS,
    platform: "youtube",
    external_stream_id: "aqz-KE-bpKQ",
    title: "[SẮP CHIẾU] Vitality vs Spirit (BO3) — Đại chiến 3-0 | 00:30 GMT+7",
    stream_url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    embed_url: "https://www.youtube.com/embed/aqz-KE-bpKQ",
    is_embeddable: true,
    status: "upcoming",
    viewer_count: 1420,
    scheduled_start_at: "2026-12-02T17:20:00Z",
    started_at: null,
    match_confidence: 0.95,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555508",
    match_id: MOCK_MATCHES[2]!.id,
    caster_id: CASTER_IDS.PGL_YT,
    platform: "youtube",
    external_stream_id: "M7lc1UVf-VE",
    title: "UPCOMING: Team Vitality vs Team Spirit — PGL Major Singapore 2026",
    stream_url: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
    embed_url: "https://www.youtube.com/embed/M7lc1UVf-VE",
    is_embeddable: true,
    status: "upcoming",
    viewer_count: 3800,
    scheduled_start_at: "2026-12-02T17:25:00Z",
    started_at: null,
    match_confidence: 1.0,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  // Tournament-wide fallback streams (match_id: null) for VOD / finished matches
  {
    id: "55555555-5555-4555-8555-555555555509",
    match_id: null,
    caster_id: CASTER_IDS.VN_500BROS,
    platform: "youtube",
    external_stream_id: "jfKfPfyJRdk",
    title: "VOD / Phát lại Tiếng Việt — PGL Major Singapore 2026 Stage 3",
    stream_url: "https://www.youtube.com/@500BrosCS2/streams",
    embed_url: "https://www.youtube.com/embed/jfKfPfyJRdk",
    is_embeddable: true,
    status: "ended",
    viewer_count: 0,
    scheduled_start_at: null,
    started_at: "2026-12-02T05:00:00Z",
    match_confidence: 0.85,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
  {
    id: "55555555-5555-4555-8555-555555555510",
    match_id: null,
    caster_id: CASTER_IDS.PGL_TWITCH,
    platform: "twitch",
    external_stream_id: "pgl",
    title: "PGL Official Broadcast — Stage 3 VOD & Highlights",
    stream_url: "https://www.twitch.tv/pgl/videos",
    embed_url: "https://player.twitch.tv/?channel=pgl",
    is_embeddable: true,
    status: "ended",
    viewer_count: 0,
    scheduled_start_at: null,
    started_at: "2026-12-02T05:00:00Z",
    match_confidence: 0.9,
    last_checked_at: "2026-12-02T16:18:00Z",
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-02T16:18:00Z",
  },
];

/* O(1) lookup maps built once at module load */
const teamById = new Map<string, Team>(MOCK_TEAMS.map((t) => [t.id, t]));
const casterById = new Map<string, Caster>(MOCK_CASTERS.map((c) => [c.id, c]));

function hydrateStream(stream: MatchStream): StreamWithCaster | null {
  const caster = casterById.get(stream.caster_id);
  if (!caster) return null;
  return { ...stream, caster };
}

function sortStreams(streams: StreamWithCaster[]): StreamWithCaster[] {
  return [...streams].sort((a, b) => {
    // Vietnamese casters first
    if (a.caster.language !== b.caster.language) {
      return a.caster.language === "vi" ? -1 : 1;
    }
    // Lower priority number first
    if (a.caster.priority !== b.caster.priority) {
      return a.caster.priority - b.caster.priority;
    }
    return b.viewer_count - a.viewer_count;
  });
}

const fallbackStreams: StreamWithCaster[] = sortStreams(
  MOCK_STREAMS.filter((s) => s.match_id === null)
    .map(hydrateStream)
    .filter((s): s is StreamWithCaster => s !== null),
);

const streamsByMatchId = new Map<string, StreamWithCaster[]>();
for (const stream of MOCK_STREAMS) {
  if (!stream.match_id) continue;
  const hydrated = hydrateStream(stream);
  if (!hydrated) continue;
  const existing = streamsByMatchId.get(stream.match_id) ?? [];
  existing.push(hydrated);
  streamsByMatchId.set(stream.match_id, existing);
}

for (const [matchId, list] of streamsByMatchId.entries()) {
  streamsByMatchId.set(matchId, sortStreams(list));
}

export const MOCK_PLAYOFFS_MATCHES: readonly Match[] = [
  // Quarterfinal 1 (Finished: VIT 2-0 FUR)
  {
    id: "33333333-3333-4333-8333-333333333401",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.VIT,
    team_b_id: TEAM_IDS.FUR,
    winner_id: TEAM_IDS.VIT,
    slug: "playoffs-qf1-vitality-vs-furia",
    stage: "playoffs",
    round_label: "Tứ kết 1",
    swiss_record: null,
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-10T09:00:00Z", // 16:00 GMT+7 (10/12)
    started_at: "2026-12-10T09:05:00Z",
    finished_at: "2026-12-10T11:10:00Z",
    team_a_score: 2,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_mirage",
        team_a_rounds: 13,
        team_b_rounds: 8,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_dust2",
        team_a_rounds: 13,
        team_b_rounds: 10,
        status: "finished",
      },
    ],
    is_featured: true,
    pandascore_id: 991001,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-10T11:12:00Z",
  },
  // Quarterfinal 2 (Finished: NAVI 2-1 MOUZ)
  {
    id: "33333333-3333-4333-8333-333333333402",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.NAVI,
    team_b_id: TEAM_IDS.MOUZ,
    winner_id: TEAM_IDS.NAVI,
    slug: "playoffs-qf2-navi-vs-mouz",
    stage: "playoffs",
    round_label: "Tứ kết 2",
    swiss_record: null,
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-10T12:30:00Z", // 19:30 GMT+7 (10/12)
    started_at: "2026-12-10T12:36:00Z",
    finished_at: "2026-12-10T15:20:00Z",
    team_a_score: 2,
    team_b_score: 1,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_ancient",
        team_a_rounds: 13,
        team_b_rounds: 11,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_nuke",
        team_a_rounds: 9,
        team_b_rounds: 13,
        status: "finished",
      },
      {
        map_number: 3,
        map_name: "de_mirage",
        team_a_rounds: 13,
        team_b_rounds: 7,
        status: "finished",
      },
    ],
    is_featured: true,
    pandascore_id: 991002,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-10T15:25:00Z",
  },
  // Quarterfinal 3 (Finished: TS 2-0 G2)
  {
    id: "33333333-3333-4333-8333-333333333403",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.TS,
    team_b_id: TEAM_IDS.G2,
    winner_id: TEAM_IDS.TS,
    slug: "playoffs-qf3-spirit-vs-g2",
    stage: "playoffs",
    round_label: "Tứ kết 3",
    swiss_record: null,
    best_of: 3,
    status: "finished",
    scheduled_at: "2026-12-11T09:00:00Z", // 16:00 GMT+7 (11/12)
    started_at: "2026-12-11T09:04:00Z",
    finished_at: "2026-12-11T11:02:00Z",
    team_a_score: 2,
    team_b_score: 0,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_anubis",
        team_a_rounds: 13,
        team_b_rounds: 6,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_dust2",
        team_a_rounds: 13,
        team_b_rounds: 11,
        status: "finished",
      },
    ],
    is_featured: true,
    pandascore_id: 991003,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-11T11:05:00Z",
  },
  // Quarterfinal 4 (LIVE: FLC 1-1 AST)
  {
    id: "33333333-3333-4333-8333-333333333404",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.FLC,
    team_b_id: TEAM_IDS.AST,
    winner_id: null,
    slug: "playoffs-qf4-falcons-vs-astralis",
    stage: "playoffs",
    round_label: "Tứ kết 4",
    swiss_record: null,
    best_of: 3,
    status: "live",
    scheduled_at: "2026-12-11T12:30:00Z", // 19:30 GMT+7 (11/12)
    started_at: "2026-12-11T12:38:00Z",
    finished_at: null,
    team_a_score: 1,
    team_b_score: 1,
    map_scores: [
      {
        map_number: 1,
        map_name: "de_inferno",
        team_a_rounds: 13,
        team_b_rounds: 9,
        status: "finished",
      },
      {
        map_number: 2,
        map_name: "de_nuke",
        team_a_rounds: 10,
        team_b_rounds: 13,
        status: "finished",
      },
      {
        map_number: 3,
        map_name: "de_ancient",
        team_a_rounds: 8,
        team_b_rounds: 7,
        status: "live",
      },
    ],
    is_featured: true,
    pandascore_id: 991004,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-11T14:40:00Z",
  },
  // Semifinal 1 (Scheduled: VIT vs NAVI)
  {
    id: "33333333-3333-4333-8333-333333333405",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.VIT,
    team_b_id: TEAM_IDS.NAVI,
    winner_id: null,
    slug: "playoffs-sf1-vitality-vs-navi",
    stage: "playoffs",
    round_label: "Bán kết 1",
    swiss_record: null,
    best_of: 3,
    status: "scheduled",
    scheduled_at: "2026-12-12T09:30:00Z", // 16:30 GMT+7 (12/12)
    started_at: null,
    finished_at: null,
    team_a_score: 0,
    team_b_score: 0,
    map_scores: [],
    is_featured: true,
    pandascore_id: 991005,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-11T14:40:00Z",
  },
  // Semifinal 2 (Scheduled: TS vs Winner QF4)
  {
    id: "33333333-3333-4333-8333-333333333406",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: TEAM_IDS.TS,
    team_b_id: null,
    winner_id: null,
    slug: "playoffs-sf2-spirit-vs-tbd",
    stage: "playoffs",
    round_label: "Bán kết 2",
    swiss_record: null,
    best_of: 3,
    status: "scheduled",
    scheduled_at: "2026-12-12T13:00:00Z", // 20:00 GMT+7 (12/12)
    started_at: null,
    finished_at: null,
    team_a_score: 0,
    team_b_score: 0,
    map_scores: [],
    is_featured: true,
    pandascore_id: 991006,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-11T14:40:00Z",
  },
  // Grand Final (Scheduled: BO5)
  {
    id: "33333333-3333-4333-8333-333333333407",
    tournament_id: MOCK_TOURNAMENT.id,
    team_a_id: null,
    team_b_id: null,
    winner_id: null,
    slug: "playoffs-grand-final-singapore-2026",
    stage: "playoffs",
    round_label: "Chung kết tổng",
    swiss_record: null,
    best_of: 5,
    status: "scheduled",
    scheduled_at: "2026-12-13T11:00:00Z", // 18:00 GMT+7 (13/12)
    started_at: null,
    finished_at: null,
    team_a_score: 0,
    team_b_score: 0,
    map_scores: [],
    is_featured: true,
    pandascore_id: 991007,
    created_at: BASE_CREATED_AT,
    updated_at: "2026-12-11T14:40:00Z",
  },
];

function hydrateMockMatch(match: Match): MatchWithRelations {
  const specificStreams = streamsByMatchId.get(match.id);
  return {
    ...match,
    tournament: MOCK_TOURNAMENT,
    team_a: match.team_a_id ? (teamById.get(match.team_a_id) ?? null) : null,
    team_b: match.team_b_id ? (teamById.get(match.team_b_id) ?? null) : null,
    streams:
      specificStreams && specificStreams.length > 0
        ? specificStreams
        : fallbackStreams,
  };
}

export const HYDRATED_MATCHES: readonly MatchWithRelations[] =
  MOCK_MATCHES.map(hydrateMockMatch);

export const HYDRATED_PLAYOFFS_MATCHES: readonly MatchWithRelations[] =
  MOCK_PLAYOFFS_MATCHES.map(hydrateMockMatch);

const ALL_MOCK_HYDRATED_MATCHES: readonly MatchWithRelations[] = [
  ...HYDRATED_MATCHES,
  ...HYDRATED_PLAYOFFS_MATCHES,
];

const matchById = new Map<string, MatchWithRelations>(
  ALL_MOCK_HYDRATED_MATCHES.map((m) => [m.id, m]),
);
const matchBySlug = new Map<string, MatchWithRelations>(
  ALL_MOCK_HYDRATED_MATCHES.map((m) => [m.slug, m]),
);

export function getMatchByIdOrSlug(idOrSlug: string): MatchWithRelations | null {
  return matchById.get(idOrSlug) ?? matchBySlug.get(idOrSlug) ?? null;
}

const MOCK_QF_SLOTS: readonly PlayoffsSlot[] = [
  {
    slot_id: "QF1",
    round: "quarterfinals",
    label: "Tứ kết 1",
    match: HYDRATED_PLAYOFFS_MATCHES[0] ?? null,
  },
  {
    slot_id: "QF2",
    round: "quarterfinals",
    label: "Tứ kết 2",
    match: HYDRATED_PLAYOFFS_MATCHES[1] ?? null,
  },
  {
    slot_id: "QF3",
    round: "quarterfinals",
    label: "Tứ kết 3",
    match: HYDRATED_PLAYOFFS_MATCHES[2] ?? null,
  },
  {
    slot_id: "QF4",
    round: "quarterfinals",
    label: "Tứ kết 4",
    match: HYDRATED_PLAYOFFS_MATCHES[3] ?? null,
  },
];

const MOCK_SF_SLOTS: readonly PlayoffsSlot[] = [
  {
    slot_id: "SF1",
    round: "semifinals",
    label: "Bán kết 1",
    source_slot_ids: ["QF1", "QF2"],
    source_labels: ["Đội thắng Tứ kết 1", "Đội thắng Tứ kết 2"],
    match: HYDRATED_PLAYOFFS_MATCHES[4] ?? null,
  },
  {
    slot_id: "SF2",
    round: "semifinals",
    label: "Bán kết 2",
    source_slot_ids: ["QF3", "QF4"],
    source_labels: ["Đội thắng Tứ kết 3", "Đội thắng Tứ kết 4"],
    match: HYDRATED_PLAYOFFS_MATCHES[5] ?? null,
  },
];

const MOCK_GF_SLOT: PlayoffsSlot = {
  slot_id: "GF",
  round: "grand_final",
  label: "Chung kết tổng",
  source_slot_ids: ["SF1", "SF2"],
  source_labels: ["Đội thắng Bán kết 1", "Đội thắng Bán kết 2"],
  match: HYDRATED_PLAYOFFS_MATCHES[6] ?? null,
};

export const MOCK_PLAYOFFS_BRACKET: PlayoffsBracket = {
  quarterfinals: MOCK_QF_SLOTS,
  semifinals: MOCK_SF_SLOTS,
  grand_final: MOCK_GF_SLOT,
  champion_team: null,
};

export const MOCK_SWISS_STANDINGS: readonly SwissStandingEntry[] = [
  // 3-0 Qualified
  {
    team: MOCK_TEAMS[1]!, // Vitality
    bucket: "3-0",
    wins: 3,
    losses: 0,
    maps_won: 4,
    maps_lost: 0,
    round_diff: 24,
    buchholz: 3,
    status: "qualified",
    recent_opponents: [
      { opponent_acronym: "AST", result: "W", score: "13-6" },
      { opponent_acronym: "FLC", result: "W", score: "13-7" },
      { opponent_acronym: "MOUZ", result: "W", score: "2-0" },
    ],
  },
  {
    team: MOCK_TEAMS[2]!, // Spirit
    bucket: "3-0",
    wins: 3,
    losses: 0,
    maps_won: 4,
    maps_lost: 1,
    round_diff: 19,
    buchholz: 2,
    status: "qualified",
    recent_opponents: [
      { opponent_acronym: "FUR", result: "W", score: "13-5" },
      { opponent_acronym: "G2", result: "W", score: "13-9" },
      { opponent_acronym: "NAVI", result: "W", score: "2-1" },
    ],
  },
  // 2-1 Contending (Advancement Pool)
  {
    team: MOCK_TEAMS[0]!, // NAVI
    bucket: "2-1",
    wins: 2,
    losses: 1,
    maps_won: 3,
    maps_lost: 2,
    round_diff: 9,
    buchholz: 1,
    status: "contending",
    recent_opponents: [
      { opponent_acronym: "G2", result: "W", score: "13-8" },
      { opponent_acronym: "FUR", result: "W", score: "13-9" },
      { opponent_acronym: "TS", result: "L", score: "1-2" },
    ],
  },
  {
    team: MOCK_TEAMS[5]!, // MOUZ
    bucket: "2-1",
    wins: 2,
    losses: 1,
    maps_won: 2,
    maps_lost: 2,
    round_diff: 6,
    buchholz: 0,
    status: "contending",
    recent_opponents: [
      { opponent_acronym: "FLC", result: "W", score: "13-7" },
      { opponent_acronym: "AST", result: "W", score: "13-8" },
      { opponent_acronym: "VIT", result: "L", score: "0-2" },
    ],
  },
  // 1-2 Elimination Pool
  {
    team: MOCK_TEAMS[4]!, // G2
    bucket: "1-2",
    wins: 1,
    losses: 2,
    maps_won: 2,
    maps_lost: 2,
    round_diff: -4,
    buchholz: 1,
    status: "contending",
    recent_opponents: [
      { opponent_acronym: "NAVI", result: "L", score: "8-13" },
      { opponent_acronym: "TS", result: "L", score: "9-13" },
      { opponent_acronym: "AST", result: "W", score: "2-0" },
    ],
  },
  {
    team: MOCK_TEAMS[3]!, // Falcons
    bucket: "1-2",
    wins: 1,
    losses: 2,
    maps_won: 2,
    maps_lost: 2,
    round_diff: -7,
    buchholz: -1,
    status: "contending",
    recent_opponents: [
      { opponent_acronym: "MOUZ", result: "L", score: "7-13" },
      { opponent_acronym: "VIT", result: "L", score: "7-13" },
      { opponent_acronym: "FUR", result: "W", score: "2-0" },
    ],
  },
  // 0-3 Eliminated
  {
    team: MOCK_TEAMS[6]!, // FURIA
    bucket: "0-3",
    wins: 0,
    losses: 3,
    maps_won: 0,
    maps_lost: 4,
    round_diff: -18,
    buchholz: -2,
    status: "eliminated",
    recent_opponents: [
      { opponent_acronym: "TS", result: "L", score: "5-13" },
      { opponent_acronym: "NAVI", result: "L", score: "9-13" },
      { opponent_acronym: "FLC", result: "L", score: "0-2" },
    ],
  },
  {
    team: MOCK_TEAMS[7]!, // Astralis
    bucket: "0-3",
    wins: 0,
    losses: 3,
    maps_won: 0,
    maps_lost: 4,
    round_diff: -29,
    buchholz: -3,
    status: "eliminated",
    recent_opponents: [
      { opponent_acronym: "VIT", result: "L", score: "6-13" },
      { opponent_acronym: "MOUZ", result: "L", score: "8-13" },
      { opponent_acronym: "G2", result: "L", score: "0-2" },
    ],
  },
];
