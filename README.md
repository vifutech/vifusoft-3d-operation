# VIFUSOFT 3D Operational Hub

Ứng dụng web dashboard điều hành **6 phòng ban vận hành VIFUSOFT** theo phong cách **Crystal Glassmorphism**, tích hợp không gian **Three.js 3D** giữa **ngân hà đa sắc theo bảng màu logo VIFUSOFT** (hành tinh, dải quang phổ, sao nhấp nháy, trung tâm điều hành 3D và 6 phân khu phòng ban mang biểu tượng nhận dạng lớn trên đỉnh mái), **Bảng Kanban 2D** phong cách Trello kéo-thả đồng bộ, màn hình **Đăng nhập bảo mật bằng token**, và backend **Google Apps Script (`Code.gs`)** kết nối Google Sheets.

Frontend là ứng dụng tĩnh thuần HTML/CSS/JS (ES Modules), **không cần bước build**, có thể deploy trực tiếp lên **GitHub Pages**.

---

## 1. Cấu trúc thư mục

```text
apps/OPERATIONAL_HUB/
├── index.html                  # Điểm vào ứng dụng (Be Vietnam Pro, Lucide, Three.js import map)
├── css/
│   └── styles.css              # Hệ thống Crystal Glassmorphism + Light/Dark theme
├── js/
│   ├── config.js               # Hằng số, 6 trụ cột VIFUSOFT, định dạng tiếng Việt
│   ├── mockData.js             # Dữ liệu giả lập CHỈ dùng cho chế độ "Xem thử Demo"
│   ├── api.js                  # Gọi Apps Script Web App (/exec) kèm token & chống lỗi CORS
│   ├── buildings.js            # Nạp 7 ảnh công trình & ghép biểu tượng nhận dạng lớn trên đỉnh mái
│   ├── scene3d.js              # Engine Three.js ngân hà quang phổ VIFUSOFT, hành tinh & sao băng
│   ├── kanban.js               # Bảng Kanban 2D kéo-thả đồng bộ dữ liệu
│   ├── assistant.js            # Trợ lý AI Linh Nhi (Gemini Free Tier, lịch sử đa hội thoại, resize)
│   ├── chatRenderer.js         # Render Markdown giàu định dạng, biểu đồ SVG, sơ đồ, tải file/PNG
│   ├── voice.js                # Bộ máy nhận diện giọng nói Web Speech API (Wake + Push-to-Talk)
│   ├── ui.js                   # Badge 2D bám 3D, Drawer chi tiết, Modals, Alerts, Matrix, Toasts
│   └── app.js                  # Bộ điều phối trạng thái và vòng đời ứng dụng
├── assets/
│   ├── vifusoft-logo.png       # Logo gốc VIFUSOFT (fallback tự động nếu chưa có .svg)
│   └── buildings/              # 7 ảnh PNG nền trong suốt (Trung tâm điều hành + 6 phòng ban)
├── backend/
│   ├── Code.gs                 # Mẫu backend Google Apps Script (SHA-256 + Gemini + AI_Jobs)
│   └── local_worker_example.mjs # Script Worker mẫu (Node 18+) chạy Antigravity / tác vụ nặng local
└── README.md                   # Tài liệu hướng dẫn cấu trúc 6 sheet & triển khai
```

> **Logo thương hiệu:** Giao diện sử dụng trực tiếp logo gốc `./assets/vifusoft-logo.png` và bản cục bộ `./assets/vendor/lucide.min.js` (không phụ thuộc CDN bên thứ ba).

---

## 2. Cấu trúc 6 Google Sheets (Bắt buộc dùng dấu `;` trong công thức)

Múi giờ khuyến nghị của Google Sheets: **`Asia/Ho_Chi_Minh`**.

> **LƯU Ý QUAN TRỌNG VỀ CÔNG THỨC:** Theo quy chuẩn hệ sinh thái VIFUSOFT (locale Việt Nam), toàn bộ công thức trên Google Sheets **BẮT BUỘC dùng dấu chấm phẩy (`;`)** để ngăn cách tham số thay vì dấu phẩy (`,`).

Bạn có thể chạy hàm `setupSpreadsheet()` trong `backend/Code.gs` để tự động tạo đủ 6 sheet sau:

### Sheet 1: `Tổng quan`
| Cột | Tiêu đề | Nội dung / Công thức mẫu (dòng 2) |
|---|---|---|
| A | Mã trụ cột | `product_lab`, `media_hub`, `sales_orders`, `license_center`, `cskh_chatbot`, `finance_ops` |
| B | Tên trụ cột | Tên tiếng Việt đầy đủ của 6 trụ cột |
| C | Tổng việc | `=COUNTIF('Công việc'!$B$2:$B; A2)` |
| D | Đã hoàn thành | `=COUNTIFS('Công việc'!$B$2:$B; A2; 'Công việc'!$D$2:$D; "done")` |
| E | Đang thực hiện | `=COUNTIFS('Công việc'!$B$2:$B; A2; 'Công việc'!$D$2:$D; "in_progress")` |
| F | Chờ xử lý | `=COUNTIFS('Công việc'!$B$2:$B; A2; 'Công việc'!$D$2:$D; "todo")` |
| G | Trễ hạn | `=COUNTIFS('Công việc'!$B$2:$B; A2; 'Công việc'!$D$2:$D; "<>done"; 'Công việc'!$F$2:$F; "<"&NOW(); 'Công việc'!$F$2:$F; "<>")` |
| H | Tỷ lệ hoàn thành | `=IFERROR(D2/C2; 0)` (định dạng `0%`) |

### Sheet 2: `Công việc` (9 cột)
| Cột | Tiêu đề | Giá trị hợp lệ |
|---|---|---|
| A | Mã tác vụ | Tự sinh duy nhất `TK-XXXX` |
| B | Mã trụ cột | `product_lab` / `media_hub` / `sales_orders` / `license_center` / `cskh_chatbot` / `finance_ops` |
| C | Tiêu đề tác vụ | Văn bản ngắn gọn |
| D | Trạng thái | `todo` / `in_progress` / `done` |
| E | Mức ưu tiên | `high` / `medium` / `low` |
| F | Hạn hoàn thành | `yyyy-MM-dd` hoặc `yyyy-MM-dd hh:mm` |
| G | Ghi chú | Mô tả chi tiết (có thể gắn `[AI: Gemini]` hoặc `[AI: Antigravity]`) |
| H | Cập nhật lúc | ISO timestamp |
| I | Kết quả AI | Toàn văn kết quả sạch do Linh Nhi (Gemini) hoặc Gravity ghi lại |

### Sheet 3: `Sản phẩm & Truyền thông` (10 cột)
| Cột | Tiêu đề | Ví dụ |
|---|---|---|
| A | Nhóm | `product_lab` hoặc `media_hub` |
| B | Mã chỉ số | `TON_KHO_V2` hoặc `youtubeViews`, `facebookViews`, `tiktokViews`, `scheduledPosts`, `demoVideos` |
| C | Tên hiển thị | `Lượt xem YouTube` |
| D | Giá trị số | `% tiến độ` (0–100) cho app, hoặc số views |
| E | PDF sẵn sàng | `1` / `0` (hoặc `TRUE` / `FALSE`) |
| F | KB sẵn sàng | `1` / `0` (hoặc `TRUE` / `FALSE`) |
| G | Ghi chú / Giai đoạn | Ví dụ: `Sẵn sàng phát hành` |
| H | QA sẵn sàng | `1` / `0` |
| I | Video Demo | `1` / `0` |
| J | Đang bán | `1` / `0` |

### Sheet 4: `Đơn hàng & Bản quyền`
Lưu các mã chỉ số của `sales_orders` (`appsSold`, `revenueMonth`, `websiteOrders`, `pendingOrders`) và `license_center` (`totalKeysIssued`, `activeKeys`, `expiringSoon`, `activationErrors`).

| Cột | Tiêu đề |
|---|---|
| A | Nhóm |
| B | Mã chỉ số |
| C | Tên hiển thị |
| D | Giá trị số |
| E | Ghi chú |

### Sheet 5: `CSKH & Tài chính`
Lưu các mã chỉ số của `cskh_chatbot` (`totalInquiries`, `botResolvedRate`, `adminTickets`, `avgReplyMinutes`) và `finance_ops` (`monthlyRevenue`, `monthlyExpense`, `aiToolsCost`, `domainStatus`, `backupStatus`, `lastBackupDate`).

| Cột | Tiêu đề |
|---|---|
| A | Nhóm |
| B | Mã chỉ số |
| C | Tên hiển thị |
| D | Giá trị số |
| E | Giá trị chữ (dùng cho `domainStatus`, `backupStatus`, `lastBackupDate`) |
| F | Ghi chú |

### Sheet 6: `AI_Jobs` (Hàng đợi Execution Plane cho Antigravity / Local Worker)
| Cột | Tiêu đề | Mô tả |
|---|---|---|
| A | Mã Job | Tự sinh `JOB-XXXX` |
| B | Loại tác vụ | `video_guide` / `export_pdf` / `capture_screens` / `build_kb` / `custom_ai` |
| C | Sản phẩm | Mã app mục tiêu (ví dụ: `TON_KHO_V2`, `BAO_TRI_TB`, `VIFUSOFT`) |
| D | Yêu cầu chi tiết | Nội dung lệnh giao từ Trợ lý AI |
| E | Trạng thái | `pending` / `running` / `done` / `failed` / `cancelled` |
| F | Link kết quả | Link Google Drive / thành phẩm sau khi Worker chạy xong |
| G | Tạo lúc | ISO timestamp |
| H | Cập nhật lúc | ISO timestamp |

> **Trợ lý AI Linh Nhi & Giọng nói:** Trợ lý mặc định và duy nhất của hệ thống là **`Linh Nhi`**, xưng "em" — gọi "anh", ưu tiên giải đáp dữ liệu 6 cụm vận hành (`Sản phẩm`, `Media Hub`, `Bán Hàng`, `Bản Quyền`, `CSKH & Bot`, `Tài Chính`) trước rồi mới suy luận tổng quát. Hỗ trợ cửa sổ chat kéo giãn tự do, thanh lịch sử đa hội thoại (tạo mới, đổi tên, xóa, kéo giãn độ rộng), đính kèm file/ảnh, vẽ biểu đồ, sơ đồ SVG, xuất file tài liệu (`.doc`, `.csv`, `.md`, `.html`, `.pdf`), và giọng nói Push-to-Talk / Wake Voice.

> **Kích hoạt Gemini Free Tier cho Trợ lý `Linh Nhi`:**
> 1. Lấy API key miễn phí tại Google AI Studio (`aistudio.google.com/apikey`).
> 2. Trong Apps Script Editor của file Google Sheets, chạy 1 lần:
>    ```js
>    function tempSetGemini() {
>      setupGeminiApiKey('DAN_KEY_CUA_BAN_VAO_DAY');
>    }
>    ```
>    *(Sau khi chạy xong, xóa key khỏi trình soạn thảo để bảo mật.)*
> 3. Chạy menu **`VIFUSOFT Hub → Kiểm tra kết nối Gemini AI`** để xác nhận `THÀNH CÔNG`.
> 4. Triển khai lại Web App (`/exec`) và đăng nhập Live trên Hub — có thể nhấn nút **`Kiểm tra model`** ngay trên thanh chọn model để hệ thống tự lọc các model Free Tier hoạt động tốt nhất (`gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-flash-lite`).
> 5. *(Tùy chọn khi dùng Demo cục bộ)*: dán key vào **Cài đặt → Gemini API Key (Free Tier — Tùy chọn cho Demo)** — key chỉ lưu `localStorage` trên trình duyệt của bạn, không bao giờ ghi vào repo.

> **Báo cáo đầu ngày & Local Worker:**
> - Chạy `setupGeminiApiKey('YOUR_KEY')` để bật tầng Gemini Flash Live.
> - Chạy `setupTelegramAlert('BOT_TOKEN', 'CHAT_ID')` và `setupDailyBriefingTrigger()` (08:00 sáng `Asia/Ho_Chi_Minh`).
> - Chạy Worker mẫu trên máy local:
>   ```powershell
>   $env:VIFU_API_URL = "https://script.google.com/macros/s/.../exec"
>   $env:VIFU_ADMIN_PASSWORD = "mat_khau_quan_tri_cua_ban"
>   node backend/local_worker_example.mjs
>   ```

---

## 3. Cài đặt Backend (`Code.gs`) & Tạo mật khẩu trong Script Properties

1. Tạo một file **Google Sheets** mới (ví dụ: `VIFUSOFT Operational Hub Data`).
2. Vào **Tiện ích mở rộng → Apps Script**.
3. Dán toàn bộ nội dung file `backend/Code.gs` vào trình soạn thảo Apps Script và lưu lại.
4. Chọn hàm **`setupSpreadsheet`** trên thanh công cụ → bấm **Chạy (Run)** → cấp quyền Google lần đầu. File Sheet sẽ tự động có đủ 5 tab đúng chuẩn.
5. **Tạo mật khẩu quản trị dạng hash (không lưu mật khẩu thô):**
   - Viết tạm 1 dòng gọi hàm ở cuối `Code.gs`:
     ```js
     function tempInitPw() {
       setupAdminPassword('ThayBangMatKhauManhCuaBan@2026');
     }
     ```
   - Chạy **`tempInitPw`** 1 lần.
   - Mở **Cài đặt dự án (biểu tượng bánh răng) → Thuộc tính tập lệnh (Script Properties)** để xác nhận đã có 2 khóa:
     - `ADMIN_PASSWORD_SALT`
     - `ADMIN_PASSWORD_HASH`
   - **XÓA ngay hàm `tempInitPw()`** để không lưu mật khẩu thô trong code.
6. Triển khai Web App:
   - Bấm **Triển khai (Deploy) → Tùy chọn triển khai mới (New deployment)**.
   - Chọn loại: **Ứng dụng web (Web app)**.
   - Thực thi dưới dạng: **Tôi (Me)**.
   - Ai có quyền truy cập: **Bất kỳ ai (Anyone)**.
   - Sao chép URL kết thúc bằng **`/exec`**.

> **Lưu ý bảo mật:** Mọi request đọc/ghi (`doGet`/`doPost`) đều bắt buộc gửi kèm session `token` do Apps Script cấp trong `CacheService` (hết hạn sau **4 giờ**). Nếu chưa đăng nhập hoặc token hết hạn, API trả về `{ ok: false, code: "UNAUTHORIZED" }` và giao diện tự động quay về màn hình Đăng nhập.

---

## 4. Triển khai lên GitHub Pages

1. Push **chỉ** thư mục frontend (`index.html`, `css/`, `js/`, `assets/`, `README.md`) lên repository GitHub của bạn (có thể để kèm `backend/Code.gs` làm mẫu vì không chứa secret).
2. **Đảm bảo repo public KHÔNG chứa:** mật khẩu thật, URL `/exec` thật hoặc dữ liệu khách hàng thật.
3. Trên GitHub → vào **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** chọn nhánh chính (`main`) và thư mục chứa `index.html` (`/` hoặc `/docs`).
4. Sau 1–2 phút, mở đường dẫn GitHub Pages được cấp.
5. Ở màn hình Đăng nhập:
   - Bấm **Xem thử Demo** để trải nghiệm ngay với dữ liệu giả lập.
   - Hoặc dán **URL `/exec`** + **Mật khẩu quản trị** để kết nối dữ liệu Google Sheets thật.
   - URL API và token chỉ lưu cục bộ trong `localStorage` của trình duyệt bạn.

---

## 5. Bảo vệ hiệu năng cho máy tầm trung (Quadro K2100M 2GB VRAM)

- Đã tắt `shadowMap` nặng trên WebGL renderer.
- Giới hạn `pixelRatio` tối đa `1.5`.
- Toàn bộ animation dùng `delta time` giới hạn (`<= 0.05s`) và tự tạm dừng khi chuyển sang tab khác hoặc mở chế độ **Bảng Kanban**.
- Số lượng hạt năng lượng, mây và sao được tối ưu gọn nhẹ để giữ tốc độ khung hình mượt mà.
