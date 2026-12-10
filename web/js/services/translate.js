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

    // Parallel free lookups: Free Dictionary API (IPA + POS) & Google Translate NMT (primary + dictionary senses)
    let ipa = '';
    let pos = '';
    let vi = '';

    const gtxWordUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&dt=bd&q=${encodeURIComponent(key)}`;
    const [dictRes, gtxRes] = await Promise.allSettled([
      fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`).then(r => r.ok ? r.json() : null),
      fetch(gtxWordUrl).then(r => r.ok ? r.json() : null)
    ]);

    if (dictRes.status === 'fulfilled' && Array.isArray(dictRes.value) && dictRes.value[0]) {
      const entry = dictRes.value[0];
      const phoneticObj = (entry.phonetics || []).find(p => p.text);
      ipa = entry.phonetic || phoneticObj?.text || '';
      pos = entry.meanings?.[0]?.partOfSpeech || '';
    }

    if (gtxRes.status === 'fulfilled' && Array.isArray(gtxRes.value)) {
      const data = gtxRes.value;
      const primary = Array.isArray(data[0])
        ? data[0].map(part => (Array.isArray(part) ? part[0] : '')).join('').trim()
        : '';
      const senses = [];
      if (Array.isArray(data[1])) {
        for (const group of data[1].slice(0, 2)) {
          const gPos = group?.[0] ? `(${group[0]}) ` : '';
          const terms = Array.isArray(group?.[1]) ? group[1].slice(0, 3).join(', ') : '';
          if (terms) senses.push(`${gPos}${terms}`);
        }
      }
      if (senses.length > 0) {
        vi = senses.join(' • ');
        if (!pos && data[1]?.[0]?.[0]) pos = String(data[1][0][0]);
      } else if (primary && primary.toLowerCase() !== key.toLowerCase()) {
        vi = primary;
      }
    }

    if (!vi) {
      try {
        vi = await translateChunkWithMyMemory(key);
      } catch {
        // ignore fallback failure
      }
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

function normalizeEnglishForMT(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map(para => para.replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

function splitTextIntoChunks(text, maxLen = 1600) {
  const normalized = normalizeEnglishForMT(text);
  const paragraphs = normalized.split(/\n{2,}/).filter(Boolean);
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

async function translateChunkWithLingva(chunk) {
  const url = `https://lingva.ml/api/v1/en/vi/${encodeURIComponent(chunk)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Lingva HTTP ${res.status}`);
  const data = await res.json();
  const translated = String(data?.translation || '').trim();
  if (!translated) throw new Error('Empty Lingva response');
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
  const clean = normalizeEnglishForMT(enText);
  if (!clean) return '';

  const cacheKey = `para_v2:${clean.slice(0, 120)}:${clean.length}`;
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

  // 2. Primary 100% free Neural MT for everyone (Google Translate gtx, paragraph-preserving)
  try {
    const chunks = splitTextIntoChunks(clean, 1600);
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
    // fall through to Lingva NMT mirror
  }

  // 3. Free NMT mirror fallback: Lingva (Google NMT proxy)
  try {
    const chunks = splitTextIntoChunks(clean, 1200);
    const translatedChunks = [];
    for (const chunk of chunks) {
      translatedChunks.push(await translateChunkWithLingva(chunk));
    }
    const joined = translatedChunks.join('\n\n').trim();
    if (joined) {
      persistCacheEntry(cacheKey, joined);
      return joined;
    }
  } catch {
    // fall through to MyMemory
  }

  // 4. Free fallback: MyMemory (chunked <= 450 chars, rejecting quota warning strings)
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

  // 5. Free on-device Chrome Translator API (if available)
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

  let onlinePhraseVi = '';
  try {
    onlinePhraseVi = await translateChunkWithGoogleFree(clean);
  } catch {
    try {
      onlinePhraseVi = await translateChunkWithMyMemory(clean);
    } catch {
      // offline fallback
    }
  }
  if (onlinePhraseVi) {
    const entry = {
      vi: onlinePhraseVi,
      note: 'Đọc liền mạch cụm từ này trong một nhịp hơi để câu nói tự nhiên hơn.',
      source: 'online'
    };
    persistCacheEntry(key, entry);
    return entry;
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
