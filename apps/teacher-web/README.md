# MathVision Kids — Teacher Web (`apps/teacher-web`)

Cổng Giáo viên web dành cho giáo viên tiểu học (Lớp 1–5) vận hành cùng `business-api` (Spring Boot) trên dữ liệu PostgreSQL thật.

## Kiến trúc & Tính năng chính

- **Ngày 1 — Foundation & Dashboard**: Xác thực HttpOnly cookie + `X-MathVision-Session`, buộc đổi mật khẩu lần đầu, khôi phục mật khẩu, Dashboard KPI thật, bộ lọc phạm vi `today / 7d / 30d` & `ClassSwitcher`, khung làm việc phản ứng (`xs/sm/md/lg`).
- **Ngày 2 — Lớp học & Học sinh**: Tạo/sửa/lưu trữ lớp (`/classes`), mã tham gia lớp & bật/tắt/đổi mã, duyệt hoặc từ chối yêu cầu xin vào lớp (`/classes/:id`), nhập danh sách học sinh bằng CSV có xem trước lỗi từng dòng, chuyển lớp/gỡ học sinh, danh sách học sinh (`/students`) & hồ sơ học sinh (`/students/:id`) kèm ghi chú riêng của giáo viên.
- **Ngày 3 — Duyệt bài & Bàn làm việc sư phạm**: Hàng đợi duyệt toàn cục (`/review`) lọc theo lý do, sắp xếp theo thời gian chờ, duyệt/chụp lại hàng loạt; bàn thẩm định (`/submissions/:id`) hỗ trợ xem ảnh có khung nhận diện theo độ tin cậy, chỉnh từng chữ số và chạy lại bộ kiểm chứng toán cột dọc (`recompute-tokens`), yêu cầu chụp lại có lý do, đánh dấu ngoài phạm vi, hoàn tác quyết định trong cửa sổ an toàn và phím tắt (`E`, `R`, `?`).
- **Ngày 4 — Giao bài, Quiz & Thư viện bài**: Giao bài đầy đủ vòng đời (`DRAFT`, `ACTIVE`, `OVERDUE`, `CLOSED`), theo dõi tiến độ từng học sinh (`/assignments/:id`), nhắc học sinh chưa nộp, gia hạn, nhân bản; trình tạo Quiz (`/quizzes`, `/quizzes/:id`) kèm bộ sinh phép cộng/trừ chính xác trên máy chủ & phân tích từng câu; thư viện bài học (`/library`) đọc trực tiếp bài giảng đã phát hành lớp 1–5.
- **Ngày 5 — Báo cáo, Thông báo & Cài đặt**: Báo cáo tiến độ, nhóm lỗi, ma trận học sinh × chủ đề, so sánh lớp & cảnh báo sớm (`/reports`), xuất CSV & bản in học sinh không kèm ảnh gốc; trung tâm thông báo & gửi thông báo một chiều tới lớp (`/notifications`); quản lý tùy chọn thông báo và thu hồi phiên đăng nhập (`/settings`).

## Lệnh phát triển & kiểm thử

```bash
npm run dev              # Chạy Vite dev server (cổng 5173)
npm run build            # Kiểm tra TypeScript + đóng gói production
npm run lint             # Kiểm tra ESLint
npm run test:config      # Kiểm tra cấu hình runtime & hợp đồng dịch vụ API
npm run test:production  # Kiểm tra quy tắc hồi quy màn hình & xử lý lỗi thật
npm run test:browser     # Kiểm tra trình duyệt bằng Playwright
```

## Ràng buộc bảo mật & dữ liệu

- Spring Boot chịu trách nhiệm kiểm tra RBAC (`TEACHER`), quyền sở hữu lớp/học sinh/bài làm và khóa lạc quan `@Version`.
- Tuyệt đối không dùng dữ liệu giả/mock trong runtime; mọi trạng thái rỗng đều hiển thị `EmptyState` rõ ràng.
- Báo cáo CSV và bản in PDF cho phụ huynh không bao giờ đính kèm ảnh chụp gốc hay mã PIN phụ huynh.
