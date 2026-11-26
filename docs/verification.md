# Xác minh bản bàn giao

- `npm run build` thành công. Vite báo kích thước bundle 3D tải theo yêu cầu và cảnh báo chỉ thị React của Lucide.
- Sáu kiểm thử Playwright đã qua với Chromium hệ thống và PostgreSQL cục bộ bằng PGlite. Phạm vi gồm gửi và chia sẻ, phát lại với giảm chuyển động, giữ kín trước giờ mở, khóa cây và khóa khách, chống gửi trùng, tài khoản, khôi phục một lần, cách ly chiến dịch, ẩn quà, tranh chấp nhận quà đáp lễ và ảnh chụp hai kích thước.
- `wrangler deploy --dry-run` đã đóng gói thành công Worker và static assets. Không có kiểm thử trực tiếp trên Supabase/Hyperdrive.
- Ảnh chụp có trong `docs/screenshots`. Bản đồ họa tạm thời tại https://wishtree-visual-preview.east-paint.workers.dev và trang ảnh duyệt tại https://wishtree-visual-preview.east-paint.workers.dev/review/.
- Chromium đã mở QR, chạy hiệu ứng và tải GLB bằng WebGL2 trên bản build xem thử tại máy cục bộ. URL Cloudflare, trang ảnh và tệp GLB trả về đúng dữ liệu build qua HTTPS.
- `npm audit --omit=dev` báo 0 lỗ hổng tại thời điểm chạy. Workerd cục bộ chạy thành công cấu hình scrypt của Worker. Thời gian đo một lần là 185 ms trên máy này, cần đo CPU thực tế trước khi chọn hạn mức Cloudflare cho bản có tài khoản.

## Cảnh Giáng sinh WebGL — 26/11/2026

- Ảnh cảnh 3D được chụp với Chromium WebGL tại 1440 × 900 và 390 × 844. Kiểm thử trình duyệt đã chạy gửi thử, theo dõi đủ năm giai đoạn mở quà, rồi kiểm tra chuyển về ảnh tĩnh và bỏ qua hiệu ứng.
- Năm bài kiểm thử chức năng đã qua, bao gồm gửi và chia sẻ khi trình duyệt không tải được model cây. Bài chụp ảnh tùy chọn được chạy riêng cho bản đồ họa. Build và Wrangler dry-run thành công.
- Bản Cloudflare tạm thời đã tải lên model, trình giải mã texture và ảnh duyệt mới. Cần duyệt hình ảnh và đo hiệu năng trên thiết bị iOS/Android thật trước khi phát hành.
