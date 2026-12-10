# OratorLab — Trang Web Luyện Thuyết Trình & Bảo Vệ Khóa Luận

Dự án được tổ chức khoa học tại `d:\DL\thesis-speech-web`, thiết kế theo phong cách hiện đại với **tone màu xanh Navy (`#0B1B3A` / `#163A7A`)** và áp dụng đầy đủ các Agent Skills đã cài đặt.

## Cách mở trang web nhanh nhất (Không cần cài Node.js hay Python)

1. Mở thư mục `d:\DL\thesis-speech-web`.
2. Nhấp đúp vào file **`start-web.bat`** — máy chủ cục bộ sẽ tự bật tại `http://localhost:8787` và mở trình duyệt (khuyên dùng **Google Chrome** hoặc **Microsoft Edge** để dùng Web Speech API nhận diện giọng nói ổn định nhất).
3. Cho phép quyền **Microphone** khi trình duyệt hỏi để bắt đầu kiểm tra phát âm.

## Các tính năng chính

- **Luyện Thuyết Trình & Check Phát Âm (Voice Check)**:
  - Đọc theo từng slide với nhận diện giọng nói trực tiếp, tô màu từng từ (**Chuẩn** / **Gần đúng** / **Cần đọc lại**).
  - Đo tốc độ nói **WPM**, độ chính xác %, thời gian trình bày, sóng âm trực tiếp và **ghi âm nghe lại giọng mình**.
  - **Nghe đọc mẫu (TTS)** chạy highlight từng từ, tùy chỉnh tốc độ `0.75x / 0.95x / 1.1x`.
- **Dịch Thuật Từng Chữ (Word-by-Word)**:
  - Bấm vào bất kỳ từ tiếng Anh nào để hiện **nghĩa tiếng Việt + phiên âm IPA + nút nghe chậm 0.7x + Lưu từ khó**.
  - Bật nút **Dịch từng chữ dưới dòng** để hiện nghĩa tiếng Việt ngay bên dưới mỗi từ trong toàn bài.
  - Bật **Dịch toàn đoạn** để xem bản dịch học thuật trọn vẹn.
- **Đối Thoại & Phản Biện Khóa Luận (Q&A Simulator)**:
  - **Miễn phí 100% (mặc định):** Hội đồng đọc câu hỏi bằng giọng nói → bạn trả lời bằng Micro → chấm độ bao quát từ khóa học thuật và đối chiếu câu trả lời mẫu.
  - **Hội đồng AI (tùy chọn Gemini API Key):** Nhập API Key trong mục **Cài đặt AI** để Hội đồng AI đọc bài khóa luận của bạn, tự đặt câu hỏi phản biện mới, chấm điểm học thuật và hỏi nối tiếp.
- **Thư Viện & Quản Lý Nội Dung**:
  - Tự thêm bài thuyết trình mới (tự động tách đoạn thành slide), thêm/sửa câu hỏi Q&A, ôn kho **Từ khó cần luyện**, và **Sao lưu / Nhập JSON**.

## Cấu trúc thư mục

```text
thesis-speech-web/
├── .agents/skills/          # 10 Agent Skills đã xác nhận cài đặt
│   ├── frontend-design/             # Thiết kế giao diện Navy hiện đại
│   ├── ui-ux-pro-max/               # Chuẩn UI/UX, typography & accessibility
│   ├── vercel-react-best-practices/ # Chuẩn hiệu năng & kiến trúc frontend
│   ├── web-design-guidelines/       # Kiểm duyệt chất lượng giao diện web
│   ├── academic-humanizer/          # Loại bỏ văn phong máy móc, tự nhiên học thuật
│   ├── sci-ssci-polishing/          # Trau chuốt tiếng Anh chuẩn bài báo SCI/SSCI
│   ├── research-presentation/       # Chuẩn cấu trúc thuyết trình khoa học
│   ├── rebuttal-writing/            # Phản biện bám sát bằng chứng thực nghiệm
│   ├── review-paper/                # Hội đồng phản biện khắt khe (Devil’s Advocate)
│   └── academic-thesis-defense/     # Chuẩn bảo vệ khóa luận & song ngữ Việt-Anh
├── docs/design-plan.md      # Hệ thống màu sắc, typography & kiến trúc
├── data/                    # Dữ liệu mẫu JSON (sample-thesis-deck.json)
├── web/                     # Mã nguồn HTML5 + CSS3 + ES Modules
├── server.ps1               # Máy chủ cục bộ PowerShell không cần cài thêm phần mềm
├── start-web.bat            # File mở nhanh trang web trên Windows
└── README.md                # Tài liệu hướng dẫn
```
