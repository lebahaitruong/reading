import { ICONS } from './icons.js';
import { exportDecksJSON, parseImportedJSON } from '../services/storage.js';
import { speakText } from '../services/speech.js';
import { escapeHtml } from './wordInspector.js';
import { showToast } from './toast.js';

export function renderLibraryView(container, ctx, opts = {}) {
  let subTab = opts.subTab || 'decks'; // 'decks' | 'qa' | 'vocab'
  const deck = ctx.getActiveDeck();

  const render = () => {
    const activeDeck = ctx.getActiveDeck();
    container.innerHTML = `
      <div class="studio-toolbar" style="margin-bottom: var(--space-5);">
        <div class="library-tabs" style="margin-bottom: 0;" role="tablist" aria-label="Quản lý nội dung">
          <button type="button" role="tab" aria-selected="${subTab === 'decks'}" class="slide-pill ${subTab === 'decks' ? 'is-active' : ''}" data-subtab="decks">
            Bài thuyết trình (${ctx.state.decks.length})
          </button>
          <button type="button" role="tab" aria-selected="${subTab === 'qa'}" class="slide-pill ${subTab === 'qa' ? 'is-active' : ''}" data-subtab="qa">
            Câu hỏi đối thoại Q&amp;A (${activeDeck?.qaList?.length || 0})
          </button>
          <button type="button" role="tab" aria-selected="${subTab === 'vocab'}" class="slide-pill ${subTab === 'vocab' ? 'is-active' : ''}" data-subtab="vocab">
            Từ khó cần luyện (${ctx.state.difficultWords.length})
          </button>
        </div>

        <div class="toolbar-group">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">
            ${ICONS.download} Sao lưu JSON
          </button>
          <label class="btn btn-secondary btn-sm" for="input-import-json" style="cursor: pointer;">
            ${ICONS.upload} Nhập JSON
          </label>
          <input type="file" id="input-import-json" accept="application/json,.json" class="sr-only">
        </div>
      </div>

      <div id="library-body"></div>
    `;

    container.querySelectorAll('[data-subtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        subTab = btn.dataset.subtab;
        render();
      });
    });

    container.querySelector('#btn-export-json')?.addEventListener('click', () => {
      exportDecksJSON(ctx.state);
      showToast('Đã tải xuống file sao lưu JSON.', 'ok');
    });

    container.querySelector('#input-import-json')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const imported = parseImportedJSON(text);
        imported.decks.forEach(d => {
          const exists = ctx.state.decks.findIndex(x => x.id === d.id);
          if (exists >= 0) ctx.state.decks[exists] = d;
          else ctx.state.decks.unshift(d);
        });
        if (imported.difficultWords.length > 0) {
          const seen = new Set(ctx.state.difficultWords.map(w => w.norm));
          imported.difficultWords.forEach(w => {
            if (!seen.has(w.norm)) ctx.state.difficultWords.push(w);
          });
        }
        ctx.state.activeDeckId = imported.decks[0].id;
        ctx.state.activeSlideIndex = 0;
        ctx.persist();
        ctx.renderSidebarDecks();
        ctx.refreshBadges();
        showToast(`Đã nhập thành công ${imported.decks.length} bài thuyết trình.`, 'ok');
        render();
      } catch (err) {
        showToast(err.message || 'File JSON không hợp lệ.', 'error', 4500);
      }
    });

    const body = container.querySelector('#library-body');
    if (subTab === 'decks') renderDecksManager(body, ctx, render);
    else if (subTab === 'qa') renderQaManager(body, ctx, render);
    else renderVocabManager(body, ctx, render);
  };

  render();
}

function renderDecksManager(body, ctx, rerender) {
  const activeDeck = ctx.getActiveDeck();

  body.innerHTML = `
    <div class="grid-2" style="margin-bottom: var(--space-6);">
      <section class="stage-card panel-body">
        <h2 style="font-size: 1.08rem; margin-bottom: var(--space-3);">Tạo bài thuyết trình / Khóa luận mới</h2>
        <form id="form-new-deck" style="display: flex; flex-direction: column; gap: var(--space-3);">
          <div class="field">
            <label for="new-deck-title">Tên bài thuyết trình</label>
            <input id="new-deck-title" name="title" class="input" required autocomplete="off" placeholder="Ví dụ: Thesis Defense – Financial Forecasting…">
          </div>
          <div class="field">
            <label for="new-deck-topic">Chủ đề / Ghi chú ngắn</label>
            <input id="new-deck-topic" name="topic" class="input" autocomplete="off" placeholder="Ví dụ: Báo cáo khóa luận chuyên ngành Kinh tế…">
          </div>
          <div class="field">
            <label for="new-deck-script">Nội dung tiếng Anh (mỗi đoạn cách nhau bằng 1 dòng trống sẽ tự tách thành 1 Slide)</label>
            <textarea id="new-deck-script" name="script" class="textarea" required rows="5" placeholder="Dán kịch bản thuyết trình tiếng Anh vào đây…"></textarea>
          </div>
          <button type="submit" class="btn btn-primary">${ICONS.plus} Lưu &amp; Bắt đầu luyện nói</button>
        </form>
      </section>

      <section class="stage-card panel-body">
        <h2 style="font-size: 1.08rem; margin-bottom: var(--space-3);">Thêm phần (Slide) vào bài đang mở</h2>
        <p class="field-hint" style="margin-bottom: var(--space-3);">Đang chọn: <strong>${escapeHtml(activeDeck?.title || '')}</strong></p>
        <form id="form-add-slide" style="display: flex; flex-direction: column; gap: var(--space-3);">
          <div class="field">
            <label for="add-slide-title">Tiêu đề phần / Slide</label>
            <input id="add-slide-title" name="title" class="input" required autocomplete="off" placeholder="Ví dụ: 5. Discussion & Recommendations…">
          </div>
          <div class="field">
            <label for="add-slide-en">Nội dung tiếng Anh</label>
            <textarea id="add-slide-en" name="en" class="textarea" required rows="3" placeholder="Nhập đoạn tiếng Anh cần luyện đọc…"></textarea>
          </div>
          <div class="field">
            <label for="add-slide-vi">Bản dịch tiếng Việt (tùy chọn — để trống web sẽ tự dịch)</label>
            <textarea id="add-slide-vi" name="vi" class="textarea" rows="2" placeholder="Nhập bản dịch tiếng Việt nếu muốn cố định…"></textarea>
          </div>
          <button type="submit" class="btn btn-soft">${ICONS.plus} Thêm Slide vào bài này</button>
        </form>
      </section>
    </div>

    <section class="stage-card">
      <div class="panel-header">
        <h2 style="font-size: 1.05rem;">Danh sách bài thuyết trình đã lưu</h2>
        <span class="field-hint">Tự động lưu trên trình duyệt của bạn</span>
      </div>
      <div class="panel-body" style="display: flex; flex-direction: column; gap: var(--space-3);">
        ${ctx.state.decks.map(d => `
          <div class="content-item-card">
            <div class="content-item-head">
              <div>
                <div class="content-item-title">${escapeHtml(d.title)}</div>
                <div class="content-item-desc">${escapeHtml(d.topic)} • ${d.slides.length} phần trình bày • ${d.qaList?.length || 0} câu hỏi phản biện</div>
              </div>
              <div class="toolbar-group">
                <button type="button" class="btn btn-primary btn-sm" data-open-deck="${escapeHtml(d.id)}">Luyện ngay</button>
                ${ctx.state.decks.length > 1 ? `
                  <button type="button" class="btn btn-danger btn-sm" data-del-deck="${escapeHtml(d.id)}" aria-label="Xóa bài ${escapeHtml(d.title)}">
                    ${ICONS.trash} Xóa
                  </button>
                ` : ''}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </section>
  `;

  body.querySelector('#form-new-deck')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const topic = String(fd.get('topic') || 'Bài thuyết trình của tôi').trim();
    const rawScript = String(fd.get('script') || '').trim();
    if (!title || !rawScript) return;

    const chunks = rawScript.split(/\n\s*\n+/).map(c => c.trim()).filter(Boolean);
    const slides = chunks.map((en, i) => ({
      id: `slide-${Date.now()}-${i}`,
      title: `${i + 1}. Section ${i + 1}`,
      cue: 'Bấm vào bất kỳ từ nào để dịch từng chữ và nghe phát âm mẫu.',
      en,
      vi: ''
    }));

    const newDeck = {
      id: `deck-${Date.now()}`,
      title,
      topic,
      updatedAt: new Date().toISOString(),
      slides,
      qaList: []
    };
    ctx.state.decks.unshift(newDeck);
    ctx.state.activeDeckId = newDeck.id;
    ctx.state.activeSlideIndex = 0;
    ctx.persist();
    ctx.renderSidebarDecks();
    showToast(`Đã tạo bài “${title}” gồm ${slides.length} phần.`, 'ok');
    ctx.navigate('practice');
  });

  body.querySelector('#form-add-slide')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeDeck) return;
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const en = String(fd.get('en') || '').trim();
    const vi = String(fd.get('vi') || '').trim();
    if (!title || !en) return;

    activeDeck.slides.push({
      id: `slide-${Date.now()}`,
      title,
      cue: '',
      en,
      vi
    });
    activeDeck.updatedAt = new Date().toISOString();
    ctx.state.activeSlideIndex = activeDeck.slides.length - 1;
    ctx.persist();
    ctx.renderSidebarDecks();
    showToast(`Đã thêm phần “${title}”.`, 'ok');
    ctx.navigate('practice');
  });

  body.querySelectorAll('[data-open-deck]').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.activeDeckId = btn.dataset.openDeck;
      ctx.state.activeSlideIndex = 0;
      ctx.persist();
      ctx.renderSidebarDecks();
      ctx.navigate('practice');
    });
  });

  body.querySelectorAll('[data-del-deck]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const targetId = btn.dataset.delDeck;
      const target = ctx.state.decks.find(d => d.id === targetId);
      if (!target) return;
      const confirmed = await ctx.confirmAction({
        title: 'Xóa bài thuyết trình?',
        message: `Bạn có chắc muốn xóa bài “${target.title}” và toàn bộ câu hỏi Q&A đi kèm? Hành động này không thể hoàn tác.`
      });
      if (!confirmed) return;
      ctx.state.decks = ctx.state.decks.filter(d => d.id !== targetId);
      if (ctx.state.activeDeckId === targetId) {
        ctx.state.activeDeckId = ctx.state.decks[0].id;
        ctx.state.activeSlideIndex = 0;
      }
      ctx.persist();
      ctx.renderSidebarDecks();
      showToast('Đã xóa bài thuyết trình.');
      rerender();
    });
  });
}

function renderQaManager(body, ctx, rerender) {
  const activeDeck = ctx.getActiveDeck();
  if (!activeDeck) return;
  if (!Array.isArray(activeDeck.qaList)) activeDeck.qaList = [];

  body.innerHTML = `
    <section class="stage-card panel-body" style="margin-bottom: var(--space-5);">
      <h2 style="font-size: 1.08rem; margin-bottom: var(--space-3);">Thêm câu hỏi Đối thoại / Phản biện cho “${escapeHtml(activeDeck.title)}”</h2>
      <form id="form-add-qa" style="display: flex; flex-direction: column; gap: var(--space-3);">
        <div class="grid-2">
          <div class="field">
            <label for="qa-tag">Nhóm câu hỏi</label>
            <input id="qa-tag" name="tag" class="input" autocomplete="off" placeholder="Ví dụ: Phương pháp, Số liệu, Thực tiễn…">
          </div>
          <div class="field">
            <label for="qa-keywords">Từ khóa học thuật cần chấm (cách nhau dấu phẩy)</label>
            <input id="qa-keywords" name="keywords" class="input" autocomplete="off" placeholder="Ví dụ: accuracy, methodology, sample, limitation…">
          </div>
        </div>
        <div class="field">
          <label for="qa-q-en">Câu hỏi của Hội đồng (Tiếng Anh)</label>
          <textarea id="qa-q-en" name="question" class="textarea" rows="2" required placeholder="Nhập câu hỏi phản biện bằng tiếng Anh…"></textarea>
        </div>
        <div class="field">
          <label for="qa-q-vi">Nghĩa tiếng Việt của câu hỏi (tùy chọn)</label>
          <input id="qa-q-vi" name="questionVi" class="input" autocomplete="off" placeholder="Dịch câu hỏi sang tiếng Việt để dễ nhớ ý…">
        </div>
        <div class="field">
          <label for="qa-a-en">Câu trả lời gợi ý (Tiếng Anh)</label>
          <textarea id="qa-a-en" name="suggestedAnswer" class="textarea" rows="3" placeholder="Nhập câu trả lời mẫu bằng tiếng Anh…"></textarea>
        </div>
        <div class="field">
          <label for="qa-a-vi">Bản dịch câu trả lời mẫu (tùy chọn)</label>
          <textarea id="qa-a-vi" name="suggestedAnswerVi" class="textarea" rows="2" placeholder="Bản dịch tiếng Việt của câu trả lời mẫu…"></textarea>
        </div>
        <div>
          <button type="submit" class="btn btn-primary">${ICONS.plus} Lưu câu hỏi phản biện</button>
        </div>
      </form>
    </section>

    <section class="stage-card">
      <div class="panel-header">
        <h2 style="font-size: 1.05rem;">Bộ câu hỏi Q&amp;A hiện có (${activeDeck.qaList.length})</h2>
        <button type="button" class="btn btn-soft btn-sm" id="btn-go-practice-qa">${ICONS.dialogue} Vào phòng đối thoại</button>
      </div>
      <div class="panel-body" style="display: flex; flex-direction: column; gap: var(--space-3);">
        ${activeDeck.qaList.length === 0
          ? `<p class="field-hint">Chưa có câu hỏi nào. Hãy điền biểu mẫu ở trên để tạo kịch bản đối thoại riêng.</p>`
          : activeDeck.qaList.map(q => `
            <div class="content-item-card">
              <div class="content-item-head">
                <div>
                  <span class="popover-pos">${escapeHtml(q.tag || 'Phản biện')}</span>
                  <div class="content-item-title" style="margin-top: 6px;" translate="no">${escapeHtml(q.question)}</div>
                  ${q.questionVi ? `<div class="content-item-desc" style="margin-top: 4px;">${escapeHtml(q.questionVi)}</div>` : ''}
                </div>
                <button type="button" class="btn btn-danger btn-sm" data-del-qa="${escapeHtml(q.id)}" aria-label="Xóa câu hỏi">
                  ${ICONS.trash}
                </button>
              </div>
              ${q.suggestedAnswer ? `<p class="field-hint"><strong>Gợi ý trả lời:</strong> <span translate="no">${escapeHtml(q.suggestedAnswer)}</span></p>` : ''}
            </div>
          `).join('')
        }
      </div>
    </section>
  `;

  body.querySelector('#btn-go-practice-qa')?.addEventListener('click', () => ctx.navigate('dialogue'));

  body.querySelector('#form-add-qa')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const question = String(fd.get('question') || '').trim();
    if (!question) return;
    const keywords = String(fd.get('keywords') || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    activeDeck.qaList.unshift({
      id: `qa-${Date.now()}`,
      tag: String(fd.get('tag') || 'Phản biện').trim(),
      question,
      questionVi: String(fd.get('questionVi') || '').trim(),
      suggestedAnswer: String(fd.get('suggestedAnswer') || '').trim(),
      suggestedAnswerVi: String(fd.get('suggestedAnswerVi') || '').trim(),
      keywords
    });
    ctx.persist();
    ctx.refreshBadges();
    showToast('Đã thêm câu hỏi phản biện mới.', 'ok');
    rerender();
  });

  body.querySelectorAll('[data-del-qa]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeDeck.qaList = activeDeck.qaList.filter(q => q.id !== btn.dataset.delQa);
      ctx.persist();
      ctx.refreshBadges();
      showToast('Đã xóa câu hỏi.');
      rerender();
    });
  });
}

function renderVocabManager(body, ctx, rerender) {
  const words = ctx.state.difficultWords;
  body.innerHTML = `
    <section class="stage-card">
      <div class="panel-header">
        <div>
          <h2 style="font-size: 1.05rem;">Kho từ khó phát âm đã lưu (${words.length})</h2>
          <p class="field-hint">Bấm vào bất kỳ từ nào trong bài thuyết trình rồi chọn “Lưu từ khó” để ôn tập tại đây.</p>
        </div>
      </div>
      <div class="panel-body" style="display: flex; flex-direction: column; gap: var(--space-3);">
        ${words.length === 0
          ? `<p class="field-hint">Chưa có từ khó nào được lưu. Khi luyện đọc, hãy bấm vào các từ khó đọc để lưu lại.</p>`
          : words.map(w => `
            <div class="vocab-row">
              <div>
                <div style="font-weight: 700; color: var(--navy-deep); font-size: 1.02rem;" translate="no">
                  ${escapeHtml(w.word)}
                  ${w.ipa ? `<span style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--navy-primary); font-weight: 500; margin-left: 8px;">${escapeHtml(w.ipa)}</span>` : ''}
                </div>
                <div class="field-hint">${escapeHtml(w.vi || '')}</div>
              </div>
              <div class="toolbar-group">
                <button type="button" class="btn btn-soft btn-sm" data-say-vocab="${escapeHtml(w.word)}">
                  ${ICONS.volume} Nghe chuẩn
                </button>
                <button type="button" class="btn btn-secondary btn-sm" data-say-slow="${escapeHtml(w.word)}">
                  Chậm 0.7x
                </button>
                <button type="button" class="btn btn-danger btn-sm" data-del-vocab="${escapeHtml(w.norm)}" aria-label="Đã thuộc từ ${escapeHtml(w.word)}">
                  ${ICONS.trash} Đã thuộc
                </button>
              </div>
            </div>
          `).join('')
        }
      </div>
    </section>
  `;

  body.querySelectorAll('[data-say-vocab]').forEach(btn => {
    btn.addEventListener('click', () => {
      speakText(btn.dataset.sayVocab, {
        lang: ctx.state.settings.accent,
        voiceName: ctx.state.settings.voiceName,
        rate: 0.95
      });
    });
  });

  body.querySelectorAll('[data-say-slow]').forEach(btn => {
    btn.addEventListener('click', () => {
      speakText(btn.dataset.saySlow, {
        lang: ctx.state.settings.accent,
        voiceName: ctx.state.settings.voiceName,
        rate: 0.68
      });
    });
  });

  body.querySelectorAll('[data-del-vocab]').forEach(btn => {
    btn.addEventListener('click', () => {
      ctx.state.difficultWords = ctx.state.difficultWords.filter(w => w.norm !== btn.dataset.delVocab);
      ctx.persist();
      ctx.refreshBadges();
      rerender();
    });
  });
}
