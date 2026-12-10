// Speech Pacing, Phrasing Pause (/) & Deep Breath (//) Analyzer

const BREAK_BEFORE_WORDS = new Set([
  'and', 'but', 'or', 'yet', 'so', 'while', 'whereas', 'because', 'since',
  'although', 'though', 'that', 'which', 'who', 'where', 'when', 'while',
  'using', 'allowing', 'delivering', 'outperforming', 'preventing', 'with',
  'without', 'through', 'across', 'during', 'before', 'after', 'instead'
]);

const TRANSITION_AFTER_COMMA = new Set([
  'however', 'therefore', 'moreover', 'furthermore', 'consequently',
  'additionally', 'nevertheless', 'meanwhile', 'today', 'conclusion', 'summary'
]);

/**
 * Computes recommended pause & breath markers per token index.
 * Values: 'short' (0.3-0.5s phrasing pause `/`) | 'breath' (0.8-1.2s deep breath `//`) | null
 */
export function computePauseMap(flatTokens, customPauses = {}) {
  const map = {};
  let wordsSincePause = 0;

  for (let i = 0; i < flatTokens.length; i++) {
    const tk = flatTokens[i];
    const next = flatTokens[i + 1];
    const trailing = tk.trailing || '';
    wordsSincePause++;

    let auto = null;

    // End of sentence -> Deep breath & eye contact
    if (/[.!?]/.test(trailing)) {
      auto = 'breath';
    } else if (/[:;]/.test(trailing)) {
      // Colon or semicolon -> Deep breath before list or major explanation
      auto = 'breath';
    } else if (/,/.test(trailing)) {
      // Comma -> Short phrasing pause (or breath if long clause)
      if (wordsSincePause >= 11 || TRANSITION_AFTER_COMMA.has(tk.norm)) {
        auto = wordsSincePause >= 12 ? 'breath' : 'short';
      } else {
        auto = 'short';
      }
    } else if (next && wordsSincePause >= 8 && BREAK_BEFORE_WORDS.has(next.norm)) {
      // Natural breath-saving phrasing pause before clause connector in long runs
      auto = wordsSincePause >= 13 ? 'breath' : 'short';
    } else if (next && wordsSincePause >= 12) {
      // Safety phrasing break so speaker never runs out of air
      auto = 'short';
    }

    // Never place a pause right after the very last token of the slide
    if (i === flatTokens.length - 1) {
      auto = null;
    }

    // Apply user custom override if present
    const custom = customPauses[String(i)];
    if (custom === 'none') {
      map[i] = null;
    } else if (custom === 'short' || custom === 'breath') {
      map[i] = custom;
    } else {
      map[i] = auto;
    }

    if (map[i]) {
      wordsSincePause = 0;
    }
  }

  return map;
}

export function getPacingStats(flatTokens, pauseMap) {
  let shortPauses = 0;
  let breathPauses = 0;
  for (const val of Object.values(pauseMap)) {
    if (val === 'short') shortPauses++;
    else if (val === 'breath') breathPauses++;
  }
  const totalWords = flatTokens.length;
  // Ideal academic thesis rate: ~132 WPM + pause durations
  const speechSec = (totalWords / 132) * 60;
  const pauseSec = shortPauses * 0.4 + breathPauses * 1.0;
  const idealSeconds = Math.max(1, Math.round(speechSec + pauseSec));

  return {
    totalWords,
    shortPauses,
    breathPauses,
    idealSeconds
  };
}
