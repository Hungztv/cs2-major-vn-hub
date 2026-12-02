-- ============================================================================
-- CS2 Major VN Hub — Seed Data for public.casters
-- Danh sách kênh BLV Tiếng Việt & kênh phát sóng chính thức quốc tế.
-- Quy chuẩn YouTube: mọi kênh YouTube bắt buộc có youtube_uploads_playlist_id
-- dạng UU... (đổi UC... -> UU...) để phục vụ Auto-Stream Scanner 2 units/kênh.
-- Idempotent: có thể chạy lại nhiều lần nhờ ON CONFLICT ... DO UPDATE.
-- ============================================================================

SET search_path TO cs2_major, public;

INSERT INTO cs2_major.casters (
    name,
    slug,
    platform,
    language,
    channel_id,
    channel_handle,
    channel_url,
    youtube_uploads_playlist_id,
    avatar_url,
    is_official,
    is_active,
    priority
)
VALUES
    -- 1. Vietnamese CS2 Casters / Co-streamers (ưu tiên hiển thị hàng đầu)
    (
        '500Bros CS2',
        '500bros-cs2',
        'youtube',
        'vi',
        'UC500BrosCS2OfficialVN',
        '@500BrosCS2',
        'https://www.youtube.com/@500BrosCS2',
        'UU500BrosCS2OfficialVN',
        NULL,
        FALSE,
        TRUE,
        10
    ),
    (
        '500Bros Esports (Twitch)',
        '500bros-esports-twitch',
        'twitch',
        'vi',
        '500brosesports',
        '500brosesports',
        'https://www.twitch.tv/500brosesports',
        NULL,
        NULL,
        FALSE,
        TRUE,
        15
    ),
    (
        'Bomman CS2',
        'bomman-cs2-vn',
        'youtube',
        'vi',
        'UCBommanCS2VNChannel01',
        '@BommanCS2',
        'https://www.youtube.com/@BommanCS2',
        'UUBommanCS2VNChannel01',
        NULL,
        FALSE,
        TRUE,
        20
    ),
    (
        'Lão Hạc & Minh Khôi CS2',
        'lao-hac-minh-khoi-vn',
        'youtube',
        'vi',
        'UCLaoHacCS2VNChannel01',
        '@LaoHacCS2VN',
        'https://www.youtube.com/@LaoHacCS2VN',
        'UULaoHacCS2VNChannel01',
        NULL,
        FALSE,
        TRUE,
        25
    ),
    (
        'VCS2 Co-Stream VN',
        'vcs2-costream-vn',
        'youtube',
        'vi',
        'UCVCS2CoStreamVNChan01',
        '@VCS2CoStream',
        'https://www.youtube.com/@VCS2CoStream',
        'UUVCS2CoStreamVNChan01',
        NULL,
        FALSE,
        TRUE,
        30
    ),

    -- 2. Official International Tournament Broadcasters (PGL / ESL / BLAST)
    (
        'PGL Official (Twitch A)',
        'pgl-official-twitch-a',
        'twitch',
        'en',
        'pgl',
        'pgl',
        'https://www.twitch.tv/pgl',
        NULL,
        NULL,
        TRUE,
        TRUE,
        50
    ),
    (
        'PGL Official (Twitch B)',
        'pgl-official-twitch-b',
        'twitch',
        'en',
        'pgl_cs2',
        'pgl_cs2',
        'https://www.twitch.tv/pgl_cs2',
        NULL,
        NULL,
        TRUE,
        TRUE,
        55
    ),
    (
        'PGL Official (YouTube)',
        'pgl-official-youtube',
        'youtube',
        'en',
        'UC5jpxSZDjxcMgB9nqydgbUw',
        '@PGL',
        'https://www.youtube.com/@PGL',
        'UU5jpxSZDjxcMgB9nqydgbUw',
        NULL,
        TRUE,
        TRUE,
        60
    ),
    (
        'ESL Counter-Strike (Twitch)',
        'esl-cs-twitch',
        'twitch',
        'en',
        'eslcs',
        'eslcs',
        'https://www.twitch.tv/eslcs',
        NULL,
        NULL,
        TRUE,
        TRUE,
        70
    ),
    (
        'BLAST Premier (Twitch)',
        'blast-premier-twitch',
        'twitch',
        'en',
        'blastpremier',
        'blastpremier',
        'https://www.twitch.tv/blastpremier',
        NULL,
        NULL,
        TRUE,
        TRUE,
        75
    )
ON CONFLICT (platform, channel_id) DO UPDATE SET
    name = EXCLUDED.name,
    slug = EXCLUDED.slug,
    language = EXCLUDED.language,
    channel_handle = EXCLUDED.channel_handle,
    channel_url = EXCLUDED.channel_url,
    youtube_uploads_playlist_id = EXCLUDED.youtube_uploads_playlist_id,
    is_official = EXCLUDED.is_official,
    is_active = EXCLUDED.is_active,
    priority = EXCLUDED.priority,
    updated_at = timezone('utc', now());
