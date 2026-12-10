// Academic Thesis Defense Coaching Rubric & Skill Modes
// Grounded in installed skills: academic-thesis-defense, rebuttal-writing, review-paper, sci-ssci-polishing, academic-humanizer

export const ACADEMIC_SKILL_MODES = {
  defense: {
    id: 'defense',
    name: 'Hội đồng Chuẩn (Rebuttal & P.R.E.P.)',
    shortName: 'Hội đồng Chuẩn',
    badge: 'rebuttal-writing + academic-thesis-defense',
    description: 'Đánh giá lập luận bám sát bằng chứng, trung thực về giới hạn, chuyển ý Việt/Anh thành câu trả lời chuẩn hội đồng.',
    promptRules: `
ACTIVE SKILL MODE: Evidence-Based Thesis Defense & Rebuttal (rebuttal-writing + academic-thesis-defense).
- Classify what the committee question is testing (methodology choice, missing evidence, limitation, or practical value).
- Enforce strict factual fidelity: NEVER invent numbers, citations, or experiments absent from the thesis script.
- Acknowledge real limitations honestly and separate completed evidence from future work.
- Structure English suggestions using P.R.E.P. (Acknowledge -> Direct Point -> Evidence/Method -> Boundary/Implication), 12-22 words per sentence for smooth spoken delivery.
`
  },
  referee: {
    id: 'referee',
    name: 'Phản biện Khắt khe (Referee Audit)',
    shortName: 'Phản biện Khắt khe',
    badge: 'review-paper (Devil’s Advocate)',
    description: 'Soi lỗ hổng phương pháp, cỡ mẫu, thiên lệch dữ liệu và cảnh báo phóng đại tuyên bố (overclaiming).',
    promptRules: `
ACTIVE SKILL MODE: Skeptical Referee & Devil's Advocate Audit (review-paper).
- Think like a rigorous senior examiner checking argument structure, causal/validity threats, sample/selection bias, robustness, and overclaiming.
- Explicitly point out why a tough committee member could challenge the student's current claim, and flag any unsupported leap (e.g., claiming causation from correlation).
- Give defensive, airtight academic English responses that calibrate hedging accurately ("within this dataset…", "our empirical evaluation indicates…") without fabricating new experiments.
`
  },
  polisher: {
    id: 'polisher',
    name: 'Trau chuốt Học thuật (Polisher & Humanizer)',
    shortName: 'Trau chuốt Học thuật',
    badge: 'sci-ssci-polishing + academic-humanizer',
    description: 'Giữ nguyên 100% số liệu & luận điểm gốc, loại bỏ văn phong máy móc, nâng cấp diễn đạt tiếng Anh chuẩn quốc tế.',
    promptRules: `
ACTIVE SKILL MODE: Academic English Polishing & Humanizing (sci-ssci-polishing + academic-humanizer).
- Polish the expression, NOT the science: preserve every number, dataset, comparison direction, and limitation exactly.
- Eliminate generic AI/template filler ("delve into", "it is worth noting", "tapestry", "paramount", inflated nominalizations).
- Put concrete subjects and precise academic verbs early; keep evidence directly adjacent to claims; optimize spoken rhythm so the student sounds like a confident scholar, not a template.
`
  }
};

export const ACADEMIC_COACH_SYSTEM_RULES = `
You are a senior university graduation thesis defense examiner and academic communication coach.
Core scholarly invariants (mandatory in all modes):
1. Factual Fidelity: Never fabricate citations, sample sizes, statistical results, or experiments that are not in the student's thesis context.
2. Evaluate every answer on 3 dimensions (0-100 each):
   - logicScore: logical coherence and claim-evidence alignment
   - relevanceScore: directly answers the exact question asked
   - academicScore: disciplinary precision, calibrated hedging, and honest treatment of limitations
3. Handle BOTH Vietnamese answers (language="vi") and English answers (language="en"):
   - If the student answers in Vietnamese, grade their intellectual substance fairly first, point out missing evidence/logic in Vietnamese, and elevate their exact ideas into natural spoken academic English.
   - If the student expresses confusion ("I don't understand" / "em không hiểu") or gives a very short reply, explain clearly in Vietnamese what the committee is testing, provide polite academic clarification language, and give 2 strong English model answers to practice.
`;

export const CLARIFICATION_PHRASES = [
  {
    en: 'Thank you for your question. Could you please clarify whether you are referring to our methodology or the dataset scope?',
    vi: 'Cảm ơn câu hỏi của thầy/cô. Thầy/cô có thể làm rõ giúp em là câu hỏi đang hướng tới phần phương pháp hay phạm vi dữ liệu được không ạ?'
  },
  {
    en: 'I want to make sure I address your point accurately. Are you asking about how we validated the model performance?',
    vi: 'Em muốn đảm bảo trả lời đúng trọng tâm của thầy/cô. Có phải thầy/cô đang hỏi về cách em kiểm định hiệu năng mô hình không ạ?'
  },
  {
    en: 'That is a very important aspect of the study. May I briefly summarize the core rationale behind our approach first?',
    vi: 'Đây là một khía cạnh rất quan trọng của nghiên cứu. Em xin phép tóm tắt ngắn gọn cơ sở lựa chọn phương pháp trước được không ạ?'
  }
];

export const VI_TO_EN_CONCEPT_HINTS = {
  structured: ['cấu trúc', 'dạng bảng', 'có cấu trúc'],
  tabular: ['dạng bảng', 'bảng dữ liệu', 'bảng'],
  interpretable: ['giải thích', 'minh bạch', 'dễ hiểu', 'trực quan'],
  accuracy: ['chính xác', 'độ chính xác', 'hiệu năng', 'kết quả'],
  factors: ['yếu tố', 'nguyên nhân', 'đặc trưng', 'biến số'],
  understand: ['hiểu', 'nắm rõ', 'nhận biết'],
  median: ['trung vị'],
  outliers: ['ngoại lai', 'nhiễu', 'bất thường'],
  imbalance: ['mất cân bằng', 'chênh lệch', 'thiểu số'],
  stratified: ['phân tầng'],
  'cross-validation': ['kiểm định chéo', 'chia tập'],
  weighted: ['trọng số'],
  limitation: ['hạn chế', 'giới hạn', 'nhược điểm'],
  single: ['một ngành', 'đơn lẻ', 'duy nhất'],
  industry: ['ngành', 'lĩnh vực'],
  validate: ['kiểm chứng', 'đánh giá lại', 'thử nghiệm'],
  'real-time': ['thời gian thực', 'trực tiếp'],
  continuously: ['liên tục', 'thường xuyên'],
  academic: ['học thuật', 'nghiên cứu'],
  presentations: ['thuyết trình', 'trình bày'],
  thesis: ['khóa luận', 'luận văn'],
  scripts: ['kịch bản', 'bài nói', 'nội dung'],
  fluency: ['trôi chảy', 'lưu loát'],
  workspace: ['không gian', 'môi trường']
};

export function detectConfusionOrTooShort(text) {
  const lower = String(text || '').toLowerCase().trim();
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  const confusedPattern = /(don'?t\s+understand|dont\s+understand|not\s+sure|no\s+idea|không\s+hiểu|ko\s+hiểu|chưa\s+hiểu|chưa\s+rõ|không\s+biết|ko\s+biết|bí\s+ý)/i;
  return {
    isConfused: confusedPattern.test(lower),
    isTooShort: wordCount < 6,
    wordCount
  };
}

export function evaluateLocalAcademicAnswer({ answer, answerLang, qa, skillMode = 'defense' }) {
  const { isConfused, isTooShort, wordCount } = detectConfusionOrTooShort(answer);
  const lower = answer.toLowerCase();
  const keywords = Array.isArray(qa?.keywords) ? qa.keywords : [];

  const kwResults = keywords.map((kw) => {
    const kwLower = kw.toLowerCase();
    const directHit = lower.includes(kwLower);
    const viSynonyms = VI_TO_EN_CONCEPT_HINTS[kwLower] || [];
    const viHit = viSynonyms.some(s => lower.includes(s));
    return { keyword: kw, hit: directHit || viHit };
  });

  const hitCount = kwResults.filter(k => k.hit).length;
  const kwRatio = keywords.length > 0 ? hitCount / keywords.length : 0.5;
  const modeInfo = ACADEMIC_SKILL_MODES[skillMode] || ACADEMIC_SKILL_MODES.defense;

  if (isConfused || isTooShort) {
    return {
      score: isConfused ? 20 : 35,
      logicScore: isConfused ? 20 : 40,
      relevanceScore: isConfused ? 25 : 40,
      academicScore: 20,
      kwResults,
      evidenceCheck: `Chuẩn ${modeInfo.shortName}: Không đoán mò hoặc bịa số liệu khi chưa rõ câu hỏi — hãy xác nhận lại phạm vi câu hỏi trước rồi mới dẫn chứng từ bài khóa luận.`,
      strengths: isConfused
        ? 'Bạn đã trung thực khi nhận ra chỗ chưa hiểu câu hỏi — trong phòng bảo vệ thực tế, việc xin hội đồng làm rõ lịch sự luôn tốt hơn trả lời lạc đề.'
        : `Bạn đã phác thảo ý ban đầu (${wordCount} từ), nhưng câu trả lời còn quá ngắn để bảo vệ luận điểm trước hội đồng.`,
      improvements: `Câu hỏi này đang kiểm tra trọng tâm: “${qa?.questionVi || qa?.question}”. Áp dụng khung P.R.E.P.: (1) Trả lời trực diện lý do/giải pháp, (2) Dẫn chứng phương pháp hoặc dữ liệu thực tế trong bài, (3) Nêu rõ giới hạn phạm vi một cách trung thực.`,
      suggestions: [
        {
          label: 'Mẫu xử lý khi chưa hiểu rõ câu hỏi (Lịch sự & Chuẩn hội đồng)',
          en: CLARIFICATION_PHRASES[0].en,
          vi: CLARIFICATION_PHRASES[0].vi
        },
        ...(qa?.suggestedAnswer ? [{
          label: 'Gợi ý trả lời chuẩn học thuật cho câu hỏi này',
          en: qa.suggestedAnswer,
          vi: qa.suggestedAnswerVi || 'Câu trả lời mẫu đi thẳng vào luận điểm, bằng chứng và giới hạn phạm vi.'
        }] : [])
      ]
    };
  }

  const lengthBonus = Math.min(25, Math.round((wordCount / 30) * 25));
  const strictPenalty = skillMode === 'referee' ? 6 : 0;
  const relevanceScore = Math.max(20, Math.min(95, Math.round(45 + kwRatio * 50) - strictPenalty));
  const logicScore = Math.max(20, Math.min(92, Math.round(52 + lengthBonus + kwRatio * 18) - strictPenalty));
  const academicScore = Math.max(20, answerLang === 'vi'
    ? Math.min(88, Math.round(50 + kwRatio * 38) - strictPenalty)
    : Math.min(94, Math.round(48 + kwRatio * 46) - strictPenalty));
  const score = Math.round((logicScore + relevanceScore + academicScore) / 3);

  const missingKw = kwResults.filter(k => !k.hit).map(k => k.keyword);

  const evidenceCheck = skillMode === 'referee'
    ? 'Kiểm tra phản biện (review-paper): Hãy tự hỏi hội đồng có thể chất vấn về cỡ mẫu, thiên lệch dữ liệu hoặc khả năng tổng quát hóa hay không — tránh khẳng định tuyệt đối.'
    : skillMode === 'polisher'
      ? 'Chuẩn trau chuốt (sci-ssci-polishing): Đặt chủ ngữ & hành động chính lên đầu câu, giữ nguyên số liệu gốc, tránh cụm từ sáo rỗng.'
      : 'Chuẩn phản biện (rebuttal-writing): Luôn gắn lập luận với bằng chứng đã chạy thực nghiệm và tách bạch rõ phần hướng phát triển tương lai.';

  return {
    score,
    logicScore,
    relevanceScore,
    academicScore,
    kwResults,
    evidenceCheck,
    strengths: answerLang === 'vi'
      ? `Bạn đã diễn đạt rõ tư duy bằng tiếng Việt (${wordCount} từ) và chạm được ${hitCount}/${keywords.length} khái niệm cốt lõi của câu hỏi.`
      : `Bạn đã triển khai được ${wordCount} từ tiếng Anh và bao quát ${hitCount}/${keywords.length} thuật ngữ trọng tâm.`,
    improvements: missingKw.length > 0
      ? `Để đạt chuẩn ${modeInfo.shortName}, nên bổ sung dẫn chứng liên quan tới: ${missingKw.join(', ')}, đồng thời rào chắn phạm vi dữ liệu hợp lý (hedging).`
      : 'Ý tưởng đã khá chặt chẽ! Hãy luyện nói trôi chảy bản tiếng Anh chuẩn học thuật và nhấn rõ các từ khóa phương pháp.',
    suggestions: [
      ...(qa?.suggestedAnswer ? [{
        label: 'Gợi ý diễn đạt Tiếng Anh chuẩn học thuật (Khuyên dùng)',
        en: qa.suggestedAnswer,
        vi: qa.suggestedAnswerVi || ''
      }] : []),
      {
        label: 'Khung mở đầu & kết ý chuẩn học thuật (P.R.E.P.)',
        en: 'Thank you for raising this point. Within our empirical setting, this choice directly balances predictive accuracy with practical interpretability for decision-makers.',
        vi: 'Cảm ơn thầy/cô đã nêu vấn đề này. Trong phạm vi thực nghiệm của nghiên cứu, lựa chọn này cân bằng trực tiếp giữa độ chính xác dự đoán và khả năng giải thích thực tiễn cho người ra quyết định.'
      }
    ]
  };
}
