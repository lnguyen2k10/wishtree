# Nguồn tài sản WishTree

| Tệp | Nguồn | Phạm vi sử dụng |
| --- | --- | --- |
| `public/media/forest.webp` | Cảnh rừng Giáng sinh tạo riêng bằng OpenAI ImageGen | Ảnh dựng sẵn cho WishTree, theo điều khoản đầu ra ImageGen |
| `public/media/forest-mobile.webp` | Phiên bản cắt và nén từ cảnh trên | Ảnh nền điện thoại |
| `public/media/reveal.webp` | Cảnh hộp quà nhung tạo riêng bằng OpenAI ImageGen | Hình ảnh mở quà và dự phòng WebGL |
| `public/media/gift.glb` | Mô hình PBR nguyên bản tạo trong Blender | Thành phần của WishTree, không chứa mô hình hoặc texture của bên thứ ba |
| Biểu tượng UI | Lucide React | Giấy phép ISC đi kèm thư viện |

Bốn ảnh trong gói bàn giao chỉ được dùng để đối chiếu bố cục, ánh sáng và chất liệu. Chúng không nằm trong build. Không có tài sản mua ngoài. Mô hình hộp quà có thể dựng lại từ `assets/build_gift.py`. Cảnh và ảnh quà dùng WebP, bao gồm bản crop dành riêng cho điện thoại.

| Tài sản cảnh tương tác | Nguồn và giấy phép |
| --- | --- |
| `public/media/fir.glb` | Decorated Christmas Tree của tevy.dev, bản v1 LOD0, CC0 1.0. GLB dùng Meshopt và texture KTX2. [Nguồn](https://tevy.dev/models/christmas-tree) |
| `public/media/forest-clearing.webp` | Nền rừng và tuần lộc được chỉnh riêng từ cảnh WishTree bằng ImageGen. Cây và hộp quà được hiển thị theo thời gian thực ở lớp trước. |
| `public/media/basis/` | Basis Universal transcoder đi kèm Three.js, Apache 2.0. [Giấy phép](https://github.com/BinomialLLC/basis_universal/blob/master/LICENSE) |
| `public/media/mai.glb` | Cherry Blossom Tree của tevy.dev, v1 LOD0, CC0 1.0. Chuyển thể tông vàng trong thời gian thực cho bản Tết. [Nguồn](https://tevy.dev/models/cherry-blossom-tree) |
| `public/media/tet.webp`, `public/media/tet-clearing.webp` | Ảnh sân Tết tạo riêng bằng OpenAI ImageGen. Bản đầy đủ dùng khi WebGL lỗi, bản sân trống dùng cho cảnh 3D. |
| `public/media/lodge.webp` | Nền nhà gỗ lễ hội tạo riêng bằng OpenAI ImageGen. |
| Nhạc nền | Hai cách phối giai điệu gốc bằng Web Audio. |

| Lớp hình mới | Nguồn |
| --- | --- |
| `layer-pine.webp`, `layer-mai.webp` | Cây thông và mai vàng riêng trên nền trong suốt, tạo bằng ImageGen. Render cây, dây đèn và hộp quà thành các lớp độc lập. |
| `layer-gift.webp` | Hộp quà nhung riêng trên nền trong suốt, tạo bằng ImageGen. Nắp và thân chuyển động độc lập trong cảnh mở quà 2.5D. |
| `pine-anchors.json`, `mai-anchors.json` | Mỗi tệp chứa 1.000 tọa độ trong vùng tán đục của ảnh cây tương ứng, phân bố theo các ô để tránh dồn quà vào một chỗ. |
