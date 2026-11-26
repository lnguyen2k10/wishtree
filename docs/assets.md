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
