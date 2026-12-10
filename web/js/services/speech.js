// Unified Browser Speech Recognition, Speech Synthesis (TTS), Audio Recording & Waveform

export function isSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function getEnglishVoices() {
  if (!('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  const english = all.filter(v => /^en[-_]/i.test(v.lang));
  return english.length > 0 ? english : all;
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(text, options = {}) {
  if (!('speechSynthesis' in window)) return;
  const {
    lang = 'en-US',
    rate = 0.95,
    voiceName = '',
    onBoundary = null,
    onEnd = null,
    onError = null
  } = options;

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  utter.rate = rate;

  const voices = getEnglishVoices();
  const chosen = voices.find(v => v.name === voiceName)
    || voices.find(v => v.lang.toLowerCase() === lang.toLowerCase())
    || voices[0];
  if (chosen) utter.voice = chosen;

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
