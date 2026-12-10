# Design & Architecture Plan — OratorLab (Thesis Speech Studio)

## 1. Visual Identity & Palette (Navy Blue Lectern)
- `--navy-deep: #0B1B3A` — Primary navigation lectern, authoritative headers
- `--navy-primary: #14326B` — Primary action buttons, active tabs, audio accents
- `--navy-hover: #1D438A` — Interactive hover states
- `--navy-soft: #EBF1FA` — Soft selection surfaces, active sentence band
- `--canvas: #F5F8FC` — Calm reading studio background
- `--surface: #FFFFFF` — Primary teleprompter & dialogue paper stage
- Semantic Pronunciation Feedback (paired with icons & underline patterns, never color-only):
  - Matched: `#0F766E` (Teal)
  - Approximate: `#B45309` (Amber)
  - Missed / Retry: `#BE123C` (Rose)

## 2. Typography
- UI & Headings: `Be Vietnam Pro` (full Vietnamese diacritic precision + crisp geometric clarity)
- Academic Reading Mode (optional Serif): `Lora`
- IPA Phonetics & Live Metrics (`tabular-nums`): `JetBrains Mono`

## 3. Core Modules
1. **Luyện Thuyết Trình (Practice Studio)**: Slide navigation, clickable word-by-word inspection, Interlinear word-by-word gloss toggle (`<ruby>`), realtime Web Speech pronunciation alignment, live waveform, WPM pacing meter, audio self-recording & playback, TTS shadowing.
2. **Đối Thoại & Phản Biện (Q&A Defense)**:
   - Free Mode: Committee asks from customizable Q&A script via TTS, student answers via mic, scored on key academic terms & pronunciation.
   - AI Examiner Mode (optional Gemini API Key): Dynamic thesis-aware defense questions, spoken answer critique, and follow-up probing.
3. **Thư Viện & Quản Lý Nội Dung**: Add/edit/delete presentations (with smart paragraph-to-slide splitting) & Q&A sets, Difficult Words drill bank, JSON Import/Export.

## 4. Accessibility & Modern Web Standards
- Native `<dialog>` modals with `overscroll-behavior: contain`
- All clickable words rendered as real `<button>` elements with keyboard navigation and `:focus-visible` rings
- Explicit CSS transitions (no `transition: all`) and full `prefers-reduced-motion` support
- Zero external build dependencies; served via lightweight local PowerShell HTTP server (`localhost:8787`) so Chrome/Edge grants stable Microphone permissions
