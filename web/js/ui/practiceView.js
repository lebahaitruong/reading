import { ICONS } from './icons.js';
import { tokenizeText, alignSpeechToTokens } from '../services/alignment.js';
import { computePauseMap, getPacingStats } from '../services/pacing.js';
import { lookupWordSync, hydrateMissingGlosses, translateParagraphAsync } from '../services/translate.js';
import { VoiceSession, speakText, stopSpeaking, buildVoiceSelectOptionsHtml } from '../services/speech.js';
import { openWordInspector, openPhraseInspector, closeWordInspector, escapeHtml } from './wordInspector.js';
import { showToast } from './toast.js';

let activeVoiceSession = null;
let timerInterval = null;
let isTtsPlaying = false;
let activeVoicesChangedHandler = null;

export function cleanupPracticeView() {
  if (activeVoiceSession) {
    activeVoiceSession.stop();
    activeVoiceSession = null;
  }
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  if (activeVoicesChangedHandler && 'speechSynthesis' in window) {
    window.speechSynthesis.removeEventListener?.('voiceschanged', activeVoicesChangedHandler);
    activeVoicesChangedHandler = null;
  }
  stopSpeaking();
  isTtsPlaying = false;
  closeWordInspector();
}

export function renderPracticeView(container, ctx, localUi = {}) {
  cleanupPracticeView();

  const deck = ctx.getActiveDeck();
  if (!deck || !deck.slides || deck.slides.length === 0) {
    container.innerHTML = `
      <div class="stage-card panel-body">
        <h2>Chưa có nội dung bài thuyết trình</h2>
        <p class="script-cue" style="margin: 8px 0 16px;">Hãy thêm bài thuyết trình hoặc kịch bản khóa luận của bạn để bắt đầu luyện phát âm và dịch từng chữ.</p>
        <button type="button" class="btn btn-primary" id="empty-go-library">${ICONS.plus} Thêm bài thuyết trình</button>
      </div>
    `;
    container.querySelector('#empty-go-library')?.addEventListener('click', () => ctx.navigate('library'));
    return;
  }

  const slideIndex = Math.max(0, Math.min(ctx.state.activeSlideIndex, deck.slides.length - 1));
  ctx.state.activeSlideIndex = slideIndex;
  const slide = deck.slides[slideIndex];
  if (!Array.isArray(slide.phrases)) slide.phrases = [];
  if (!slide.customPauses || typeof slide.customPauses !== 'object') slide.customPauses = {};

  const paragraphs = tokenizeText(slide.en);
  const flatTokens = paragraphs.flat();
  const { settings } = ctx.state;
  if (typeof settings.showPauses !== 'boolean') settings.showPauses = true;

  let phraseSelectMode = Boolean(localUi.phraseSelectMode);
  let editPauseMode = Boolean(localUi.editPauseMode);
  let rangeAnchorIdx = null;

  const pauseMap = computePauseMap(flatTokens, slide.customPauses);
  const pacingStats = getPacingStats(flatTokens, pauseMap);

  // Index merged phrases safely (non-overlapping, clamped to slide token count)
  const validPhrases = slide.phrases
    .filter(p => Number.isInteger(p.start) && Number.isInteger(p.end) && p.start >= 0 && p.end < flatTokens.length && p.end > p.start)
    .sort((a, b) => a.start - b.start);

  const phraseStartMap = new Map();
  const tokenToPhrase = new Map();
  for (const p of validPhrases) {
    let overlaps = false;
    for (let i = p.start; i <= p.end; i++) {
      if (tokenToPhrase.has(i)) overlaps = true;
    }
    if (!overlaps) {
      phraseStartMap.set(p.start, p);
      for (let i = p.start; i <= p.end; i++) tokenToPhrase.set(i, p);
    }
  }

  // Build char-index map for TTS word boundary highlighting
  const charStarts = [];
  let cursor = 0;
  for (const tk of flatTokens) {
    const idx = slide.en.indexOf(tk.word, cursor);
    charStarts.push(idx >= 0 ? idx : cursor);
    if (idx >= 0) cursor = idx + tk.word.length;
  }

  let recordingStartMs = 0;
  let lastAlignment = null;
  let lastAudioUrl = '';

  const renderPauseInline = (tokenIdx) => {
    if (!settings.showPauses && !editPauseMode) return '';
    const pType = pauseMap[tokenIdx];
    if (pType === 'short') {
      return `<button type="button" class="pause-mark is-short" data-pause-idx="${tokenIdx}" title="Nghỉ nhẹ (~0.4s) — bấm để đổi sang Lấy hơi hoặc xóa" aria-label="Nghỉ nhẹ sau từ số ${tokenIdx + 1}">/</button>`;
    }
    if (pType === 'breath') {
      return `<button type="button" class="pause-mark is-breath" data-pause-idx="${tokenIdx}" title="Nghỉ dài & Lấy hơi sâu (~1.0s) — bấm để đổi hoặc xóa" aria-label="Lấy hơi sau từ số ${tokenIdx + 1}">${ICONS.wind} // Hít</button>`;
    }
    if (editPauseMode && tokenIdx < flatTokens.length - 1) {
      return `<button type="button" class="pause-slot" data-pause-idx="${tokenIdx}" title="Thêm nhịp nghỉ sau từ này" aria-label="Thêm nhịp nghỉ sau từ số ${tokenIdx + 1}">+</button>`;
    }
    return '';
  };

  const renderSingleToken = (tk) => {
    const sync = lookupWordSync(tk.word);
    const gloss = sync?.vi ? sync.vi.split(',')[0].trim() : '…';
    return `${escapeHtml(tk.leading)}<button type="button" class="word-token" data-idx="${tk.index}" data-word="${escapeHtml(tk.word)}" data-norm="${escapeHtml(tk.norm)}"><span translate="no">${escapeHtml(tk.word)}</span><span class="word-gloss" data-gloss-for="${escapeHtml(tk.norm)}">${escapeHtml(gloss)}</span></button><span class="word-punct">${escapeHtml(tk.trailing)}</span>`;
  };

  const renderParagraphHtml = (para) => {
    const out = [];
    let i = 0;
    while (i < para.length) {
      const tk = para[i];
      const phrase = phraseStartMap.get(tk.index);
      if (phrase && phrase.end <= para[para.length - 1].index) {
        const groupTokens = [];
        while (i < para.length && para[i].index <= phrase.end) {
          groupTokens.push(para[i]);
          i++;
        }
        const lastTk = groupTokens[groupTokens.length - 1];
        out.push(`
          <span class="phrase-group" data-phrase-id="${escapeHtml(phrase.id)}">
            <span class="phrase-words-row">
              ${groupTokens.map(t => renderSingleToken(t)).join(' ')}
            </span>
            <button type="button" class="phrase-unified-gloss" data-open-phrase="${escapeHtml(phrase.id)}" title="Cụm từ đã ghép — bấm để xem, nghe, sửa nghĩa hoặc tách từ">
              ${escapeHtml(phrase.vi)}
            </button>
          </span>${renderPauseInline(lastTk.index)}
        `);
      } else {
        out.push(`${renderSingleToken(tk)}${renderPauseInline(tk.index)}`);
        i++;
      }
    }
    return `<p class="script-paragraph">${out.join(' ')}</p>`;
  };

  const hasCustomPauses = Object.keys(slide.customPauses).length > 0;

  container.innerHTML = `
    <div class="slide-strip" role="tablist" aria-label="Danh sách phần trình bày">
      ${deck.slides.map((s, i) => `
        <button type="button" role="tab" aria-selected="${i === slideIndex}" class="slide-pill ${i === slideIndex ? 'is-active' : ''}" data-slide-idx="${i}">
          <span class="slide-num">${String(i + 1).padStart(2, '0')}</span>
          <span>${escapeHtml(s.title)}</span>
        </button>
      `).join('')}
    </div>

    <section class="stage-card" aria-label="Kịch bản bài thuyết trình">
      <div class="panel-header">
        <div class="studio-toolbar" style="width: 100%;">
          <div class="toolbar-group">
            <button type="button" class="toggle-chip" id="toggle-interlinear" aria-pressed="${settings.interlinear}">
              ${ICONS.translate} Dịch từng chữ
            </button>
            <button type="button" class="toggle-chip" id="toggle-phrase-mode" aria-pressed="${phraseSelectMode}">
              ${ICONS.link} Chọn &amp; Ghép cụm từ
            </button>
            <button type="button" class="toggle-chip" id="toggle-pauses" aria-pressed="${settings.showPauses}">
              ${ICONS.wind} Nhịp ngắt &amp; Lấy hơi
            </button>
            <button type="button" class="toggle-chip" id="toggle-edit-pauses" aria-pressed="${editPauseMode}">
              Chỉnh điểm nghỉ
            </button>
            <button type="button" class="toggle-chip" id="toggle-full-vi" aria-pressed="${settings.showFullVi}">
              Dịch toàn đoạn
            </button>
            <button type="button" class="toggle-chip" id="toggle-serif" aria-pressed="${settings.serifScript}">
              Phông học thuật
            </button>
          </div>
          <div class="toolbar-group">
            <label for="tts-voice-quick" class="sr-only">Chọn giọng đọc mẫu</label>
            <select id="tts-voice-quick" class="select" style="width: auto; max-width: 240px; min-height: 36px; padding: 0.25rem 0.65rem; font-size: 0.84rem;" title="Chọn giọng tiếng Anh dễ nghe">
              ${buildVoiceSelectOptionsHtml(settings.voiceName || '', settings.accent || 'en-US', Boolean(settings.geminiApiKey?.trim()))}
            </select>
            <label for="tts-rate-select" class="sr-only">Tốc độ đọc mẫu</label>
            <select id="tts-rate-select" class="select" style="width: auto; min-height: 36px; padding: 0.25rem 0.65rem; font-size: 0.84rem;">
              <option value="0.75" ${settings.speechRate === 0.75 ? 'selected' : ''}>0.75x (Rất chậm)</option>
              <option value="0.85" ${settings.speechRate === 0.85 ? 'selected' : ''}>0.85x (Dễ học)</option>
              <option value="0.95" ${settings.speechRate === 0.95 ? 'selected' : ''}>0.95x (Chuẩn)</option>
              <option value="1.1" ${settings.speechRate === 1.1 ? 'selected' : ''}>1.1x (Nhanh)</option>
            </select>
            <button type="button" class="btn btn-soft btn-sm" id="btn-tts-play">
              ${ICONS.volume} Nghe đọc mẫu
            </button>
          </div>
        </div>
      </div>

      <div class="panel-body">
        <div class="script-meta">
          <div>
            <h2 class="script-slide-title">${escapeHtml(slide.title)}</h2>
            <p class="script-cue">${escapeHtml(slide.cue || 'Bấm 1 từ để dịch nhanh, hoặc giữ Shift + bấm từ cuối để ghép thành cụm có nghĩa theo ngữ cảnh.')}</p>
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-prev-slide" ${slideIndex === 0 ? 'disabled' : ''}>
              ${ICONS.chevronLeft} Phần trước
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-next-slide" ${slideIndex === deck.slides.length - 1 ? 'disabled' : ''}>
              Phần tiếp ${ICONS.chevronRight}
            </button>
          </div>
        </div>

        ${phraseSelectMode ? `
          <div class="mode-banner" id="phrase-mode-banner">
            <span><strong>Chế độ Ghép cụm từ đang bật:</strong> Bấm chọn <strong>từ đầu tiên</strong> rồi bấm <strong>từ kết thúc</strong> của cụm từ bạn muốn ghép nghĩa theo ngữ cảnh.</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-exit-phrase-mode">Xong</button>
          </div>
        ` : ''}

        ${editPauseMode ? `
          <div class="mode-banner">
            <span><strong>Chỉnh điểm ngắt nhịp &amp; lấy hơi:</strong> Bấm dấu <strong>+</strong> giữa hai từ để thêm nghỉ nhẹ (<code>/</code>), bấm lại để chuyển sang lấy hơi (<code>// Hít</code>), bấm lần nữa để xóa.</span>
            <div class="toolbar-group">
              ${hasCustomPauses ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-reset-pauses">Khôi phục nhịp chuẩn</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" id="btn-exit-pause-mode">Hoàn tất</button>
            </div>
          </div>
        ` : ''}

        ${settings.showPauses ? `
          <div class="pacing-summary-bar tabular-nums">
            <div class="pacing-stats">
              <span><strong>${pacingStats.totalWords}</strong> từ</span>
              <span><strong style="color: var(--pause-short-ink);">/</strong> Nghỉ nhẹ 0.4s: <strong>${pacingStats.shortPauses}</strong></span>
              <span><strong style="color: var(--ok);">// Hít</strong> Lấy hơi sâu 1.0s: <strong>${pacingStats.breathPauses}</strong></span>
              <span>Thời lượng chuẩn (~132 WPM): <strong>~${pacingStats.idealSeconds} giây</strong></span>
            </div>
            <span class="field-hint">Bấm trực tiếp vào dấu <code>/</code> hoặc <code>// Hít</code> để chỉnh nhanh theo hơi thở của bạn</span>
          </div>
        ` : ''}

        <div id="script-reader" class="script-reader ${settings.serifScript ? 'is-serif' : ''} ${settings.interlinear ? 'is-interlinear' : ''}">
          ${paragraphs.map(renderParagraphHtml).join('')}
        </div>

        <div id="vi-translation-wrap" class="vi-translation-box" ${settings.showFullVi ? '' : 'hidden'}>
          <div class="vi-translation-label" style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <span>Bản dịch tiếng Việt (toàn đoạn)</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-retranslate-vi" style="min-height: 28px; padding: 0.15rem 0.6rem; font-size: 0.76rem;">Dịch lại</button>
          </div>
          <div id="vi-translation-text" style="white-space: pre-line;">${escapeHtml(slide.vi || 'Đang chuẩn bị bản dịch…')}</div>
        </div>
      </div>
    </section>

    <section class="voice-dock" aria-label="Bảng kiểm tra phát âm bằng giọng nói">
      <div class="voice-controls-row">
        <div class="toolbar-group">
          <button type="button" class="btn btn-mic" id="btn-voice-toggle">
            ${ICONS.mic} Bắt đầu đọc kiểm tra
          </button>
          <button type="button" class="btn btn-secondary" id="btn-reset-check">
            ${ICONS.refresh} Làm mới
          </button>
        </div>

        <div class="waveform-wrap" aria-hidden="true">
          <canvas id="voice-waveform" class="waveform-canvas" width="280" height="32"></canvas>
        </div>

        <div class="legend-row">
          <span class="legend-item"><span class="legend-swatch ok"></span>Chuẩn</span>
          <span class="legend-item"><span class="legend-swatch near"></span>Gần đúng</span>
          <span class="legend-item"><span class="legend-swatch miss"></span>Cần đọc lại</span>
        </div>
      </div>

      <div class="metrics-grid tabular-nums">
        <div class="metric-box">
          <div class="metric-label">Độ chính xác phát âm</div>
          <div class="metric-value" id="metric-accuracy">0%</div>
          <div class="metric-hint" id="metric-accuracy-hint">Nhấn Micro và đọc đoạn văn trên</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Tốc độ nói (WPM)</div>
          <div class="metric-value" id="metric-wpm">0</div>
          <div class="metric-hint">Lý tưởng khóa luận: 120–150</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Số từ đã khớp</div>
          <div class="metric-value" id="metric-matched">0 / ${flatTokens.length}</div>
          <div class="metric-hint">Tổng số từ trong phần này</div>
        </div>
        <div class="metric-box">
          <div class="metric-label">Thời gian trình bày</div>
          <div class="metric-value" id="metric-timer">00:00</div>
          <div class="metric-hint">Mục tiêu phần này: ~${pacingStats.idealSeconds}s</div>
        </div>
      </div>

      <div class="live-transcript-box" aria-live="polite">
        <div class="live-transcript-label">Micro nhận diện trực tiếp (${escapeHtml(settings.accent)})</div>
        <div id="live-transcript-text">Sẵn sàng lắng nghe giọng nói của bạn…</div>
      </div>

      <div id="missed-words-wrap" class="missed-words-strip" hidden></div>
      <div id="audio-playback-wrap" class="audio-playback-row" hidden></div>
    </section>
  `;

  // Slide navigation events
  container.querySelectorAll('[data-slide-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.activeSlideIndex = Number(btn.dataset.slideIdx);
      ctx.persist();
      renderPracticeView(container, ctx);
    });
  });

  container.querySelector('#btn-prev-slide')?.addEventListener('click', () => {
    if (slideIndex > 0) {
      ctx.state.activeSlideIndex = slideIndex - 1;
      ctx.persist();
      renderPracticeView(container, ctx);
    }
  });

  container.querySelector('#btn-next-slide')?.addEventListener('click', () => {
    if (slideIndex < deck.slides.length - 1) {
      ctx.state.activeSlideIndex = slideIndex + 1;
      ctx.persist();
      renderPracticeView(container, ctx);
    }
  });

  // Hydrate missing interlinear glosses if enabled
  const hydrateGlossesNow = () => {
    hydrateMissingGlosses(flatTokens.map(t => t.word), (normWord, viText) => {
      const shortGloss = viText.split(',')[0].trim();
      container.querySelectorAll(`[data-gloss-for="${CSS.escape(normWord)}"]`).forEach(el => {
        el.textContent = shortGloss;
      });
    });
  };
  if (settings.interlinear) hydrateGlossesNow();

  // Toolbar toggles
  const readerEl = container.querySelector('#script-reader');
  const interlinearBtn = container.querySelector('#toggle-interlinear');
  interlinearBtn?.addEventListener('click', () => {
    settings.interlinear = !settings.interlinear;
    interlinearBtn.setAttribute('aria-pressed', String(settings.interlinear));
    readerEl.classList.toggle('is-interlinear', settings.interlinear);
    ctx.persist();
    if (settings.interlinear) hydrateGlossesNow();
  });

  container.querySelector('#toggle-phrase-mode')?.addEventListener('click', () => {
    renderPracticeView(container, ctx, {
      phraseSelectMode: !phraseSelectMode,
      editPauseMode: false
    });
  });

  container.querySelector('#btn-exit-phrase-mode')?.addEventListener('click', () => {
    renderPracticeView(container, ctx, { phraseSelectMode: false, editPauseMode });
  });

  container.querySelector('#toggle-pauses')?.addEventListener('click', () => {
    settings.showPauses = !settings.showPauses;
    ctx.persist();
    renderPracticeView(container, ctx, { phraseSelectMode, editPauseMode });
  });

  container.querySelector('#toggle-edit-pauses')?.addEventListener('click', () => {
    if (!editPauseMode) settings.showPauses = true;
    ctx.persist();
    renderPracticeView(container, ctx, {
      phraseSelectMode: false,
      editPauseMode: !editPauseMode
    });
  });

  container.querySelector('#btn-exit-pause-mode')?.addEventListener('click', () => {
    renderPracticeView(container, ctx, { phraseSelectMode, editPauseMode: false });
  });

  container.querySelector('#btn-reset-pauses')?.addEventListener('click', () => {
    slide.customPauses = {};
    ctx.persist();
    showToast('Đã khôi phục toàn bộ nhịp ngắt & lấy hơi chuẩn.', 'ok');
    renderPracticeView(container, ctx, { phraseSelectMode, editPauseMode });
  });

  const fullViBtn = container.querySelector('#toggle-full-vi');
  const viWrap = container.querySelector('#vi-translation-wrap');
  const viTextEl = container.querySelector('#vi-translation-text');
  const retranslateBtn = container.querySelector('#btn-retranslate-vi');
  const ensureFullVi = async (force = false) => {
    if (slide.vi && !force) {
      viTextEl.textContent = slide.vi;
      return;
    }
    if (retranslateBtn) retranslateBtn.disabled = true;
    viTextEl.textContent = 'Đang dịch toàn đoạn sang tiếng Việt…';
    const translated = await translateParagraphAsync(slide.en, { ...settings, forceRefresh: force });
    if (retranslateBtn) retranslateBtn.disabled = false;
    if (translated) {
      slide.vi = translated;
      viTextEl.textContent = translated;
      ctx.persist();
    } else {
      viTextEl.textContent = 'Chưa thể tự dịch (vui lòng kiểm tra kết nối mạng rồi bấm “Dịch lại”).';
    }
  };
  if (settings.showFullVi && !slide.vi) ensureFullVi();

  retranslateBtn?.addEventListener('click', () => ensureFullVi(true));

  fullViBtn?.addEventListener('click', () => {
    settings.showFullVi = !settings.showFullVi;
    fullViBtn.setAttribute('aria-pressed', String(settings.showFullVi));
    viWrap.hidden = !settings.showFullVi;
    ctx.persist();
    if (settings.showFullVi) ensureFullVi();
  });

  const serifBtn = container.querySelector('#toggle-serif');
  serifBtn?.addEventListener('click', () => {
    settings.serifScript = !settings.serifScript;
    serifBtn.setAttribute('aria-pressed', String(settings.serifScript));
    readerEl.classList.toggle('is-serif', settings.serifScript);
    ctx.persist();
  });

  // TTS Voice, Speed & Playback
  const voiceQuickSelect = container.querySelector('#tts-voice-quick');
  voiceQuickSelect?.addEventListener('change', () => {
    settings.voiceName = voiceQuickSelect.value;
    ctx.persist();
    if (settings.voiceName.startsWith('gemini:') && !settings.geminiApiKey?.trim()) {
      showToast('Giọng AI Studio cần Gemini API Key trong Cài đặt. Khi chưa có khóa, hệ thống sẽ tự dùng giọng máy rõ nhất.', 'warn', 4500);
    }
  });

  if ('speechSynthesis' in window && voiceQuickSelect) {
    activeVoicesChangedHandler = () => {
      if (!document.body.contains(voiceQuickSelect)) return;
      voiceQuickSelect.innerHTML = buildVoiceSelectOptionsHtml(
        settings.voiceName || '',
        settings.accent || 'en-US',
        Boolean(settings.geminiApiKey?.trim())
      );
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', activeVoicesChangedHandler);
  }

  const rateSelect = container.querySelector('#tts-rate-select');
  rateSelect?.addEventListener('change', () => {
    settings.speechRate = Number(rateSelect.value);
    ctx.persist();
  });

  const ttsBtn = container.querySelector('#btn-tts-play');
  const clearTtsHighlight = () => {
    readerEl.querySelectorAll('.is-tts-active').forEach(el => el.classList.remove('is-tts-active'));
  };

  ttsBtn?.addEventListener('click', () => {
    if (isTtsPlaying) {
      stopSpeaking();
      isTtsPlaying = false;
      clearTtsHighlight();
      ttsBtn.innerHTML = `${ICONS.volume} Nghe đọc mẫu`;
      return;
    }

    isTtsPlaying = true;
    ttsBtn.innerHTML = `${ICONS.stop} Dừng đọc mẫu`;
    speakText(slide.en, {
      lang: settings.accent,
      voiceName: settings.voiceName,
      rate: settings.speechRate,
      onBoundary: (charIndex) => {
        let activeIdx = 0;
        for (let i = 0; i < charStarts.length; i++) {
          if (charStarts[i] <= charIndex) activeIdx = i;
          else break;
        }
        clearTtsHighlight();
        const el = readerEl.querySelector(`.word-token[data-idx="${activeIdx}"]`);
        if (el) el.classList.add('is-tts-active');
      },
      onEnd: () => {
        isTtsPlaying = false;
        clearTtsHighlight();
        ttsBtn.innerHTML = `${ICONS.volume} Nghe đọc mẫu`;
      },
      onError: () => {
        isTtsPlaying = false;
        clearTtsHighlight();
        ttsBtn.innerHTML = `${ICONS.volume} Nghe đọc mẫu`;
      }
    });
  });

  // Helper to highlight picked phrase range
  const clearRangeHighlight = () => {
    readerEl.querySelectorAll('.is-range-start, .is-range-picked').forEach(el => {
      el.classList.remove('is-range-start', 'is-range-picked');
    });
  };

  const applyRangeHighlight = (start, end) => {
    clearRangeHighlight();
    for (let i = start; i <= end; i++) {
      const el = readerEl.querySelector(`.word-token[data-idx="${i}"]`);
      if (el) el.classList.add(i === start ? 'is-range-start' : 'is-range-picked');
    }
  };

  const saveMergedPhrase = ({ start, end, text, vi }) => {
    // Remove any overlapping merged phrases before inserting the new one
    slide.phrases = slide.phrases.filter(p => p.end < start || p.start > end);
    slide.phrases.push({
      id: `ph-${Date.now()}`,
      start,
      end,
      text,
      vi
    });
    ctx.persist();
    showToast(`Đã ghép cụm “${text}” → ${vi}`, 'ok');
    renderPracticeView(container, ctx, { phraseSelectMode: false, editPauseMode });
  };

  const removeMergedPhrase = (phraseId) => {
    slide.phrases = slide.phrases.filter(p => p.id !== phraseId);
    ctx.persist();
    showToast('Đã tách cụm từ trở lại thành từng từ riêng lẻ.');
    renderPracticeView(container, ctx, { phraseSelectMode, editPauseMode });
  };

  // Interactive clicks inside Script Stage: Pause Marks, Merged Phrase Badges, Single/Multi-Word Selection
  readerEl.addEventListener('click', (e) => {
    // 1. Click pause mark or pause slot -> cycle short -> breath -> none
    const pauseBtn = e.target.closest('[data-pause-idx]');
    if (pauseBtn) {
      const idx = Number(pauseBtn.dataset.pauseIdx);
      const current = pauseMap[idx];
      let nextState;
      let label;
      if (!current) {
        nextState = 'short';
        label = 'Đã thêm nghỉ nhẹ (/) ~0.4s.';
      } else if (current === 'short') {
        nextState = 'breath';
        label = 'Đã chuyển thành Lấy hơi sâu (// Hít) ~1.0s.';
      } else {
        nextState = 'none';
        label = 'Đã bỏ điểm nghỉ tại vị trí này.';
      }
      slide.customPauses[String(idx)] = nextState;
      ctx.persist();
      showToast(label);
      renderPracticeView(container, ctx, { phraseSelectMode, editPauseMode });
      return;
    }

    // 2. Click unified gloss pill of an already-merged phrase
    const phraseBadge = e.target.closest('[data-open-phrase]');
    if (phraseBadge) {
      const phrase = slide.phrases.find(p => p.id === phraseBadge.dataset.openPhrase);
      if (!phrase) return;
      openPhraseInspector({
        anchorEl: phraseBadge,
        phraseText: phrase.text,
        start: phrase.start,
        end: phrase.end,
        sentence: slide.en,
        existingPhrase: phrase,
        onMerge: saveMergedPhrase,
        onUnmerge: removeMergedPhrase,
        ctx
      });
      return;
    }

    // 3. Click a word token
    const btn = e.target.closest('.word-token');
    if (!btn) return;
    const idx = Number(btn.dataset.idx);

    // Multi-word selection via Phrase Select Mode OR Shift+Click
    if (phraseSelectMode || (e.shiftKey && rangeAnchorIdx !== null && rangeAnchorIdx !== idx)) {
      if (rangeAnchorIdx === null) {
        rangeAnchorIdx = idx;
        applyRangeHighlight(idx, idx);
        showToast(`Đã chọn từ đầu “${btn.dataset.word}” — bấm tiếp từ cuối để ghép cụm.`);
        return;
      }

      const start = Math.min(rangeAnchorIdx, idx);
      const end = Math.max(rangeAnchorIdx, idx);

      if (start === end) {
        rangeAnchorIdx = null;
        clearRangeHighlight();
        return;
      }

      if (end - start + 1 > 10) {
        showToast('Nên chọn cụm từ tối đa 10 từ để giữ nghĩa gọn và dễ đọc trên slide.', 'warn');
        rangeAnchorIdx = null;
        clearRangeHighlight();
        return;
      }

      applyRangeHighlight(start, end);
      const phraseText = flatTokens.slice(start, end + 1).map(t => t.word).join(' ');
      rangeAnchorIdx = null;

      openPhraseInspector({
        anchorEl: btn,
        phraseText,
        start,
        end,
        sentence: slide.en,
        existingPhrase: null,
        onMerge: saveMergedPhrase,
        onUnmerge: removeMergedPhrase,
        ctx
      });
      return;
    }

    // Standard single-word inspection (also remembers anchor for quick Shift+Click!)
    clearRangeHighlight();
    rangeAnchorIdx = idx;
    const heard = lastAlignment?.states?.[idx]?.status === 'near'
      ? lastAlignment.states[idx].heard
      : '';
    openWordInspector({
      anchorEl: btn,
      word: btn.dataset.word,
      sentence: slide.en,
      heard,
      ctx
    });
  });

  // Voice Pronunciation Check Controls
  const micBtn = container.querySelector('#btn-voice-toggle');
  const resetBtn = container.querySelector('#btn-reset-check');
  const canvasEl = container.querySelector('#voice-waveform');
  const accuracyEl = container.querySelector('#metric-accuracy');
  const accuracyHintEl = container.querySelector('#metric-accuracy-hint');
  const wpmEl = container.querySelector('#metric-wpm');
  const matchedEl = container.querySelector('#metric-matched');
  const timerEl = container.querySelector('#metric-timer');
  const liveTextEl = container.querySelector('#live-transcript-text');
  const missedWrap = container.querySelector('#missed-words-wrap');
  const audioWrap = container.querySelector('#audio-playback-wrap');

  const formatDuration = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const applyAlignmentUI = (transcript, isFinal) => {
    liveTextEl.textContent = transcript || 'Sẵn sàng lắng nghe giọng nói của bạn…';
    const result = alignSpeechToTokens(flatTokens, transcript, isFinal);
    lastAlignment = result;

    const tokenEls = readerEl.querySelectorAll('.word-token');
    tokenEls.forEach((el) => {
      const idx = Number(el.dataset.idx);
      el.classList.remove('state-ok', 'state-near', 'state-miss');
      const st = result.states[idx];
      if (!st) return;
      if (st.status === 'ok') el.classList.add('state-ok');
      else if (st.status === 'near') el.classList.add('state-near');
      else if (st.status === 'miss') el.classList.add('state-miss');
    });

    accuracyEl.textContent = `${result.accuracy}%`;
    matchedEl.textContent = `${result.matchedCount} / ${flatTokens.length}`;

    if (result.spokenCount > 0 && recordingStartMs > 0) {
      const elapsedMin = Math.max(0.08, (Date.now() - recordingStartMs) / 60000);
      const wpm = Math.round(result.spokenCount / elapsedMin);
      wpmEl.textContent = String(wpm);
    }

    if (result.accuracy >= 88) {
      accuracyHintEl.textContent = 'Phát âm rõ ràng, tự tin bảo vệ!';
    } else if (result.accuracy >= 65) {
      accuracyHintEl.textContent = 'Khá tốt — bấm vào các từ gạch nét đứt để luyện thêm.';
    } else if (result.spokenCount > 0) {
      accuracyHintEl.textContent = 'Hãy đọc chậm lại, lấy hơi ở dấu // Hít và nhấn rõ âm cuối.';
    }

    const uniqueMissed = [];
    const seen = new Set();
    for (const item of result.missedTokens) {
      if (!seen.has(item.norm)) {
        seen.add(item.norm);
        uniqueMissed.push(item);
      }
    }

    if (uniqueMissed.length > 0 && (isFinal || result.spokenCount >= 6)) {
      missedWrap.hidden = false;
      missedWrap.innerHTML = `
        <span style="font-size: 0.82rem; font-weight: 600; color: var(--navy-deep);">Từ cần luyện thêm (bấm để nghe & dịch):</span>
        ${uniqueMissed.slice(0, 10).map(item => `
          <button type="button" class="missed-chip" data-miss-word="${escapeHtml(item.word)}" data-miss-heard="${escapeHtml(item.heard || '')}">
            ${ICONS.volume} <span translate="no">${escapeHtml(item.word)}</span>
          </button>
        `).join('')}
      `;
      missedWrap.querySelectorAll('.missed-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          const w = chip.dataset.missWord;
          speakText(w, { lang: settings.accent, voiceName: settings.voiceName, rate: 0.82 });
          openWordInspector({
            anchorEl: chip,
            word: w,
            sentence: slide.en,
            heard: chip.dataset.missHeard,
            ctx
          });
        });
      });
    } else {
      missedWrap.hidden = true;
      missedWrap.innerHTML = '';
    }
  };

  resetBtn?.addEventListener('click', () => {
    if (activeVoiceSession?.active) activeVoiceSession.stop();
    lastAlignment = null;
    if (lastAudioUrl) {
      URL.revokeObjectURL(lastAudioUrl);
      lastAudioUrl = '';
    }
    readerEl.querySelectorAll('.word-token').forEach(el => {
      el.classList.remove('state-ok', 'state-near', 'state-miss');
    });
    accuracyEl.textContent = '0%';
    accuracyHintEl.textContent = 'Nhấn Micro và đọc đoạn văn trên';
    wpmEl.textContent = '0';
    matchedEl.textContent = `0 / ${flatTokens.length}`;
    timerEl.textContent = '00:00';
    liveTextEl.textContent = 'Sẵn sàng lắng nghe giọng nói của bạn…';
    missedWrap.hidden = true;
    audioWrap.hidden = true;
    audioWrap.innerHTML = '';
  });

  micBtn?.addEventListener('click', async () => {
    if (activeVoiceSession?.active) {
      activeVoiceSession.stop();
      return;
    }

    recordingStartMs = Date.now();
    timerEl.textContent = '00:00';
    if (timerInterval) clearInterval(timerInterval);

    activeVoiceSession = new VoiceSession({
      lang: settings.accent,
      canvas: canvasEl,
      onStateChange: (isRec) => {
        micBtn.classList.toggle('is-recording', isRec);
        micBtn.innerHTML = isRec
          ? `${ICONS.stop} Dừng & Chấm điểm`
          : `${ICONS.mic} Bắt đầu đọc kiểm tra`;
        if (isRec) {
          timerInterval = setInterval(() => {
            const sec = Math.floor((Date.now() - recordingStartMs) / 1000);
            timerEl.textContent = formatDuration(sec);
          }, 500);
        } else if (timerInterval) {
          clearInterval(timerInterval);
          timerInterval = null;
        }
      },
      onTranscript: (text, isFinal) => {
        applyAlignmentUI(text, isFinal);
      },
      onAudioReady: (url) => {
        if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
        lastAudioUrl = url;
        audioWrap.hidden = false;
        audioWrap.innerHTML = `
          <span style="font-size: 0.84rem; font-weight: 600; color: var(--navy-deep);">Nghe lại bản ghi của bạn:</span>
          <audio controls src="${url}"></audio>
        `;
      },
      onError: (msg) => {
        showToast(msg, 'error', 5200);
      }
    });

    const started = await activeVoiceSession.start();
    if (started) {
      showToast('Đang lắng nghe… Hãy bắt đầu đọc bài thuyết trình của bạn.', 'ok');
    }
  });
}
