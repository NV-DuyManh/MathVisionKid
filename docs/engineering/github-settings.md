# GitHub settings và kiểm chứng

Repo: `NV-DuyManh/MathVisionKid`; nhánh mặc định `develop`, nhánh phát hành `main`. Áp dụng [Git Flow](git-flow.md). Thiết lập server phải được đọc lại qua API, không coi file trong Git là đã bật bảo vệ.

## Chính sách đích

1. **Review:** ruleset `git-flow-review-required` yêu cầu 1 approval trên main/develop/release/hotfix. Chỉ owner đã xác minh `NV-DuyManh` (user ID 154242112) có bypass **pull_request** cho riêng ruleset review, không phải cho CI/history. Thay thế chính sách owner-only-merge cũ theo yêu cầu owner ngày 2026-11-12: người khác có quyền write chỉ merge khi có approval của người khác.
2. **PR và lịch sử:** ruleset riêng không có bypass yêu cầu PR, required Quality gate, giải quyết discussion, chặn force-push. Main/develop không được xóa. Main/release/hotfix chỉ merge commit; develop nhận merge hoặc squash. Không có bypass kiểm tra cho admin/owner/bot.
3. **Required check:** `Quality gate` của GitHub Actions (app ID 15368), branch up-to-date. Chỉ đăng ký tên sau khi check thực tế xuất hiện và chạy đạt; không dùng workflow Catalog có paths filter làm required check chung.
4. **Dọn nhánh:** `delete_branch_on_merge=false`; không bật auto-merge. Giữ release/hotfix cho tới khi backmerge; chỉ xóa sau kiểm tra ancestry và PR còn mở.
5. **Reviewers:** CODEOWNERS trỏ `@NV-DuyManh`. PR có assignee/reviewer thực tế; author không tự tính approval. Owner được miễn approval theo quyền riêng đã yêu cầu. Agent vẫn cần owner cho phép hành động merge, không suy diễn quyền đó từ checks xanh.

## CI và bot

`.github/workflows/ci.yml` chạy trên PR/push main, develop, release/**, hotfix/** và workflow_dispatch. Governance xác minh Git Flow, ancestry task, release notes, registry, tên PR mới, action SHA và đường dẫn private/artifact mới; sau đó chọn các module bị ảnh hưởng. Config/workspace chung chạy tất cả; docs/report-only chỉ chạy governance. Push nhánh chung chạy lại đầy đủ. Check tổng hợp thất bại nếu module bắt buộc lỗi, bị hủy hoặc bị skip bất ngờ. Sau push main đạt gate, job riêng với contents:write tạo source release/tag đúng revision; PR jobs chỉ có contents:read.

**MathVision Review Bot** là tên phần tóm tắt phạm vi/checks trong GitHub Actions Job Summary, không phải AI review ngữ nghĩa. Không cần API key, không gửi code/hình học sinh sang nhà cung cấp thứ ba, không tự comment/approve/merge. Bộ `mathvision-review` hỗ trợ review; không thay quyết định của owner. Catalog Bot vẫn làm kiểm tra catalog độc lập.

CI PR không dùng secrets/production DB, không chạy `pull_request_target`, action được pin commit SHA và checkout không giữ credential. Dependency bot chỉ đề xuất PR; không tự duyệt hoặc merge.

Với PR Dependabot trong cùng repo, job governance kiểm tra lockfile npm trước các job song song nếu thay đổi ảnh hưởng Web, Student hoặc Windows launcher. Khi không chạy Student, dùng `npm ci --ignore-scripts --no-audit` ở chế độ dry-run. Với thay đổi ảnh hưởng Student, job cài các gói rồi chạy `npm exec --no -- expo install --check` với `EXPO_OFFLINE=1` từ workspace Student để đối chiếu bảng tương thích của SDK đã khóa. Lỗi ở đây chặn `Quality gate`. PR người và CI trên nhánh chung giữ bước kiểm tra Expo trong job Student.

Dependency được kiểm hàng tuần vào thứ Hai, 08:00 giờ Việt Nam. Tối đa 5 PR phiên bản thường được mở cùng lúc (npm 2, Gradle/Python/Actions mỗi hệ sinh thái 1). npm đề xuất minor/patch cho dependency trực tiếp, tách nhóm dùng khi chạy ứng dụng và nhóm công cụ phát triển. Các đợt nâng Expo/React/React Native, Firebase và Vite đi qua PR phối hợp riêng để đồng bộ manifest, root overrides và lockfile. Khi nâng Expo, dùng đúng phiên bản SDK và chạy kiểm tra tương thích trước khi mở PR. Các quy tắc bỏ qua theo loại phiên bản và cooldown 7 ngày áp dụng cho cập nhật thường. Bản vá bảo mật tiếp tục theo cấu hình và giới hạn riêng của GitHub.

`Dependabot CI follow-up` theo dõi PR do Dependabot mở trong cùng repo vào `develop`. Workflow đưa PR về Draft khi CI đang chờ hoặc chưa đạt. Chỉ lần chạy mới nhất của đúng head, có `Quality gate` xanh và đã chứa base hiện tại, mới đưa PR ra review. GitHub có thể gửi thông báo CODEOWNERS khi Dependabot vừa mở PR, trước khi workflow kịp chuyển sang Draft.

Bước kiểm tra npm sớm thử lại tối đa một lần cho mỗi request registry đủ điều kiện. Workflow theo dõi cho phép thêm một lần chạy khi GitHub báo `startup_failure` ở lần đầu. Nếu cùng lần chạy có lỗi cài đặt, test hoặc timeout, giữ Draft để xử lý nguyên nhân. Workflow theo dõi chỉ chạy code từ nhánh mặc định và dùng GitHub API để cập nhật trạng thái Draft hoặc yêu cầu retry. Quy tắc approval và `Quality gate` vẫn được áp dụng.

Python dùng một updater `uv` cho `/ai/runtime` và `/scripts`, gồm requirements và uv.lock, tránh pip/uv cùng sửa một pin. Khi gom PR cũ vào PR thay thế, ghi rõ số PR/commit nguồn, giữ tác giả với `cherry-pick -x`, chỉ đóng nguồn sau khi phần thay thế được chấp nhận. PR nâng không tương thích được từ chối kèm lý do kiểm chứng. Không đóng bản vá chưa có giải pháp chỉ để giảm số PR.

Nhánh cũ chỉ xóa sau khi xác minh toàn bộ head đã nằm trên nhánh đích (release/hotfix phải có cả main và develop) và không còn PR mở dùng làm head/base; lưu ref trước xóa và dùng expected SHA để tránh xóa commit mới được đồng đội đẩy lên. Nhánh còn commit riêng phải được giữ. Không viết lại lịch sử đóng góp.

Nguồn cấu hình: [Dependabot options](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference). Alert trong manifest nghiên cứu/handoff cũ phải được phân loại riêng; không sửa số phiên bản của biên nhận lịch sử để giả vờ đã vá môi trường đó.

`Web checks` còn chạy Playwright Chromium trên production bundles với viewport desktop/mobile và API fixture offline. Lỗi luồng đăng nhập/SSO/đăng xuất/vai trò/form/filter làm Quality gate thất bại; report/trace/ảnh lỗi lưu artifact 7 ngày. Xem [phạm vi và cách chạy browser tests](browser-testing.md); không nhầm API fixture với bằng chứng backend RBAC hoặc test Android thật.

## Kiểm tra và rollback

Đọc `gh api repos/NV-DuyManh/MathVisionKid/rulesets` và từng ID; `branches/main.protected` phải true. Đối chiếu `delete_branch_on_merge` và check-run thực tế. Bản cấu hình trước khi đổi được lưu ngoài checkout; báo cáo phase ghi trạng thái thật, ID và giới hạn. Thay đổi server không tự xuất hiện trong git diff.

Nếu một check hỏng, sửa workflow/test và chạy lại PR. Không vô hiệu hóa bảo vệ để ép merge. Khôi phục cấu hình cũ cần owner cho phép và bản snapshot chính xác; không dùng token admin để tự approve/bypass.

Nguồn: [GitHub rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets), [secure Actions](https://docs.github.com/en/actions/reference/security/secure-use).
