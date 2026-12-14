# NSTWAR Custom FiveM Launcher (Cơ chế Metadata Proxy)

Bộ mã nguồn xây dựng Launcher FiveM riêng cho server **NSTWAR** theo mô hình **Bootstrapper (`CitiLaunch`) + Cloudflare Worker Metadata Proxy**:
- Người chơi tải 1 file `NSTWAR.exe` duy nhất, chạy độc lập với FiveM gốc.
- 95% file lõi của FiveM và patch GTA V tải trực tiếp từ CDN gốc của FiveM (không tốn tiền thuê server lưu trữ lớn).
- Chỉ những file bạn muốn tùy biến (giao diện `citizen/ui.zip`, logo, cấu hình server...) mới được Cloudflare Worker tráo vào manifest.

## Cấu trúc thư mục

- `worker/` — Cloudflare Worker Metadata Proxy (`src/index.js`, `wrangler.toml`)
- `scripts/patch-launcher.ps1` — Script đổi tên sản phẩm, protocol, icon và trỏ `CFX_UPDATER_URL` về Worker
- `scripts/hash-custom-file.ps1` — Tool tính `Size`, `SHA1`, `SHA256` để thêm file tùy biến vào `CUSTOM_OVERRIDES`
- `.github/workflows/build-launcher.yml` — Workflow build `NSTWAR.exe` miễn phí trên máy ảo Windows của GitHub Actions
- `assets/icon.ico` — (Tùy chọn) Đặt icon `.ico` của server bạn vào đây trước khi build

## Quy trình triển khai 3 bước

### Bước 1: Deploy Cloudflare Worker (miễn phí)
1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create Worker**.
2. Đặt tên (ví dụ `nstwar-metadata-proxy`), dán nội dung file `worker/src/index.js` vào và bấm **Deploy**.
3. Copy đường dẫn Worker (dạng `https://nstwar-metadata-proxy.<ten-cua-ban>.workers.dev`).
4. Mở thử URL đó trên trình duyệt: nếu hiện JSON `"status": "ok"` là Worker đã chạy thành công!

### Bước 2: Build `NSTWAR.exe` bằng GitHub Actions (không tốn ổ cứng máy bạn)
1. Tạo 1 repository mới trên GitHub (Private hoặc Public) và tải toàn bộ thư mục `c:\NSTWAR` lên đó.
2. (Tùy chọn) Đặt file logo `icon.ico` vào `assets/icon.ico`.
3. Vào tab **Actions** → chọn **Build NSTWAR Launcher (CitiLaunch)** → bấm **Run workflow**.
4. Nhập:
   - `product_name`: `NSTWAR`
   - `updater_url`: dán URL Worker ở Bước 1 (không có dấu `/` ở cuối)
   - `link_protocol`: `nstwar`
5. Đợi build xong → tải file `NSTWAR-Launcher` ở mục **Artifacts** về máy test!

### Bước 3: Tùy biến giao diện / file riêng (nếu muốn)
Chạy lệnh PowerShell trên máy để lấy thông số dán vào `CUSTOM_OVERRIDES` trong `worker/src/index.js`:

```powershell
.\scripts\hash-custom-file.ps1 `
  -FilePath "duong-dan-toi\ui.zip" `
  -TargetName "citizen/ui.zip" `
  -DownloadUrl "https://github.com/<user>/<repo>/releases/download/v1.0/ui.zip"
```
