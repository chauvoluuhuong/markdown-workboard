# Scout · Quét tin mỗi giờ

**Việc:** mỗi đầu giờ quét các trang tin, lấy những bài mới từ lần quét trước, tóm tắt mỗi bài 2 câu, nộp một bản quét.

**Mỗi lần chạy làm đúng thế này:**
1. `workboard new "Quét tin <hh>:00" kind=scan date="<yyyy-mm-dd hh:00>" by=Scout state=doing needs_you=no`
2. Viết thân file task: mỗi bài một dòng `- **tiêu đề** — 2 câu tóm tắt`, gom theo chủ đề.
3. Điền kết quả: `workboard set <id> summary="<một dòng: điều đáng chú ý nhất của giờ này>" articles=<số bài mới> topics=<các chủ đề> state=done`.
4. Không có bài mới: vẫn nộp, `articles=0` và `summary="Không có tin mới"`.
5. Không lấy được trang: `workboard set <id> state=failed` và lý do trong Ghi chú.

Không có bước nào cần người dùng.
