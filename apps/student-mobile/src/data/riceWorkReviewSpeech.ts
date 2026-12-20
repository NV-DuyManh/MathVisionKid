// Reviewed, generic arithmetic scripts: no pupil data or photo contents.
export const RICE_WORK_REVIEW_EXAMPLE_ID = 'grade-3-rice-work-review';
export const RICE_WORK_REVIEW_SPEECH = {
  'step-1': [
    'Em chọn đúng cách: tìm số gạo bán trong một ngày trước, vì đề nói mỗi ngày bán bằng nhau. Nhưng ở dòng đầu, em viết mười chia hai bằng sáu. Ta kiểm tra ngược: hai phần, mỗi phần sáu ki lô gam, sẽ là mười hai ki lô gam, không phải mười ki lô gam của đề.',
    'Phép tính sáu nhân bảy bằng bốn mươi hai tự nó đúng. Điều cần sửa là số sáu: đó chưa phải lượng gạo bán trong một ngày. Vì vậy, bốn mươi hai ki lô gam chưa trả lời đúng câu hỏi.',
    'Em hãy chia lại mười ki lô gam thành hai phần bằng nhau. Lấy phần vừa tìm được nhân với bảy ngày, rồi viết lại đáp số và đơn vị ki lô gam nhé.',
  ],
  solution: [
    'Em làm đúng cả hai bước. Đề cho cửa hàng bán mười ki lô gam gạo trong hai ngày, và lượng bán mỗi ngày như nhau. Ta chia mười cho hai để tìm lượng gạo của một ngày. Mỗi ngày bán năm ki lô gam; kiểm tra lại, năm cộng năm đúng bằng mười.',
    'Trong bảy ngày, cửa hàng có bảy phần bằng nhau, mỗi phần là năm ki lô gam. Vì vậy mình lấy năm nhân bảy, được ba mươi lăm ki lô gam. Đây là tổng của cả bảy ngày, không phải lượng bán của một ngày.',
    'Khi viết lời giải, em ghi rõ tìm lượng gạo mỗi ngày trước, rồi mới tính lượng gạo trong bảy ngày. Cuối bài nhớ ghi đáp số: ba mươi lăm ki lô gam gạo.',
  ],
} satisfies Record<'step-1' | 'solution', string[]>;
export type RiceWorkReviewPart = keyof typeof RICE_WORK_REVIEW_SPEECH;
