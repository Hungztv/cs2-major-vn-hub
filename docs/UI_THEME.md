# UI Theme & UX Specification — CS2 Major VN Hub

Tài liệu quy ước hệ thống thiết kế (Design System) theo phong cách **Dark Mode CS2 Esports**, ưu tiên **Mobile-First**, hiển thị giờ Việt Nam (**GMT+7**) và hỗ trợ **Spoiler-Free** toàn cục.

---

## 1. Bảng màu chuẩn (Dark Mode Tokens)

| Vai trò | CSS Variable | Hex | Ứng dụng cụ thể |
| :--- | :--- | :--- | :--- |
| **Background chính** | `--bg-primary` | `#0f1115` | Nền trang toàn cục (`body`), nền khu vực Canvas 2D Replay |
| **Surface / Card** | `--bg-surface` | `#181b22` | Thẻ trận đấu (`MatchCard`), bảng Swiss, khung Watch Hub |
| **Elevated Surface** | `--bg-elevated` | `#202531` | Trạng thái hover card, dropdown, modal, thanh tab đang chọn |
| **Border tinh gọn** | `--border-subtle` | `#2a303d` | Viền card 1px, đường phân cách bảng và nhánh Playoffs |
| **Text chính** | `--text-primary` | `#f3f4f6` | Tên đội tuyển, tỷ số, tiêu đề trang |
| **Text phụ** | `--text-secondary` | `#9ca3af` | Tên giải, vòng đấu, giờ thi đấu GMT+7, tên caster |
| **Text mờ** | `--text-muted` | `#6b7280` | Disclaimer Footer, nhãn metadata nhỏ |
| **Phe Counter-Terrorist (CT)** | `--cs2-ct` | `#4a90e2` | Điểm CT trên 2D Minimap, thanh tỷ lệ round CT, badge phe CT |
| **Phe Terrorist (T)** | `--cs2-t` | `#e6a23c` | Điểm T trên 2D Minimap, thanh tỷ lệ round T, bom đã đặt, nút CTA chính |
| **Trạng thái LIVE** | `--status-live` | `#ef4444` | Chấm nhấp nháy `LIVE`, viền nhấn trận đang diễn ra |
| **Đi tiếp (Qualified 3-X)** | `--status-qualified` | `#22c55e` | Đội đã vượt qua vòng Swiss, badge thắng trận |
| **Bị loại (Eliminated X-3)** | `--status-eliminated` | `#dc2626` | Đội bị loại khỏi vòng Swiss, cảnh báo lỗi tải luồng |

> **Nguyên tắc tương phản:** Luôn đảm bảo tỷ lệ tương phản chữ/nền đạt chuẩn WCAG AA (>= 4.5:1) khi đặt chữ trắng/sáng trên `#0f1115` và `#181b22`.

---

## 2. Typography & Thời gian Việt Nam

- **Font chữ tiếng Việt:** Ưu tiên `Be Vietnam Pro` hoặc `Inter` (hỗ trợ đầy đủ dấu tiếng Việt sắc nét trên mọi kích thước).
- **Font số & đồng hồ:** Dùng `JetBrains Mono` hoặc lớp Tailwind `tabular-nums` cho mọi tỷ số (`13 - 11`), đồng hồ đếm ngược, giờ thi đấu (`21:30 GMT+7`) và thời gian bom trên 2D Replay để không bị nhảy layout.
- **Định dạng giờ chuẩn VN (`Asia/Ho_Chi_Minh`):**
  - Trong ngày: `HH:mm` (ví dụ: `21:30`) kèm nhãn nhỏ `GMT+7` ở header nhóm ngày.
  - Khác ngày: `dd/MM · HH:mm` (ví dụ: `05/12 · 01:00`).

---

## 3. Quy chuẩn Mobile-First & Bố cục

1. **Thiết kế từ màn hình `375px` trở lên:**
   - Thanh điều hướng trên mobile gọn gàng: Top Bar cố định chứa Logo + nút bật/tắt **Chống Spoiler**, Bottom Navigation Bar 4 mục chính (`Trận đấu`, `Xem Live`, `Bảng đấu`, `Pick'Em`).
   - Vùng chạm tối thiểu cho mọi nút bấm, tab chuyển caster và điều khiển replay là **`44px × 44px`**.
2. **Watch Hub trên Mobile:**
   - Khung video `aspect-video` (16:9) có thể ghim (sticky) phía trên cùng khi người dùng cuộn xuống chọn danh sách caster VN hoặc xem thống kê trận đấu.
   - Danh sách caster hiển thị ưu tiên tag **`VN`** nổi bật, số người xem trực tiếp và nền tảng (YouTube / Twitch / Kick).
   - Luôn có nút **"Mở trên [Nền tảng]"** ngay dưới player và **Fallback Card** rõ ràng khi kênh tắt nhúng (`is_embeddable = false`) hoặc iframe lỗi.
3. **2D Minimap Replay:**
   - Canvas vuông `1:1` co giãn mượt theo chiều ngang màn hình (`max-w-[640px]`), hỗ trợ thao tác chạm Play/Pause, đổi tốc độ (`0.5x`, `1x`, `2x`, `4x`), chọn round và danh sách Highlight tiếng Việt ngay phía dưới.

---

## 4. Quy ước Chế độ Chống Spoiler (`isSpoilerFree`)

Chế độ `isSpoilerFree` là trạng thái toàn cục (React Context + đồng bộ `localStorage`).

| Thành phần UI | Khi `isSpoilerFree = false` | Khi `isSpoilerFree = true` |
| :--- | :--- | :--- |
| **Tỷ số trận đấu (`MatchCard`)** | Hiển thị rõ `2 - 1`, làm nổi đội thắng | Thay bằng `• : •` hoặc hiệu ứng `blur-md select-none`, màu trung tính cho cả 2 đội |
| **Tỷ số từng map & đội thắng** | Hiển thị `13 - 11` + icon vương miện | Ẩn sau lớp phủ `"Bấm để xem kết quả"` (mở cục bộ chỉ riêng trận đó) |
| **Bảng Swiss (3-0 / 0-3)** | Hiện rõ nhóm Qualified (`#22c55e`) và Eliminated (`#dc2626`) | Ẩn badge thắng-thua / làm mờ cột Hiệu số & Kết quả cho tới khi người dùng bấm mở |
| **Nhánh Playoffs** | Hiển thị tên đội đã tiến vào vòng sau | Ẩn tên đội ở các ô kế tiếp chưa bấm mở bằng nhãn `"Đội thắng Trận X"` |
| **AI Recap & Highlights** | Hiển thị đầy đủ tiêu đề & nhận xét | Làm mờ các highlight có `spoiler_sensitive: true` và nút mở tóm tắt AI |

---

## 5. Footer Pháp lý & Nguồn dữ liệu (Bắt buộc)

Footer cố định ở cuối mọi trang phải bao gồm:
- **Disclaimer miễn trừ trách nhiệm:**
  > *"CS2 Major VN Hub là dự án độc lập, phi thương mại phục vụ cộng đồng Counter-Strike Việt Nam. Website không liên kết, không được tài trợ hay chứng thực bởi Valve Corporation, PGL, ESL, BLAST hay bất kỳ đơn vị tổ chức giải đấu nào. Counter-Strike 2 và các nhãn hiệu liên quan thuộc quyền sở hữu của chủ sở hữu tương ứng."*
- **Ghi nguồn dữ liệu hợp pháp:**
  > *"Dữ liệu giải đấu từ PandaScore API & Liquipedia (giấy phép CC-BY-SA 3.0). Website không chứa nội dung cá cược hay tỷ lệ kèo."*
