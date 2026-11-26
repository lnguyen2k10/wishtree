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

## Nền tảng và điểm neo quà — 26/11/2026

- Build TypeScript/Vite và Wrangler dry-run thành công. Chín kiểm thử Playwright chức năng và hai kiểm thử PostgreSQL cục bộ đã qua.
- Hai cảnh WebGL đã sinh đúng 1.000 điểm neo. Chromium kiểm tra gửi thử, hộp xuất hiện trên cây và biểu mẫu đổi bối cảnh, dây đèn, nhạc. Ảnh duyệt mới gồm cây thông 1440 × 900 và cây mai 390 × 844.
- Dữ liệu kiểm thử gồm 1.002 lượt gửi vào một cây, trong đó 1.000 vị trí duy nhất được cấp. Kiểm thử cũng xác nhận gửi lại dùng cùng vị trí, quà hồi đáp dùng một lần, cây tạm bị thu hồi sau khi nhận, dữ liệu liên hệ chỉ khả dụng khi có đồng ý, và rút thăm/đổi voucher không cấp vượt kho trong các yêu cầu đồng thời. Email được kiểm thử với bộ gửi giả lập.
- [Bản trực tuyến tạm thời](https://wishtree-visual-preview.wary-sundae.workers.dev) và [ảnh duyệt](https://wishtree-visual-preview.wary-sundae.workers.dev/review/) đã đối chiếu qua HTTPS. Bản công khai là preview, chưa kết nối cơ sở dữ liệu hoặc dịch vụ gửi email sản xuất. Quà và voucher kiểm thử không có giá trị thật.

## Luồng cảnh 2.5D và chỉnh trực tiếp

- QR và link mở cùng giao diện với bản xem thử. Trong bản xem thử, cây thông, cây mai và cây công ty có luồng nhập lời chúc, chọn hình hộp, gắn hộp, nhận và mở. Bản công khai lưu quà xem thử và cấu hình tại thiết bị.
- Chromium kiểm tra nền nhà gỗ, tắt và bật màu dây đèn, lưu tải lại, hủy chỉnh sửa, quà nhận ở cảnh công ty mẫu, màu hộp giữ đúng và quay về hộp thư sau khi mở. Cảnh mở chạy 2.5D với phần nắp và thân độc lập. Hai cây có 1.000 tọa độ duy nhất mỗi cây.
- Build, Wrangler dry-run, 9 Playwright chức năng và 2 kiểm thử cơ sở dữ liệu qua. Cảnh và các lớp hình đối chiếu với tài nguyên đã phát hành qua HTTPS. Thiết bị iOS/Android vật lý và hậu trường Cloudflare–Supabase vẫn cần xác minh khi có staging.
- [Bản xem thử](https://wishtree-visual-preview.wary-sundae.workers.dev) · [Ảnh cảnh và luồng quà](https://wishtree-visual-preview.wary-sundae.workers.dev/review/)
