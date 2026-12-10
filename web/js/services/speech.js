// Unified Browser Speech Recognition, Speech Synthesis (TTS), Gemini 3.8 TTS, Audio Recording & Waveform

const GEMINI_TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';

export const ENGLISH_ACCENTS = [
  { code: 'en-US', label: 'Tiếng Anh Mỹ (en-US) — Chuẩn phổ thông, dễ nghe nhất', ttsAccent: 'clear General American English' },
  { code: 'en-GB', label: 'Tiếng Anh Anh (en-GB) — Chuẩn IELTS & học thuật', ttsAccent: 'clear British Received Pronunciation English' },
  { code: 'en-AU', label: 'Tiếng Anh Úc (en-AU)', ttsAccent: 'clear Australian English' },
  { code: 'en-CA', label: 'Tiếng Anh Canada (en-CA) — Rõ âm, tốc độ vừa phải', ttsAccent: 'clear Canadian English' },
  { code: 'en-SG', label: 'Tiếng Anh Singapore (en-SG) — Gần gũi Châu Á, rõ âm cuối', ttsAccent: 'clear standard Singapore English' }
];

// Curated Gemini 3.8 Studio Voices best suited for Vietnamese English learners (clear enunciation, steady pacing)
export const GEMINI_TTS_VOICES = [
  { id: 'Erinome', name: 'Erinome (Nữ • Cực rõ âm)', note: 'Phát âm chuẩn từng âm tiết, rất dễ nghe', style: 'clear, articulate, calm academic tutor voice, easy for ESL learners to follow' },
  { id: 'Iapetus', name: 'Iapetus (Nam • Rõ ràng, mạch lạc)', note: 'Giọng nam rõ âm cuối, dễ bắt nhịp', style: 'clear, steady, well-enunciated academic presenter voice for ESL learners' },
  { id: 'Sulafat', name: 'Sulafat (Nữ • Ấm áp, chậm rãi)', note: 'Thân thiện, dễ luyện nghe & shadowing', style: 'warm, patient, clear and gentle English teacher voice' },
  { id: 'Charon', name: 'Charon (Nam • Giảng viên)', note: 'Truyền đạt học thuật rõ ràng, chuẩn mực', style: 'informative, clear university lecturer voice with crisp articulation' },
  { id: 'Kore', name: 'Kore (Nữ • Dứt khoát, thuyết trình)', note: 'Tự tin, phù hợp bảo vệ khóa luận', style: 'firm, confident, clear academic presentation voice' },
  { id: 'Sadaltager', name: 'Sadaltager (Nam • Điềm đạm, học thuật)', note: 'Phong thái hội đồng, nhấn trọng âm rõ', style: 'knowledgeable, measured, articulate academic speaker' },
  { id: 'Schedar', name: 'Schedar (Đều nhịp • Dễ shadowing)', note: 'Nhịp điệu ổn định, không nuốt âm', style: 'even-paced, clear, neutral pronunciation without slurring words' },
  { id: 'Achird', name: 'Achird (Thân thiện • Luyện Q&A)', note: 'Tự nhiên, dễ chịu khi đối thoại phản biện', style: 'friendly, clear conversational academic English voice' }
];

// Curated browser/OS voice patterns ranked for Vietnamese learners (clear articulation & natural prosody)
const RECOMMENDED_VOICE_PATTERNS = [
  { regex: /microsoft\s+ava\b.*natural|microsoft\s+ava\s+online/i, score: 100, tag: 'Mỹ • Tự nhiên, rất dễ nghe' },
  { regex: /microsoft\s+andrew\b.*natural|microsoft\s+andrew\s+online/i, score: 99, tag: 'Mỹ • Nam trầm ấm, rõ âm' },
  { regex: /microsoft\s+aria\b.*natural|microsoft\s+aria\s+online/i, score: 98, tag: 'Mỹ • Rõ âm cuối, dễ học' },
  { regex: /microsoft\s+jenny\b.*natural|microsoft\s+jenny\s+online/i, score: 97, tag: 'Mỹ • Thân thiện, dễ shadowing' },
  { regex: /microsoft\s+emma\b.*natural|microsoft\s+emma\s+online/i, score: 96, tag: 'Mỹ • Chuẩn học thuật' },
  { regex: /microsoft\s+brian\b.*natural|microsoft\s+brian\s+online/i, score: 95, tag: 'Mỹ • Nam rõ ràng, thuyết trình' },
  { regex: /microsoft\s+guy\b.*natural|microsoft\s+guy\s+online/i, score: 94, tag: 'Mỹ • Nam rõ chữ' },
  { regex: /microsoft\s+sonia\b.*natural|microsoft\s+sonia\s+online/i, score: 93, tag: 'Anh • Chuẩn IELTS, rất rõ' },
  { regex: /microsoft\s+libby\b.*natural|microsoft\s+libby\s+online/i, score: 92, tag: 'Anh • Nữ nhẹ nhàng, rõ âm' },
  { regex: /microsoft\s+ryan\b.*natural|microsoft\s+ryan\s+online/i, score: 91, tag: 'Anh • Nam chuẩn học thuật' },
  { regex: /microsoft\s+clara\b.*natural|microsoft\s+liam\b.*natural/i, score: 89, tag: 'Canada • Chậm vừa, rõ chữ' },
  { regex: /microsoft\s+natasha\b.*natural|microsoft\s+william\b.*natural/i, score: 87, tag: 'Úc • Tự nhiên, rõ ràng' },
  { regex: /microsoft\s+luna\b.*natural|microsoft\s+wayne\b.*natural/i, score: 86, tag: 'Singapore • Gần gũi Châu Á' },
  { regex: /google\s+us\s+english/i, score: 90, tag: 'Mỹ • Phổ biến, rất dễ nghe' },
  { regex: /google\s+uk\s+english\s+female/i, score: 89, tag: 'Anh • Nữ chuẩn IELTS' },
  { regex: /google\s+uk\s+english\s+male/i, score: 88, tag: 'Anh • Nam chuẩn học thuật' },
  { regex: /\bsamantha\b/i, score: 88, tag: 'Mỹ • Rõ âm, dễ học' },
  { regex: /\bdaniel\b/i, score: 86, tag: 'Anh • Nam chuẩn IELTS' },
  { regex: /\bkaren\b/i, score: 82, tag: 'Úc • Rõ ràng' },
  { regex: /natural|neural|online/i, score: 80, tag: 'Giọng tự nhiên' },
  { regex: /microsoft\s+zira/i, score: 70, tag: 'Mỹ • Windows chuẩn, rõ từng từ' },
  { regex: /microsoft\s+david/i, score: 68, tag: 'Mỹ • Nam Windows, dễ nghe' },
  { regex: /microsoft\s+hazel/i, score: 66, tag: 'Anh • Nữ Windows' },
  { regex: /microsoft\s+george/i, score: 65, tag: 'Anh • Nam Windows' },
  { regex: /microsoft\s+mark/i, score: 64, tag: 'Mỹ • Nam Windows' }
];

let speechConfig = {
  getApiKey: () => ''
};

let activeAudio = null;
let activeAbortController = null;
let activeHighlightTimer = null;
const ttsAudioCache = new Map();
const MAX_TTS_CACHE = 40;

export function configureSpeech(config = {}) {
  speechConfig = { ...speechConfig, ...config };
}

export function isSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

function scoreBrowserVoice(voice) {
  for (const p of RECOMMENDED_VOICE_PATTERNS) {
    if (p.regex.test(voice.name)) {
      return { score: p.score, tag: p.tag, recommended: p.score >= 70 };
    }
  }
  const isUSorGB = /^en[-_](US|GB)$/i.test(voice.lang);
  return { score: isUSorGB ? 50 : 30, tag: '', recommended: false };
}

export function getEnglishVoices() {
  if (!('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  const english = all.filter(v => /^en[-_]/i.test(v.lang));
  return english.length > 0 ? english : all;
}

export function getRankedEnglishVoices(preferredLang = '') {
  const voices = getEnglishVoices();
  const pref = preferredLang.toLowerCase();
  return voices
    .map(voice => {
      const meta = scoreBrowserVoice(voice);
      const langBoost = pref && voice.lang.toLowerCase() === pref ? 15 : 0;
      return {
        voice,
        name: voice.name,
        lang: voice.lang,
        tag: meta.tag,
        recommended: meta.recommended,
        sortScore: meta.score + langBoost
      };
    })
    .sort((a, b) => b.sortScore - a.sortScore || a.name.localeCompare(b.name));
}

export function buildVoiceSelectOptionsHtml(selectedVoice = '', preferredLang = 'en-US', hasGeminiKey = false) {
  const escAttr = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const ranked = getRankedEnglishVoices(preferredLang);
  const recommended = ranked.filter(r => r.recommended);
  const others = ranked.filter(r => !r.recommended);

  const parts = [
    `<option value="" ${!selectedVoice ? 'selected' : ''}>Tự động chọn giọng dễ nghe nhất (${escAttr(preferredLang)})</option>`
  ];

  if (recommended.length > 0) {
    parts.push(`<optgroup label="★ Khuyên dùng cho người Việt (Miễn phí trên máy)">`);
    for (const r of recommended) {
      const label = r.tag ? `${r.name} — ${r.tag}` : `${r.name} (${r.lang})`;
      parts.push(`<option value="${escAttr(r.name)}" ${r.name === selectedVoice ? 'selected' : ''}>${escAttr(label)}</option>`);
    }
    parts.push(`</optgroup>`);
  }

  parts.push(`<optgroup label="✨ Giọng AI Studio rõ âm (Gemini 3.8 TTS${hasGeminiKey ? '' : ' • Cần API Key'})">`);
  for (const g of GEMINI_TTS_VOICES) {
    const val = `gemini:${g.id}`;
    parts.push(`<option value="${escAttr(val)}" ${val === selectedVoice ? 'selected' : ''}>${escAttr(`${g.name} — ${g.note}`)}</option>`);
  }
  parts.push(`</optgroup>`);

  if (others.length > 0) {
    parts.push(`<optgroup label="Giọng tiếng Anh khác trên thiết bị">`);
    for (const r of others) {
      parts.push(`<option value="${escAttr(r.name)}" ${r.name === selectedVoice ? 'selected' : ''}>${escAttr(`${r.name} (${r.lang})`)}</option>`);
    }
    parts.push(`</optgroup>`);
  }

  return parts.join('');
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeHighlightTimer) {
    window.clearInterval(activeHighlightTimer);
    activeHighlightTimer = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
}

function speakWithBrowser(text, { lang = 'en-US', rate = 0.95, voiceName = '', onBoundary = null, onEnd = null, onError = null }) {
  if (!('speechSynthesis' in window)) {
    onError?.(new Error('Trình duyệt không hỗ trợ Speech Synthesis.'));
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  utter.rate = rate;

  const ranked = getRankedEnglishVoices(lang);
  const exact = voiceName && !voiceName.startsWith('gemini:')
    ? ranked.find(r => r.name === voiceName)?.voice
    : null;
  const bestForLang = ranked.find(r => r.lang.toLowerCase() === lang.toLowerCase())?.voice;
  const chosen = exact || bestForLang || ranked[0]?.voice;
  if (chosen) {
    utter.voice = chosen;
    utter.lang = chosen.lang || lang;
  }

  if (onBoundary) {
    utter.onboundary = (e) => {
      if (e.name === 'word' || typeof e.charIndex === 'number') {
        onBoundary(e.charIndex);
      }
    };
  }
  if (onEnd) utter.onend = () => onEnd();
  if (onError) utter.onerror = (e) => onError(e);

  window.speechSynthesis.speak(utter);
}

function extractAudioBase64(data) {
  if (Array.isArray(data?.steps)) {
    for (let i = data.steps.length - 1; i >= 0; i--) {
      const step = data.steps[i];
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (let j = step.content.length - 1; j >= 0; j--) {
          const part = step.content[j];
          if (part?.type === 'audio' && typeof part.data === 'string') {
            return { data: part.data, mimeType: part.mime_type || 'audio/wav' };
          }
        }
      }
    }
  }
  if (Array.isArray(data?.outputs)) {
    for (let i = data.outputs.length - 1; i >= 0; i--) {
      const out = data.outputs[i];
      if (out?.type === 'audio' && typeof out.data === 'string') {
        return { data: out.data, mimeType: out.mime_type || 'audio/wav' };
      }
    }
  }
  return null;
}

function base64ToBlobUrl(b64, mimeType = 'audio/wav') {
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

function getWordOffsets(text) {
  const offsets = [];
  const regex = /\S+/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    offsets.push(match.index);
  }
  return offsets;
}

async function speakWithGeminiTTS(text, options) {
  const {
    lang = 'en-US',
    rate = 0.95,
    voiceName = 'gemini:Erinome',
    apiKey = '',
    onBoundary = null,
    onEnd = null,
    onError = null
  } = options;

  const key = (apiKey || speechConfig.getApiKey?.() || '').trim();
  const voiceId = voiceName.replace(/^gemini:/, '') || 'Erinome';
  const voiceMeta = GEMINI_TTS_VOICES.find(v => v.id === voiceId) || GEMINI_TTS_VOICES[0];
  const accentMeta = ENGLISH_ACCENTS.find(a => a.code.toLowerCase() === lang.toLowerCase()) || ENGLISH_ACCENTS[0];

  if (!key) {
    speakWithBrowser(text, { ...options, voiceName: '' });
    return;
  }

  const cacheKey = `${voiceId}|${accentMeta.code}|${text}`;
  let audioUrl = ttsAudioCache.get(cacheKey);

  if (!audioUrl) {
    const controller = new AbortController();
    activeAbortController = controller;
    try {
      const res = await fetch(GEMINI_TTS_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify({
          model: GEMINI_TTS_MODEL,
          store: false,
          input: [{
            type: 'user_input',
            content: [{
              type: 'text',
              text,
              annotations: [{
                type: 'speech_metadata',
                style: `${voiceMeta.style}, ${accentMeta.ttsAccent}`
              }]
            }]
          }],
          response_format: {
            type: 'audio',
            mime_type: 'audio/wav'
          },
          generation_config: {
            speech_config: [{ voice: voiceId }]
          }
        })
      });

      if (!res.ok) {
        throw new Error(`Gemini TTS HTTP ${res.status}`);
      }
      const json = await res.json();
      const audioPart = extractAudioBase64(json);
      if (!audioPart?.data) {
        throw new Error('Không nhận được dữ liệu âm thanh từ Gemini TTS.');
      }
      audioUrl = base64ToBlobUrl(audioPart.data, audioPart.mimeType);
      if (ttsAudioCache.size >= MAX_TTS_CACHE) {
        const oldestKey = ttsAudioCache.keys().next().value;
        URL.revokeObjectURL(ttsAudioCache.get(oldestKey));
        ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, audioUrl);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.warn('Gemini TTS fallback to browser voice:', err);
      speakWithBrowser(text, { ...options, voiceName: '' });
      return;
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  }

  const audio = new Audio(audioUrl);
  audio.playbackRate = Math.min(2, Math.max(0.5, Number(rate) || 0.95));
  activeAudio = audio;

  const offsets = onBoundary ? getWordOffsets(text) : [];
  if (onBoundary && offsets.length > 0) {
    activeHighlightTimer = window.setInterval(() => {
      if (!activeAudio || !activeAudio.duration || activeAudio.paused) return;
      const ratio = Math.min(0.999, Math.max(0, activeAudio.currentTime / activeAudio.duration));
      const idx = Math.min(offsets.length - 1, Math.floor(ratio * offsets.length));
      onBoundary(offsets[idx]);
    }, 120);
  }

  audio.onended = () => {
    if (activeHighlightTimer) {
      window.clearInterval(activeHighlightTimer);
      activeHighlightTimer = null;
    }
    if (activeAudio === audio) activeAudio = null;
    onEnd?.();
  };

  audio.onerror = (e) => {
    if (activeHighlightTimer) {
      window.clearInterval(activeHighlightTimer);
      activeHighlightTimer = null;
    }
    if (activeAudio === audio) activeAudio = null;
    onError?.(e);
  };

  try {
    await audio.play();
  } catch (err) {
    if (activeAudio === audio) activeAudio = null;
    speakWithBrowser(text, { ...options, voiceName: '' });
  }
}

export function speakText(text, options = {}) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return;
  stopSpeaking();

  if (options.voiceName && options.voiceName.startsWith('gemini:')) {
    speakWithGeminiTTS(cleanText, options);
    return;
  }

  speakWithBrowser(cleanText, options);
}

export class VoiceSession {
  constructor({ lang = 'en-US', onTranscript, onStateChange, onError, onAudioReady, canvas = null }) {
    this.lang = lang;
    this.onTranscript = onTranscript;
    this.onStateChange = onStateChange;
    this.onError = onError;
    this.onAudioReady = onAudioReady;
    this.canvas = canvas;

    this.recognition = null;
    this.mediaStream = null;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.audioContext = null;
    this.analyser = null;
    this.rafId = null;
    this.active = false;
    this.finalTranscript = '';
  }

  async start() {
    if (!isSpeechRecognitionSupported()) {
      this.onError?.('Trình duyệt này chưa hỗ trợ Web Speech Recognition. Vui lòng mở bằng Google Chrome hoặc Microsoft Edge.');
      return false;
    }

    stopSpeaking();
    this.active = true;
    this.finalTranscript = '';
    this.audioChunks = [];

    // Start microphone stream for waveform & self-recording playback
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this._setupWaveform(this.mediaStream);
        this._setupRecorder(this.mediaStream);
      }
    } catch (err) {
      this.active = false;
      this.onError?.('Không thể truy cập Microphone. Hãy cấp quyền Micro cho localhost trên thanh địa chỉ trình duyệt.');
      return false;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          this.finalTranscript += `${res[0].transcript.trim()} `;
        } else {
          interim += res[0].transcript;
        }
      }
      const combined = `${this.finalTranscript}${interim}`.trim();
      this.onTranscript?.(combined, false);
    };

    rec.onerror = (event) => {
      if (event.error === 'no-speech') return;
      if (event.error === 'not-allowed') {
        this.onError?.('Quyền Microphone bị từ chối. Nhấn biểu tượng ổ khóa trên thanh địa chỉ để cho phép Micro.');
        this.stop();
      } else if (event.error === 'network') {
        this.onError?.('Lỗi kết nối dịch vụ nhận diện giọng nói của trình duyệt. Kiểm tra mạng Internet rồi thử lại.');
      }
    };

    rec.onend = () => {
      // Chrome stops continuous recognition after pauses; auto-restart while active
      if (this.active) {
        try {
          rec.start();
        } catch {
          // ignore already-started race
        }
      }
    };

    this.recognition = rec;
    try {
      rec.start();
      this.onStateChange?.(true);
      return true;
    } catch {
      this.stop();
      this.onError?.('Không thể khởi chạy nhận diện giọng nói. Vui lòng thử lại.');
      return false;
    }
  }

  stop() {
    if (!this.active && !this.recognition) return;
    this.active = false;

    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onend = null;
      try { rec.stop(); } catch { /* noop */ }
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try { this.mediaRecorder.stop(); } catch { /* noop */ }
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.audioContext) {
      try { this.audioContext.close(); } catch { /* noop */ }
      this.audioContext = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }

    this._clearCanvas();
    this.onStateChange?.(false);
    this.onTranscript?.(this.finalTranscript.trim(), true);
  }

  _setupRecorder(stream) {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.audioChunks.push(e.data);
      };
      recorder.onstop = () => {
        if (this.audioChunks.length > 0) {
          const blob = new Blob(this.audioChunks, { type: recorder.mimeType || 'audio/webm' });
          const url = URL.createObjectURL(blob);
          this.onAudioReady?.(url);
        }
      };
      recorder.start();
      this.mediaRecorder = recorder;
    } catch {
      // MediaRecorder optional
    }
  }

  _setupWaveform(stream) {
    if (!this.canvas) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      const ctx = this.canvas.getContext('2d');

      const draw = () => {
        if (!this.active || !this.analyser || !ctx) return;
        this.rafId = requestAnimationFrame(draw);
        this.analyser.getByteFrequencyData(dataArray);

        const w = this.canvas.width;
        const h = this.canvas.height;
        ctx.clearRect(0, 0, w, h);

        const barCount = 24;
        const gap = 4;
        const barW = Math.max(3, (w - gap * (barCount - 1)) / barCount);

        const styles = getComputedStyle(document.documentElement);
        const wavePeak = styles.getPropertyValue('--wave-peak').trim() || '#163A7A';
        const waveBase = styles.getPropertyValue('--wave-base').trim() || '#60A5FA';

        for (let i = 0; i < barCount; i++) {
          const val = dataArray[i] || 0;
          const barH = Math.max(4, (val / 255) * (h - 4));
          const x = i * (barW + gap);
          const y = (h - barH) / 2;
          ctx.fillStyle = val > 130 ? wavePeak : waveBase;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, 3);
          ctx.fill();
        }
      };
      draw();
    } catch {
      // waveform optional
    }
  }

  _clearCanvas() {
    if (!this.canvas) return;
    const ctx = this.canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
