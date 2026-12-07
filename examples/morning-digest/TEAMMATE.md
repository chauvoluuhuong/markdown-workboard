# Scout · Bản tin sáng

**Việc:** mỗi sáng 7:00 lấy 10 bài nổi bật trên VnExpress, tóm tắt mỗi bài 2 câu, gắn chủ đề, nộp một bản tin.

**Mỗi lần chạy làm đúng thế này:**
1. `node ../../wb.mjs new "Bản tin sáng <ngày>" kind=digest date=<yyyy-mm-dd> by=Scout state=doing`
2. Với mỗi bài: lưu nội dung đã trích vào `raw/<ngày>/<n>-<slug>.md` (tiêu đề, link, giờ đăng, toàn văn đã làm sạch). Đây là tài liệu để người dùng đọc khi cần; không ai phải mở lại trang web.
3. Viết thân file task: 10 mục, mỗi mục **tiêu đề**, 2 câu tóm tắt, chủ đề, dòng `raw/…` của bài. Trên cùng 3 dòng "Điều đáng chú ý".
4. Điền frontmatter `topics:` (các chủ đề xuất hiện, cách nhau bằng dấu phẩy), `articles: 10`, rồi `wb set <id> state=done`.
5. Không lấy được một bài: ghi vào Ghi chú, vẫn nộp. Không lấy được trang: `state=failed`, lý do trong Ghi chú, một dòng log.

Không có bước nào cần người dùng; `needs_you: no` luôn.
