import { LOCAL_DICTIONARY, LOCAL_PHRASES } from '../data/dictionary.js';
import { normalizeWord } from './alignment.js';
import { loadDictCache, saveDictCache } from './storage.js';
import { translateWordWithGemini, translatePhraseWithGemini, translateSentenceWithGemini } from './gemini.js';

const memCache = { ...loadDictCache() };
const inflight = new Map();

function persistCacheEntry(key, entry) {
  memCache[key] = entry;
  saveDictCache(memCache);
}

/**
 * Synchronous lookup from built-in dictionary + cache (used for instant interlinear glosses)
 */
export function lookupWordSync(rawWord) {
  const key = normalizeWord(rawWord);
  if (!key) return null;
  if (LOCAL_DICTIONARY[key]) return { ...LOCAL_DICTIONARY[key], source: 'local' };
  if (memCache[key]) return { ...memCache[key], source: 'cache' };
  // Try simple singular/lemma fallbacks
  const base = key.replace(/(ies)$/, 'y').replace(/(es|s|ed|ing)$/, '');
  if (base.length >= 3 && LOCAL_DICTIONARY[base]) {
    return { ...LOCAL_DICTIONARY[base], source: 'local-stem' };
  }
  return null;
}

/**
 * Full async lookup: Local -> Cache -> Optional Gemini Context -> Free Dictionary IPA + MyMemory EN->VI
 */
export async function lookupWordAsync(rawWord, { sentence = '', settings = {} } = {}) {
  const key = normalizeWord(rawWord);
  if (!key) return null;

  // Check instant local + cache first (unless Gemini key asks for context tip and we don't have tip yet)
  const syncHit = lookupWordSync(key);
  if (syncHit && syncHit.vi && (!settings.geminiApiKey || syncHit.tip)) {
    return syncHit;
  }

  if (inflight.has(key)) return inflight.get(key);

  const task = (async () => {
    // Try Gemini contextual explanation if user provided API key
    if (settings.geminiApiKey && sentence) {
      try {
        const ai = await translateWordWithGemini({
          apiKey: settings.geminiApiKey,
          model: settings.geminiModel,
          word: rawWord,
          sentence
        });
        if (ai?.vi) {
          const entry = {
            vi: ai.vi,
            ipa: ai.ipa || syncHit?.ipa || '',
            pos: ai.pos || syncHit?.pos || '',
            tip: ai.tip || '',
            source: 'gemini'
          };
          persistCacheEntry(key, entry);
          return entry;
        }
      } catch {
        // gracefully fall back to free APIs
      }
    }

    if (syncHit && syncHit.vi) return syncHit;

    // Parallel free lookups: Free Dictionary API (IPA + POS) & MyMemory (EN -> VI)
    let ipa = '';
    let pos = '';
    let vi = '';

    const [dictRes, transRes] = await Promise.allSettled([
      fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`).then(r => r.ok ? r.json() : null),
      fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(key)}&langpair=en|vi`).then(r => r.ok ? r.json() : null)
    ]);

    if (dictRes.status === 'fulfilled' && Array.isArray(dictRes.value) && dictRes.value[0]) {
      const entry = dictRes.value[0];
      const phoneticObj = (entry.phonetics || []).find(p => p.text);
      ipa = entry.phonetic || phoneticObj?.text || '';
      pos = entry.meanings?.[0]?.partOfSpeech || '';
    }

    if (transRes.status === 'fulfilled' && transRes.value?.responseData?.translatedText) {
      vi = String(transRes.value.responseData.translatedText).trim();
    }

    const result = {
      vi: vi || 'Chưa có bản dịch (cần kết nối mạng)',
      ipa: ipa || '',
      pos: pos || '',
      source: vi ? 'online' : 'fallback'
    };
    if (vi) persistCacheEntry(key, result);
    return result;
  })();

  inflight.set(key, task);
  try {
    return await task;
  } finally {
    inflight.delete(key);
  }
}

function splitTextIntoChunks(text, maxLen = 900) {
  const paragraphs = String(text || '').split(/\n+/).map(p => p.trim()).filter(Boolean);
  const chunks = [];
  for (const para of paragraphs) {
    if (para.length <= maxLen) {
      chunks.push(para);
      continue;
    }
    const sentences = para.match(/[^.!?]+[.!?]*\s*/g) || [para];
    let current = '';
    for (const s of sentences) {
      if ((current + s).length > maxLen && current.trim()) {
        chunks.push(current.trim());
        current = s;
      } else {
        current += s;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks;
}

async function translateChunkWithGoogleFree(chunk) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(chunk)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google Free HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.[0])) throw new Error('Unexpected Google Translate response');
  const translated = data[0].map(part => (Array.isArray(part) ? part[0] : '')).join('').trim();
  if (!translated) throw new Error('Empty Google Translate response');
  return translated;
}

async function translateChunkWithMyMemory(chunk) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|vi`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  const text = String(data?.responseData?.translatedText || '').trim();
  if (!text || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(text)) {
    throw new Error('MyMemory quota or limit reached');
  }
  return text;
}

async function translateWithBrowserBuiltIn(text) {
  const TranslatorCtor = window.Translator || window.ai?.translator;
  if (!TranslatorCtor?.create) return '';
  try {
    const translator = await TranslatorCtor.create({
      sourceLanguage: 'en',
      targetLanguage: 'vi'
    });
    const out = await translator.translate(text);
    return String(out || '').trim();
  } catch {
    return '';
  }
}

export async function translateParagraphAsync(enText, settings = {}) {
  const clean = String(enText || '').trim();
  if (!clean) return '';

  const cacheKey = `para:${clean.slice(0, 120)}:${clean.length}`;
  if (memCache[cacheKey] && !settings.forceRefresh) {
    return memCache[cacheKey];
  }

  // 1. Optional Gemini API (only if the visitor entered their own key)
  if (settings.geminiApiKey) {
    try {
      const vi = await translateSentenceWithGemini({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        sentence: clean
      });
      if (vi) {
        persistCacheEntry(cacheKey, vi);
        return vi;
      }
    } catch {
      // fall through to 100% free public translation
    }
  }

  // 2. Primary 100% free translation for everyone (Google Translate public gtx endpoint, chunked for long scripts)
  try {
    const chunks = splitTextIntoChunks(clean, 900);
    const translatedChunks = [];
    for (const chunk of chunks) {
      translatedChunks.push(await translateChunkWithGoogleFree(chunk));
    }
    const joined = translatedChunks.join('\n\n').trim();
    if (joined) {
      persistCacheEntry(cacheKey, joined);
      return joined;
    }
  } catch {
    // fall through to next free provider
  }

  // 3. Free fallback: MyMemory (chunked <= 450 chars, rejecting quota warning strings)
  try {
    const chunks = splitTextIntoChunks(clean, 450);
    const translatedChunks = [];
    for (const chunk of chunks) {
      translatedChunks.push(await translateChunkWithMyMemory(chunk));
    }
    const joined = translatedChunks.join('\n\n').trim();
    if (joined) {
      persistCacheEntry(cacheKey, joined);
      return joined;
    }
  } catch {
    // fall through to on-device browser translator
  }

  // 4. Free on-device Chrome Translator API (if available)
  const localTranslated = await translateWithBrowserBuiltIn(clean);
  if (localTranslated) {
    persistCacheEntry(cacheKey, localTranslated);
    return localTranslated;
  }

  return '';
}

export async function lookupPhraseAsync(rawPhrase, { sentence = '', settings = {} } = {}) {
  const clean = String(rawPhrase || '').trim().replace(/\s+/g, ' ');
  const key = `phrase:${clean.toLowerCase()}`;
  if (!clean) return null;

  const localHit = LOCAL_PHRASES[clean.toLowerCase()];
  if (localHit && !settings.geminiApiKey) {
    return { ...localHit, source: 'local-phrase' };
  }
  if (memCache[key] && (!settings.geminiApiKey || memCache[key].source === 'gemini')) {
    return memCache[key];
  }

  if (settings.geminiApiKey) {
    try {
      const ai = await translatePhraseWithGemini({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel,
        phrase: clean,
        sentence
      });
      if (ai?.vi) {
        const entry = { vi: ai.vi.trim(), note: ai.note || '', source: 'gemini' };
        persistCacheEntry(key, entry);
        return entry;
      }
    } catch {
      // fall through
    }
  }

  if (localHit) {
    return { ...localHit, source: 'local-phrase' };
  }

  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=en|vi`);
    if (res.ok) {
      const data = await res.json();
      const vi = data?.responseData?.translatedText?.trim();
      if (vi) {
        const entry = {
          vi,
          note: 'Đọc liền mạch cụm từ này trong một nhịp hơi để câu nói tự nhiên hơn.',
          source: 'online'
        };
        persistCacheEntry(key, entry);
        return entry;
      }
    }
  } catch {
    // offline fallback
  }

  // Offline composition fallback from word-level dictionary
  const fallbackWords = clean.split(/\s+/).map(w => lookupWordSync(w)?.vi?.split(',')[0] || w);
  return {
    vi: fallbackWords.join(' '),
    note: 'Bạn có thể tự sửa lại nghĩa theo ngữ cảnh bài khóa luận rồi bấm “Ghép thành 1 cụm”.',
    source: 'fallback'
  };
}

/**
 * Lazily hydrates missing interlinear glosses for custom user texts (rate-limited safely)
 */
export async function hydrateMissingGlosses(words, onWordResolved) {
  const uniqueUnknown = [...new Set(words.map(normalizeWord).filter(Boolean))]
    .filter(w => !lookupWordSync(w))
    .slice(0, 18); // respectful batch limit per slide

  for (const w of uniqueUnknown) {
    try {
      const res = await lookupWordAsync(w);
      if (res?.vi) onWordResolved(w, res.vi);
    } catch {
      // ignore individual failures
    }
  }
}
