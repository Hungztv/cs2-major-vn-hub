---
alwaysApply: true
---

# CS2 Major VN Hub — Project Rules (Luật Cứng)

Mọi Agent và lập trình viên làm việc trên repository này **BẮT BUỘC** tuân thủ tuyệt đối các quy tắc dưới đây. Mọi vi phạm ở mục Bản quyền & Pháp lý hoặc Quota/Bảo mật đều được coi là lỗi nghiêm trọng (Blocker).

---

## 1. Quy trình làm việc (Workflow)

1. **Đọc Blueprint trước khi code:** Luôn đọc `PROJECT_BLUEPRINT.md` (và các contract liên quan trong `docs/`, `supabase/schema.sql`) trước khi bắt đầu bất kỳ task nào.
2. **Làm cuốn chiếu theo Checklist:** Thực hiện tuần tự theo Master Checklist trong `PROJECT_BLUEPRINT.md`. Ngay sau khi hoàn thành và kiểm thử một task, tự động cập nhật dấu `[x]` tương ứng trong `PROJECT_BLUEPRINT.md`.
3. **Không tự ý refactor ngoài phạm vi:** Chỉ sửa đúng file/module thuộc phạm vi task đang làm. Không đổi cấu trúc thư mục, không nâng cấp dependency lớn, không thay đổi schema/contract khi chưa được yêu cầu rõ ràng.
4. **Giao tiếp:** Luôn giao tiếp bằng tiếng Việt ngắn gọn, rõ ràng, đi thẳng vào vấn đề và báo cáo đúng thực tế đã kiểm chứng.

---

## 2. Bản quyền & Pháp lý Việt Nam (ZERO TOLERANCE)

1. **CẤM TUYỆT ĐỐI dữ liệu cá cược / tỷ lệ kèo:**
   - Không lưu trữ, không truyền tải, không hiển thị bất kỳ dữ liệu nào liên quan đến cá cược (`odds`, `betting`, `bookmaker`, `wager`, `handicap`, nhà cái, link affiliate cá cược).
   - Bắt buộc lọc bỏ (strip/sanitize) toàn bộ field liên quan ngay tại tầng Backend/Ingestion trước khi ghi vào DB hoặc trả về API.
   - Tuyệt đối không tạo cột liên quan đến kèo/tỷ lệ cược trong PostgreSQL.
2. **CẤM scrape `hltv.org`:**
   - Tuyệt đối không viết crawler/scraper, không gửi request tự động lấy dữ liệu từ `hltv.org`.
   - Chỉ sử dụng các nguồn API hợp pháp:
     - **PandaScore API** (lịch thi đấu, tỷ số, đội tuyển, giải đấu).
     - **Liquipedia API** (bổ sung bracket/Swiss/thông tin giải — **bắt buộc** tuân thủ rate limit và ghi rõ nguồn giấy phép **CC-BY-SA 3.0** trên giao diện).
     - **Twitch Helix API** & **YouTube Data API v3** (quét luồng livestream).
3. **Chính sách nhúng Livestream (Official Embed Only):**
   - CHỈ nhúng trình phát chính chủ (`iframe` Embed) của **YouTube**, **Twitch**, **Kick**.
   - CẤM proxy luồng `.m3u8`, CẤM lấy stream key, CẤM re-up lậu hoặc vượt rào quảng cáo/DRM.
   - **Twitch Embed** bắt buộc truyền động tham số `parent` khớp chính xác với hostname đang chạy (ví dụ lấy từ `NEXT_PUBLIC_APP_DOMAIN` và/hoặc `window.location.hostname`, hỗ trợ `localhost` ở dev).
   - Mọi trang xem livestream luôn phải có:
     - Nút **"Mở trên nền tảng gốc"** (YouTube/Twitch/Kick) để ủng hộ caster/BTC.
     - **UI Fallback** rõ ràng khi kênh tắt quyền nhúng (`embeddable = false`), bị chặn bởi CSP/AdBlock hoặc iframe không tải được.
4. **Tài sản hình ảnh & Miễn trừ trách nhiệm:**
   - Chỉ sử dụng logo đội tuyển trả về từ API hợp pháp (hoặc ảnh SVG/PNG có bản quyền hợp lệ).
   - KHÔNG hotlink ảnh chân dung tuyển thủ từ các trang bên thứ 3 (như HLTV).
   - Footer toàn trang **bắt buộc** hiển thị Disclaimer miễn trừ trách nhiệm: khẳng định dự án phi lợi nhuận/độc lập của cộng đồng Việt Nam, không trực thuộc hay được tài trợ bởi **Valve Corporation**, **Counter-Strike 2**, **PGL**, **ESL**, **BLAST**, hoặc bất kỳ đơn vị tổ chức giải đấu nào; mọi nhãn hiệu thuộc quyền sở hữu của chủ sở hữu tương ứng.

---

## 3. Hiệu năng, Quota & Kiến trúc Lưu trữ 2 tầng

1. **Tối ưu Quota YouTube Data API v3:**
   - **CẤM DÙNG `search.list`** (tốn 100 quota units / request).
   - **BẮT BUỘC** dùng tổ hợp tiết kiệm quota (tổng **2 units / lần quét kênh**):
     1. `playlistItems.list` trên uploads playlist ID của kênh (đổi prefix `UC...` -> `UU...`) — **1 unit**.
     2. `videos.list?part=snippet,liveStreamingDetails` (gộp batch tối đa 50 video IDs mỗi lần gọi) — **1 unit**.
   - Dùng kết quả `liveBroadcastContent` và `liveStreamingDetails` để phát hiện chính xác các luồng `upcoming` và `live`.
2. **Bảo vệ API bên thứ 3 & Caching:**
   - TUYỆT ĐỐI không gọi API bên thứ 3 (PandaScore, Liquipedia, Twitch, YouTube, Gemini) trực tiếp từ trình duyệt Frontend.
   - Mọi luồng đồng bộ phải chạy qua Backend API Routes / Cron Job / Worker, lưu xuống **Supabase PostgreSQL** và cache nóng bằng **Upstash Redis** (TTL phù hợp: 15–30s cho trận LIVE, 5–15 phút cho lịch đấu/standings).
3. **Kiến trúc Lưu trữ 2 tầng (Two-Tier Storage):**
   - **Tầng 1 — Google Drive (Cold Archive nội bộ):** CHỈ dùng cho Python Demo Worker lưu trữ file `.dem` gốc (dung lượng lớn ~200MB–500MB/map). **TUYỆT ĐỐI** không trả link Google Drive, `drive_file_id`, hay OAuth/Service Account token ra Frontend hoặc Public API.
   - **Tầng 2 — Cloudflare R2 (Public CDN):** CHỈ phục vụ file dữ liệu 2D Minimap Replay nén `.json.gz` (~200KB–1MB/map) cho Web tải về render Canvas.
4. **Xử lý Demo an toàn bộ nhớ (`/tmp` Lifecycle):**
   - Python Worker tải và parse file `.dem` trong thư mục tạm `/tmp`.
   - Downsample dữ liệu vị trí/trạng thái xuống **8–16 tick/s** (từ 64 tick gốc) cho 2D Minimap Replay để tối ưu băng thông và hiệu năng Canvas.
   - Đẩy file `.dem` gốc lên Google Drive, đẩy `.json.gz` lên Cloudflare R2, cập nhật metadata vào Supabase.
   - **Xóa ngay** toàn bộ file tạm trong `/tmp` ngay sau khi xử lý xong (bắt buộc bọc trong `try ... finally` để tránh đầy ổ đĩa kể cả khi crash).

---

## 4. Chuẩn UX/UI & Chất lượng Mã nguồn

1. **Múi giờ (Timezone):**
   - Database (`PostgreSQL`) và mọi API payload lưu trữ & truyền tải thời gian ở chuẩn **UTC** (`TIMESTAMPTZ` / ISO 8601 kết thúc bằng `Z`).
   - Frontend bắt buộc chuyển đổi và hiển thị thống nhất theo giờ Việt Nam (**`Asia/Ho_Chi_Minh`, GMT+7**).
2. **Chế độ Chống Spoiler (`isSpoilerFree`):**
   - Mọi component hiển thị tỷ số trận đấu, kết quả map, đội thắng/thua, trạng thái đi tiếp/bị loại, highlight mang tính tiết lộ kết quả **bắt buộc** kết nối với state toàn cục `isSpoilerFree` (lưu `localStorage`).
   - Khi `isSpoilerFree === true`: tự động làm mờ (`blur`) hoặc ẩn tỷ số/kết quả; cho phép người dùng chủ động click mở từng trận riêng lẻ mà không làm lộ các trận khác.
3. **Thiết kế giao diện:**
   - **Mobile-First**, tối ưu thao tác một tay cho người xem trên điện thoại.
   - **Dark Mode mặc định** theo bảng màu chuẩn trong `docs/UI_THEME.md`.
4. **Tiêu chuẩn lập trình & Bảo mật:**
   - **Next.js (`apps/web`):** TypeScript `strict: true`, tuân thủ App Router, tách rõ Server Components và Client Components, validate input/response (ví dụ Zod).
   - **Python Worker (`services/demo-worker`):** Bắt buộc dùng đầy đủ Python type hints và **Pydantic** để validate cấu trúc dữ liệu (đặc biệt tuân thủ `docs/REPLAY_CONTRACT.json`).
   - **Secrets:** Tuyệt đối không hardcode API key, token, private key, hay connection string trong code. Mọi biến nhạy cảm phải đọc từ biến môi trường và khai báo khóa mẫu tại `.env.example`.
