# PROJECT BLUEPRINT — CS2 Major VN Hub

> **Nguồn chân lý duy nhất (Single Source of Truth)** cho kiến trúc, dữ liệu, luồng vận hành và lộ trình phát triển dự án **CS2 Major VN Hub**.
> Mọi thay đổi kỹ thuật phải tuân thủ chặt chẽ `.agent/rules/project-rules.md`, `supabase/schema.sql`, `docs/REPLAY_CONTRACT.json` và `docs/UI_THEME.md`.

---

## 1. Tổng quan dự án

**CS2 Major VN Hub** là trạm theo dõi giải đấu Counter-Strike 2 Major tối giản, tốc độ cao dành riêng cho cộng đồng người xem Việt Nam:
- **Tập trung trải nghiệm xem:** Lịch thi đấu giờ Việt Nam (GMT+7), kết quả thời gian thực, xem livestream chính chủ từ các caster Việt Nam & quốc tế (YouTube, Twitch, Kick).
- **Sạch & Hợp pháp 100% tại Việt Nam:** Không quảng cáo cá cược, không tỷ lệ kèo (`odds`/`bookmaker`), không scrape HLTV, không re-up/proxy lậu.
- **Chống Spoiler tối ưu:** Hỗ trợ bật/tắt `isSpoilerFree` toàn cục cho người xem lại các trận đấu muộn khung giờ châu Âu/Mỹ.
- **2D Minimap Replay & AI Recap Tiếng Việt:** Tái hiện chiến thuật từng round trên HTML5 Canvas nhẹ (~200KB–1MB/map) kết hợp phân tích highlight tiếng Việt từ Gemini API.

---

## 2. Tech Stack

| Tầng | Công nghệ | Mục đích & Nền tảng triển khai |
| :--- | :--- | :--- |
| **Frontend Web** | Next.js (App Router), TypeScript (`strict`), Tailwind CSS, HTML5 Canvas | Giao diện Mobile-First, Dark Mode, Watch Hub, Swiss/Playoffs, 2D Minimap Replay. Deploy trên **Vercel** hoặc **Cloudflare Pages**. |
| **Database** | **Supabase PostgreSQL** | Lưu trữ quan hệ 7 bảng cốt lõi, chuẩn thời gian `UTC` (`TIMESTAMPTZ`), RLS bảo vệ bảng công khai/nội bộ. |
| **Cache & Rate Limit** | **Upstash Redis** | Cache nóng dữ liệu trận LIVE (15–30s), lịch thi đấu (5–15p), chống spam vote và bảo vệ quota API bên thứ 3. |
| **Demo Worker & AI** | Python 3.11+, `demoparser2`, Pydantic v2, Google **Gemini API** | Tải & parse file `.dem`, downsample 8–16 tick/s, tạo highlight & bình luận tiếng Việt. Chạy serverless trên **Modal.com** hoặc **GitHub Actions**. |
| **Storage Tầng 1 (Cold Archive)** | **Google Drive (5TB)** | Kho lưu trữ nội bộ file `.dem` gốc cho Python Worker. **Tuyệt đối không lộ link/ID ra Frontend.** |
| **Storage Tầng 2 (Public CDN)** | **Cloudflare R2 (10GB Free Tier)** | Phân phối công khai file replay nén `.json.gz` (~200KB–1MB) với băng thông egress miễn phí tới HTML5 Canvas. |
| **Nguồn dữ liệu hợp pháp** | PandaScore API, Liquipedia API (CC-BY-SA 3.0), Twitch Helix API, YouTube Data API v3 | Dữ liệu giải đấu, đội tuyển, lịch đấu, tỷ số và trạng thái livestream hợp pháp. |

---

## 3. Cấu trúc thư mục chuẩn

```text
cs2-major-vn-hub/
├── .agent/
│   └── rules/
│       └── project-rules.md          # Luật cứng bắt buộc áp dụng mọi phiên làm việc
├── apps/
│   └── web/                          # Next.js App Router (Frontend + Backend API Routes)
│       └── src/
│           ├── app/                  # Pages, Layouts, Route Handlers (API/Cron)
│           ├── components/           # UI Components (MatchCard, WatchPlayer, MinimapCanvas, ...)
│           ├── lib/                  # Clients (Supabase, Redis, PandaScore, Twitch, YouTube, Sanitizer)
│           ├── hooks/                # Custom hooks (useSpoilerFree, useCountdown, useReplayPlayer)
│           └── types/                # TypeScript strict interfaces & Replay Contract types
├── services/
│   └── demo-worker/                  # Python Worker parse .dem & tạo AI Recap
│       └── src/
│           ├── parsers/              # demoparser2 wrapper, downsampling 8-16 tick/s, highlight detector
│           ├── ai/                   # Gemini API client sinh phân tích chiến thuật tiếng Việt
│           └── storage/              # Google Drive (Cold Archive) & Cloudflare R2 (Public CDN) clients
├── supabase/
│   ├── schema.sql                    # DDL chuẩn 7 bảng PostgreSQL (UTC, không cột betting/odds)
│   └── migrations/                   # SQL migrations theo phiên bản
├── docs/
│   ├── REPLAY_CONTRACT.json          # Chuẩn JSON 2D Replay giữa Python Worker và Next.js Canvas
│   └── UI_THEME.md                   # Design tokens Dark Mode, CS2 colors, Mobile-First, Spoiler-Free
├── .env.example                      # Danh sách biến môi trường mẫu (không chứa secret thật)
├── .gitignore                        # Chặn *.dem, *.json.gz, .env*, build artifacts
└── PROJECT_BLUEPRINT.md              # Tài liệu đặc tả & Master Checklist (file này)
```

---

## 4. Thiết kế Cơ sở dữ liệu (7 Bảng PostgreSQL)

Chi tiết DDL xem tại `supabase/schema.sql`. Mọi cột thời gian đều dùng `TIMESTAMPTZ` lưu **UTC**. **Không tồn tại** bất kỳ cột cá cược/odds nào.

1. **`tournaments`**: Thông tin kỳ CS2 Major (tên giải, slug, giai đoạn hiện tại như Opening/Elimination/Playoffs, ngày bắt đầu/kết thúc, mã tham chiếu PandaScore/Liquipedia, trạng thái `upcoming | ongoing | completed`).
2. **`teams`**: Danh sách đội tuyển tham dự (tên, viết tắt `acronym`, slug, `logo_url` hợp pháp từ API, mã quốc gia/khu vực, chỉ số xếp hạng/seed nếu có).
3. **`matches`**: Lịch thi đấu & kết quả từng trận (liên kết `tournament_id`, `team_a_id`, `team_b_id`, `winner_id`, vòng đấu `stage`, nhánh Swiss `swiss_record` như `2-1`, thể thức `bo1 | bo3 | bo5`, thời gian dự kiến/bắt đầu/kết thúc UTC, tỷ số tổng & JSONB tỷ số chi tiết từng map, trạng thái `scheduled | live | finished | canceled`).
4. **`casters`**: Danh sách kênh phát sóng / BLV Việt Nam & kênh chính thức quốc tế (tên hiển thị, ngôn ngữ `vi | en`, nền tảng `youtube | twitch | kick`, `channel_id`, `youtube_uploads_playlist_id` dạng `UU...` để tối ưu quota, `channel_handle`, `priority`, cờ ưu tiên chính thức/co-streamer).
5. **`match_streams`**: Ánh xạ luồng livestream thực tế (`live` hoặc `upcoming`) cho từng trận đấu hoặc chung cho cả giải (liên kết `match_id`, `caster_id`, nền tảng, `external_stream_id`, `stream_url`, `embed_url`, `is_embeddable`, trạng thái `upcoming | live | ended`, tiêu đề luồng, số người xem hiện tại, mốc cập nhật cuối).
6. **`demo_replays`**: Metadata các bản 2D Minimap Replay đã xử lý cho từng map của trận đấu (liên kết `match_id`, `map_number`, `map_name`, `r2_object_key` & `r2_public_url` trỏ file `.json.gz` công khai, `drive_file_id` **CHỈ dùng nội bộ Worker — bị ẩn khỏi mọi Public API/Frontend**, `tick_rate_sampled`, `file_size_bytes`, `ai_summary_vi`, trạng thái xử lý `pending | processing | ready | failed`).
7. **`match_votes`**: Bình chọn cộng đồng dự đoán đội thắng (vui vẻ, phi thương mại — **không dính dáng cá cược**) gồm `match_id`, `selected_team_id`, `voter_fingerprint_hash` (ẩn danh để chống vote trùng), `created_at`.

---

## 5. 4 Luồng dữ liệu chính (Core Data Flows)

### Luồng A — Sync Lịch thi đấu & Tỷ số (PandaScore / Liquipedia)
1. Cron Job (Next.js Route Handler được bảo vệ bằng `CRON_SECRET`) chạy định kỳ: 30–60 giây khi có trận `live`, 10–15 phút khi không có trận trực tiếp.
2. Backend gọi **PandaScore API** (và **Liquipedia API** cho nhánh Swiss/Playoffs nếu cần, luôn gắn attribution CC-BY-SA 3.0).
3. Lớp **Sanitizer** ở Backend lọc bỏ hoàn toàn mọi trường không cần thiết, đặc biệt từ chối/xóa mọi key liên quan tới `odds`, `betting`, `bookmaker`.
4. Upsert dữ liệu chuẩn UTC vào `tournaments`, `teams`, `matches` trên Supabase PostgreSQL.
5. Ghi cache nóng vào **Upstash Redis** (`matches:live`, `matches:schedule:{tournamentSlug}`) và trả dữ liệu cho Frontend hoàn toàn qua Backend/Cache.

### Luồng B — Auto-Stream Scanner (Twitch Helix & YouTube Data API) + Auto-Match Caster VN
1. Cron Scanner đọc danh sách kênh đang hoạt động từ bảng `casters`.
2. **Với YouTube (2 units/kênh):**
   - CẤM gọi `search.list`.
   - Bước 1: Gọi `playlistItems.list` với `playlistId = caster.youtube_uploads_playlist_id` (`UU...`, `maxResults=5`) -> **1 unit**.
   - Bước 2: Gom toàn bộ `videoId` của tất cả các kênh thành batch (tối đa 50 IDs/request) gọi `videos.list?part=snippet,liveStreamingDetails,status` -> **1 unit**.
   - Kiểm tra `liveBroadcastContent` (`live` / `upcoming`), `liveStreamingDetails.scheduledStartTime` và `status.embeddable`.
3. **Với Twitch:** Gọi Twitch Helix API (`GET /helix/streams?user_login=...`) để kiểm tra trạng thái live, tiêu đề, viewer count.
4. **Auto-Match Caster VN:** So khớp tiêu đề luồng (ví dụ: `"NAVI vs FaZe"`, `"Major"`, `"BO3"`) với danh sách trận `live`/`upcoming` trong khung ±2 giờ để gán `match_id` tự động (ưu tiên caster `language = 'vi'` lên đầu).
5. Upsert bảng `match_streams`, đánh dấu `ended` cho các luồng không còn live và cập nhật cache Redis.

### Luồng C — Python Demo Worker Pipeline (2D Replay + Cold Archive + AI Recap)
1. Khi trận đấu chuyển `finished` và có nguồn file `.dem` hợp lệ (từ BTC / trang tải demo chính thức), Worker (Modal.com hoặc GitHub Actions) nhận job chứa `match_id`, `map_number`, `demo_url`.
2. Tải `.dem` về thư mục tạm `/tmp/<job_id>/` (bọc toàn bộ pipeline trong `try ... finally` để luôn dọn sạch `/tmp`).
3. Dùng **`demoparser2`** đọc tọa độ người chơi, hướng nhìn, HP, vũ khí, quả bom, nades (smoke/flash/molotov/HE) và sự kiện (kill, plant, defuse, round_end).
4. **Downsample** dữ liệu frame từ 64 tick/s xuống **8–16 tick/s** (mặc định 8 hoặc 16 tick/s), làm tròn tọa độ phù hợp chuẩn `docs/REPLAY_CONTRACT.json`, validate bằng **Pydantic**.
5. Phát hiện tự động các pha Highlight (Clutch 1vX, Ace/4K, Eco win, Ninja Defuse, Multi-kill AWP) và gửi tóm tắt sự kiện cấu trúc sang **Gemini API** để viết nhận xét/bình luận tiếng Việt ngắn gọn, đúng thuật ngữ CS2 VN.
6. Nén JSON bằng Gzip (`.json.gz`, mục tiêu ~200KB–1MB) -> Upload lên **Cloudflare R2** (Public CDN).
7. Upload file `.dem` gốc lên **Google Drive** (Service Account, thư mục Cold Archive) -> lưu `drive_file_id` nội bộ vào `demo_replays` cùng `r2_public_url` và `ai_summary_vi`.
8. Khối `finally` xóa toàn bộ file tạm trong `/tmp/<job_id>/`.

### Luồng D — Web Watch Hub, Spoiler-Free & 2D Minimap Replay
1. Người dùng truy cập Web (Mobile-First, Dark Mode), toàn bộ thời gian UTC tự động format sang **`Asia/Ho_Chi_Minh` (GMT+7)**.
2. Nút bật/tắt **Chống Spoiler (`isSpoilerFree`)** đặt cố định trên Header; mọi `MatchCard`, bảng Swiss, Playoffs và trang Replay đều phản ứng tức thì (làm mờ tỷ số/đội thắng, cho phép click mở lẻ từng trận).
3. Tại **Watch Hub**:
   - Người dùng chuyển đổi nhanh giữa các caster VN (ưu tiên hàng đầu) và luồng quốc tế.
   - Nhúng `iframe` chính chủ YouTube / Twitch (tự động gắn `parent=<domain>`) / Kick.
   - Nếu `is_embeddable === false` hoặc lỗi tải iframe -> hiển thị Fallback Card + nút **"Mở trên nền tảng gốc"**.
4. Tại **2D Minimap Replay**:
   - Browser tải file `.json.gz` trực tiếp từ Cloudflare R2 CDN, giải nén phía client và render 60fps bằng nội suy tuyến tính trên **HTML5 Canvas** đè lên radar map chuẩn CS2.
   - Hiển thị timeline từng round, danh sách Highlight kèm bình luận tiếng Việt từ Gemini để tua nhanh tới đúng khoảnh khắc cao trào.

---

## 6. Master Checklist (5 Phases)

> Agent tự động đánh dấu `[x]` ngay sau khi hoàn thành và kiểm thử từng đầu việc.

### Phase 0: Khởi tạo Nền tảng (Bootstrap)
- [x] Thiết lập `.agent/rules/project-rules.md` với đầy đủ luật pháp lý VN, quota và kiến trúc.
- [x] Viết `PROJECT_BLUEPRINT.md` làm nguồn chân lý dự án.
- [x] Khởi tạo cây thư mục chuẩn (`apps/web`, `services/demo-worker`, `supabase`, `docs`).
- [x] Tạo `.gitignore`, `.env.example`, `supabase/schema.sql`, `docs/REPLAY_CONTRACT.json`, `docs/UI_THEME.md`.
- [x] Push mã nguồn khởi tạo lên GitHub (`main`).

### Phase 1: Core Web & Match Center
- [x] Khởi tạo Next.js App Router + TypeScript `strict` + Tailwind CSS trong `apps/web` theo `docs/UI_THEME.md`.
- [x] Cấu hình Supabase Client (Server/Admin) và Upstash Redis Cache helper trong `apps/web/src/lib/`.
- [x] Xây dựng Backend Sanitizer đảm bảo lọc bỏ 100% dữ liệu `odds`/`betting`/`bookmaker`.
- [x] Xây dựng Cron Route đồng bộ `tournaments`, `teams`, `matches` từ PandaScore (và bổ sung Liquipedia kèm nguồn CC-BY-SA 3.0).
- [x] Xây dựng trang chủ Match Center (Live / Sắp diễn ra / Đã kết thúc), hiển thị giờ VN (GMT+7), logo đội hợp pháp và Footer Disclaimer (Valve/PGL/ESL).

### Phase 2: Watch Hub & Auto-Stream Scanner
- [x] Seed danh sách `casters` Việt Nam & quốc tế (kèm `youtube_uploads_playlist_id` dạng `UU...`).
- [x] Xây dựng YouTube Scanner tuân thủ combo 2 units (`playlistItems.list` + `videos.list`, cấm `search.list`).
- [x] Xây dựng Twitch Helix Scanner & bộ thuật toán Auto-Match caster VN với trận đấu.
- [x] Xây dựng trang Watch Hub: danh sách luồng theo trận, official `iframe` Embed (YouTube, Twitch truyền động `parent`, Kick), nút mở nền tảng gốc và UI Fallback khi tắt nhúng.

### Phase 3: Swiss / Playoffs & Spoiler-Free
- [x] Xây dựng Global Context `isSpoilerFree` (lưu `localStorage`, toggle nhanh trên Header).
- [x] Áp dụng chế độ Spoiler-Free (blur + click-to-reveal từng trận) cho toàn bộ MatchCard, chi tiết trận đấu và lịch sử map.
- [x] Xây dựng giao diện bảng Swiss Stage (nhóm 3-0, 2-0, 2-1, ..., 0-3 với màu `#22c55e` qualified và `#dc2626` eliminated).
- [ ] Xây dựng giao diện nhánh Playoffs (Tứ kết, Bán kết, Chung kết) responsive Mobile-First.

### Phase 4: Python Demo Worker & 2D Minimap Replay + AI Recap
- [ ] Khởi tạo dự án Python (`pyproject.toml`, Pydantic v2 models khớp `docs/REPLAY_CONTRACT.json`) trong `services/demo-worker`.
- [ ] Implement parser dùng `demoparser2`: trích xuất frame 8–16 tick/s, events (kill, bomb, nades) và phát hiện highlights tự động trong `/tmp` (có `try/finally` xóa sạch file tạm).
- [ ] Implement Storage 2 tầng: upload `.json.gz` lên Cloudflare R2 và upload `.dem` gốc lên Google Drive Cold Archive (không lộ `drive_file_id` ra Frontend).
- [ ] Tích hợp Gemini API sinh tóm tắt trận đấu & bình luận highlight tiếng Việt.
- [ ] Xây dựng HTML5 Canvas 2D Minimap Player trên `apps/web` (play/pause, tốc độ 0.5x–4x, chọn round, jump-to-highlight tiếng Việt).
- [ ] Cấu hình chạy Worker trên Modal.com hoặc GitHub Actions workflow.

### Phase 5: Pick'Em xuất ảnh, Vote, Nhắc lịch & Deploy
- [ ] Xây dựng tính năng Vote dự đoán đội thắng (`match_votes`, ẩn danh, chống spam bằng Upstash Redis, không dính dáng cá cược).
- [ ] Xây dựng Pick'Em mini (chọn đội 3-0, đi tiếp, 0-3) có tính năng xuất ảnh PNG để chia sẻ cộng đồng.
- [ ] Xây dựng tính năng Nhắc lịch trận đấu (tải file `.ics` / Google Calendar link chuẩn giờ VN GMT+7).
- [ ] Kiểm thử toàn diện (Lighthouse Mobile, Typecheck, SQL/Contract check, rà soát pháp lý VN & quota).
- [ ] Triển khai Production (Vercel/Cloudflare Pages + Supabase + Upstash + R2 + Worker) và cấu hình domain/Twitch `parent`.
