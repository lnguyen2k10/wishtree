# WishTree

Bản Giáng sinh tiếng Việt cho cây cộng đồng, cây cá nhân và chiến dịch thương hiệu. Khách gửi lời chúc qua link hoặc QR, chọn kiểu gói và nhận quà đáp lễ ở chiến dịch. Chủ cây xem danh sách hộp quà đã niêm phong, ẩn hộp quà và mở lời chúc khi tới giờ máy chủ. Quà đáp lễ chứa lời chúc, không có giá trị đổi thưởng.

## Chạy trên máy

Yêu cầu Node.js 24 và npm. Mở hai terminal tại thư mục dự án.

```sh
npm ci
npm run api
```

```sh
npm run dev -- --host 127.0.0.1
```

Mở `http://127.0.0.1:5173`. API cục bộ dùng PGlite với các migration PostgreSQL chung. Mặc định dữ liệu mất khi khởi động lại. Dùng `WISHTREE_DB_DIR=.local-db npm run api` để giữ dữ liệu. Cấu hình mặc định dùng múi giờ Việt Nam cho giờ mở cây cộng đồng. Form chiến dịch gửi thời điểm UTC từ giờ địa phương của thiết bị.

## Kiểm thử

```sh
npx playwright install chromium
npm run build
npm test
npx wrangler deploy --dry-run
```

Đặt `WISHTREE_SCREENSHOTS=1` khi chạy kiểm thử để cập nhật ảnh trong `docs/screenshots`. Có thể đặt `WISHTREE_CHROMIUM` thành đường dẫn Chromium cài sẵn. Xem [kết quả tải](docs/load-test.md) và [nguồn tài sản](docs/assets.md).

## Cloudflare

Bản trực tuyến tạm thời chạy build `VITE_VISUAL_PREVIEW=1` và phục vụ cảnh, QR, hiệu ứng gửi thử và mở thử. Gửi thử chạy hoạt ảnh tại chỗ. Form gửi vào cơ sở dữ liệu và tài khoản được ẩn ở chế độ này. Bản dùng dữ liệu cần các bước sau trong tài khoản Cloudflare và dự án Supabase dành riêng cho WishTree.

1. Áp dụng các migration theo thứ tự trong `supabase/migrations`. Không thêm schema `wishtree` vào danh sách schema công khai của Data API. Tạo một PostgreSQL login riêng cho Worker và cấp quyền truy cập riêng vào schema này bằng `docs/runtime-role.sql`.
2. Tạo Hyperdrive cho kết nối PostgreSQL của login trên, tắt cache câu truy vấn để giữ nhất quán cho dữ liệu tài khoản và giờ mở quà. Đặt cấu hình `hyperdrive` của `wrangler.jsonc` với binding `HYPERDRIVE` và ID của tài nguyên mới.
3. Tạo Turnstile widget cho hostname của ứng dụng. Đặt `TURNSTILE_SITE_KEY` làm biến Worker và nạp `TURNSTILE_SECRET` bằng `wrangler secret put TURNSTILE_SECRET`.
4. Tuỳ chọn R2. Tạo bucket riêng, thêm binding `MEDIA`, tải tệp `public/media` theo khóa `media/<tên-tệp>`. Worker dùng bản đóng gói khi đối tượng R2 thiếu hoặc đọc lỗi.
5. Chạy `npm run build && npm run deploy` với tài khoản Cloudflare phù hợp. Kiểm tra trên URL trả về bằng tài khoản và chiến dịch thử trước khi chia sẻ cây thật.

Thử nghiệm Worker cục bộ chỉ xác minh đóng gói. Hiện chưa có tài nguyên Hyperdrive, R2, Supabase hoặc Turnstile được gắn trên bản trực tuyến. Không dùng dự án Supabase khác của tài khoản.

## Giới hạn hiện tại

- Cây thông, vật trang trí và hộp quà dùng mô hình 3D. Rừng và hươu dùng nền dựng sẵn. Cảnh giảm mật độ điểm ảnh trên điện thoại và chuyển về ảnh tĩnh nếu WebGL lỗi. Chất lượng thị giác cần được duyệt trên thiết bị mục tiêu.
- Chiến dịch hỗ trợ tạo cây, đặt giờ, link/QR, đếm lượt gửi và nhận quà đáp lễ, hộp quà và ẩn nội dung. Chưa có bộ nhận diện tuỳ biến, tồn kho, phân bổ giải thưởng, đổi thưởng hoặc hàng đợi. Phần thưởng có giá trị đang tắt.
- Mã khôi phục dùng một lần và không có email phục hồi. Hộp thư hiển thị tối đa 100 hộp quà cũ nhất. Mã nhận quà khách và chìa khoá mở quà của khách nằm trong trình duyệt đã gửi.
- Cảnh mai vàng Tết và các bài kiểm thử tải phân tán qua Cloudflare/Supabase còn ở giai đoạn sau.

## Chi phí dự kiến

Bản đồ họa tạm thời đã tải lên bằng tùy chọn preview của Wrangler. Chưa mua asset hoặc bật gói trả phí cho bản này. Mốc ước tính để lập ngân sách cho gói Workers Paid và Supabase Pro là **30 USD/tháng** trước thuế, chưa tính phần vượt hạn mức, lưu trữ, R2, hàng đợi và tên miền. Mốc tham khảo gồm Workers Paid từ 5 USD/tháng và Supabase Pro từ 25 USD/tháng. [Cloudflare](https://developers.cloudflare.com/workers/platform/pricing/) · [Supabase](https://supabase.com/pricing)
