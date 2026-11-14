# YouTube Video Downloader Pro (Tải Trực Tiếp 100% - Không Chuyển Trang - Không Cần Đăng Nhập)

Tiện ích mở rộng Chrome (Manifest V3) tải video, nhạc gốc M4A, hình thu nhỏ và phụ đề từ YouTube **trực tiếp 100% về máy tính** (`chrome.downloads`), **KHÔNG CHUYỂN TIẾP TRANG, KHÔNG MỞ TAB MỚI, KHÔNG CẦN ĐĂNG NHẬP VÀ KHÔNG BỊ CHẶN ROBOT**.

---

## ⚡ Các Điểm Cải Tiến Mới Nhất

1. **Bấm Tải Là Tải File Thẳng Về Máy (Zero Redirects)**:
   - Đã loại bỏ hoàn toàn tính năng chuyển tiếp trang web hoặc mở tab mới (`chrome.tabs.create`).
   - Mọi nút bấm tải trong giao diện (MP4 720p, 1080p, 360p, Nhạc M4A, Ảnh bìa, Phụ đề) đều gọi trực tiếp API `chrome.downloads.download()`. Trình duyệt lập tức bật thanh tải xuống file về thư mục Downloads của bạn.

2. **Không Cần Đăng Nhập Tài Khoản & Hết Bị Báo Robot**:
   - Tận dụng cơ chế **In-Browser Stream Sniffing** (bắt luồng trực tiếp ngay trong tab xem video qua `webRequest` và `main-world` script).
   - Khi bạn mở xem video trên YouTube, trình duyệt của bạn đã xác thực và nhận luồng dữ liệu hợp lệ từ Google CDN (`googlevideo.com`). Extension tự động thu thập luồng tải thật và chuyển thành link tải hoàn chỉnh mà YouTube không thể chặn hoặc đòi đăng nhập robot.

3. **Đa dạng định dạng tải trực tiếp**:
   - **🎬 MP4 720p (HD)**: Độ phân giải HD sắc nét, tốc độ tải nhanh.
   - **🎬 MP4 1080p (Full HD)**: Chất lượng cao nhất, cực kỳ sắc nét.
   - **🎬 MP4 360p (Có sẵn tiếng)**: File MP4 hoàn chỉnh cả hình lẫn tiếng, xem ngay trên mọi thiết bị.
   - **🎵 Nhạc gốc M4A (128kbps AAC)**: Âm thanh gốc nhẹ, tương thích 100% với Windows/Mac/điện thoại.
   - **🎵 Âm thanh WebM (160kbps Opus)**: Chuẩn âm thanh chất lượng cao nhất.
   - **🖼️ Ảnh bìa (Full HD/4K JPG)**: Tải ảnh thumbnail sắc nét.
   - **📝 Phụ đề (.SRT)**: Tải file phụ đề chuẩn SRT về máy.

---

## 🚀 Cách Cập Nhật & Kiểm Tra Ngay

1. Mở trang quản lý Tiện ích trong Chrome:
   ```text
   chrome://extensions/
   ```
2. Nếu trang có hiển thị thông báo lỗi cũ, bấm nút **Clear all (Xóa tất cả lỗi)**.
3. Bấm vào **Biểu tượng làm mới (xoay tròn 🔄)** tại thẻ **YouTube Video Downloader Pro** để nạp mã nguồn mới nhất.
4. Mở video YouTube (hoặc tải lại tab video bằng phím **F5**).
5. Bạn có 2 cách tải trực tiếp:
   - **Cách 1**: Bấm nút đỏ **"Tải video"** nằm ngay dưới trình phát YouTube (cạnh nút Thích/Chia sẻ) -> Bấm **Tải về** định dạng bạn muốn.
   - **Cách 2**: Bấm biểu tượng Extension trên thanh công cụ trình duyệt -> Chọn định dạng và bấm **Tải về**.
6. **File sẽ lập tức tải thẳng vào thanh Download của Chrome**, không nhảy sang trang nào khác!
