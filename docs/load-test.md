# Kiểm thử tải dữ liệu cây

Ngày chạy 26/11/2026. Mỗi khách mô phỏng thực hiện một GET tới `/api/trees/giang-sinh` và xác nhận phản hồi JSON có số lượng quà. Chạy lần lượt từ cùng một máy Linux, Node 24, Hono và PGlite trong bộ nhớ, cây cộng đồng có dữ liệu seed và chưa có quà. Tối đa 64 yêu cầu đang xử lý ở mỗi lượt.

| Khách mô phỏng | Yêu cầu đồng thời tối đa | Thời gian (s) | Yêu cầu/s | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.000 | 64 | 1,64 | 609 | 70,3 | 313,4 | 530,0 | 0 |
| 10.000 | 64 | 8,05 | 1.242 | 38,7 | 100,0 | 166,8 | 0 |
| 50.000 | 64 | 29,09 | 1.719 | 33,5 | 61,7 | 104,2 | 0 |
| 100.000 | 64 | 54,65 | 1.830 | 31,9 | 56,2 | 74,7 | 0 |

Lượt đầu là lượt lạnh và có p95 cao hơn. Sau khi nóng, tốc độ dao động quanh 1.700–1.830 yêu cầu/s ở hai lượt lớn. Số liệu chưa tách CPU của bộ phát tải, Node và PGlite, vì chúng chạy chung máy. Phép đếm quà theo cây vẫn phải đọc các bản ghi phù hợp khi cây có nhiều quà. Chưa đo tải ghi đồng thời trên cây đông quà, CDN, Hyperdrive, mạng và thời điểm mở quà. 100.000 là số khách mô phỏng trong một lượt, với mức đồng thời giới hạn ở 64 yêu cầu.

```sh
WISHTREE_API_PORT=8788 npm run api
# Terminal khác
node scripts/load.mjs
```
