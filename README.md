# WishTree

Bản Giáng sinh tiếng Việt cho cây cộng đồng, cây cá nhân và chiến dịch thương hiệu. Khách gửi lời chúc qua link hoặc QR, chọn kiểu gói và nhận quà đáp lễ ở chiến dịch. Chủ cây xem danh sách hộp quà đã niêm phong, ẩn hộp quà và mở lời chúc khi tới giờ máy chủ. Quà đáp lễ chứa lời chúc, không có giá trị đổi thưởng.

## Cảnh Wonderland và cây Giáng sinh

Đường dẫn `/cay/<slug>` dùng cảnh Wonderland 3D cho cây Giáng sinh khi WebGL sẵn sàng. Cây thật lấy vị trí hộp quà từ API. Cảnh lớp động dự phòng giữ được thao tác gửi, chia sẻ và mở quà. Chủ cây có thể bấm hộp trực tiếp hoặc dùng kho quà. Máy chủ kiểm tra quyền và thời điểm mở trước khi cung cấp lời chúc. Đường dẫn `/wonderland` là bản duyệt mỹ thuật, dùng dữ liệu trên trình duyệt.

Cây cá nhân và cây công ty lưu kích cỡ và ảnh nền trong PostgreSQL. Chủ cây có thể xem thử rồi bấm **Lưu cây** để công bố ảnh cho người mở liên kết. Ảnh được chuyển sang JPEG ở trình duyệt và tải riêng khi xem cây. Gỡ hoặc thay ảnh làm đường dẫn ảnh cũ hết hiệu lực trên máy chủ. Áp dụng migration `tree_size_and_background` trước khi chạy bản Worker này.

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
npm run test:db
npm test
npx wrangler deploy --dry-run
```

Đặt `WISHTREE_SCREENSHOTS=1` khi chạy kiểm thử để cập nhật ảnh trong `docs/screenshots`. Có thể đặt `WISHTREE_CHROMIUM` thành đường dẫn Chromium cài sẵn. Xem [kết quả tải](docs/load-test.md) và [nguồn tài sản](docs/assets.md).

## Cloudflare

Bản trực tuyến tạm thời chạy build `VITE_VISUAL_PREVIEW=1` và phục vụ cây thông, cây mai và cây công ty mẫu. Luồng thử gồm viết lời chúc, chọn hộp, gắn lên cây, nhận và mở trong hộp thư. Lựa chọn trang trí và quà thử lưu cục bộ trên thiết bị. Form gửi vào cơ sở dữ liệu và tài khoản được ẩn ở chế độ này. Bản dùng dữ liệu cần các bước sau trong tài khoản Cloudflare và dự án Supabase dành riêng cho WishTree.

1. Áp dụng các migration theo thứ tự trong `supabase/migrations`. Không thêm schema `wishtree` vào danh sách schema công khai của Data API. Tạo một PostgreSQL login riêng cho Worker và cấp quyền truy cập riêng vào schema này bằng `docs/runtime-role.sql`.
2. Tạo Hyperdrive cho kết nối PostgreSQL của login trên, tắt cache câu truy vấn để giữ nhất quán cho dữ liệu tài khoản và giờ mở quà. Đặt cấu hình `hyperdrive` của `wrangler.jsonc` với binding `HYPERDRIVE` và ID của tài nguyên mới.
3. Tạo Turnstile widget cho hostname của ứng dụng. Đặt `TURNSTILE_SITE_KEY` làm biến Worker và nạp `TURNSTILE_SECRET` bằng `wrangler secret put TURNSTILE_SECRET`.
4. Tuỳ chọn R2. Tạo bucket riêng, thêm binding `MEDIA`, tải tệp `public/media` theo khóa `media/<tên-tệp>`. Worker dùng bản đóng gói khi đối tượng R2 thiếu hoặc đọc lỗi.
5. Chạy `npm run build && npm run deploy` với tài khoản Cloudflare phù hợp. Kiểm tra trên URL trả về bằng tài khoản và chiến dịch thử trước khi chia sẻ cây thật.

Thử nghiệm Worker cục bộ chỉ xác minh đóng gói. Hiện chưa có tài nguyên Hyperdrive, R2, Supabase hoặc Turnstile được gắn trên bản trực tuyến. Không dùng dự án Supabase khác của tài khoản.

## Tính năng và giới hạn hiện tại

- Mỗi cây hiện tên chủ sở hữu hoặc thương hiệu. Chủ cây đổi mùa, bối cảnh, dây đèn, nhạc nền, tên cây và giờ mở theo quy tắc khóa. Nhạc nền phát khi người xem bấm bật âm thanh.
- Cây thông và bản cây mai vàng có 1.000 điểm neo tính từ mesh. Máy chủ cấp một vị trí duy nhất theo cây cho mỗi quà. Vị trí chưa nhận quà được ẩn. Vị trí đã cấp giữ nguyên qua tải lại, còn hộp thư vẫn nhận quà sau mốc 1.000. Vị trí của quà đã ẩn không cấp lại.
- Khách gửi vào chiến dịch có cây tạm riêng giữ hộp quà đáp lễ. Mã nhận nằm trên trình duyệt đã gửi. Khi nhận vào tài khoản, quà giữ nguyên giờ mở và rời cây tạm. Hộp thư chia trang và hiển thị trạng thái đã mở.
- Chiến dịch quản lý logo HTTPS, màu sắc, điều kiện, QR theo cửa hàng, đối soát số lượt truy cập, quà và mở quà, cùng xuất CSV của người đồng ý liên hệ. Chủ thể có thể rút đồng ý trên trình duyệt giữ biên nhận.
- Voucher số lượng cố định có kho, cấp trên máy chủ sau giờ mở, một lượt mỗi tài khoản mỗi chiến dịch và xác nhận đổi duy nhất. Bản live chỉ được bật sau khi duyệt pháp lý và cấu hình `VOUCHERS_APPROVED=1`. Chế độ rút thăm dùng số ngẫu nhiên mật mã trên máy chủ và lưu một kết quả mỗi tài khoản. Cần duyệt pháp lý riêng và bật thêm `LUCKY_DRAW_APPROVED=1` để sử dụng thật.
- Sau khôi phục mật khẩu, mã mới thay thế mã cũ và các phiên trước bị thu hồi. Email khôi phục tùy chọn được ẩn nếu chưa cấu hình nhà gửi. Thư xác minh và khôi phục dùng mã một lần 20 phút. Khi bật, cấu hình `RECOVERY_EMAIL_FROM` với địa chỉ Resend đã xác minh và lưu `RECOVERY_EMAIL_API_KEY` qua Worker secret.
- Mô hình Tết hiện chuyển thể từ model hoa anh đào CC0 với cánh vàng, cần duyệt mỹ thuật cây mai trên thiết bị thật. Cần đo tải phân tán trên Cloudflare/Supabase, gồm gửi đồng thời vào cây lớn và giờ mở quà. Tích hợp QR với 1booking.asia và thử nghiệm giá vẫn cần quyền tích hợp và chiến dịch thương mại.

## Chi phí dự kiến

Bản đồ họa tạm thời đã tải lên bằng tùy chọn preview của Wrangler. Chưa mua asset hoặc bật gói trả phí cho bản này. Mốc ước tính để lập ngân sách cho gói Workers Paid và Supabase Pro là **30 USD/tháng** trước thuế, chưa tính phần vượt hạn mức, lưu trữ, R2, hàng đợi và tên miền. Mốc tham khảo gồm Workers Paid từ 5 USD/tháng và Supabase Pro từ 25 USD/tháng. [Cloudflare](https://developers.cloudflare.com/workers/platform/pricing/) · [Supabase](https://supabase.com/pricing)

## Duyệt cây công ty

Chiến dịch mới bắt đầu ở bản nháp. Chủ cây gửi duyệt trong mục **Cây công ty**. Quản trị viên đăng nhập bằng tài khoản được cấp quyền và mở `/admin/campaigns`. Chủ cây lên lịch nhận lời chúc sau khi được duyệt. Cây nhận quà từ lúc bắt đầu cho tới giờ mở quà, hoặc tới lúc chủ cây hay quản trị viên tạm dừng.

Áp dụng migration `campaign_publication_workflow` và cấu hình biến Worker `ADMIN_ACCOUNT_IDS` bằng danh sách UUID tài khoản quản trị, phân cách bằng dấu phẩy. API cục bộ dùng biến `WISHTREE_ADMIN_ACCOUNT_IDS`. Nhật ký ghi người thao tác và thời điểm chuyển trạng thái. Quyền duyệt chiến dịch độc lập với cờ bật voucher.

## Quản trị tài khoản và yêu cầu dữ liệu

Sau migration `account_administration`, quản trị viên dùng `/admin` để xem số liệu hệ thống, `/admin/users` để tìm và khóa hoặc mở khóa tài khoản, và `/admin/privacy` để phản hồi yêu cầu dữ liệu. Người dùng gửi yêu cầu từ mục **Cây của tôi**. Trạng thái đã xử lý lưu thời điểm, người xử lý và phản hồi. Thao tác phản hồi không tự sửa hoặc xóa dữ liệu.

Khi khóa, phiên đang hoạt động bị thu hồi và tài khoản tạm thời không thể đăng nhập hoặc khôi phục mật khẩu. Mở khóa cho phép đăng nhập lại bằng phiên mới.

## Kiểm duyệt lời chúc

Sau migration `wish_reports`, chủ cây đã mở hộp quà có thể báo cáo lời chúc trong màn mở quà và xem kết quả tại **Cây của tôi**. Quản trị viên xử lý ở `/admin/moderation`. Khi quyết định ẩn, hộp biến mất khỏi cây và kho quà, còn trạng thái báo cáo giữ lại quyết định, người xử lý và thời điểm. Nội dung quà chỉ được đưa vào màn kiểm duyệt khi người nhận đã mở và báo cáo.
