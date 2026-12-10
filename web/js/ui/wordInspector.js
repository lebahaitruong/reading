import { ICONS } from './icons.js';
import { lookupWordAsync, lookupWordSync, lookupPhraseAsync } from '../services/translate.js';
import { speakText } from '../services/speech.js';
import { normalizeWord } from '../services/alignment.js';
import { showToast } from './toast.js';

let popoverEl = null;
let activeBtn = null;
let currentRequestId = 0;

function ensurePopover() {
  if (popoverEl) return popoverEl;
  popoverEl = document.getElementById('word-popover');
  document.addEventListener('click', (e) => {
    if (!popoverEl.classList.contains('is-open')) return;
    if (popoverEl.contains(e.target)) return;
    if (e.target.closest('.word-token') || e.target.closest('.missed-chip') || e.target.closest('.phrase-unified-gloss')) return;
    closeWordInspector();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && popoverEl.classList.contains('is-open')) {
      closeWordInspector();
    }
  });
  return popoverEl;
}

export function closeWordInspector() {
  if (!popoverEl) return;
  popoverEl.classList.remove('is-open');
  if (activeBtn) {
    activeBtn.classList.remove('is-selected');
    activeBtn = null;
  }
}

function positionPopover(anchorEl, estHeight = 270) {
  const pop = ensurePopover();
  const rect = anchorEl.getBoundingClientRect();
  const popWidth = Math.min(360, window.innerWidth - 24);

  let left = rect.left + rect.width / 2 - popWidth / 2;
  left = Math.max(12, Math.min(left, window.innerWidth - popWidth - 12));

  let top = rect.bottom + 10;
  if (top + estHeight > window.innerHeight - 12) {
    top = Math.max(12, rect.top - estHeight - 10);
  }

  pop.style.width = `${popWidth}px`;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

export async function openWordInspector({ anchorEl, word, sentence = '', heard = '', ctx }) {
  const pop = ensurePopover();
  if (activeBtn) activeBtn.classList.remove('is-selected');
  activeBtn = anchorEl;
  if (anchorEl.classList.contains('word-token')) {
    anchorEl.classList.add('is-selected');
  }

  const reqId = ++currentRequestId;
  const cleanWord = word.trim();
  const norm = normalizeWord(cleanWord);
  const syncData = lookupWordSync(cleanWord);
  const isSaved = ctx.state.difficultWords.some(w => w.norm === norm);

  const renderBody = (data, loading = false) => {
    const meaning = data?.vi || (loading ? 'Đang tra nghĩa tiếng Việt…' : 'Chưa tìm thấy nghĩa');
    const ipa = data?.ipa || (loading ? 'Đang lấy phiên âm…' : '');
    const pos = data?.pos || '';
    const tip = data?.tip || '';

    pop.innerHTML = `
      <div class="popover-head">
        <div>
          <div class="popover-word" translate="no">${escapeHtml(cleanWord)}</div>
          <div class="popover-ipa" translate="no">${escapeHtml(ipa || 'IPA đang cập nhật')} ${pos ? `<span class="popover-pos">${escapeHtml(pos)}</span>` : ''}</div>
        </div>
        <button type="button" class="btn btn-secondary btn-icon btn-sm" id="pop-close-btn" aria-label="Đóng khung dịch từ">
          ${ICONS.close}
        </button>
      </div>
      <div class="popover-meaning">${escapeHtml(meaning)}</div>
      ${tip ? `<div class="field-hint">Mẹo phát âm (AI): ${escapeHtml(tip)}</div>` : ''}
      ${heard ? `<div class="popover-heard">Micro nghe thành: <strong>“${escapeHtml(heard)}”</strong> — hãy nghe mẫu rồi đọc rõ âm cuối.</div>` : ''}
      <div class="field-hint">Mẹo: Giữ <strong>Shift + bấm</strong> từ khác để ghép thành cụm có nghĩa theo ngữ cảnh.</div>
      <div class="popover-actions">
        <button type="button" class="btn btn-primary btn-sm" id="pop-speak-normal">
          ${ICONS.volume} Nghe chuẩn
        </button>
        <button type="button" class="btn btn-soft btn-sm" id="pop-speak-slow">
          Chậm 0.7x
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="pop-save-word">
          ${ICONS.bookmark} ${isSaved ? 'Đã lưu' : 'Lưu từ khó'}
        </button>
      </div>
    `;

    pop.querySelector('#pop-close-btn')?.addEventListener('click', closeWordInspector);
    pop.querySelector('#pop-speak-normal')?.addEventListener('click', () => {
      speakText(cleanWord, {
        lang: ctx.state.settings.accent,
        voiceName: ctx.state.settings.voiceName,
        rate: 0.95
      });
    });
    pop.querySelector('#pop-speak-slow')?.addEventListener('click', () => {
      speakText(cleanWord, {
        lang: ctx.state.settings.accent,
        voiceName: ctx.state.settings.voiceName,
        rate: 0.68
      });
    });
    pop.querySelector('#pop-save-word')?.addEventListener('click', () => {
      const exists = ctx.state.difficultWords.some(w => w.norm === norm);
      if (exists) {
        ctx.state.difficultWords = ctx.state.difficultWords.filter(w => w.norm !== norm);
        showToast(`Đã bỏ “${cleanWord}” khỏi danh sách từ khó.`);
      } else {
        ctx.state.difficultWords.unshift({
          word: cleanWord,
          norm,
          vi: data?.vi || meaning,
          ipa: data?.ipa || '',
          addedAt: new Date().toISOString()
        });
        showToast(`Đã lưu “${cleanWord}” vào danh sách từ khó cần luyện.`, 'ok');
      }
      ctx.persist();
      ctx.refreshBadges();
      closeWordInspector();
    });
  };

  pop.classList.add('is-open');
  renderBody(syncData, !syncData);
  positionPopover(anchorEl, 270);

  if (!syncData || (ctx.state.settings.geminiApiKey && !syncData.tip)) {
    const resolved = await lookupWordAsync(cleanWord, {
      sentence,
      settings: ctx.state.settings
    });
    if (reqId === currentRequestId && pop.classList.contains('is-open')) {
      renderBody(resolved, false);
      positionPopover(anchorEl, 285);
    }
  }
}

/**
 * Multi-word Contextual Phrase Inspector: translates selected span as ONE cohesive meaning
 * and lets the user merge/unmerge it directly in the presentation script.
 */
export async function openPhraseInspector({
  anchorEl,
  phraseText,
  start,
  end,
  sentence = '',
  existingPhrase = null,
  onMerge = null,
  onUnmerge = null,
  ctx
}) {
  const pop = ensurePopover();
  if (activeBtn) activeBtn.classList.remove('is-selected');
  activeBtn = anchorEl;

  const reqId = ++currentRequestId;
  const cleanPhrase = phraseText.trim();
  const normKey = cleanPhrase.toLowerCase();
  const isSaved = ctx.state.difficultWords.some(w => w.norm === normKey);

  const renderBody = (viValue, noteText, loading = false) => {
    pop.innerHTML = `
      <div class="popover-head">
        <div>
          <span class="popover-pos">${existingPhrase ? 'Cụm từ đã ghép theo ngữ cảnh' : `Ghép cụm từ (${end - start + 1} từ)`}</span>
          <div class="popover-word" style="font-size: 1.08rem; margin-top: 4px;" translate="no">${escapeHtml(cleanPhrase)}</div>
        </div>
        <button type="button" class="btn btn-secondary btn-icon btn-sm" id="pop-close-btn" aria-label="Đóng khung ghép cụm từ">
          ${ICONS.close}
        </button>
      </div>

      <div class="field">
        <label for="pop-phrase-vi" style="font-size: 0.8rem;">Nghĩa tiếng Việt theo ngữ cảnh (có thể tự chỉnh)</label>
        <input id="pop-phrase-vi" class="input" type="text" autocomplete="off"
          value="${escapeHtml(viValue)}"
          placeholder="${loading ? 'Đang dịch cụm từ theo ngữ cảnh…' : 'Nhập nghĩa tiếng Việt của cụm từ…'}">
      </div>

      ${noteText ? `<div class="field-hint">${escapeHtml(noteText)}</div>` : ''}

      <div class="popover-actions">
        <button type="button" class="btn btn-primary btn-sm" id="pop-merge-btn">
          ${ICONS.link} ${existingPhrase ? 'Cập nhật cụm' : 'Ghép thành 1 cụm'}
        </button>
        ${existingPhrase ? `
          <button type="button" class="btn btn-danger btn-sm" id="pop-unmerge-btn">
            ${ICONS.unlink} Tách từ
          </button>
        ` : ''}
      </div>

      <div class="popover-actions">
        <button type="button" class="btn btn-soft btn-sm" id="pop-phrase-speak">
          ${ICONS.volume} Nghe cụm từ
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="pop-phrase-slow">
          Chậm 0.72x
        </button>
        <button type="button" class="btn btn-secondary btn-sm" id="pop-phrase-save">
          ${ICONS.bookmark} ${isSaved ? 'Đã lưu' : 'Lưu cụm'}
        </button>
      </div>
    `;

    const viInput = pop.querySelector('#pop-phrase-vi');

    pop.querySelector('#pop-close-btn')?.addEventListener('click', closeWordInspector);

    pop.querySelector('#pop-merge-btn')?.addEventListener('click', () => {
      const finalVi = (viInput?.value || '').trim() || viValue || cleanPhrase;
      onMerge?.({ start, end, text: cleanPhrase, vi: finalVi });
      closeWordInspector();
    });

    pop.querySelector('#pop-unmerge-btn')?.addEventListener('click', () => {
      if (existingPhrase) onUnmerge?.(existingPhrase.id);
      closeWordInspector();
    });

    pop.querySelector('#pop-phrase-speak')?.addEventListener('click', () => {
      speakText(cleanPhrase, {
        lang: ctx.state.settings.accent,
        voiceName: ctx.state.settings.voiceName,
        rate: 0.94
      });
    });

    pop.querySelector('#pop-phrase-slow')?.addEventListener('click', () => {
      speakText(cleanPhrase, {
        lang: ctx.state.settings.accent,
        voiceName: ctx.state.settings.voiceName,
        rate: 0.72
      });
    });

    pop.querySelector('#pop-phrase-save')?.addEventListener('click', () => {
      const finalVi = (viInput?.value || '').trim() || viValue;
      const exists = ctx.state.difficultWords.some(w => w.norm === normKey);
      if (exists) {
        ctx.state.difficultWords = ctx.state.difficultWords.filter(w => w.norm !== normKey);
        showToast(`Đã bỏ cụm “${cleanPhrase}” khỏi kho từ khó.`);
      } else {
        ctx.state.difficultWords.unshift({
          word: cleanPhrase,
          norm: normKey,
          vi: finalVi,
          ipa: 'cụm từ',
          addedAt: new Date().toISOString()
        });
        showToast(`Đã lưu cụm “${cleanPhrase}” vào kho từ khó.`, 'ok');
      }
      ctx.persist();
      ctx.refreshBadges();
      closeWordInspector();
    });
  };

  pop.classList.add('is-open');
  if (existingPhrase) {
    renderBody(existingPhrase.vi || '', 'Cụm từ đã được ghép thành một đơn vị nghĩa ngay trong bài nói.', false);
    positionPopover(anchorEl, 310);
  } else {
    renderBody('', 'Đang phân tích nghĩa cụm từ theo ngữ cảnh…', true);
    positionPopover(anchorEl, 310);
  }

  const resolved = await lookupPhraseAsync(cleanPhrase, {
    sentence,
    settings: ctx.state.settings
  });
  if (reqId === currentRequestId && pop.classList.contains('is-open')) {
    const currentInput = pop.querySelector('#pop-phrase-vi');
    const userTyped = currentInput && currentInput.value.trim();
    const nextVi = existingPhrase?.vi || userTyped || resolved?.vi || '';
    renderBody(nextVi, resolved?.note || '', false);
    positionPopover(anchorEl, 320);
  }
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
