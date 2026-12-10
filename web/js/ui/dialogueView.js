import { ICONS } from './icons.js';
import { tokenizeText } from '../services/alignment.js';
import { ACADEMIC_SKILL_MODES, evaluateLocalAcademicAnswer } from '../data/academicRubric.js';
import { VoiceSession, speakText, stopSpeaking } from '../services/speech.js';
import { generateCommitteeQuestion, evaluateDefenseAnswer } from '../services/gemini.js';
import { openWordInspector, closeWordInspector, escapeHtml } from './wordInspector.js';
import { showToast } from './toast.js';

let qaVoiceSession = null;

export function cleanupDialogueView() {
  if (qaVoiceSession) {
    qaVoiceSession.stop();
    qaVoiceSession = null;
  }
  stopSpeaking();
  closeWordInspector();
}

function renderClickableTokens(text) {
  const paragraphs = tokenizeText(text);
  return paragraphs.map(para =>
    para.map(tk =>
      `${escapeHtml(tk.leading)}<button type="button" class="word-token" data-word="${escapeHtml(tk.word)}" data-sentence="${escapeHtml(text)}"><span translate="no">${escapeHtml(tk.word)}</span></button><span class="word-punct">${escapeHtml(tk.trailing)}</span>`
    ).join(' ')
  ).join('<br>');
}

function renderSuggestionsHtml(suggestions = [], msgIndex) {
  if (!Array.isArray(suggestions) || suggestions.length === 0) return '';
  return `
    <div class="suggestion-list">
      ${suggestions.map((s, sIdx) => `
        <div class="suggestion-card">
          <div class="suggestion-head">
            <span class="suggestion-label">${escapeHtml(s.label || `Gợi ý ${sIdx + 1}`)}</span>
            <div class="toolbar-group">
              <button type="button" class="btn btn-soft btn-sm" data-speak-sug="${msgIndex}:${sIdx}">
                ${ICONS.volume} Nghe mẫu
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-apply-sug="${msgIndex}:${sIdx}">
                Lưu làm câu mẫu
              </button>
            </div>
          </div>
          <div class="qa-clickable-text" style="margin-top: 6px;">${renderClickableTokens(s.en)}</div>
          ${s.vi ? `<p class="field-hint" style="margin-top: 6px;">Dịch: ${escapeHtml(s.vi)}</p>` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

function renderRubricScores({ score, logicScore, relevanceScore, academicScore }) {
  const items = [
    { label: 'Tổng điểm', val: score },
    { label: 'Lập luận', val: logicScore },
    { label: 'Trọng tâm', val: relevanceScore },
    { label: 'Học thuật', val: academicScore }
  ].filter(x => typeof x.val === 'number');
  if (items.length === 0) return '';
  return `
    <div class="rubric-score-row tabular-nums">
      ${items.map(it => `
        <span class="rubric-pill ${it.val >= 75 ? 'is-high' : it.val >= 50 ? 'is-mid' : 'is-low'}">
          ${escapeHtml(it.label)}: <strong>${it.val}/100</strong>
        </span>
      `).join('')}
    </div>
  `;
}

export function renderDialogueView(container, ctx) {
  cleanupDialogueView();

  const deck = ctx.getActiveDeck();
  if (!deck) return;
  if (!Array.isArray(deck.qaList)) deck.qaList = [];

  const { settings } = ctx.state;
  const hasGemini = Boolean(settings.geminiApiKey?.trim());

  let activeQaIndex = 0;
  let showSuggested = false;
  let answerLang = 'vi'; // 'vi' | 'en' — defaults to Vietnamese/English switchable
  let skillMode = 'defense'; // 'defense' | 'referee' | 'polisher'
  let isEvaluating = false;
  let draftAnswer = '';
  let messages = [];

  const seedInitialMessage = () => {
    const qa = deck.qaList[activeQaIndex];
    messages = [];
    showSuggested = false;
    isEvaluating = false;
    draftAnswer = '';
    if (qa) {
      messages.push({
        role: 'committee',
        tag: qa.tag || 'Câu hỏi Hội đồng',
        rawEn: qa.question,
        vi: qa.questionVi || ''
      });
    }
  };
  seedInitialMessage();

  const render = () => {
    const qa = deck.qaList[activeQaIndex];

    container.innerHTML = `
      <div class="dialogue-layout">
        <aside class="stage-card" aria-label="Danh sách câu hỏi phản biện">
          <div class="panel-header" style="padding: var(--space-4);">
            <h2 style="font-size: 0.98rem;">Câu hỏi Phản biện (${deck.qaList.length})</h2>
            <button type="button" class="btn btn-soft btn-sm" id="btn-go-add-qa">
              ${ICONS.plus} Thêm Q&amp;A
            </button>
          </div>
          <div style="padding: var(--space-3); display: flex; flex-direction: column; gap: var(--space-3);">
            <button type="button" class="btn btn-primary btn-sm" id="btn-ai-new-question" style="width: 100%;" ${isEvaluating ? 'disabled' : ''}>
              ${ICONS.sparkles} ${hasGemini ? 'Hội đồng AI đặt câu hỏi mới' : 'Bật Hội đồng AI (Cần API Key)'}
            </button>

            <div class="qa-queue">
              ${deck.qaList.length === 0
                ? `<p class="field-hint" style="padding: var(--space-2);">Chưa có câu hỏi phản biện nào cho bài này. Hãy thêm ở mục Thư viện hoặc dùng Hội đồng AI.</p>`
                : deck.qaList.map((item, idx) => `
                  <button type="button" class="qa-queue-item ${idx === activeQaIndex ? 'is-active' : ''}" data-qa-idx="${idx}">
                    <span class="qa-queue-tag">${escapeHtml(item.tag || `Câu hỏi ${idx + 1}`)}</span>
                    <span class="qa-queue-q" translate="no">${escapeHtml(item.question)}</span>
                  </button>
                `).join('')
              }
            </div>
          </div>
        </aside>

        <section class="stage-card chat-stage" aria-label="Phiên đối thoại bảo vệ khóa luận">
          <div class="panel-header">
            <div style="width: 100%; display: flex; flex-direction: column; gap: var(--space-3);">
              <div class="studio-toolbar">
                <div>
                  <h2 style="font-size: 1.05rem;">Mô phỏng Bảo vệ &amp; Chấm Phản Biện Học Thuật</h2>
                  <p class="field-hint">${escapeHtml(ACADEMIC_SKILL_MODES[skillMode].description)}</p>
                </div>
                <div class="toolbar-group">
                  ${qa ? `
                    <button type="button" class="btn btn-soft btn-sm" id="btn-committee-speak">
                      ${ICONS.volume} Hội đồng đọc câu hỏi
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-model-answer">
                      ${showSuggested ? 'Ẩn câu mẫu' : 'Xem câu mẫu'}
                    </button>
                  ` : ''}
                </div>
              </div>
              <div class="toolbar-group" role="group" aria-label="Chế độ chuẩn học thuật">
                <span style="font-size: 0.8rem; font-weight: 600; color: var(--navy-deep);">Skill học thuật:</span>
                ${Object.values(ACADEMIC_SKILL_MODES).map(m => `
                  <button type="button" class="toggle-chip" data-skill-mode="${m.id}" aria-pressed="${skillMode === m.id}" title="${escapeHtml(m.badge)}">
                    ${escapeHtml(m.shortName)}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="chat-feed" id="qa-chat-feed" aria-live="polite">
            ${!qa ? `
              <div class="field-hint">Hãy chọn hoặc tạo ít nhất một câu hỏi ở cột bên trái để bắt đầu đối thoại.</div>
            ` : messages.map((msg, mIdx) => {
              if (msg.role === 'committee') {
                return `
                  <article class="chat-bubble is-committee">
                    <div class="bubble-role">
                      <span>Hội đồng • ${escapeHtml(msg.tag || 'Phản biện')}</span>
                      <button type="button" class="btn btn-soft btn-sm" data-speak-msg="${mIdx}" aria-label="Nghe câu hỏi">
                        ${ICONS.volume} Nghe
                      </button>
                    </div>
                    <div class="qa-clickable-text">${renderClickableTokens(msg.rawEn)}</div>
                    ${msg.vi ? `<p class="field-hint" style="margin-top: 8px; color: var(--navy-primary);">Dịch: ${escapeHtml(msg.vi)}</p>` : ''}
                  </article>
                `;
              }
              if (msg.role === 'student') {
                return `
                  <article class="chat-bubble is-student">
                    <div class="bubble-role">
                      <span>Câu trả lời của bạn (${msg.lang === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'})</span>
                    </div>
                    <div>${escapeHtml(msg.text)}</div>
                  </article>
                `;
              }
              if (msg.role === 'loading') {
                return `
                  <article class="chat-bubble is-feedback" style="border-left-color: var(--navy-primary);">
                    <div class="bubble-role" style="color: var(--navy-primary);">
                      <span>${ICONS.sparkles} Hội đồng AI đang chấm lập luận &amp; soạn gợi ý học thuật…</span>
                    </div>
                    <p class="field-hint">Thường mất khoảng 3–8 giây. Nếu quá 22 giây hệ thống sẽ tự chuyển sang chấm cục bộ.</p>
                  </article>
                `;
              }
              return `
                <article class="chat-bubble is-feedback">
                  <div class="bubble-role" style="color: var(--ok);">
                    <span>${escapeHtml(msg.title || 'Đánh giá học thuật')}</span>
                  </div>
                  ${msg.scores ? renderRubricScores(msg.scores) : ''}
                  ${msg.html || ''}
                  ${renderSuggestionsHtml(msg.suggestions, mIdx)}
                </article>
              `;
            }).join('')}

            ${qa && showSuggested && qa.suggestedAnswer ? `
              <article class="chat-bubble is-feedback" style="border-left-color: var(--navy-primary);">
                <div class="bubble-role" style="color: var(--navy-primary);">
                  <span>Câu trả lời mẫu hiện tại (bấm từng từ để dịch &amp; nghe)</span>
                  <button type="button" class="btn btn-soft btn-sm" id="btn-speak-suggested">
                    ${ICONS.volume} Nghe mẫu
                  </button>
                </div>
                <div class="qa-clickable-text">${renderClickableTokens(qa.suggestedAnswer)}</div>
                ${qa.suggestedAnswerVi ? `<p class="field-hint" style="margin-top: 8px;">Dịch: ${escapeHtml(qa.suggestedAnswerVi)}</p>` : ''}
              </article>
            ` : ''}
          </div>

          ${qa ? `
            <div class="chat-composer">
              ${qa.keywords?.length ? `
                <div>
                  <div class="field-hint" style="margin-bottom: 6px;">Từ khóa học thuật nên nhắc tới trong câu trả lời:</div>
                  <div class="keyword-pills" id="qa-keyword-pills">
                    ${qa.keywords.map(kw => `<span class="kw-pill" translate="no">${escapeHtml(kw)}</span>`).join('')}
                  </div>
                </div>
              ` : ''}

              <div class="studio-toolbar">
                <div class="toolbar-group" role="group" aria-label="Chọn ngôn ngữ câu trả lời của bạn">
                  <span style="font-size: 0.84rem; font-weight: 600; color: var(--navy-deep);">Ngôn ngữ bạn trả lời:</span>
                  <button type="button" class="toggle-chip" id="lang-vi-btn" aria-pressed="${answerLang === 'vi'}">
                    Tiếng Việt (trình bày ý → AI dịch &amp; chấm)
                  </button>
                  <button type="button" class="toggle-chip" id="lang-en-btn" aria-pressed="${answerLang === 'en'}">
                    Tiếng Anh (${escapeHtml(settings.accent)})
                  </button>
                </div>
              </div>

              <div class="field">
                <label for="qa-answer-input">
                  ${answerLang === 'vi'
                    ? 'Nói hoặc gõ câu trả lời bằng Tiếng Việt (hệ thống sẽ chấm lập luận và gợi ý câu Tiếng Anh chuẩn học thuật)'
                    : 'Nói hoặc gõ câu trả lời bằng Tiếng Anh'
                  }
                </label>
                <textarea id="qa-answer-input" class="textarea" rows="3" ${isEvaluating ? 'disabled' : ''} placeholder="${answerLang === 'vi'
                  ? 'Ví dụ: Em chọn mô hình cây vì dữ liệu dạng bảng không quá lớn, vừa đạt độ chính xác cao vừa giúp doanh nghiệp hiểu rõ nguyên nhân rời bỏ…'
                  : 'Nhấn nút Micro bên dưới để trả lời tiếng Anh, hoặc gõ trực tiếp tại đây…'
                }">${escapeHtml(draftAnswer)}</textarea>
              </div>

              <div class="voice-controls-row">
                <button type="button" class="btn btn-mic" id="btn-qa-mic" ${isEvaluating ? 'disabled' : ''}>
                  ${ICONS.mic} ${answerLang === 'vi' ? 'Nói Tiếng Việt (Micro)' : 'Nói Tiếng Anh (Micro)'}
                </button>
                <div class="toolbar-group">
                  <button type="button" class="btn btn-primary" id="btn-qa-submit" ${isEvaluating ? 'disabled' : ''}>
                    ${isEvaluating ? `${ICONS.sparkles} Đang chấm học thuật…` : `${ICONS.send} Gửi, Chấm &amp; Gợi ý chuẩn học thuật`}
                  </button>
                </div>
              </div>
            </div>
          ` : ''}
        </section>
      </div>
    `;

    // Scroll chat to bottom
    const feed = container.querySelector('#qa-chat-feed');
    if (feed) feed.scrollTop = feed.scrollHeight;

    container.querySelector('#btn-go-add-qa')?.addEventListener('click', () => {
      ctx.navigate('library', { subTab: 'qa' });
    });

    container.querySelectorAll('[data-qa-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (qaVoiceSession?.active) qaVoiceSession.stop();
        activeQaIndex = Number(btn.dataset.qaIdx);
        seedInitialMessage();
        render();
      });
    });

    // Answer language toggle (Vietnamese vs English)
    const answerInput = container.querySelector('#qa-answer-input');
    answerInput?.addEventListener('input', () => {
      draftAnswer = answerInput.value;
    });

    container.querySelector('#lang-vi-btn')?.addEventListener('click', () => {
      if (qaVoiceSession?.active) qaVoiceSession.stop();
      answerLang = 'vi';
      render();
    });

    container.querySelector('#lang-en-btn')?.addEventListener('click', () => {
      if (qaVoiceSession?.active) qaVoiceSession.stop();
      answerLang = 'en';
      render();
    });

    container.querySelectorAll('[data-skill-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        skillMode = btn.dataset.skillMode;
        showToast(`Đã chuyển sang chế độ: ${ACADEMIC_SKILL_MODES[skillMode].name}`);
        render();
      });
    });

    // Clickable actions inside chat feed (listen to question/suggestion, apply suggestion, inspect word)
    feed?.addEventListener('click', (e) => {
      const speakBtn = e.target.closest('[data-speak-msg]');
      if (speakBtn) {
        const msg = messages[Number(speakBtn.dataset.speakMsg)];
        if (msg?.rawEn) {
          speakText(msg.rawEn, { lang: settings.accent, voiceName: settings.voiceName, rate: settings.speechRate });
        }
        return;
      }

      const speakSug = e.target.closest('[data-speak-sug]');
      if (speakSug) {
        const [mIdx, sIdx] = speakSug.dataset.speakSug.split(':').map(Number);
        const sug = messages[mIdx]?.suggestions?.[sIdx];
        if (sug?.en) {
          speakText(sug.en, { lang: settings.accent, voiceName: settings.voiceName, rate: settings.speechRate });
        }
        return;
      }

      const applySug = e.target.closest('[data-apply-sug]');
      if (applySug && qa) {
        const [mIdx, sIdx] = applySug.dataset.applySug.split(':').map(Number);
        const sug = messages[mIdx]?.suggestions?.[sIdx];
        if (sug?.en) {
          qa.suggestedAnswer = sug.en;
          qa.suggestedAnswerVi = sug.vi || '';
          ctx.persist();
          showToast('Đã lưu gợi ý này làm câu trả lời mẫu cho câu hỏi!', 'ok');
        }
        return;
      }

      const wordBtn = e.target.closest('.word-token');
      if (wordBtn) {
        openWordInspector({
          anchorEl: wordBtn,
          word: wordBtn.dataset.word,
          sentence: wordBtn.dataset.sentence || '',
          ctx
        });
      }
    });

    container.querySelector('#btn-committee-speak')?.addEventListener('click', () => {
      if (!qa) return;
      speakText(qa.question, { lang: settings.accent, voiceName: settings.voiceName, rate: settings.speechRate });
    });

    container.querySelector('#btn-speak-suggested')?.addEventListener('click', () => {
      if (!qa?.suggestedAnswer) return;
      speakText(qa.suggestedAnswer, { lang: settings.accent, voiceName: settings.voiceName, rate: settings.speechRate });
    });

    container.querySelector('#btn-toggle-model-answer')?.addEventListener('click', () => {
      showSuggested = !showSuggested;
      render();
    });

    // AI New Question button
    const aiQBtn = container.querySelector('#btn-ai-new-question');
    aiQBtn?.addEventListener('click', async () => {
      if (!hasGemini) {
        ctx.openSettings();
        showToast('Nhập Gemini API Key trong Cài đặt để bật Hội đồng AI thông minh.');
        return;
      }
      aiQBtn.disabled = true;
      aiQBtn.innerHTML = `${ICONS.sparkles} Hội đồng AI đang soạn câu hỏi…`;
      try {
        const scriptSummary = deck.slides.map(s => `${s.title}: ${s.en}`).join('\n\n');
        const newQa = await generateCommitteeQuestion({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          deckTitle: deck.title,
          scriptSummary,
          askedQuestions: deck.qaList.map(q => q.question),
          skillMode
        });
        const created = {
          id: `qa-ai-${Date.now()}`,
          tag: newQa.tag || 'Hội đồng AI',
          question: newQa.question,
          questionVi: newQa.questionVi || '',
          suggestedAnswer: newQa.suggestedAnswer || '',
          suggestedAnswerVi: newQa.suggestedAnswerVi || '',
          keywords: Array.isArray(newQa.keywords) ? newQa.keywords : []
        };
        deck.qaList.unshift(created);
        ctx.persist();
        ctx.refreshBadges();
        activeQaIndex = 0;
        seedInitialMessage();
        render();
        speakText(created.question, { lang: settings.accent, voiceName: settings.voiceName, rate: settings.speechRate });
        showToast('Hội đồng AI đã đặt một câu hỏi phản biện mới!', 'ok');
      } catch (err) {
        showToast(err.message || 'Không thể tạo câu hỏi AI.', 'error', 5500);
        aiQBtn.disabled = false;
        aiQBtn.innerHTML = `${ICONS.sparkles} Hội đồng AI đặt câu hỏi mới`;
      }
    });

    // Mic (supports BOTH vi-VN and en-US/en-GB!)
    const micBtn = container.querySelector('#btn-qa-mic');
    const submitBtn = container.querySelector('#btn-qa-submit');

    micBtn?.addEventListener('click', async () => {
      if (qaVoiceSession?.active) {
        qaVoiceSession.stop();
        return;
      }
      const recLang = answerLang === 'vi' ? 'vi-VN' : settings.accent;
      qaVoiceSession = new VoiceSession({
        lang: recLang,
        onStateChange: (isRec) => {
          micBtn.classList.toggle('is-recording', isRec);
          micBtn.innerHTML = isRec
            ? `${ICONS.stop} Dừng ghi âm`
            : `${ICONS.mic} ${answerLang === 'vi' ? 'Nói Tiếng Việt (Micro)' : 'Nói Tiếng Anh (Micro)'}`;
        },
        onTranscript: (text) => {
          draftAnswer = text;
          if (answerInput) answerInput.value = text;
        },
        onError: (msg) => showToast(msg, 'error', 5000)
      });
      const started = await qaVoiceSession.start();
      if (started) {
        showToast(answerLang === 'vi' ? 'Đang nghe Tiếng Việt… Hãy trình bày ý trả lời của bạn.' : 'Đang nghe Tiếng Anh…', 'ok');
      }
    });

    // Submit & Academic Evaluation
    submitBtn?.addEventListener('click', async () => {
      if (isEvaluating) return;
      if (qaVoiceSession?.active) qaVoiceSession.stop();
      const answer = (answerInput?.value || draftAnswer || '').trim();
      if (!answer) {
        showToast('Hãy nói qua Micro hoặc nhập câu trả lời trước khi gửi.', 'warn');
        answerInput?.focus();
        return;
      }

      const activeQuestionMsg = [...messages].reverse().find(m => m.role === 'committee');
      const currentQEn = activeQuestionMsg?.rawEn || qa.question;
      const currentQVi = activeQuestionMsg?.vi || qa.questionVi || '';

      messages.push({ role: 'student', text: answer, lang: answerLang });
      draftAnswer = '';

      if (hasGemini) {
        isEvaluating = true;
        messages.push({ role: 'loading' });
        render();

        try {
          const scriptSummary = deck.slides.map(s => `${s.title}: ${s.en}`).join('\n\n');
          const aiEval = await evaluateDefenseAnswer({
            apiKey: settings.geminiApiKey,
            model: settings.geminiModel,
            deckTitle: deck.title,
            scriptSummary,
            question: currentQEn,
            questionVi: currentQVi,
            studentAnswer: answer,
            answerLang,
            skillMode
          });

          // Remove loading bubble
          messages = messages.filter(m => m.role !== 'loading');

          const suggestions = Array.isArray(aiEval.suggestions) && aiEval.suggestions.length > 0
            ? aiEval.suggestions
            : (aiEval.polishedEnglish ? [{ label: 'Gợi ý diễn đạt Tiếng Anh chuẩn học thuật', en: aiEval.polishedEnglish, vi: '' }] : []);

          messages.push({
            role: 'feedback',
            title: `Đánh giá Hội đồng AI • ${ACADEMIC_SKILL_MODES[skillMode].shortName}`,
            scores: {
              score: Number(aiEval.score ?? 75),
              logicScore: Number(aiEval.logicScore ?? aiEval.score ?? 75),
              relevanceScore: Number(aiEval.relevanceScore ?? aiEval.score ?? 75),
              academicScore: Number(aiEval.academicScore ?? aiEval.score ?? 75)
            },
            html: `
              <p><strong>Điểm mạnh:</strong> ${escapeHtml(aiEval.strengths)}</p>
              <p style="margin-top: 6px;"><strong>Cần bổ sung để chuẩn học thuật hơn:</strong> ${escapeHtml(aiEval.improvements)}</p>
              ${aiEval.evidenceCheck ? `<p class="field-hint" style="margin-top: 8px; padding: 8px 10px; background: var(--navy-soft); border-radius: 8px; color: var(--navy-deep);"><strong>Kiểm định học thuật:</strong> ${escapeHtml(aiEval.evidenceCheck)}</p>` : ''}
            `,
            suggestions
          });

          if (aiEval.followUpQuestion) {
            messages.push({
              role: 'committee',
              tag: 'Câu hỏi nối tiếp (Hội đồng AI)',
              rawEn: aiEval.followUpQuestion,
              vi: aiEval.followUpQuestionVi || ''
            });
            speakText(aiEval.followUpQuestion, { lang: settings.accent, voiceName: settings.voiceName, rate: settings.speechRate });
          }
          return;
        } catch (err) {
          messages = messages.filter(m => m.role !== 'loading');
          showToast(`${err.message || 'Hội đồng AI tạm gián đoạn'} — đã chuyển sang chấm cục bộ.`, 'warn', 5500);
        } finally {
          isEvaluating = false;
          render();
        }
        // If AI failed above, run local academic fallback below so user STILL gets scored & suggestions!
        if (messages[messages.length - 1]?.role === 'feedback' || messages[messages.length - 1]?.role === 'committee') {
          return;
        }
      }

      // Local Academic Rubric Evaluation (Works offline for BOTH Vietnamese & English!)
      const localEval = evaluateLocalAcademicAnswer({
        answer,
        answerLang,
        qa,
        skillMode
      });

      const kwPills = localEval.kwResults.length > 0
        ? `<div class="keyword-pills" style="margin-top: 8px;">${localEval.kwResults.map(k => `<span class="kw-pill ${k.hit ? 'is-hit' : ''}" translate="no">${k.hit ? '✓ ' : ''}${escapeHtml(k.keyword)}</span>`).join('')}</div>`
        : '';

      messages.push({
        role: 'feedback',
        title: `Đánh giá cục bộ • ${ACADEMIC_SKILL_MODES[skillMode].shortName} (${answerLang === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'})`,
        scores: {
          score: localEval.score,
          logicScore: localEval.logicScore,
          relevanceScore: localEval.relevanceScore,
          academicScore: localEval.academicScore
        },
        html: `
          <p><strong>Điểm mạnh:</strong> ${escapeHtml(localEval.strengths)}</p>
          <p style="margin-top: 6px;"><strong>Bổ sung để chuẩn học thuật:</strong> ${escapeHtml(localEval.improvements)}</p>
          ${localEval.evidenceCheck ? `<p class="field-hint" style="margin-top: 8px; padding: 8px 10px; background: var(--navy-soft); border-radius: 8px; color: var(--navy-deep);"><strong>Kiểm định học thuật:</strong> ${escapeHtml(localEval.evidenceCheck)}</p>` : ''}
          ${kwPills}
        `,
        suggestions: localEval.suggestions
      });
      render();
    });
  };

  render();
}
