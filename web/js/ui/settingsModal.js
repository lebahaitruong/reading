import { buildVoiceSelectOptionsHtml, speakText, stopSpeaking } from '../services/speech.js';
import { testGeminiConnection } from '../services/gemini.js';
import { showToast } from './toast.js';

const PREVIEW_SENTENCE = 'Good morning, distinguished committee members. Today, I will clearly present the methodology and key findings of my thesis.';

export function setupSettingsModal(ctx) {
  const dialog = document.getElementById('settings-dialog');
  const form = document.getElementById('settings-form');
  const themeEl = document.getElementById('set-theme');
  const accentEl = document.getElementById('set-accent');
  const voiceEl = document.getElementById('set-voice');
  const previewVoiceBtn = document.getElementById('btn-preview-voice');
  const apiKeyEl = document.getElementById('set-gemini-key');
  const modelEl = document.getElementById('set-gemini-model');
  const testBtn = document.getElementById('btn-test-gemini');
  const closeBtn = document.getElementById('btn-close-settings');
  const cancelBtn = document.getElementById('btn-cancel-settings');

  const populateVoices = (overrideVoice) => {
    const current = overrideVoice !== undefined ? overrideVoice : (voiceEl.value || ctx.state.settings.voiceName || '');
    const lang = accentEl.value || ctx.state.settings.accent || 'en-US';
    const hasKey = Boolean((apiKeyEl.value || ctx.state.settings.geminiApiKey || '').trim());
    voiceEl.innerHTML = buildVoiceSelectOptionsHtml(current, lang, hasKey);
  };

  if ('speechSynthesis' in window) {
    window.speechSynthesis.addEventListener?.('voiceschanged', () => populateVoices());
    window.speechSynthesis.onvoiceschanged = () => populateVoices();
  }

  accentEl?.addEventListener('change', () => populateVoices(voiceEl.value));
  apiKeyEl?.addEventListener('change', () => populateVoices(voiceEl.value));

  previewVoiceBtn?.addEventListener('click', () => {
    const selectedVoice = voiceEl.value;
    const key = apiKeyEl.value.trim();
    if (selectedVoice.startsWith('gemini:') && !key) {
      showToast('Giọng AI Studio cần Gemini API Key. Đang phát thử bằng giọng trình duyệt rõ nhất.', 'warn', 4000);
    }
    speakText(PREVIEW_SENTENCE, {
      lang: accentEl.value || 'en-US',
      voiceName: selectedVoice,
      rate: ctx.state.settings.speechRate || 0.9,
      apiKey: key
    });
  });

  const open = () => {
    const s = ctx.state.settings;
    if (themeEl) themeEl.value = s.theme || 'system';
    accentEl.value = s.accent || 'en-US';
    apiKeyEl.value = s.geminiApiKey || '';
    modelEl.value = s.geminiModel || 'gemini-3.8-flash';
    populateVoices(s.voiceName || '');
    dialog.showModal();
  };

  const close = () => {
    stopSpeaking();
    dialog.close();
  };

  closeBtn?.addEventListener('click', close);
  cancelBtn?.addEventListener('click', close);

  // Light dismiss on backdrop click
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });

  testBtn?.addEventListener('click', async () => {
    const key = apiKeyEl.value.trim();
    if (!key) {
      showToast('Hãy dán Gemini API Key vào ô trước khi kiểm tra.', 'warn');
      apiKeyEl.focus();
      return;
    }
    testBtn.disabled = true;
    testBtn.textContent = 'Đang kiểm tra…';
    try {
      const ok = await testGeminiConnection(key, modelEl.value);
      if (ok) showToast('Kết nối Gemini API thành công! Hội đồng AI đã sẵn sàng.', 'ok');
      else showToast('Không xác minh được API Key.', 'error');
    } catch (err) {
      showToast(err.message || 'Kết nối Gemini API thất bại.', 'error', 5000);
    } finally {
      testBtn.disabled = false;
      testBtn.textContent = 'Kiểm tra kết nối';
    }
  });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (themeEl) ctx.state.settings.theme = themeEl.value;
    ctx.state.settings.accent = accentEl.value;
    ctx.state.settings.voiceName = voiceEl.value;
    ctx.state.settings.geminiApiKey = apiKeyEl.value.trim();
    ctx.state.settings.geminiModel = modelEl.value;
    ctx.persist();
    ctx.applyTheme?.();
    ctx.refreshAiStatus();
    close();
    showToast('Đã lưu cài đặt giọng nói & AI.', 'ok');
    ctx.rerenderCurrentView();
  });

  return { open };
}
