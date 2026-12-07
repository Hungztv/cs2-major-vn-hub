# CS2 Major VN Hub

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase)](https://supabase.com/)
[![Upstash Redis](https://img.shields.io/badge/Upstash-Redis-00e9a3?logo=redis)](https://upstash.com/)

> **Trạm theo dõi Counter-Strike 2 Major & các giải đấu Tier S/A tối giản, tốc độ cao dành riêng cho cộng đồng Việt Nam.**  
> 100% sạch · Không quảng cáo cá cược · Chuẩn giờ Việt Nam (GMT+7) · Chống Spoiler toàn cục.

🌐 **Live Demo:** [https://cs2-major-vn-hub.vercel.app](https://cs2-major-vn-hub.vercel.app)

---

## Tính năng chính

### 1. Match Center chuẩn giờ Việt Nam (GMT+7)
- Tự động chuyển đổi toàn bộ mốc thời gian từ UTC sang **`Asia/Ho_Chi_Minh` (GMT+7)** và gom nhóm lịch thi đấu theo từng ngày.
- Hiển thị trực quan trạng thái **LIVE**, **Sắp diễn ra**, **Đã kết thúc** cùng chi tiết tỷ số từng map/round (kết hợp đồng bộ tự động `live-sync`).
- Lọc nhanh theo giải đấu, đội tuyển đang theo dõi (**Follow Teams**) và hỗ trợ thêm lịch nhắc trận đấu vào **Google Calendar / file `.ics`**.

### 2. Watch Hub & Auto-Stream Scanner
- Tự động quét livestream chính chủ từ **YouTube** (RSS + Data API v3 tối ưu quota), **Twitch** (Helix API) và **Kick**, ưu tiên các kênh phát sóng & bình luận viên Việt Nam (23 Creative VN, 23 FPS TV, PGL, v.v.).
- Trình chuyển đổi luồng nhóm theo nền tảng, nhúng trình phát chính chủ (**Official Embed Only**) kèm nút **"Mở trên nền tảng gốc"** và giao diện Fallback khi kênh tắt quyền nhúng.
- Tự động tìm và gắn video **Highlight YouTube dạng dài** (dùng uploads playlist `UULF...` để loại bỏ Shorts) cho các trận đã kết thúc.

### 3. Chế độ Chống Spoiler toàn cục (`isSpoilerFree`)
- Nút bật/tắt nhanh ngay trên thanh điều hướng, tự động lưu trạng thái vào `localStorage`.
- Làm mờ tỷ số, đội thắng/thua, kết quả từng map và tiêu đề highlight trên toàn trang; cho phép click mở xem lẻ từng trận mà không làm lộ các trận khác.

### 4. Thống kê đối đầu, Cục diện Swiss/Playoffs & Hồ sơ Pro
- **Standings (`/standings`):** Bảng xếp hạng nhánh **Swiss Stage** (3-0 đến 0-3 với màu trạng thái đi tiếp/bị loại) và sơ đồ nhánh **Playoffs** tối ưu cho di động.
- **Map Pool H2H (`/matches/[id]`):** So sánh tỷ lệ thắng và lịch sử đối đầu theo từng bản đồ trước và trong trận đấu.
- **Teams & Players (`/teams`, `/teams/[id]`, `/players`, `/players/[slug]`):** Danh bạ đội tuyển, đội hình thi đấu, bảng xếp hạng tuyển thủ và trang hồ sơ chi tiết với chỉ số pro bổ trợ từ BO3.gg.

### 5. Tương tác cộng đồng & Trải nghiệm hiện đại
- **Fan Vote & Live Comments:** Dự đoán đội thắng (vui vẻ, phi thương mại, chống spam qua Upstash Redis) và khu vực bình luận trực tiếp theo từng trận.
- **Mobile-First, Dark/Light Mode & PWA:** Mặc định Dark Mode chuẩn CS2, hỗ trợ chuyển đổi Light/Dark, cài đặt như ứng dụng (PWA) và ảnh preview Open Graph cho Facebook, Zalo, Discord.

---

## Tech Stack

| Tầng | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Frontend & API** | Next.js 16 (App Router), React 19, TypeScript (`strict`), Tailwind CSS v4 | Giao diện Mobile-First, ISR, Route Handlers & Cron Jobs (deploy trên **Vercel**) |
| **Database** | Supabase PostgreSQL (schema `cs2_major`) | Lưu trữ giải đấu, đội tuyển, lịch đấu, luồng phát sóng, highlight, vote & bình luận theo chuẩn `TIMESTAMPTZ` (UTC) |
| **Cache & Rate Limit** | Upstash Redis | Cache nóng dữ liệu trận LIVE, lịch thi đấu và chống spam API |
| **Nguồn dữ liệu hợp pháp** | PandaScore API, Liquipedia API (CC-BY-SA 3.0), BO3.gg enrichment, Twitch Helix, YouTube Data API v3 / RSS | Đồng bộ lịch đấu, tỷ số, chỉ số tuyển thủ và trạng thái livestream |
| **Demo Worker (Phase 4)** | Python 3.11+, `demoparser2`, Pydantic v2, Google Gemini API | Parse file `.dem`, tạo 2D Minimap Replay (`.json.gz` trên Cloudflare R2) & AI Recap tiếng Việt |

---

## Cấu trúc thư mục

```text
cs2-major-vn-hub/
├── apps/
│   └── web/                      # Ứng dụng Next.js App Router (UI + API Routes + Cron)
│       ├── src/
│       │   ├── app/              # Pages (/, /matches/[id], /standings, /teams, /players) & API Routes
│       │   ├── components/       # UI Components (MatchCard, WatchHub, Swiss, Playoffs, H2H, ...)
│       │   ├── hooks/            # Custom hooks (useSpoilerFree, useTheme, useFollowedTeams, useLiveMatchSync)
│       │   ├── lib/              # Supabase, Redis, Sanitizer, Stream Matcher & External Adapters
│       │   └── types/            # TypeScript interfaces
│       └── vercel.json           # Cấu hình Vercel Cron Jobs
├── services/
│   └── demo-worker/              # Python Worker cho 2D Minimap Replay & AI Recap (Phase 4)
├── supabase/
│   ├── schema.sql                # DDL chuẩn PostgreSQL (schema cs2_major, UTC, 0 cột cá cược)
│   ├── seed.sql                  # Dữ liệu khởi tạo (danh sách caster VN & quốc tế)
│   └── migrations/               # SQL migrations
├── docs/
│   ├── REPLAY_CONTRACT.json      # Hợp đồng dữ liệu 2D Minimap Replay
│   └── UI_THEME.md               # Hệ thống Design Tokens & quy chuẩn UI
├── .env.example                  # Mẫu biến môi trường (không chứa secret thật)
└── PROJECT_BLUEPRINT.md          # Tài liệu kiến trúc & Master Checklist dự án
```

---

## Nguyên tắc Kỹ thuật & Tuân thủ Pháp lý

1. **100% Sạch & Không Cá Cược:** Backend Sanitizer chủ động lọc bỏ hoàn toàn mọi trường dữ liệu liên quan đến cá cược (`odds`, `betting`, `bookmaker`) trước khi lưu DB hoặc trả về Client. Database không chứa bất kỳ cột kèo cược nào.
2. **Chỉ dùng Nguồn Hợp Pháp:** Không scrape `hltv.org`. Toàn bộ dữ liệu được lấy qua API chính thức và lưu cache tại tầng Backend (không gọi API bên thứ 3 trực tiếp từ trình duyệt).
3. **Official Embed Only:** Chỉ nhúng trình phát chính chủ của YouTube, Twitch (truyền động tham số `parent` theo domain hiện tại) và Kick; không proxy `.m3u8` hay re-up lậu.
4. **Tối ưu Quota YouTube API:** Cấm dùng `search.list` (100 units). Hệ thống sử dụng YouTube RSS kết hợp tổ hợp `playlistItems.list` (uploads playlist `UU...`) + batch `videos.list` (chỉ tốn **2 units / lần quét kênh**).

---

## Cài đặt & Chạy Local

### 1. Yêu cầu môi trường
- **Node.js** `>= 20.x` và `npm`
- Tài khoản **Supabase** (PostgreSQL) và **Upstash Redis** (tùy chọn khi test bằng mock/fallback)
- API keys từ PandaScore, Twitch, YouTube (tùy tính năng đồng bộ bạn muốn bật)

### 2. Clone repository & cấu hình biến môi trường

```bash
git clone https://github.com/Hungztv/cs2-major-vn-hub.git
cd cs2-major-vn-hub
```

Sao chép file mẫu `.env.example` vào `apps/web/.env.local` và điền thông tin tương ứng:

```bash
cp .env.example apps/web/.env.local
```

Các nhóm biến môi trường chính:
- **App & Security:** `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_DOMAIN`, `CRON_SECRET`
- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_SCHEMA` (`cs2_major`), `SUPABASE_SERVICE_ROLE_KEY`
- **Upstash Redis:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
- **Data & Streams APIs:** `PANDASCORE_API_TOKEN`, `PANDASCORE_FILTER_TIERS`, `ENABLE_BO3_ENRICHMENT`, `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `YOUTUBE_API_KEY`

### 3. Khởi tạo Cơ sở dữ liệu (Supabase)
Mở **SQL Editor** trên Supabase Dashboard và chạy lần lượt:
1. [`supabase/schema.sql`](supabase/schema.sql) — tạo schema `cs2_major`, các bảng và index/RLS.
2. [`supabase/seed.sql`](supabase/seed.sql) — nạp danh sách caster Việt Nam & quốc tế mẫu.

### 4. Chạy ứng dụng Web

```bash
cd apps/web
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### 5. Kích hoạt Cron đồng bộ thủ công (tùy chọn)
Khi chạy local hoặc production, các endpoint đồng bộ được bảo vệ bằng `CRON_SECRET`:

```bash
# Đồng bộ giải đấu, đội tuyển và lịch thi đấu
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/sync-matches

# Quét luồng livestream & YouTube highlights
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/sync-streams
```

---

## Lộ trình phát triển (Roadmap)

- [x] **Phase 0:** Khởi tạo kiến trúc, schema PostgreSQL, design tokens & Replay Contract.
- [x] **Phase 1:** Core Web, Match Center chuẩn giờ VN (GMT+7), Sanitizer & đồng bộ PandaScore/BO3.gg.
- [x] **Phase 2:** Watch Hub, Auto-Stream Scanner (YouTube/Twitch/Kick), Auto-Match BLV Việt Nam & YouTube Highlights.
- [x] **Phase 3:** Chế độ Chống Spoiler toàn cục, Swiss Stage, Playoffs Bracket, `/teams`, `/players`, Map Pool H2H, Fan Vote, Live Comments & PWA.
- [ ] **Phase 4:** Python Demo Worker (`demoparser2`), 2D Minimap Replay trên HTML5 Canvas (Cloudflare R2 + Google Drive Cold Archive) & AI Recap tiếng Việt (Gemini API).
- [ ] **Phase 5:** Mini Pick'Em xuất ảnh PNG chia sẻ cộng đồng & tối ưu hiệu năng toàn diện.

Chi tiết đặc tả kỹ thuật xem thêm tại [`PROJECT_BLUEPRINT.md`](PROJECT_BLUEPRINT.md), [`docs/UI_THEME.md`](docs/UI_THEME.md) và [`docs/REPLAY_CONTRACT.json`](docs/REPLAY_CONTRACT.json).

---

## Miễn trừ trách nhiệm

**CS2 Major VN Hub** là dự án độc lập, phi thương mại phục vụ cộng đồng Counter-Strike Việt Nam. Dự án không liên kết, không được tài trợ hay chứng thực bởi **Valve Corporation**, **PGL**, **ESL**, **BLAST** hay bất kỳ đơn vị tổ chức giải đấu nào. Counter-Strike 2 và các nhãn hiệu liên quan thuộc quyền sở hữu của chủ sở hữu tương ứng.

Dữ liệu giải đấu tham khảo từ **PandaScore API** & **Liquipedia** (giấy phép **CC-BY-SA 3.0**). Website chỉ nhúng trình phát livestream chính chủ từ YouTube/Twitch/Kick và hoàn toàn không chứa nội dung cá cược hay tỷ lệ kèo.
