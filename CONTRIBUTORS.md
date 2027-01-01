# Người đóng góp MathVision Kids

Đợt tích hợp [PR #345](https://github.com/NV-DuyManh/MathVisionKid/pull/345)
giữ commit `a52206be` của **Kha (deptraivodich)** và bốn commit gốc của
**Trần Hoài Nam** từ #343. Phần bổ sung về tóm tắt cho bài lẻ, bài đã lưu
và lời dẫn từng bước được phát triển riêng theo yêu cầu của owner.

Ngày 16/12/2026, bản làm việc cục bộ tích hợp phần cắt và phóng ảnh,
tóm tắt đề và lời giảng bài gạo của **Trần Hoài Nam** từ
[PR #343](https://github.com/NV-DuyManh/MathVisionKid/pull/343)
ở SHA 19838dc1288efe90f6ed68cf855f0156d90ae92c, gồm các commit
72ed243d, 9d7bcd87, 2748a2cb, 19838dc1.

Co-authored-by: Trần Hoài Nam <206640093+tranhoainam298@users.noreply.github.com>

Ngày **11/12/2026**, **Kha (deptraivodich)** phát triển cùng Codex các bản sửa game
và giao diện đã được owner duyệt trên nền `86b0ab8e34cf6176b066eae533d926a5fa7a9141`:
bố cục desktop/catalog và BXH, xúc xắc, tạm dừng khi rời ứng dụng, bản lưu để chơi
tiếp và đồng hồ giới hạn thời gian. Gói 0.1.32 giữ nguồn và 82 tài nguyên gốc,
với baseline/bản vá và mã băm trong `vendor/training-games/`. Việc đồng bộ develop
giữ nguyên tác giả các commit đã tích hợp; không gán lại mã nguồn trước đó cho người tích hợp.

Tác giả mã nguồn và người tích hợp có thể khác nhau. Bảng này ghi nhận phần việc có bằng chứng trong lịch sử Git; không coi người sở hữu repository hoặc người tạo merge commit là tác giả duy nhất của dự án. Các phần đã được sửa tiếp vẫn giữ ghi nhận cho tác giả ban đầu.

| Người đóng góp | Phần đóng góp đã xác định | Bằng chứng |
|---|---|---|
| **Kha — [deptraivodich](https://github.com/deptraivodich)** | Trò chơi luyện tập Student, vòng đời trình bày native; Smart Quiz, lịch sử lượt làm/chấm sao/giọng Quiz; nâng Admin, cách ly phiên/SSO, ảnh Student và phục hồi chuẩn bị bài. Các phần tích hợp có sửa lỗi tiếp trên main. | [Games `97c8595`](https://github.com/NV-DuyManh/MathVisionKid/commit/97c8595), [Admin/auth `6766fdc`](https://github.com/NV-DuyManh/MathVisionKid/commit/6766fdc1505d793e86dbcb0ed2371d19b44c379f), [Quiz `3121c19`](https://github.com/NV-DuyManh/MathVisionKid/commit/3121c1993b5f7f73cfc737b991c54ae41b473eb5), [PR #7](https://github.com/NV-DuyManh/MathVisionKid/pull/7). |
| **Nam — [tranhoainam298](https://github.com/tranhoainam298)** | Các sửa OCR/mobile đã merge; đóng góp TTS được dùng có chọn lọc để tích hợp hai giọng tiếng Việt. | [OCR `aa51f43`](https://github.com/NV-DuyManh/MathVisionKid/commit/aa51f43075eeaa51391204bfbf42e259cdaee0c1), [nguồn TTS `705faab`](https://github.com/NV-DuyManh/MathVisionKid/commit/705faabef535394904407ea99e34cfebdb73feb5); đã có trailer `Co-authored-by` cho Nam trong [commit tích hợp `3b80e41`](https://github.com/NV-DuyManh/MathVisionKid/commit/3b80e41c6d0cb1139f3786e886debde57c743dee). |
| **Lộc — [Four-L](https://github.com/Four-L)** | Giao diện Admin/Teacher theo thiết kế chung, từ nhánh Loc/Web. | [Nguồn `5907090`](https://github.com/NV-DuyManh/MathVisionKid/commit/59070901318a06b6072c383fd9a45979b8d57a11), merge `9c713cf`; [PR #12](https://github.com/NV-DuyManh/MathVisionKid/pull/12), commit nguồn [`f940162`](https://github.com/NV-DuyManh/MathVisionKid/commit/f94016279c47d7ff970cb9f366c7d58278355aaa), merge `1f5543b`. Lịch sử nguồn giữ nguyên tác giả. |
| **Hiếu — [AnBaToBun22](https://github.com/AnBaToBun22)** | Đăng ký Student/Teacher, khôi phục mật khẩu email, đăng nhập Google/Facebook và giao diện xác thực; đã review/sửa trước tích hợp. | [Nhánh nguồn `03bbbef`](https://github.com/NV-DuyManh/MathVisionKid/commit/03bbbef1f6916e15a3366b27f9ff1689dd17a466); ba commit gốc nằm trong [merge `dd3b324`](https://github.com/NV-DuyManh/MathVisionKid/commit/dd3b324ed1d59c8916db0489f014c55e80bf574f). |
| **Nguyễn Văn Duy Mạnh — [NV-DuyManh](https://github.com/NV-DuyManh)** | Khởi tạo và phát triển nền dự án, OCR/tutoring/Student, catalog, công cụ kiểm chứng; review, sửa và tích hợp đóng góp. Các commit tạo dưới danh tính chủ repository có thể là bản tích hợp công việc của nhiều người, không chứng minh mọi dòng đều do một người viết. | Lịch sử Git, các merge/review và báo cáo có liên kết nguồn. |

Đối chiếu ngày **31/10/2026**: Kha có bốn commit cũ trên main và năm commit PR #7 được nối lại bằng merge giữ lịch sử. Lượt sửa ghi nhận này **không thay mã chạy**: 176/256 tệp PR giống nguyên blob đã có trên main; 29 tệp giữ bản đã sửa/phát triển tiếp; 51 tệp báo cáo/ảnh kiểm tra cũ tiếp tục được loại khỏi cây hiện tại theo yêu cầu dọn dẹp. Chi tiết từng đường dẫn: [kiểm kê nguồn đóng góp](docs/contributions/provenance-20261031.json), [báo cáo xử lý lịch sử](https://github.com/NV-DuyManh/MathVisionKid/blob/b1cec20e66c0c8f440536de0ccac6c8d1810796f/report/contributor-credit-20261031/REPORT.md).

Không tự gán một người cho từng dòng chưa xác minh. Lịch sử commit và bảng này là bằng chứng xuất xứ; `git blame` vẫn có thể dẫn tới commit tích hợp `d68cce8` ở những phần trước đây được chép vào working tree. Không sửa điều đó bằng cách giả tác giả, viết lại main đã công bố hoặc tạo lại code chỉ để tăng bộ đếm. Khi cần truy nguyên, dùng commit gốc và bản kiểm kê phía trên.

Bổ sung trên nhánh **Kha**, 31/10/2026: sửa vòng đời Voice Quiz, chính sách hoàn thành tối thiểu 1 sao và cách hiển thị timer, dựa trên bản main `ca6629e` và giữ nguyên ghi nhận nguồn ở trên. Phạm vi sửa và kiểm chứng: [báo cáo Voice/sao/timer](https://github.com/NV-DuyManh/MathVisionKid/blob/b1cec20e66c0c8f440536de0ccac6c8d1810796f/report/QUIZ_VOICE_MIN_STARS_TIMER_FIX.md). Các commit main được đồng bộ bằng fast-forward, không chép lại hoặc thay tác giả commit gốc.

[PR #11](https://github.com/NV-DuyManh/MathVisionKid/pull/11) giữ nguyên hai commit gốc của Kha: `3fbab4a` và `94f56bb`. Phần tích hợp có sửa thêm khởi động MinIO để dùng được trên máy clone mới, bảo toàn dữ liệu và bổ sung kiểm thử; xem [review độc lập](https://github.com/NV-DuyManh/MathVisionKid/blob/b1cec20e66c0c8f440536de0ccac6c8d1810796f/report/kha-latest-review-20261031/REPORT.md). Các sửa của người tích hợp không đổi tác giả commit gốc.

**Dependabot** đề xuất cập nhật GitHub Actions, Java, Python và npm trong [PR #41](https://github.com/NV-DuyManh/MathVisionKid/pull/41), [#42](https://github.com/NV-DuyManh/MathVisionKid/pull/42), [#43](https://github.com/NV-DuyManh/MathVisionKid/pull/43) và [#44](https://github.com/NV-DuyManh/MathVisionKid/pull/44). Các sửa tương thích được ghi trong commit riêng, với commit đề xuất gốc được giữ trong lịch sử.

Đợt tích hợp **10/11/2026** tiếp nối bản sửa local do chủ repository cung cấp qua Antigravity trên nền `090759dc5bb383254cfc13036372f3d03a0d15fc`. Codex review, sửa tiếp khung ảnh xoay, phục hồi JSON của provider và khóa khởi tạo catalog; kiểm chứng ảnh, bài học và giọng đọc bằng dịch vụ thật. Các thay đổi local không có commit nguồn riêng; không gán danh tính Git mới cho công cụ hỗ trợ.

Bản tích hợp **13/11/2026** giữ các commit gốc của **Lộc (Four-L)** cho luồng Teacher, đăng nhập chung và giao diện web từ [PR #59](https://github.com/NV-DuyManh/MathVisionKid/pull/59) (`312fe3e`), và của **Nam (tranhoainam298)** cho hồ sơ, thành tích, game tính sao và che ảnh Student từ [PR #60](https://github.com/NV-DuyManh/MathVisionKid/pull/60) (`997a282`). Phần tích hợp xử lý các màn hình chồng nhau và quyền bàn giao lớp; lịch sử Git giữ riêng tác giả của mỗi commit.

Lượt ổn định production tiếp theo ngày **13/11/2026** tích hợp các sửa local do owner cung cấp trên nền `3f5d18b1e8db13997166c674ad7ab7d90e1dbc7a` từ chat VPS (Google login, phát giọng web/iOS và xác nhận OCR), cùng sửa runtime/kiểm thử riêng. Các sửa local chưa có commit nguồn độc lập; không thay tác giả các commit Four-L/Nam hoặc gán danh tính cho công cụ. Xem [quyết định và kiểm chứng](https://github.com/NV-DuyManh/MathVisionKid/blob/b1cec20e66c0c8f440536de0ccac6c8d1810796f/report/integration-release-20261113/REPORT.md).

**Kha (deptraivodich)** kiểm tra trên Expo Go và tích hợp bản sửa Student Work Review P1 với Codex. Bản sửa được chuyển từ thay đổi local trên nền Hieu 66e84882576b1d1fc194c7915e9d549e38becab9, giữ nguyên lịch sử của các đóng góp đã tích hợp.

Các thư viện, font, công cụ và phần mã bên thứ ba giữ thông báo tác giả/giấy phép riêng. Bảng này không thay đổi giấy phép hoặc tự xác lập quyền sở hữu pháp lý.

Ngày **20/11/2026**, **Kha (deptraivodich)** sửa bố cục desktop của game cùng Codex.
Nguồn camera và recipe đóng gói nằm trong `deptraivodich/Tro_choi_cho_em`, nền
`0a1d148198448fbdd83fbc40ac3ad9d0a2a7e255`, bản sửa local
`27a9c10608fe405a37c961ca8e7157a1e0c04043`. Package 0.1.8 giữ nguyên 216/220 file
nguồn của bản tích hợp 0.1.2; chỉ sửa camera, trình bày màn mở đầu Đảo Khối và
version kết quả. Lịch sử đầy đủ của phần tích hợp từng chưa commit không có trên
remote nguồn; không gán lại tác giả cho phần đó. Xem patch và SHA-256 trong
`vendor/training-games/` để review thay đổi thực tế.

Trong [PR #113](https://github.com/NV-DuyManh/MathVisionKid/pull/113), **NV-DuyManh**
đồng bộ `develop`, sửa vị trí nút toàn màn hình và bổ sung kiểm thử resize.
Gói 0.1.9 tiếp nối mã camera của **Kha (deptraivodich)** tại `6576aba5`.
Các bản sửa nguồn và script dựng gói được ghi lại ở `vendor/training-games/`.

**Kha (deptraivodich)** nghiệm thu và tích hợp bản sửa khôi phục ảnh Student Web khi refresh với Codex, ngày **16/11/2026**. Commit nguồn `a02314c318cbd57bbce2b15dd0634cc62ddc220a` được chuyển bằng `cherry-pick -x` lên develop `a48397ef5d6de95a4179c91c2188d492827c0439`, giữ nguyên tác giả; bổ sung kiểm tra tác vụ khôi phục hết hiệu lực sau khi đổi phiên. PR hướng dẫn phần bài làm còn thiếu #90 được giữ riêng. Không thay ghi nhận nguồn của các đóng góp privacy, crop và Work Review trước đó.

**Kha (deptraivodich)** nghiệm thu và tích hợp phần hướng dẫn bài làm chưa hoàn thành với Codex, ngày **16/11/2026**: xác định đại lượng còn thiếu, gợi ý bước tiếp theo có kiểm chứng và hợp đồng AI–Spring–Student. Nguồn là các thay đổi local trên nền `a48397ef5d6de95a4179c91c2188d492827c0439`, không có commit triển khai độc lập trước tích hợp; SHA này chỉ xác định nền nguồn. Giữ nguyên lịch sử và ghi nhận các sửa Work Review, privacy và Quiz đã có trong PR #72, #82 và #84.

Lượt tích hợp **14/11/2026** giữ nguyên các commit của **Nam (tranhoainam298)** từ [PR #71](https://github.com/NV-DuyManh/MathVisionKid/pull/71) (nguồn `8e91629089a38c27d9b39164067951953daac8cb`) và **Kha (deptraivodich)** từ [PR #72](https://github.com/NV-DuyManh/MathVisionKid/pull/72) (nguồn `0052fef41e09634108c03f25c4d68dcbb7cd966a`). Bản ghép bổ sung độ khó theo khối lớp, kiểm thử điều hướng và ràng buộc bảo toàn VPS theo yêu cầu owner; không đổi tác giả hoặc viết lại lịch sử nguồn.

Ngày **17/11/2026**, tích hợp các bản sửa Student App và gia sư từ nhánh Manh qua hai commit nguồn `ca454ff146cafd65a2a662971effdfe9755f432d` và `74600d467fceefafe7185f44af715eefaa801079`. Cherry-pick giữ thông tin tác giả của commit nguồn. Xử lý xung đột để giữ cả khôi phục ảnh từ PR #91 và điều hướng Student của Manh.

Đợt tích hợp [PR #114](https://github.com/NV-DuyManh/MathVisionKid/pull/114) giữ các commit của **Lộc (Four-L)** về phiên đăng nhập web, ảnh nháp và tiến độ bài học Student, với head nguồn `809cbbc413766f6a47f626d1a486e9d4dfdd9dd9`. **NV-DuyManh** đồng bộ với develop và bổ sung sửa lỗi catalog cùng kiểm tra lưu ảnh nháp.

Trong [PR #119](https://github.com/NV-DuyManh/MathVisionKid/pull/119), **Kha (deptraivodich)** sửa nhận xét phép đổi đơn vị ở commit nguồn `28acb97b0a1a7638600c9b03e990e8f68ebd6c9d`. **NV-DuyManh** bổ sung bản sửa giữ nghĩa của ký hiệu toán và kiểm thử hồi quy trước khi tích hợp.

Ngày **26/11/2026**, **Kha (deptraivodich)** tích hợp các thay đổi game theo khối lớp, Quiz và bố cục học tập desktop được phát triển cùng Codex trong checkout cục bộ trên nền `c915e56470cd5f7028d36075b011273da8dfdb81`. Các thay đổi này chưa có commit nguồn riêng trước khi tích hợp. Nguồn gói game, bản vá và mã băm được ghi trong [hồ sơ gói game](vendor/training-games/README.md).

Trong [PR #120](https://github.com/NV-DuyManh/MathVisionKid/pull/120), **Lộc (Four-L)** triển khai xác nhận qua email để đặt và khôi phục mã PIN, cùng các thay đổi quản lý phiên liên quan, ở commit nguồn `1d8096e4fd297f5a15bc9a6b7293adb2c68c255e`. **NV-DuyManh** đồng bộ nhánh với develop và kiểm tra tích hợp trước khi merge.

Ngày **25/11/2026**, **Nam (tranhoainam298)** triển khai hệ rank Student 26 bậc cùng ChatGPT trên nền 63939fca39608379b45b0a99e2440476b43edf07, từ thay đổi local chưa có commit nguồn riêng. Phạm vi và nguồn ảnh đã duyệt: [quy tắc rank Student](docs/engineering/student-rank-progression.md). Không thay đổi ghi nhận tác giả các phần tích hợp trước đó.

Trong [PR #190](https://github.com/NV-DuyManh/MathVisionKid/pull/190), **Kha (deptraivodich)** đồng bộ bố cục chụp ảnh và nhận xét bài trên Student Web desktop. Commit nguồn `bcdabe3588b6602f12add78c98c137bf5e6b3c70` được giữ nguyên khi tích hợp vào develop.

Trong [PR #194](https://github.com/NV-DuyManh/MathVisionKid/pull/194), **Nam (tranhoainam298)** khôi phục các trạng thái Hồ sơ và Thành tích trên Student Web, phân màu chặng học tập, bổ sung phân trang lịch sử sao và sửa luồng hủy đăng nhập Google. Nhánh nguồn tại `e06ad5a2199e6d5842c0bd194efa6176f361b59b` được giữ nguyên lịch sử khi tích hợp.

Trong [PR #200](https://github.com/NV-DuyManh/MathVisionKid/pull/200), **Kha (deptraivodich)** xây dựng danh mục Toán tiểu học cho Student Web, ví dụ từng bước, hình minh họa, bộ chấm luyện tập và kiểm thử điều hướng. Lịch sử commit nguồn tại `03b36373d5531d66bfd362732fb90f5de15ec831` được giữ khi tích hợp.

Trong [PR #201](https://github.com/NV-DuyManh/MathVisionKid/pull/201), **Nam (tranhoainam298)** cập nhật đồng bộ ảnh hồ sơ, tùy chọn chia sẻ ảnh bảng xếp hạng và migration V44. Tích hợp giữ nguyên lịch sử commit nguồn tại `91bcdc3575795c47e324f7befa1d9f9a56bd7c2c`.

Trong PR #208, phần sửa quyền riêng tư Student của **Nam (tranhoainam298)** được tích hợp riêng từ commit nguồn PR #203 `dbae9bda7cc2e4935754e8ee47f1a80d82109c33` và giữ ghi nhận đồng tác giả.

Trong [PR #203](https://github.com/NV-DuyManh/MathVisionKid/pull/203), **Nam (tranhoainam298)** bổ sung phiên bản quyền riêng tư hồ sơ, cải thiện phân trang Admin và xử lý gián đoạn gia hạn lượt chơi. Tích hợp giữ nguyên lịch sử nguồn tại `28f503f67fac1c28b001ce68cb9c3ac3eb71b153`. **NV-DuyManh** bổ sung kiểm tra xác nhận lại khi đổi tên và điều chỉnh thứ tự triển khai.

Trong [PR #211](https://github.com/NV-DuyManh/MathVisionKid/pull/211), **Kha (deptraivodich)** đưa khối lớp trong hồ sơ vào các trò luyện toán, cập nhật sân Thủ Thành và giữ khung đề bài mở trên bố cục desktop. Lịch sử nguồn tại `7e1f3efe027341849b624773eb5a8cf564dac929` được giữ khi tích hợp.

**Justin Finkelman ([finktheartist](https://github.com/finktheartist))** tạo Sakuga VFX. **Kha (deptraivodich)** tích hợp hiệu ứng vào Student Web và căn lớp vẽ theo tọa độ trình duyệt. Component Progress và Toggle lấy từ [Sakuga VFX `58e1fae`](https://github.com/finktheartist/sakuga-vfx/tree/58e1fae697fde98957d4bdad21e9ae8184bed7bf) và giữ [thông báo giấy phép MIT](apps/student-mobile/public/licenses/sakuga-vfx.txt).

Ngày **04/12/2026**, **Kha (deptraivodich)** tích hợp các sửa trên máy cho hiệu ứng nhập chữ Sakuga, danh mục bài học và giọng đọc ví dụ, bố cục game desktop, giao diện nhận xét bài và điều hướng Student/Teacher. Thay đổi cục bộ trên nền `59fcbe8b8e49c8b73628fcac8c18c62657c620f2` được lưu tại `8a7631f7` rồi chuyển sang `develop` mới bằng cherry-pick, giữ các cập nhật quyền riêng tư và khôi phục phiên học đã tích hợp trước đó.

Trong [PR #259](https://github.com/NV-DuyManh/MathVisionKid/pull/259), **NV-DuyManh** tích hợp các commit gốc của **Kha (deptraivodich)** từ [PR #258](https://github.com/NV-DuyManh/MathVisionKid/pull/258) tại `86f863b3c103e6670917574c8683d71b01e71f8d`. Bản kết hợp giữ tiến độ nhận xét, vị trí nút quay lại và các bản sửa của #258, cùng kiểm chứng toán, xác nhận OCR và bố cục ảnh của #259.

Bản tích hợp sử dụng giao diện từ [PR #249](https://github.com/NV-DuyManh/MathVisionKid/pull/249) của **Hiếu (AnBaToBun22)** tại `c974cea19d25d1d4a6403de67a43c9e87c218732`, cùng phần bảo vệ phiên Portal Mobile của **Nam (tranhoainam298)** từ `53d6d36685205904d915567678ed65965fb486aa` trong [PR #196](https://github.com/NV-DuyManh/MathVisionKid/pull/196). Phân tích Admin của **Nam** lấy từ [PR #248](https://github.com/NV-DuyManh/MathVisionKid/pull/248) tại `e85e671a3c4c77b0ff7250cf102de2a071dbb265`. Hai cập nhật lockfile do **Dependabot** gửi qua [PR #253](https://github.com/NV-DuyManh/MathVisionKid/pull/253) và [PR #254](https://github.com/NV-DuyManh/MathVisionKid/pull/254).

Ngày **07/12/2026**, tích hợp cập nhật Gradle và Python do **Dependabot** đề xuất trong [PR #276](https://github.com/NV-DuyManh/MathVisionKid/pull/276) và [PR #277](https://github.com/NV-DuyManh/MathVisionKid/pull/277). [PR #287](https://github.com/NV-DuyManh/MathVisionKid/pull/287) giữ nguồn Expo từ [#279](https://github.com/NV-DuyManh/MathVisionKid/pull/279) bằng cherry-pick có SHA gốc và giữ nguyên commit MUI và kiểu Node từ [#288](https://github.com/NV-DuyManh/MathVisionKid/pull/288) và [#289](https://github.com/NV-DuyManh/MathVisionKid/pull/289). Sửa tương thích Expo được ghi trong commit riêng. [PR #280](https://github.com/NV-DuyManh/MathVisionKid/pull/280) giữ commit gốc của **Kha (deptraivodich)** và ghi sửa kiểm thử CI trong commit riêng.

Hotfix 1.12.3 tích hợp phần kiểm chứng diện tích trồng ba loại cây của **Kha (deptraivodich)** từ [commit nguồn `22b26329`](https://github.com/NV-DuyManh/MathVisionKid/commit/22b263295db86f5d82859ac9edd6a0f08c349ac0) trong [PR #280](https://github.com/NV-DuyManh/MathVisionKid/pull/280). Bản vá production chỉ lấy phần kiểm chứng dùng trong bài học.

Trong nhánh tích hợp kiểm định, lịch sử của Hiếu (AnBaToBun22) từ PR #367 (`cd8a5399`, bao gồm #366) và PR #368 (`a2ee1c97`) được giữ nguyên. Phần hợp nhất sử dụng giao diện Teacher của #367 cùng các luồng Assessment của #368. Dependabot cung cấp các bản cập nhật từ #362 (`a19474d4`), #369 (`b31ae531`), #370 (`ae7d81e8`), #371 (`f23f7c68`), #372 (`faed902c`), #373 (`fb2e14b4`) và #374 (`8da386d7`). Axios dùng một phiên bản chung. AsyncStorage giữ bản tương thích Expo 58.
