/**
 * VIFUSOFT 3D Operational Hub — Voice Engine (Web Speech API)
 * Single clean state machine ('idle' | 'wake' | 'command') so wake-word listening
 * and push-to-talk command capture never collide on Chrome / Android / iOS.
 */

import { normalizeVN } from './config.js';

const SpeechRecognitionCtor =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null;

export class VoiceController {
  constructor({
    assistantName = 'Elon Musk',
    wakeEnabled = false,
    ttsEnabled = false,
    onWake = () => {},
    onInterim = () => {},
    onFinalCommand = () => {},
    onStateChange = () => {},
    onError = () => {},
    onWakeDisabled = () => {},
  } = {}) {
    this.assistantName = String(assistantName || 'Elon Musk').trim() || 'Elon Musk';
    this.wakeEnabled = Boolean(wakeEnabled);
    this.ttsEnabled = Boolean(ttsEnabled);
    this.onWake = onWake;
    this.onInterim = onInterim;
    this.onFinalCommand = onFinalCommand;
    this.onStateChange = onStateChange;
    this.onError = onError;
    this.onWakeDisabled = onWakeDisabled;

    this.mode = 'idle'; // 'idle' | 'wake' | 'command'
    this.recognition = null;
    this.restartTimer = null;
    this.activeApp = false;
    this.lastCommandFinal = '';
    this.disposed = false;
  }

  isSupported() {
    return Boolean(SpeechRecognitionCtor);
  }

  setAssistantName(name) {
    const clean = String(name || '').trim();
    if (clean) this.assistantName = clean;
  }

  setTtsEnabled(enabled) {
    this.ttsEnabled = Boolean(enabled);
  }

  setAppActive(active) {
    this.activeApp = Boolean(active);
    if (!this.activeApp) {
      this.stopAll();
    } else if (this.wakeEnabled && this.mode === 'idle') {
      this._startWakeLoop();
    }
  }

  setWakeEnabled(enabled) {
    this.wakeEnabled = Boolean(enabled);
    if (!this.isSupported() && this.wakeEnabled) {
      this.wakeEnabled = false;
      this.onError('Trình duyệt này chưa hỗ trợ nhận diện giọng nói (SpeechRecognition).');
      this.onWakeDisabled();
      return false;
    }
    if (this.wakeEnabled && this.activeApp && this.mode === 'idle') {
      this._startWakeLoop();
    } else if (!this.wakeEnabled && this.mode === 'wake') {
      this._stopRecognition();
      this._setMode('idle');
    }
    return this.wakeEnabled;
  }

  _setMode(next) {
    if (this.mode === next) return;
    this.mode = next;
    this.onStateChange(next);
  }

  _clearRestartTimer() {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  _stopRecognition() {
    this._clearRestartTimer();
    if (!this.recognition) return;
    const rec = this.recognition;
    this.recognition = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.abort();
    } catch {
      // Ignore abort errors on stopped sessions
    }
  }

  stopAll() {
    this._stopRecognition();
    this._setMode('idle');
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore TTS cancel issues
      }
    }
  }

  _buildWakeAliases() {
    const base = normalizeVN(this.assistantName).replace(/\s+/g, ' ').trim();
    const aliases = new Set();
    if (base) {
      aliases.add(base);
      aliases.add(`hey ${base}`);
      aliases.add(`chao ${base}`);
      aliases.add(`${base} oi`);
      const firstWord = base.split(' ')[0];
      if (firstWord && firstWord.length >= 3) {
        aliases.add(`hey ${firstWord}`);
        aliases.add(`${firstWord} oi`);
      }
    }
    // Common Vietnamese Speech-to-Text phonetic variants for "Elon Musk"
    if (base.includes('elon')) {
      [
        'elon musk',
        'hey elon musk',
        'elon musk oi',
        'hey elon',
        'elon oi',
        'elon',
        'i lon mat',
        'y lon mat',
        'e lon mat',
        'i lon',
      ].forEach((v) => aliases.add(v));
    }
    return Array.from(aliases).sort((a, b) => b.length - a.length);
  }

  _extractWakeCommand(rawTranscript) {
    const original = String(rawTranscript || '').trim();
    const norm = normalizeVN(original).replace(/[.,!?]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return { matched: false, remainder: '' };

    const aliases = this._buildWakeAliases();
    for (const alias of aliases) {
      const idx = norm.indexOf(alias);
      if (idx === -1) continue;
      // Extract trailing words from original string conservatively using matching word count
      const beforeWords = norm.slice(0, idx).trim() ? norm.slice(0, idx).trim().split(' ').length : 0;
      const aliasWords = alias.split(' ').length;
      const origWords = original.split(/\s+/).filter(Boolean);
      let remainder = origWords.slice(beforeWords + aliasWords).join(' ');
      remainder = remainder.replace(/^(ơi|oi|ạ|a|nhé|nhe|hãy|hay|cho|toi|tôi|anh|em)[,\s]*/i, '').trim();
      remainder = remainder.replace(/^[.,!?:;\-\s]+/, '').trim();
      return { matched: true, remainder };
    }
    return { matched: false, remainder: '' };
  }

  _startWakeLoop() {
    if (this.disposed || !this.activeApp || !this.wakeEnabled || !this.isSupported()) return;
    this._stopRecognition();
    this._setMode('wake');

    let rec;
    try {
      rec = new SpeechRecognitionCtor();
    } catch {
      this.wakeEnabled = false;
      this.onWakeDisabled();
      this._setMode('idle');
      return;
    }

    rec.lang = 'vi-VN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    this.recognition = rec;

    rec.onresult = (event) => {
      if (this.mode !== 'wake') return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (!res.isFinal) continue;
        const transcript = res[0]?.transcript || '';
        const { matched, remainder } = this._extractWakeCommand(transcript);
        if (matched) {
          this._stopRecognition();
          this._setMode('idle');
          this.onWake(remainder);
          return;
        }
      }
    };

    rec.onerror = (event) => {
      const code = event?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        this.wakeEnabled = false;
        this._stopRecognition();
        this._setMode('idle');
        this.onError('Trình duyệt chưa cấp quyền Micro.');
        this.onWakeDisabled();
      }
    };

    rec.onend = () => {
      if (this.recognition !== rec) return;
      this.recognition = null;
      if (!this.disposed && this.activeApp && this.wakeEnabled && this.mode === 'wake') {
        this._clearRestartTimer();
        this.restartTimer = setTimeout(() => {
          this._startWakeLoop();
        }, 420);
      } else if (this.mode === 'wake') {
        this._setMode('idle');
      }
    };

    try {
      rec.start();
    } catch {
      this.recognition = null;
      this._setMode('idle');
    }
  }

  startCommand() {
    if (!this.isSupported()) {
      this.onError('Trình duyệt này chưa hỗ trợ Micro. Bạn vẫn có thể gõ lệnh trực tiếp.');
      return false;
    }
    this._stopRecognition();
    this.lastCommandFinal = '';
    this._setMode('command');

    let rec;
    try {
      rec = new SpeechRecognitionCtor();
    } catch {
      this._setMode('idle');
      this.onError('Không khởi tạo được Micro trên trình duyệt này.');
      return false;
    }

    rec.lang = 'vi-VN';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this.recognition = rec;

    rec.onresult = (event) => {
      if (this.mode !== 'command') return;
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const t = res[0]?.transcript || '';
        if (res.isFinal) finalChunk += t;
        else interim += t;
      }
      if (finalChunk.trim()) {
        this.lastCommandFinal = `${this.lastCommandFinal} ${finalChunk}`.trim();
      }
      const display = `${this.lastCommandFinal} ${interim}`.trim();
      if (display) this.onInterim(display);
    };

    rec.onerror = (event) => {
      const code = event?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
        this.wakeEnabled = false;
        this.onError('Trình duyệt chưa cấp quyền Micro.');
        this.onWakeDisabled();
      } else if (code !== 'no-speech' && code !== 'aborted') {
        this.onError('Không nghe rõ lệnh giọng nói. Vui lòng thử lại.');
      }
    };

    rec.onend = () => {
      if (this.recognition !== rec) return;
      this.recognition = null;
      const captured = this.lastCommandFinal.trim();
      this.lastCommandFinal = '';
      this._setMode('idle');
      this.onInterim('');
      if (captured) {
        this.onFinalCommand(captured);
      }
      if (!this.disposed && this.activeApp && this.wakeEnabled && this.mode === 'idle') {
        this._clearRestartTimer();
        this.restartTimer = setTimeout(() => {
          this._startWakeLoop();
        }, 500);
      }
    };

    try {
      rec.start();
      return true;
    } catch {
      this.recognition = null;
      this._setMode('idle');
      this.onError('Không bật được Micro. Kiểm tra quyền trình duyệt và thử lại.');
      return false;
    }
  }

  stopCommand() {
    if (this.mode !== 'command') return;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        this._stopRecognition();
        this._setMode('idle');
      }
    } else {
      this._setMode('idle');
    }
  }

  speak(text) {
    if (!this.ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const cleaned = String(text || '')
      .replace(/[─━═•]+/g, ' ')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join('. ');
    if (!cleaned) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = 'vi-VN';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis playback failures
    }
  }

  dispose() {
    this.disposed = true;
    this.stopAll();
  }
}
