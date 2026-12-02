-- ============================================================================
-- CS2 Major VN Hub — Supabase PostgreSQL Schema
-- Chuẩn thời gian: Mọi cột TIMESTAMPTZ lưu trữ UTC.
-- Pháp lý VN (ZERO TOLERANCE): Tuyệt đối KHÔNG chứa cột cá cược / odds / kèo.
-- Lưu trữ 2 tầng: demo_replays.drive_file_id là trường NỘI BỘ cho Worker,
-- KHÔNG trả ra Frontend hay Public API.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS cs2_major;
SET search_path TO cs2_major, public;

-- ----------------------------------------------------------------------------
-- Helper Trigger: tự động cập nhật cột updated_at theo UTC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cs2_major.set_updated_at_utc()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. tournaments — Thông tin các giải đấu CS2 Major
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.tournaments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                TEXT NOT NULL UNIQUE,
    name                TEXT NOT NULL,
    short_name          TEXT NOT NULL,
    tier                TEXT NOT NULL DEFAULT 'major',
    location            TEXT,
    organizer           TEXT,
    current_stage       TEXT,
    status              TEXT NOT NULL DEFAULT 'upcoming'
                        CHECK (status IN ('upcoming', 'ongoing', 'completed')),
    start_at            TIMESTAMPTZ,
    end_at              TIMESTAMPTZ,
    logo_url            TEXT,
    pandascore_id       BIGINT UNIQUE,
    liquipedia_page     TEXT,
    source_attribution  TEXT NOT NULL DEFAULT 'PandaScore / Liquipedia (CC-BY-SA 3.0)',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT tournaments_date_order CHECK (end_at IS NULL OR start_at IS NULL OR end_at >= start_at)
);

CREATE INDEX IF NOT EXISTS idx_tournaments_status_start
    ON cs2_major.tournaments (status, start_at DESC);

CREATE TRIGGER trg_tournaments_updated_at
    BEFORE UPDATE ON cs2_major.tournaments
    FOR EACH ROW EXECUTE FUNCTION cs2_major.set_updated_at_utc();

-- ============================================================================
-- 2. teams — Danh sách đội tuyển tham dự (Chỉ dùng logo hợp pháp từ API)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.teams (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                TEXT NOT NULL UNIQUE,
    name                TEXT NOT NULL,
    acronym             TEXT NOT NULL,
    country_code        CHAR(2),
    region              TEXT,
    logo_url            TEXT,
    pandascore_id       BIGINT UNIQUE,
    liquipedia_slug     TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_teams_acronym
    ON cs2_major.teams (acronym);

CREATE TRIGGER trg_teams_updated_at
    BEFORE UPDATE ON cs2_major.teams
    FOR EACH ROW EXECUTE FUNCTION cs2_major.set_updated_at_utc();

-- ============================================================================
-- 3. matches — Lịch thi đấu, trạng thái & kết quả trận đấu (UTC)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.matches (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tournament_id       UUID NOT NULL REFERENCES cs2_major.tournaments(id) ON DELETE CASCADE,
    team_a_id           UUID REFERENCES cs2_major.teams(id) ON DELETE SET NULL,
    team_b_id           UUID REFERENCES cs2_major.teams(id) ON DELETE SET NULL,
    winner_id           UUID REFERENCES cs2_major.teams(id) ON DELETE SET NULL,
    slug                TEXT NOT NULL UNIQUE,
    stage               TEXT NOT NULL
                        CHECK (stage IN ('opening', 'elimination', 'playoffs', 'showmatch', 'other')),
    round_label         TEXT,
    swiss_record        TEXT,
    best_of             SMALLINT NOT NULL DEFAULT 1
                        CHECK (best_of IN (1, 3, 5)),
    status              TEXT NOT NULL DEFAULT 'scheduled'
                        CHECK (status IN ('scheduled', 'live', 'finished', 'canceled', 'postponed')),
    scheduled_at        TIMESTAMPTZ NOT NULL,
    started_at          TIMESTAMPTZ,
    finished_at         TIMESTAMPTZ,
    team_a_score        SMALLINT NOT NULL DEFAULT 0 CHECK (team_a_score >= 0),
    team_b_score        SMALLINT NOT NULL DEFAULT 0 CHECK (team_b_score >= 0),
    -- Chi tiết tỷ số từng map dạng mảng JSONB: [{"map_number":1,"map_name":"de_mirage","team_a_rounds":13,"team_b_rounds":9,"status":"finished"}]
    map_scores          JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_featured         BOOLEAN NOT NULL DEFAULT FALSE,
    pandascore_id       BIGINT UNIQUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT matches_distinct_teams CHECK (team_a_id IS NULL OR team_b_id IS NULL OR team_a_id <> team_b_id),
    CONSTRAINT matches_valid_winner CHECK (
        winner_id IS NULL OR winner_id = team_a_id OR winner_id = team_b_id
    )
);

CREATE INDEX IF NOT EXISTS idx_matches_tournament_scheduled
    ON cs2_major.matches (tournament_id, scheduled_at ASC);

CREATE INDEX IF NOT EXISTS idx_matches_status_scheduled
    ON cs2_major.matches (status, scheduled_at ASC);

CREATE INDEX IF NOT EXISTS idx_matches_stage
    ON cs2_major.matches (tournament_id, stage);

CREATE TRIGGER trg_matches_updated_at
    BEFORE UPDATE ON cs2_major.matches
    FOR EACH ROW EXECUTE FUNCTION cs2_major.set_updated_at_utc();

-- ============================================================================
-- 4. casters — Danh sách kênh BLV Việt Nam & kênh phát sóng chính thức
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.casters (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                            TEXT NOT NULL,
    slug                            TEXT NOT NULL UNIQUE,
    platform                        TEXT NOT NULL
                                    CHECK (platform IN ('youtube', 'twitch', 'kick')),
    language                        TEXT NOT NULL DEFAULT 'vi'
                                    CHECK (language IN ('vi', 'en', 'other')),
    channel_id                      TEXT NOT NULL,
    channel_handle                  TEXT,
    channel_url                     TEXT NOT NULL,
    -- Bắt buộc dạng UU... cho kênh YouTube để quét bằng playlistItems.list (1 unit)
    youtube_uploads_playlist_id     TEXT,
    avatar_url                      TEXT,
    is_official                     BOOLEAN NOT NULL DEFAULT FALSE,
    is_active                       BOOLEAN NOT NULL DEFAULT TRUE,
    priority                        SMALLINT NOT NULL DEFAULT 100,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT casters_unique_platform_channel UNIQUE (platform, channel_id),
    CONSTRAINT casters_youtube_playlist_prefix CHECK (
        youtube_uploads_playlist_id IS NULL OR youtube_uploads_playlist_id LIKE 'UU%'
    )
);

CREATE INDEX IF NOT EXISTS idx_casters_active_priority
    ON cs2_major.casters (is_active, language, priority ASC);

CREATE TRIGGER trg_casters_updated_at
    BEFORE UPDATE ON cs2_major.casters
    FOR EACH ROW EXECUTE FUNCTION cs2_major.set_updated_at_utc();

-- ============================================================================
-- 5. match_streams — Liên kết luồng livestream chính chủ (YouTube/Twitch/Kick)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.match_streams (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id                UUID REFERENCES cs2_major.matches(id) ON DELETE CASCADE,
    caster_id               UUID NOT NULL REFERENCES cs2_major.casters(id) ON DELETE CASCADE,
    platform                TEXT NOT NULL
                            CHECK (platform IN ('youtube', 'twitch', 'kick')),
    external_stream_id      TEXT NOT NULL,
    title                   TEXT NOT NULL,
    stream_url              TEXT NOT NULL,
    embed_url               TEXT NOT NULL,
    is_embeddable           BOOLEAN NOT NULL DEFAULT TRUE,
    status                  TEXT NOT NULL DEFAULT 'upcoming'
                            CHECK (status IN ('upcoming', 'live', 'ended')),
    viewer_count            INTEGER NOT NULL DEFAULT 0 CHECK (viewer_count >= 0),
    scheduled_start_at      TIMESTAMPTZ,
    started_at              TIMESTAMPTZ,
    match_confidence        NUMERIC(4,3) NOT NULL DEFAULT 1.000
                            CHECK (match_confidence >= 0 AND match_confidence <= 1),
    last_checked_at         TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT match_streams_unique_external UNIQUE (platform, external_stream_id)
);

CREATE INDEX IF NOT EXISTS idx_match_streams_match_status
    ON cs2_major.match_streams (match_id, status);

CREATE INDEX IF NOT EXISTS idx_match_streams_status_viewers
    ON cs2_major.match_streams (status, viewer_count DESC);

CREATE INDEX IF NOT EXISTS idx_match_streams_caster
    ON cs2_major.match_streams (caster_id, status);

CREATE TRIGGER trg_match_streams_updated_at
    BEFORE UPDATE ON cs2_major.match_streams
    FOR EACH ROW EXECUTE FUNCTION cs2_major.set_updated_at_utc();

-- ============================================================================
-- 6. demo_replays — Metadata 2D Minimap Replay (R2 Public + Drive Cold Archive)
-- CẢNH BÁO: drive_file_id chỉ dành cho Worker nội bộ, CẤM select ra Frontend.
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.demo_replays (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id                UUID NOT NULL REFERENCES cs2_major.matches(id) ON DELETE CASCADE,
    map_number              SMALLINT NOT NULL CHECK (map_number >= 1 AND map_number <= 5),
    map_name                TEXT NOT NULL,
    status                  TEXT NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
    -- Tầng 2 (Public CDN - Cloudflare R2): Chỉ phục vụ .json.gz cho Web Canvas
    r2_object_key           TEXT,
    r2_public_url           TEXT,
    file_size_bytes         INTEGER CHECK (file_size_bytes IS NULL OR file_size_bytes > 0),
    -- Tầng 1 (Cold Archive - Google Drive): NỘI BỘ WORKER ONLY
    drive_file_id           TEXT,
    tick_rate_original      SMALLINT NOT NULL DEFAULT 64 CHECK (tick_rate_original > 0),
    tick_rate_sampled       SMALLINT NOT NULL DEFAULT 8 CHECK (tick_rate_sampled BETWEEN 8 AND 16),
    duration_seconds        INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
    highlights_count        SMALLINT NOT NULL DEFAULT 0 CHECK (highlights_count >= 0),
    ai_summary_vi           TEXT,
    error_message           TEXT,
    processed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT demo_replays_unique_match_map UNIQUE (match_id, map_number)
);

CREATE INDEX IF NOT EXISTS idx_demo_replays_match_status
    ON cs2_major.demo_replays (match_id, status);

CREATE TRIGGER trg_demo_replays_updated_at
    BEFORE UPDATE ON cs2_major.demo_replays
    FOR EACH ROW EXECUTE FUNCTION cs2_major.set_updated_at_utc();

-- View công khai an toàn cho Frontend: tuyệt đối loại bỏ drive_file_id & error_message
CREATE OR REPLACE VIEW cs2_major.demo_replays_public AS
SELECT
    id,
    match_id,
    map_number,
    map_name,
    status,
    r2_public_url,
    file_size_bytes,
    tick_rate_sampled,
    duration_seconds,
    highlights_count,
    ai_summary_vi,
    processed_at,
    created_at
FROM cs2_major.demo_replays;

-- ============================================================================
-- 7. match_votes — Bình chọn cộng đồng vui vẻ (Phi thương mại, KHÔNG cá cược)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.match_votes (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id                UUID NOT NULL REFERENCES cs2_major.matches(id) ON DELETE CASCADE,
    selected_team_id        UUID NOT NULL REFERENCES cs2_major.teams(id) ON DELETE CASCADE,
    voter_fingerprint_hash  TEXT NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT match_votes_one_per_match UNIQUE (match_id, voter_fingerprint_hash)
);

CREATE INDEX IF NOT EXISTS idx_match_votes_match_team
    ON cs2_major.match_votes (match_id, selected_team_id);

-- ============================================================================
-- 8. match_comments — Bình luận trực tiếp trong phòng xem (Chống spam/cá cược)
-- ============================================================================
CREATE TABLE IF NOT EXISTS cs2_major.match_comments (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id                UUID NOT NULL REFERENCES cs2_major.matches(id) ON DELETE CASCADE,
    author_name             TEXT NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 2 AND 24),
    team_flair              TEXT NOT NULL DEFAULT 'neutral' CHECK (team_flair IN ('team_a', 'team_b', 'neutral')),
    content                 TEXT NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 280),
    client_hash             TEXT NOT NULL,
    is_hidden               BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_match_comments_match_visible
    ON cs2_major.match_comments (match_id, created_at DESC)
    WHERE is_hidden = FALSE;

CREATE INDEX IF NOT EXISTS idx_match_comments_rate_limit
    ON cs2_major.match_comments (client_hash, created_at DESC);

-- ============================================================================
-- Row Level Security (RLS) Baseline
-- Bật RLS cho mọi bảng; chỉ cho phép public đọc dữ liệu an toàn, mọi thao tác ghi
-- đi qua Backend Service Role (và bảo vệ cột drive_file_id nội bộ).
-- ============================================================================
ALTER TABLE cs2_major.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.casters ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.match_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.demo_replays ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.match_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cs2_major.match_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read tournaments" ON cs2_major.tournaments FOR SELECT USING (TRUE);
CREATE POLICY "Public read teams" ON cs2_major.teams FOR SELECT USING (TRUE);
CREATE POLICY "Public read matches" ON cs2_major.matches FOR SELECT USING (TRUE);
CREATE POLICY "Public read active casters" ON cs2_major.casters FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read match_streams" ON cs2_major.match_streams FOR SELECT USING (TRUE);
-- Không cấp SELECT trực tiếp trên demo_replays cho role anon để tránh lộ drive_file_id;
-- Web đọc qua Backend API Route sử dụng projection an toàn hoặc view demo_replays_public.

-- ============================================================================
-- PostgREST Custom Schema Grants (cs2_major)
-- Lưu ý: Trên Supabase Dashboard -> Settings -> API -> Exposed schemas,
-- cần thêm "cs2_major" vào danh sách Exposed schemas.
-- ============================================================================
GRANT USAGE ON SCHEMA cs2_major TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA cs2_major TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA cs2_major TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA cs2_major TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA cs2_major GRANT SELECT ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA cs2_major GRANT ALL ON TABLES TO service_role;
