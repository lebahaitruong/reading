export const SAMPLE_DECKS = [
  {
    id: 'thesis-defense-ai',
    title: 'Graduation Thesis Defense: Smart Customer Analytics',
    topic: 'Báo cáo Khóa luận Tốt nghiệp (Mẫu học thuật)',
    updatedAt: '2026-11-29T09:00:00+07:00',
    slides: [
      {
        id: 'slide-1',
        title: '1. Opening & Research Motivation',
        cue: 'Gợi ý: Nhìn hội đồng, mỉm cười, lấy hơi ở dấu “// Hít” và giữ tốc độ 125–140 từ/phút.',
        en: 'Good morning, respected members of the thesis committee. Thank you for being here today. My name is Minh Anh, and I am honored to present my graduation thesis on predicting customer retention using interpretable machine learning models.',
        vi: 'Chào buổi sáng kính thưa các thầy cô trong hội đồng khóa luận. Cảm ơn quý thầy cô đã có mặt hôm nay. Em tên là Minh Anh, và em rất vinh dự được trình bày khóa luận tốt nghiệp về dự đoán tỷ lệ giữ chân khách hàng bằng các mô hình học máy có thể giải thích được.',
        phrases: [
          {
            id: 'ph-sample-1',
            start: 6,
            end: 7,
            text: 'thesis committee',
            vi: 'hội đồng bảo vệ khóa luận'
          },
          {
            id: 'ph-sample-2',
            start: 30,
            end: 31,
            text: 'customer retention',
            vi: 'giữ chân khách hàng'
          },
          {
            id: 'ph-sample-3',
            start: 33,
            end: 36,
            text: 'interpretable machine learning models',
            vi: 'mô hình học máy có thể giải thích'
          }
        ],
        customPauses: {}
      },
      {
        id: 'slide-2',
        title: '2. Problem Statement & Objectives',
        cue: 'Gợi ý: Nhấn mạnh từ khóa "challenge", "transparent", "actionable".',
        en: 'In modern digital commerce, retaining existing customers is significantly more cost-effective than acquiring new ones. However, many traditional algorithms act as black boxes. Therefore, our primary objective is to build a transparent framework that delivers both high accuracy and actionable business insights.',
        vi: 'Trong thương mại số hiện đại, việc giữ chân khách hàng hiện tại tiết kiệm chi phí hơn đáng kể so với tìm kiếm khách hàng mới. Tuy nhiên, nhiều thuật toán truyền thống hoạt động như hộp đen. Do đó, mục tiêu chính của nghiên cứu là xây dựng một khung giải pháp minh bạch, vừa đạt độ chính xác cao vừa mang lại thông tin kinh doanh có thể hành động được.'
      },
      {
        id: 'slide-3',
        title: '3. Methodology & Dataset',
        cue: 'Gợi ý: Tạm ngắt nhẹ sau mỗi dấu phẩy khi liệt kê phương pháp.',
        en: 'Our methodology consists of three core stages: data preprocessing, feature engineering, and model evaluation. We analyzed over twenty thousand real-world customer records and applied cross-validation to prevent overfitting and guarantee statistical reliability.',
        vi: 'Phương pháp nghiên cứu gồm ba giai đoạn cốt lõi: tiền xử lý dữ liệu, trích chọn đặc trưng và đánh giá mô hình. Chúng em đã phân tích hơn hai mươi nghìn bản ghi khách hàng thực tế và áp dụng kiểm định chéo nhằm ngăn chặn hiện tượng quá khớp và đảm bảo độ tin cậy thống kê.'
      },
      {
        id: 'slide-4',
        title: '4. Key Findings & Conclusion',
        cue: 'Gợi ý: Hạ giọng vững vàng ở câu kết, chuyển mượt sang phần hỏi đáp.',
        en: 'Experimental results demonstrate that our proposed model achieves ninety-one percent accuracy, outperforming baseline methods by eight percent. In conclusion, this research bridges technical precision with practical decision-making. Thank you for your attention, and I welcome your questions.',
        vi: 'Kết quả thực nghiệm chứng minh mô hình đề xuất đạt độ chính xác 91%, vượt trội hơn các phương pháp nền 8%. Tóm lại, nghiên cứu này kết nối độ chính xác kỹ thuật với việc ra quyết định thực tiễn. Cảm ơn quý thầy cô đã lắng nghe, em rất mong nhận được các câu hỏi từ hội đồng.'
      }
    ],
    qaList: [
      {
        id: 'qa-1',
        tag: 'Phương pháp nghiên cứu',
        question: 'Why did you choose interpretable models instead of deep neural networks for this dataset?',
        questionVi: 'Tại sao em chọn các mô hình có thể giải thích được thay vì mạng nơ-ron sâu cho bộ dữ liệu này?',
        suggestedAnswer: 'Thank you for your insightful question. Because our dataset is structured tabular data of moderate size, tree-based interpretable models provide comparable accuracy while allowing managers to clearly understand which factors drive customer churn.',
        suggestedAnswerVi: 'Cảm ơn câu hỏi sâu sắc của thầy/cô. Vì bộ dữ liệu là dạng bảng có cấu trúc với quy mô vừa phải, các mô hình cây dễ giải thích mang lại độ chính xác tương đương đồng thời giúp nhà quản lý hiểu rõ yếu tố nào khiến khách hàng rời bỏ.',
        keywords: ['structured', 'tabular', 'interpretable', 'accuracy', 'factors', 'understand']
      },
      {
        id: 'qa-2',
        tag: 'Độ tin cậy dữ liệu',
        question: 'How did you handle missing values and class imbalance during preprocessing?',
        questionVi: 'Em đã xử lý dữ liệu bị thiếu và mất cân bằng lớp như thế nào trong quá trình tiền xử lý?',
        suggestedAnswer: 'We addressed missing numerical attributes using median imputation to reduce sensitivity to outliers. For class imbalance, we combined stratified cross-validation with weighted loss functions so the model accurately detects minority churn cases.',
        suggestedAnswerVi: 'Em xử lý các thuộc tính số bị thiếu bằng phương pháp điền trung vị để giảm ảnh hưởng của giá trị ngoại lai. Với mất cân bằng lớp, em kết hợp kiểm định chéo phân tầng và hàm mất mát có trọng số để mô hình nhận diện chính xác nhóm khách hàng thiểu số rời bỏ.',
        keywords: ['median', 'outliers', 'imbalance', 'stratified', 'cross-validation', 'weighted']
      },
      {
        id: 'qa-3',
        tag: 'Hạn chế & Hướng phát triển',
        question: 'What are the main limitations of your thesis, and how would you extend it in future work?',
        questionVi: 'Những hạn chế chính của khóa luận là gì, và em sẽ mở rộng nghiên cứu này như thế nào trong tương lai?',
        suggestedAnswer: 'The main limitation is that our dataset reflects a single industry over twelve months. In future work, we plan to validate the framework across multiple sectors and integrate real-time behavioral streams to update predictions continuously.',
        suggestedAnswerVi: 'Hạn chế chính là bộ dữ liệu chỉ phản ánh một ngành hàng trong vòng mười hai tháng. Trong hướng phát triển tới, em dự kiến kiểm chứng khung giải pháp trên nhiều lĩnh vực và tích hợp luồng hành vi thời gian thực để cập nhật dự đoán liên tục.',
        keywords: ['limitation', 'single', 'industry', 'validate', 'real-time', 'continuously']
      }
    ]
  },
  {
    id: 'elevator-pitch-tech',
    title: '3-Minute Project Pitch: Campus Study Assistant',
    topic: 'Thuyết trình Dự án Ngắn (Mẫu giao tiếp nhanh)',
    updatedAt: '2026-11-29T09:05:00+07:00',
    slides: [
      {
        id: 'pitch-1',
        title: '1. Hook & User Pain Point',
        cue: 'Gợi ý: Mở đầu bằng câu hỏi tu từ tạo sự chú ý.',
        en: 'Have you ever prepared for an important presentation only to freeze when the audience asks an unexpected question? University students spend hours writing slides, yet they rarely have a safe space to rehearse spoken delivery.',
        vi: 'Bạn đã bao giờ chuẩn bị cho một bài thuyết trình quan trọng nhưng lại khựng lại khi khán giả đặt câu hỏi bất ngờ chưa? Sinh viên dành hàng giờ làm slide nhưng hiếm khi có không gian an toàn để luyện nói thực tế.'
      },
      {
        id: 'pitch-2',
        title: '2. Solution & Impact',
        cue: 'Gợi ý: Đọc rõ nhịp từng cụm giải pháp.',
        en: 'Our platform transforms static notes into an interactive voice rehearsal studio. Students receive instant pronunciation feedback, word-by-word translation, and simulated question-and-answer sessions that build genuine confidence before stepping onto the stage.',
        vi: 'Nền tảng của chúng tôi biến ghi chú tĩnh thành phòng luyện nói tương tác bằng giọng nói. Sinh viên nhận phản hồi phát âm tức thì, dịch từng chữ và các phiên hỏi đáp mô phỏng giúp xây dựng sự tự tin thực sự trước khi bước lên sân khấu.'
      }
    ],
    qaList: [
      {
        id: 'pqa-1',
        tag: 'Giá trị khác biệt',
        question: 'What makes your platform different from standard language learning apps?',
        questionVi: 'Điều gì khiến nền tảng của bạn khác biệt so với các ứng dụng học ngoại ngữ thông thường?',
        suggestedAnswer: 'Unlike general vocabulary apps, our studio focuses specifically on academic presentations and thesis defense. Users upload their exact scripts and rehearse both spoken fluency and committee questions in one focused workspace.',
        suggestedAnswerVi: 'Khác với các ứng dụng từ vựng thông thường, nền tảng của em tập trung chuyên biệt vào thuyết trình học thuật và bảo vệ khóa luận. Người dùng tải trực tiếp kịch bản của mình lên và luyện cả độ trôi chảy lẫn câu hỏi hội đồng trong một không gian tập trung.',
        keywords: ['academic', 'presentations', 'thesis', 'scripts', 'fluency', 'workspace']
      }
    ]
  }
];
