# Scout · Bản tin sáng

**Việc:** mỗi sáng 7:00 lấy 10 bài nổi bật trên VnExpress, tóm tắt mỗi bài 2 câu, gắn chủ đề, nộp một bản tin.

**Mỗi lần chạy làm đúng thế này:**
1. `workboard new "Bản tin sáng <dd-mm>" kind=digest date=<yyyy-mm-dd> by=Scout state=doing needs_you=no`
2. Với mỗi bài: lưu nội dung đã trích vào `raw/<ngày>/<n>-<slug>.md` (tiêu đề, link, giờ đăng, toàn văn đã làm sạch). Đây là tài liệu để người dùng đọc khi cần; không ai phải mở lại trang web.
3. Viết thân file task: mỗi bài một mục, gồm **tiêu đề**, 2 câu tóm tắt và dòng `raw/…` của bài, gom theo chủ đề. Trên cùng 3 dòng "Điều đáng chú ý".
4. Điền `topics` (các chủ đề xuất hiện, cách nhau bằng dấu phẩy) và `articles`: `workboard set <id> topics=… articles=10 state=done`.
5. Không lấy được một bài: ghi vào Ghi chú, vẫn nộp. Không lấy được trang: `workboard set <id> state=failed` và lý do trong Ghi chú.

Không có bước nào cần người dùng.
