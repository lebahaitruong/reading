// Tokenization & Pronunciation Alignment Engine (LCS + Levenshtein similarity)

export function normalizeWord(word) {
  return String(word || '')
    .toLowerCase()
    .replace(/[’‘']/g, "'")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

/**
 * Splits text into paragraph -> token objects preserving trailing punctuation.
 */
export function tokenizeText(text) {
  const paragraphs = String(text || '')
    .split(/\n+/)
    .map(p => p.trim())
    .filter(Boolean);

  let globalIndex = 0;
  return paragraphs.map((para) => {
    const rawParts = para.split(/\s+/).filter(Boolean);
    const tokens = [];
    for (const part of rawParts) {
      const match = part.match(/^([^A-Za-z0-9]*)([A-Za-z0-9]+(?:[-'’][A-Za-z0-9]+)*)([^A-Za-z0-9]*)$/);
      if (match) {
        tokens.push({
          index: globalIndex++,
          leading: match[1],
          word: match[2],
          norm: normalizeWord(match[2]),
          trailing: match[3]
        });
      } else {
        const cleaned = normalizeWord(part);
        if (cleaned) {
          tokens.push({
            index: globalIndex++,
            leading: '',
            word: part,
            norm: cleaned,
            trailing: ''
          });
        }
      }
    }
    return tokens;
  });
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

// Coarse phonetic fingerprint to catch close English pronunciations
function phoneticKey(word) {
  return normalizeWord(word)
    .replace(/ph/g, 'f')
    .replace(/tion|sion/g, 'shn')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/y/g, 'i')
    .replace(/([a-z])\1+/g, '$1');
}

export function wordSimilarity(targetNorm, spokenNorm) {
  if (!targetNorm || !spokenNorm) return 0;
  if (targetNorm === spokenNorm) return 1;
  // Handle hyphenated words compared against concatenated spoken words
  if (targetNorm.replace(/-/g, '') === spokenNorm.replace(/-/g, '')) return 1;
  if (phoneticKey(targetNorm) === phoneticKey(spokenNorm)) return 0.94;
  const maxLen = Math.max(targetNorm.length, spokenNorm.length);
  const dist = levenshtein(targetNorm, spokenNorm);
  return Math.max(0, 1 - dist / maxLen);
}

/**
 * Aligns spoken words sequentially against target tokens with a sliding lookahead window
 * so realtime highlighting works smoothly even when the speaker skips or repeats a word.
 */
export function alignSpeechToTokens(flatTokens, spokenText, isFinal = false) {
  const spokenWords = String(spokenText || '')
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  const states = new Array(flatTokens.length).fill(null); // { status: 'ok'|'near'|'miss', heard?: string }
  if (spokenWords.length === 0) {
    return {
      states,
      spokenCount: 0,
      matchedCount: 0,
      nearCount: 0,
      missedTokens: [],
      accuracy: 0
    };
  }

  let tIdx = 0;
  let lastMatchedTarget = -1;
  const LOOKAHEAD = 6;

  for (let sIdx = 0; sIdx < spokenWords.length && tIdx < flatTokens.length; sIdx++) {
    const sw = spokenWords[sIdx];
    let bestOffset = -1;
    let bestScore = 0;

    const maxLook = Math.min(LOOKAHEAD, flatTokens.length - tIdx);
    for (let offset = 0; offset < maxLook; offset++) {
      const targetToken = flatTokens[tIdx + offset];
      // Also support hyphenated target split into 2 spoken words (e.g. "real" + "world")
      let score = wordSimilarity(targetToken.norm, sw);
      if (targetToken.norm.includes('-') && sIdx + 1 < spokenWords.length) {
        const pairScore = wordSimilarity(targetToken.norm, `${sw}-${spokenWords[sIdx + 1]}`);
        if (pairScore > score) score = pairScore;
      }
      // Prefer closer words on tie
      const weighted = score - offset * 0.035;
      if (score >= 0.64 && weighted > bestScore) {
        bestScore = weighted;
        bestOffset = offset;
      }
    }

    if (bestOffset !== -1) {
      // Mark skipped tokens before bestOffset as missed
      for (let k = tIdx; k < tIdx + bestOffset; k++) {
        if (!states[k]) states[k] = { status: 'miss' };
      }
      const targetPos = tIdx + bestOffset;
      const rawSim = wordSimilarity(flatTokens[targetPos].norm, sw);
      states[targetPos] = rawSim >= 0.85
        ? { status: 'ok', heard: sw }
        : { status: 'near', heard: sw };
      lastMatchedTarget = targetPos;
      tIdx = targetPos + 1;
    } else if (tIdx < flatTokens.length && !states[tIdx]) {
      // Check if it's a near miss on current word
      const sim = wordSimilarity(flatTokens[tIdx].norm, sw);
      if (sim >= 0.5) {
        states[tIdx] = { status: 'near', heard: sw };
        lastMatchedTarget = tIdx;
        tIdx++;
      }
    }
  }

  // If finalized, mark remaining unspoken tail words as missed if user spoke at least 15%
  if (isFinal && spokenWords.length >= Math.max(3, Math.floor(flatTokens.length * 0.15))) {
    for (let i = 0; i < flatTokens.length; i++) {
      if (!states[i]) states[i] = { status: 'miss' };
    }
  } else {
    // Only mark missed words up to lastMatchedTarget while still speaking
    for (let i = 0; i <= lastMatchedTarget; i++) {
      if (!states[i]) states[i] = { status: 'miss' };
    }
  }

  let matchedCount = 0;
  let nearCount = 0;
  const missedTokens = [];

  for (let i = 0; i < flatTokens.length; i++) {
    const st = states[i];
    if (!st) continue;
    if (st.status === 'ok') matchedCount++;
    else if (st.status === 'near') {
      nearCount++;
      missedTokens.push({ ...flatTokens[i], status: 'near', heard: st.heard });
    } else if (st.status === 'miss') {
      missedTokens.push({ ...flatTokens[i], status: 'miss' });
    }
  }

  const evaluatedCount = isFinal
    ? flatTokens.length
    : Math.max(1, lastMatchedTarget + 1);
  const accuracy = evaluatedCount > 0
    ? Math.min(100, Math.round(((matchedCount + nearCount * 0.55) / evaluatedCount) * 100))
    : 0;

  return {
    states,
    spokenCount: spokenWords.length,
    matchedCount,
    nearCount,
    missedTokens,
    accuracy
  };
}

export function evaluateKeywords(spokenText, keywords = []) {
  const spokenTokens = String(spokenText || '')
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  return keywords.map((kw) => {
    const kwParts = kw.split(/[\s-]+/).map(normalizeWord).filter(Boolean);
    const hit = kwParts.every(part =>
      spokenTokens.some(sw => wordSimilarity(part, sw) >= 0.78)
    );
    return { keyword: kw, hit };
  });
}
