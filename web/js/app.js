import { loadState, saveState } from './services/storage.js';
import { configureSpeech } from './services/speech.js';
import { renderPracticeView, cleanupPracticeView } from './ui/practiceView.js';
import { renderDialogueView, cleanupDialogueView } from './ui/dialogueView.js';
import { renderLibraryView } from './ui/libraryView.js';
import { setupSettingsModal } from './ui/settingsModal.js';
import { escapeHtml } from './ui/wordInspector.js';

const state = loadState();
let currentTab = 'practice';
let currentTabOpts = {};

const mainContainer = document.getElementById('main-view');
const topbarTitle = document.getElementById('topbar-title');
const topbarSubtitle = document.getElementById('topbar-subtitle');
const sidebarEl = document.getElementById('sidebar');
const backdropEl = document.getElementById('sidebar-backdrop');
const deckListEl = document.getElementById('sidebar-deck-list');
const aiStatusDot = document.getElementById('ai-status-dot');
const aiStatusText = document.getElementById('ai-status-text');
const badgeVocab = document.getElementById('badge-vocab');
const badgeQa = document.getElementById('badge-qa');
const themeToggleBtn = document.getElementById('btn-theme-toggle');
const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function resolveTheme(pref) {
  if (pref === 'light' || pref === 'dark') return pref;
  return colorSchemeQuery.matches ? 'dark' : 'light';
}

function applyTheme() {
  const pref = state.settings.theme || 'system';
  const resolved = resolveTheme(pref);
  document.documentElement.dataset.theme = resolved;
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#070E1D' : '#0B1B3A');
  }
  if (themeToggleBtn) {
    const isDark = resolved === 'dark';
    const nextLabel = isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';
    themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    themeToggleBtn.setAttribute('aria-label', nextLabel);
    themeToggleBtn.setAttribute('title', nextLabel);
  }
}

// Native confirmation dialog helper
function confirmAction({ title, message }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-dialog');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;

    const btnOk = document.getElementById('btn-confirm-ok');
    const btnCancel = document.getElementById('btn-confirm-cancel');

    const cleanup = (result) => {
      btnOk.removeEventListener('click', onOk);
      btnCancel.removeEventListener('click', onCancel);
      dlg.removeEventListener('cancel', onCancel);
      dlg.close();
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);

    btnOk.addEventListener('click', onOk);
    btnCancel.addEventListener('click', onCancel);
    dlg.addEventListener('cancel', onCancel);
    dlg.showModal();
  });
}

function getActiveDeck() {
  return state.decks.find(d => d.id === state.activeDeckId) || state.decks[0];
}

function persist() {
  saveState(state);
}

function closeMobileSidebar() {
  sidebarEl.classList.remove('is-open');
  backdropEl.classList.remove('is-open');
}

function refreshAiStatus() {
  const online = Boolean(state.settings.geminiApiKey?.trim());
  aiStatusDot.classList.toggle('is-online', online);
  aiStatusText.textContent = online ? 'Hội đồng AI: Đã kết nối' : 'Chế độ trình duyệt (Miễn phí)';
}

function refreshBadges() {
  const deck = getActiveDeck();
  if (badgeQa) badgeQa.textContent = String(deck?.qaList?.length || 0);
  if (badgeVocab) badgeVocab.textContent = String(state.difficultWords.length);
}

function renderSidebarDecks() {
  deckListEl.innerHTML = state.decks.map(d => `
    <button type="button" class="deck-item-btn ${d.id === state.activeDeckId ? 'is-active' : ''}" data-select-deck="${escapeHtml(d.id)}">
      <span class="deck-item-title">${escapeHtml(d.title)}</span>
      <span class="deck-item-meta">${d.slides.length} phần • ${d.qaList?.length || 0} Q&amp;A</span>
    </button>
  `).join('');

  deckListEl.querySelectorAll('[data-select-deck]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeDeckId = btn.dataset.selectDeck;
      state.activeSlideIndex = 0;
      persist();
      renderSidebarDecks();
      refreshBadges();
      rerenderCurrentView();
      closeMobileSidebar();
    });
  });
}

const ctx = {
  state,
  getActiveDeck,
  persist,
  applyTheme,
  refreshAiStatus,
  refreshBadges,
  renderSidebarDecks,
  confirmAction,
  openSettings: () => settingsModal.open(),
  navigate: (tab, opts = {}) => navigate(tab, opts),
  rerenderCurrentView: () => renderCurrentView()
};

const settingsModal = setupSettingsModal(ctx);

function updateHeader() {
  const deck = getActiveDeck();
  if (currentTab === 'practice') {
    topbarTitle.textContent = deck?.title || 'Luyện Thuyết Trình';
    topbarSubtitle.textContent = `${deck?.topic || ''} • Bấm từng từ để dịch & kiểm tra phát âm bằng Micro`;
  } else if (currentTab === 'dialogue') {
    topbarTitle.textContent = 'Đối Thoại & Phản Biện Khóa Luận';
    topbarSubtitle.textContent = deck ? `Đang phản biện cho: ${deck.title}` : '';
  } else {
    topbarTitle.textContent = 'Thư Viện & Quản Lý Nội Dung';
    topbarSubtitle.textContent = 'Thêm bài thuyết trình, kịch bản Q&A và ôn tập từ khó';
  }
}

function renderCurrentView() {
  cleanupPracticeView();
  cleanupDialogueView();
  updateHeader();

  document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
    if (btn.dataset.tab === currentTab) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  if (currentTab === 'practice') {
    renderPracticeView(mainContainer, ctx);
  } else if (currentTab === 'dialogue') {
    renderDialogueView(mainContainer, ctx);
  } else {
    renderLibraryView(mainContainer, ctx, currentTabOpts);
  }
}

function navigate(tab, opts = {}) {
  const valid = ['practice', 'dialogue', 'library'];
  currentTab = valid.includes(tab) ? tab : 'practice';
  currentTabOpts = opts;
  if (window.location.hash !== `#${currentTab}`) {
    history.replaceState(null, '', `#${currentTab}`);
  }
  closeMobileSidebar();
  renderCurrentView();
}

// Bind navigation & topbar actions
document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => navigate(btn.dataset.tab));
});

document.getElementById('btn-open-settings')?.addEventListener('click', () => settingsModal.open());
document.getElementById('btn-topbar-settings')?.addEventListener('click', () => settingsModal.open());
document.getElementById('btn-quick-add')?.addEventListener('click', () => navigate('library', { subTab: 'decks' }));
themeToggleBtn?.addEventListener('click', () => {
  const current = resolveTheme(state.settings.theme || 'system');
  state.settings.theme = current === 'dark' ? 'light' : 'dark';
  persist();
  applyTheme();
});
colorSchemeQuery.addEventListener('change', () => {
  if ((state.settings.theme || 'system') === 'system') applyTheme();
});

document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
  sidebarEl.classList.add('is-open');
  backdropEl.classList.add('is-open');
});
backdropEl?.addEventListener('click', closeMobileSidebar);

window.addEventListener('hashchange', () => {
  const hashTab = window.location.hash.replace('#', '');
  if (['practice', 'dialogue', 'library'].includes(hashTab) && hashTab !== currentTab) {
    currentTab = hashTab;
    renderCurrentView();
  }
});

// Initialize
configureSpeech({
  getApiKey: () => state.settings.geminiApiKey || ''
});
applyTheme();
refreshAiStatus();
refreshBadges();
renderSidebarDecks();
const initialHash = window.location.hash.replace('#', '');
navigate(['practice', 'dialogue', 'library'].includes(initialHash) ? initialHash : 'practice');
