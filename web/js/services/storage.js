import { SAMPLE_DECKS } from '../data/sampleData.js';

const STORAGE_KEY = 'oratorlab_state_v1';
const CACHE_KEY = 'oratorlab_dict_cache_v1';

const DEFAULT_SETTINGS = {
  theme: 'system',
  accent: 'en-US',
  voiceName: '',
  speechRate: 0.95,
  interlinear: false,
  showFullVi: false,
  showPauses: true,
  serifScript: false,
  geminiApiKey: '',
  geminiModel: 'gemini-3.8-flash'
};

function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        decks: clone(SAMPLE_DECKS),
        activeDeckId: SAMPLE_DECKS[0].id,
        activeSlideIndex: 0,
        difficultWords: [],
        settings: { ...DEFAULT_SETTINGS }
      };
    }
    const parsed = JSON.parse(raw);
    const decks = Array.isArray(parsed.decks) && parsed.decks.length > 0
      ? parsed.decks
      : clone(SAMPLE_DECKS);
    // Backfill sample contextual phrases on the default thesis slide-1 if untouched
    const sampleThesis = decks.find(d => d.id === 'thesis-defense-ai');
    const slide1 = sampleThesis?.slides?.find(s => s.id === 'slide-1');
    if (slide1 && !Array.isArray(slide1.phrases)) {
      slide1.phrases = clone(SAMPLE_DECKS[0].slides[0].phrases);
    }
    const activeDeckId = decks.some(d => d.id === parsed.activeDeckId)
      ? parsed.activeDeckId
      : decks[0].id;
    const mergedSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
    if (/^gemini-2\.5-|^gemini-2\.0-|^gemini-1\.5-/i.test(mergedSettings.geminiModel || '')) {
      mergedSettings.geminiModel = 'gemini-3.8-flash';
    }
    return {
      decks,
      activeDeckId,
      activeSlideIndex: Number.isInteger(parsed.activeSlideIndex) ? parsed.activeSlideIndex : 0,
      difficultWords: Array.isArray(parsed.difficultWords) ? parsed.difficultWords : [],
      settings: mergedSettings
    };
  } catch {
    return {
      decks: clone(SAMPLE_DECKS),
      activeDeckId: SAMPLE_DECKS[0].id,
      activeSlideIndex: 0,
      difficultWords: [],
      settings: { ...DEFAULT_SETTINGS }
    };
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to save state:', err);
  }
}

export function loadDictCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveDictCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors on optional cache
  }
}

export function exportDecksJSON(state) {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    decks: state.decks,
    difficultWords: state.difficultWords
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `oratorlab-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseImportedJSON(text) {
  const data = JSON.parse(text);
  const decks = Array.isArray(data.decks) ? data.decks : Array.isArray(data) ? data : null;
  if (!decks || decks.length === 0) {
    throw new Error('File JSON không chứa danh sách bài thuyết trình hợp lệ.');
  }
  const sanitized = decks.map((d, idx) => ({
    id: d.id || `deck-${Date.now()}-${idx}`,
    title: String(d.title || 'Untitled Presentation').trim(),
    topic: String(d.topic || 'Bài thuyết trình đã nhập').trim(),
    updatedAt: d.updatedAt || new Date().toISOString(),
    slides: Array.isArray(d.slides) && d.slides.length > 0
      ? d.slides.map((s, sIdx) => ({
          id: s.id || `slide-${Date.now()}-${sIdx}`,
          title: String(s.title || `Slide ${sIdx + 1}`).trim(),
          cue: String(s.cue || '').trim(),
          en: String(s.en || '').trim(),
          vi: String(s.vi || '').trim(),
          phrases: Array.isArray(s.phrases) ? s.phrases : [],
          customPauses: s.customPauses && typeof s.customPauses === 'object' ? s.customPauses : {}
        })).filter(s => s.en)
      : [],
    qaList: Array.isArray(d.qaList) ? d.qaList.map((q, qIdx) => ({
      id: q.id || `qa-${Date.now()}-${qIdx}`,
      tag: String(q.tag || 'Phản biện').trim(),
      question: String(q.question || '').trim(),
      questionVi: String(q.questionVi || '').trim(),
      suggestedAnswer: String(q.suggestedAnswer || '').trim(),
      suggestedAnswerVi: String(q.suggestedAnswerVi || '').trim(),
      keywords: Array.isArray(q.keywords) ? q.keywords : []
    })).filter(q => q.question) : []
  })).filter(d => d.slides.length > 0 || d.qaList.length > 0);

  if (sanitized.length === 0) {
    throw new Error('Không tìm thấy nội dung slide hoặc câu hỏi hợp lệ trong file.');
  }
  return {
    decks: sanitized,
    difficultWords: Array.isArray(data.difficultWords) ? data.difficultWords : []
  };
}
