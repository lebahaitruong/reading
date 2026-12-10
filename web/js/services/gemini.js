// Optional Gemini Interactions API Service (with fast low-thinking, timeout & safe fallback)
import { ACADEMIC_COACH_SYSTEM_RULES, ACADEMIC_SKILL_MODES } from '../data/academicRubric.js';

const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1/interactions';
const GENERATE_CONTENT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 22000;

function extractTextFromInteraction(data) {
  if (Array.isArray(data?.steps)) {
    const texts = [];
    for (const step of data.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const part of step.content) {
          if (part?.type === 'text' && typeof part.text === 'string') {
            texts.push(part.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join('\n').trim();
  }
  if (Array.isArray(data?.outputs)) {
    const texts = data.outputs
      .filter(o => o?.type === 'text' && typeof o.text === 'string')
      .map(o => o.text);
    if (texts.length > 0) return texts.join('\n').trim();
  }
  if (typeof data?.output_text === 'string') return data.output_text.trim();
  // Classic generateContent fallback shape
  const candParts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(candParts)) {
    const joined = candParts.filter(p => typeof p.text === 'string').map(p => p.text).join('\n').trim();
    if (joined) return joined;
  }
  return '';
}

function parseJsonResponse(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Phản hồi từ Gemini không đúng định dạng JSON.');
  }
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Hết thời gian chờ phản hồi từ Gemini (quá 22 giây).');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function callGemini({ apiKey, model = 'gemini-3.8-flash', prompt, expectJson = true, temperature = 0.35 }) {
  if (!apiKey) {
    throw new Error('Chưa nhập Gemini API Key trong phần Cài đặt.');
  }

  const safeModel = !model || /^gemini-2\.5-|^gemini-2\.0-|^gemini-1\.5-/i.test(model)
    ? 'gemini-3.8-flash'
    : model;

  const finalPrompt = expectJson
    ? `${prompt}\n\nIMPORTANT: Return ONLY raw valid JSON with no markdown fences and no extra prose.`
    : prompt;

  let lastError = null;

  // Primary: Modern Interactions API (v1) with low thinking for snappy interactive UX
  try {
    const res = await fetchWithTimeout(INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim()
      },
      body: JSON.stringify({
        model: safeModel,
        input: finalPrompt,
        store: false,
        generation_config: {
          temperature,
          thinking_level: 'low'
        }
      })
    });

    if (res.ok) {
      const data = await res.json();
      const text = extractTextFromInteraction(data);
      if (text) return expectJson ? parseJsonResponse(text) : text;
      throw new Error('Gemini không trả về nội dung.');
    }

    let detail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch { /* ignore */ }
    lastError = new Error(`Gemini API lỗi: ${detail}`);

    // If API key is invalid or unauthorized, do not retry fallback
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      // Only fall back if the error is about unsupported thinking_level or endpoint mismatch
      if (!/thinking|interaction|not found|unknown name/i.test(detail)) {
        throw lastError;
      }
    }
  } catch (err) {
    lastError = err;
    if (/API key not valid|PERMISSION_DENIED|401|403/i.test(err?.message || '')) {
      throw err;
    }
  }

  // Fallback: generateContent REST endpoint with same current model (avoids browser CORS/header edge cases)
  const fallbackUrl = `${GENERATE_CONTENT_BASE}/${encodeURIComponent(safeModel)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const fbRes = await fetchWithTimeout(fallbackUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: finalPrompt }] }],
      generationConfig: {
        temperature,
        ...(expectJson ? { responseMimeType: 'application/json' } : {})
      }
    })
  });

  if (!fbRes.ok) {
    let detail = `HTTP ${fbRes.status}`;
    try {
      const errJson = await fbRes.json();
      detail = errJson?.error?.message || detail;
    } catch { /* ignore */ }
    throw new Error(`Gemini API lỗi: ${detail}`);
  }

  const fbData = await fbRes.json();
  const fbText = extractTextFromInteraction(fbData);
  if (!fbText) {
    throw lastError || new Error('Gemini không trả về nội dung.');
  }
  return expectJson ? parseJsonResponse(fbText) : fbText;
}

export async function testGeminiConnection(apiKey, model) {
  const result = await callGemini({
    apiKey,
    model,
    prompt: 'Return JSON: {"ok": true, "message": "Connected"}',
    expectJson: true
  });
  return Boolean(result?.ok);
}

export async function translateWordWithGemini({ apiKey, model, word, sentence }) {
  return callGemini({
    apiKey,
    model,
    temperature: 0.1,
    prompt: `You are a precise English-Vietnamese academic translator.
Translate the exact word "${word}" strictly according to its grammatical role and meaning inside this sentence:
"${sentence}"
Do not guess unrelated meanings. Return strictly valid JSON with keys:
- "vi": exact Vietnamese meaning in this specific context (1-6 words)
- "ipa": US IPA transcription like "/.../"
- "pos": short part of speech (n, v, adj, adv, prep, etc.)
- "tip": one short Vietnamese pronunciation tip (max 18 words)`
  });
}

export async function translatePhraseWithGemini({ apiKey, model, phrase, sentence }) {
  return callGemini({
    apiKey,
    model,
    temperature: 0.1,
    prompt: `You are a precise English-Vietnamese academic translator.
Translate the English phrase "${phrase}" strictly and faithfully according to its exact meaning inside this sentence:
"${sentence}"
Return strictly valid JSON with keys:
- "vi": exact, natural Vietnamese meaning of the whole phrase in this context (2-12 words)
- "note": one short Vietnamese tip on stress, word linking, or breathing when pronouncing this phrase (max 22 words)`
  });
}

export async function translateSentenceWithGemini({ apiKey, model, sentence }) {
  const data = await callGemini({
    apiKey,
    model,
    temperature: 0.1,
    prompt: `You are an expert English-to-Vietnamese academic translator.
Translate the following English text into accurate, faithful, natural Vietnamese.
Rules:
1. Preserve the exact meaning of every clause and sentence—do NOT omit, add, or paraphrase ideas.
2. Preserve all numbers, percentages, metrics, symbols, and proper nouns accurately.
3. Use standard Vietnamese academic/technical terminology (e.g., mô hình, tập dữ liệu, phương pháp đề xuất, độ chính xác, đánh giá).
4. Keep paragraph breaks aligned with the source text.

Source text:
"""
${sentence}
"""
Return strictly valid JSON: {"vi": "..."}`
  });
  return data.vi;
}

export async function generateCommitteeQuestion({ apiKey, model, deckTitle, scriptSummary, askedQuestions = [], skillMode = 'defense' }) {
  const modeRules = (ACADEMIC_SKILL_MODES[skillMode] || ACADEMIC_SKILL_MODES.defense).promptRules;
  return callGemini({
    apiKey,
    model,
    prompt: `${ACADEMIC_COACH_SYSTEM_RULES}
${modeRules}
Thesis title: "${deckTitle}"
Thesis presentation script:
"""
${scriptSummary.slice(0, 3500)}
"""
Already asked questions: ${JSON.stringify(askedQuestions)}

Generate ONE realistic, concise English thesis defense question (1-2 sentences) probing methodology, validity, limitations, or practical contribution. Do not repeat already asked questions.
Return strictly valid JSON:
{
  "tag": "short Vietnamese category (2-4 words)",
  "question": "English committee question",
  "questionVi": "Vietnamese translation of the question",
  "suggestedAnswer": "concise academic English model answer grounded strictly in the script (2-3 sentences)",
  "suggestedAnswerVi": "Vietnamese translation of the model answer",
  "keywords": ["4 to 6 important English academic words expected in a strong answer"]
}`
  });
}

export async function evaluateDefenseAnswer({
  apiKey,
  model,
  deckTitle,
  scriptSummary = '',
  question,
  questionVi = '',
  studentAnswer,
  answerLang = 'en',
  skillMode = 'defense'
}) {
  const modeRules = (ACADEMIC_SKILL_MODES[skillMode] || ACADEMIC_SKILL_MODES.defense).promptRules;
  const langLabel = answerLang === 'vi'
    ? 'Vietnamese (student explained their idea in Vietnamese; evaluate the academic reasoning AND translate/elevate it into strong, natural spoken academic English defense responses without fabricating facts)'
    : 'English (student responded in English; evaluate reasoning, claim-evidence alignment, and spoken academic register)';

  return callGemini({
    apiKey,
    model,
    prompt: `${ACADEMIC_COACH_SYSTEM_RULES}
${modeRules}

Thesis Title: "${deckTitle}"
Thesis Context:
"""
${scriptSummary.slice(0, 2200)}
"""
Committee Question (English): "${question}"
Committee Question (Vietnamese): "${questionVi}"
Student Answer Language: ${langLabel}
Student Answer: "${studentAnswer}"

Evaluate strictly and constructively in Vietnamese, and provide 2–3 tailored academic English answer suggestions (each with Vietnamese translation).
Return strictly valid JSON:
{
  "score": integer 0 to 100,
  "logicScore": integer 0 to 100,
  "relevanceScore": integer 0 to 100,
  "academicScore": integer 0 to 100,
  "evidenceCheck": "1 concise sentence in Vietnamese auditing factual fidelity, overclaiming risks, or methodological evidence needed",
  "strengths": "1-2 concise sentences in Vietnamese about what worked well",
  "improvements": "2-3 concise sentences in Vietnamese identifying logical gaps, missing evidence, or academic phrasing improvements",
  "suggestions": [
    {
      "label": "Short Vietnamese label (e.g., Gợi ý 1: Trực diện & Súc tích (~25s))",
      "en": "Natural spoken academic English answer with zero AI filler (2-3 sentences)",
      "vi": "Natural Vietnamese translation of this suggestion"
    },
    {
      "label": "Short Vietnamese label (e.g., Gợi ý 2: Chuẩn hội đồng kèm rào chắn học thuật (~50s))",
      "en": "Deeper evidence-grounded academic English answer acknowledging scope/limitations (3 sentences)",
      "vi": "Natural Vietnamese translation of this suggestion"
    }
  ],
  "followUpQuestion": "One brief natural follow-up question in English from the committee (or rephrased simpler question if student was confused)",
  "followUpQuestionVi": "Vietnamese translation of the follow-up question"
}`
  });
}
