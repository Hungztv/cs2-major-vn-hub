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
        '23 Creative VN',
        '23-creative-vn',
        'youtube',
        'vi',
        'UCj1P7chdcRFZioj7XW2d7mA',
        '@23CreativeVN',
        'https://www.youtube.com/@23CreativeVN',
        'UUj1P7chdcRFZioj7XW2d7mA',
        NULL,
        FALSE,
        TRUE,
        8
    ),
    (
        '23 FPS TV',
        '23-fps-tv',
        'youtube',
        'vi',
        'UC34VvdW4P5GSxtiAUwt5LXg',
        '@23FPSTV',
        'https://www.youtube.com/channel/UC34VvdW4P5GSxtiAUwt5LXg',
        'UU34VvdW4P5GSxtiAUwt5LXg',
        NULL,
        FALSE,
        TRUE,
        9
    ),
    (
        '500Bros CS2',
        '500bros-cs2',
        'youtube',
        'vi',
        'UCH3TuDb9oyj_SKf8kS9jJXg',
        '@500BrosCS2',
        'https://www.youtube.com/@500BrosCS2',
        'UUH3TuDb9oyj_SKf8kS9jJXg',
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
        'Bomman',
        'bomman-cs2-vn',
        'youtube',
        'vi',
        'UChRepe5ESkF7WtJ5YluB22g',
        '@Bomman',
        'https://www.youtube.com/@Bomman',
        'UUhRepe5ESkF7WtJ5YluB22g',
        NULL,
        FALSE,
        TRUE,
        12
    ),
    (
        'BLV Hữu Nghĩa',
        'blv-huu-nghia-vn',
        'youtube',
        'vi',
        'UC3Y5UQrosfJSfh-AqbBaoCA',
        '@BLVHuuNghia',
        'https://www.youtube.com/channel/UC3Y5UQrosfJSfh-AqbBaoCA',
        'UU3Y5UQrosfJSfh-AqbBaoCA',
        NULL,
        FALSE,
        TRUE,
        14
    ),
    (
        '500BROS Esports (YouTube)',
        '500bros-esports-youtube',
        'youtube',
        'vi',
        'UCy190lQo2B0menhwNJg07ug',
        '@500BROSESPORTS',
        'https://www.youtube.com/channel/UCy190lQo2B0menhwNJg07ug',
        'UUy190lQo2B0menhwNJg07ug',
        NULL,
        FALSE,
        TRUE,
        11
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
        'UC5jpxDZx4yoBo324pMQ91Ww',
        '@PGL',
        'https://www.youtube.com/@PGL',
        'UU5jpxDZx4yoBo324pMQ91Ww',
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
