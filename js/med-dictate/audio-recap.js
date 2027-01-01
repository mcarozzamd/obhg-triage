/* med-dictate/audio-recap.js — Opt-in "Brief Audio Recap (Beta · On-Device)" prototype.
 * Lazy-loaded ONLY when user taps the Audio Recap or Tune My Voice button.
 * 100% on-device: records a short 5–60s clip locally, runs quantized Moonshine/Whisper in-browser via
 * Transformers.js v3 (WebGPU with automatic WASM fallback), and feeds transcript through MedDictate.normalize().
 * v91: Fast (Tiny · ~45 MB) vs Accurate (Base · ~110 MB) persisted model toggle + shared transcribeBlob() for Voice Calibration.
 * Zero audio ever leaves the device. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(root);
  } else {
    root.MedDictateAudio = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const MODEL_PREF_KEY = 'med_dictate_audio_model_v1';
  const MODELS = {
    fast: {
      id: 'fast',
      label: 'Fast (Tiny · ~45 MB)',
      shortLabel: 'Fast · Tiny',
      modelId: 'onnx-community/moonshine-tiny-ONNX',
      fallbackModelId: 'Xenova/whisper-tiny.en',
      dtype: 'q4',
      fallbackDtype: 'q8'
    },
    accurate: {
      id: 'accurate',
      label: 'Accurate (Base · ~110 MB)',
      shortLabel: 'Accurate · Base',
      modelId: 'onnx-community/moonshine-base-ONNX',
      fallbackModelId: 'Xenova/whisper-base.en',
      dtype: 'q4',
      fallbackDtype: 'q8'
    }
  };
  const MODEL_ID = MODELS.fast.modelId;
  const FALLBACK_MODEL_ID = MODELS.fast.fallbackModelId;
  const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js';
  const MAX_SECONDS = 60;

  let memPref = 'fast';
  let asrPipeline = null;
  let loadedModelId = '';
  let loadedPref = '';
  let activeStream = null;
  let activeRecorder = null;
  let timerHandle = null;

  function getModelPref() {
    try {
      if (typeof localStorage !== 'undefined') {
        const v = localStorage.getItem(MODEL_PREF_KEY);
        if (v === 'accurate' || v === 'fast') return v;
      }
    } catch (_) {}
    return memPref;
  }

  function setModelPref(pref) {
    const clean = pref === 'accurate' ? 'accurate' : 'fast';
    memPref = clean;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(MODEL_PREF_KEY, clean);
    } catch (_) {}
    // Sync any open toggle groups on screen
    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-md-model-pref]').forEach(btn => {
        const on = btn.getAttribute('data-md-model-pref') === clean;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    return clean;
  }

  function getActiveModelConfig(pref) {
    return MODELS[pref === 'accurate' ? 'accurate' : 'fast'] || MODELS.fast;
  }

  function renderModelToggle(container, onChange) {
    if (!container) return;
    const cur = getModelPref();
    container.innerHTML =
      '<span class="md-model-lbl">Engine:</span>' +
      '<button type="button" class="md-model-btn' + (cur === 'fast' ? ' is-active' : '') + '" data-md-model-pref="fast" aria-pressed="' + (cur === 'fast') + '">Fast (Tiny · ~45 MB)</button>' +
      '<button type="button" class="md-model-btn' + (cur === 'accurate' ? ' is-active' : '') + '" data-md-model-pref="accurate" aria-pressed="' + (cur === 'accurate') + '">Accurate (Base · ~110 MB)</button>';
    container.querySelectorAll('[data-md-model-pref]').forEach(btn => {
      btn.onclick = () => {
        const next = setModelPref(btn.getAttribute('data-md-model-pref'));
        if (typeof onChange === 'function') onChange(next);
      };
    });
  }

  function stopStream() {
    if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      try { activeRecorder.stop(); } catch (_) {}
    }
    activeRecorder = null;
    if (activeStream) {
      activeStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
      activeStream = null;
    }
  }

  async function decodeTo16kMono(blob) {
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) throw new Error('This browser does not support Web Audio decoding.');
    const buf = await blob.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(buf);
      const targetRate = 16000;
      const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
      const OfflineCtx = root.OfflineAudioContext || root.webkitOfflineAudioContext;
      if (OfflineCtx) {
        const offline = new OfflineCtx(1, length, targetRate);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(offline.destination);
        src.start(0);
        const rendered = await offline.startRendering();
        return rendered.getChannelData(0);
      }
      const ch = decoded.getChannelData(0);
      const ratio = decoded.sampleRate / targetRate;
      const out = new Float32Array(length);
      for (let i = 0; i < length; i++) {
        const idx = Math.min(ch.length - 1, Math.floor(i * ratio));
        out[i] = ch[idx];
      }
      return out;
    } finally {
      try { await ctx.close(); } catch (_) {}
    }
  }

  function trimSilencePcm(pcm, sampleRate, opts) {
    sampleRate = sampleRate || 16000;
    opts = opts || {};
    const padMs = opts.padMs == null ? 250 : opts.padMs;
    if (!pcm || !pcm.length) return pcm;
    const frame = Math.max(1, Math.round(sampleRate * 0.02));
    const nFrames = Math.ceil(pcm.length / frame);
    const rms = new Float32Array(nFrames);
    for (let f = 0; f < nFrames; f++) {
      const a = f * frame, b = Math.min(pcm.length, a + frame);
      let sum = 0;
      for (let i = a; i < b; i++) sum += pcm[i] * pcm[i];
      rms[f] = Math.sqrt(sum / Math.max(1, b - a));
    }
    const sorted = Array.from(rms).sort((x, y) => x - y);
    const pct = q => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))))];
    const p95 = pct(0.95), noise = pct(0.10);
    if (p95 < 0.002) return pcm;
    const thr = Math.max(0.004, p95 * 0.08, noise * 2.5);
    let first = -1, last = -1;
    for (let f = 0; f < nFrames; f++) if (rms[f] >= thr) { if (first < 0) first = f; last = f; }
    if (first < 0) return pcm;
    const pad = Math.round(sampleRate * padMs / 1000);
    const start = Math.max(0, first * frame - pad);
    const end = Math.min(pcm.length, (last + 1) * frame + pad);
    if (start === 0 && end === pcm.length) return pcm;
    return pcm.slice(start, end);
  }

  function collapseLoops(text) {
    try {
      const md = root && root.MedDictate;
      if (md && typeof md.collapseRepetitionLoops === 'function') return md.collapseRepetitionLoops(text);
    } catch (_) {}
    return text;
  }

  function decodingOptions(modelId) {
    if (/whisper/i.test(String(modelId || ''))) return { repetition_penalty: 1.15, no_repeat_ngram_size: 4 };
    return {};
  }

  async function ensurePipeline(onProgress, prefOverride) {
    const pref = prefOverride || getModelPref();
    const cfg = getActiveModelConfig(pref);
    if (asrPipeline && loadedPref === cfg.id) return asrPipeline;

    onProgress && onProgress({ status: 'loading', pct: 5, text: 'Loading on-device ' + cfg.shortLabel + ' engine…' });
    const mod = await import(TRANSFORMERS_CDN);
    const { pipeline, env } = mod;
    if (env) {
      env.allowLocalModels = false;
      env.useBrowserCache = true;
    }
    const device = (typeof navigator !== 'undefined' && navigator.gpu) ? 'webgpu' : 'wasm';
    const progressCb = info => {
      if (!onProgress || !info) return;
      if (info.status === 'progress' && typeof info.progress === 'number') {
        onProgress({ status: 'downloading', pct: Math.round(info.progress), text: 'Downloading ' + cfg.shortLabel + ' (' + Math.round(info.progress) + '%)…' });
      } else if (info.status === 'ready') {
        onProgress({ status: 'ready', pct: 100, text: 'On-device model ready.' });
      }
    };

    const attempts = [
      { id: cfg.modelId, device: device, dtype: cfg.dtype, label: cfg.shortLabel },
      { id: cfg.fallbackModelId, device: 'wasm', dtype: cfg.fallbackDtype, label: cfg.id === 'accurate' ? 'Whisper Base (WASM)' : 'Whisper Tiny (WASM)' }
    ];
    if (cfg.id === 'accurate') {
      attempts.push({ id: MODELS.fast.modelId, device: device, dtype: MODELS.fast.dtype, label: 'Moonshine Tiny fallback' });
      attempts.push({ id: MODELS.fast.fallbackModelId, device: 'wasm', dtype: MODELS.fast.fallbackDtype, label: 'Whisper Tiny fallback' });
    }

    let lastErr = null;
    for (let i = 0; i < attempts.length; i++) {
      const a = attempts[i];
      if (i > 0) onProgress && onProgress({ status: 'loading', pct: 15, text: 'Falling back to ' + a.label + '…' });
      try {
        asrPipeline = await pipeline('automatic-speech-recognition', a.id, {
          device: a.device,
          dtype: a.dtype,
          progress_callback: progressCb
        });
        loadedModelId = a.id;
        loadedPref = cfg.id;
        return asrPipeline;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Could not initialize on-device speech engine.');
  }

  async function transcribeBlob(blob, onProgress) {
    onProgress && onProgress({ status: 'preparing', pct: 10, text: 'Preparing audio locally…' });
    const pcmRaw = await decodeTo16kMono(blob);
    const pcm = trimSilencePcm(pcmRaw, 16000);
    const pipe = await ensurePipeline(onProgress);
    onProgress && onProgress({ status: 'transcribing', pct: 85, text: 'Transcribing on-device…' });
    let out;
    const decOpts = decodingOptions(loadedModelId);
    try {
      out = Object.keys(decOpts).length ? await pipe(pcm, decOpts) : await pipe(pcm);
    } catch (_) {
      out = await pipe(pcm);
    }
    const rawText = collapseLoops((out && out.text ? String(out.text) : '').trim());
    onProgress && onProgress({ status: 'done', pct: 100, text: 'Done.' });
    return rawText;
  }

  function openModal(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return;
    let mask = document.getElementById('mdAudioMask');
    if (!mask) {
      mask = document.createElement('div');
      mask.id = 'mdAudioMask';
      mask.className = 'md-modal-mask';
      mask.setAttribute('role', 'dialog');
      mask.setAttribute('aria-modal', 'true');
      mask.setAttribute('aria-label', 'Brief Audio Recap (Beta · On-Device)');
      mask.innerHTML =
        '<div class="md-modal-card md-audio-card">' +
          '<div class="md-modal-head">' +
            '<h3>Brief Audio Recap <span class="md-beta-tag">Beta · On-Device</span></h3>' +
            '<button type="button" class="md-close" id="mdAudioClose" aria-label="Close">×</button>' +
          '</div>' +
          '<p class="md-modal-sub"><strong>100% on-device — audio never leaves your phone.</strong> First run downloads and caches the local speech model in your browser. Record a brief 5–60 second de-identified hallway recap (room, initials, clinical update).</p>' +
          '<div class="md-model-toggle" id="mdAudioModelToggle" role="group" aria-label="Speech model accuracy"></div>' +
          '<div class="md-audio-status" id="mdAudioStatus" role="status">Ready. Tap Start Recording to begin.</div>' +
          '<div class="md-progress-wrap" id="mdAudioProgWrap" hidden><div class="md-progress-bar" id="mdAudioProgBar"></div></div>' +
          '<div class="md-timer" id="mdAudioTimer">00:00 / 01:00</div>' +
          '<div class="md-audio-actions">' +
            '<button type="button" class="md-btn-primary" id="mdAudioStart">Start Recording</button>' +
            '<button type="button" class="md-btn-stop" id="mdAudioStop" hidden>Stop &amp; Transcribe</button>' +
            '<button type="button" class="md-btn-sec" id="mdAudioCancel">Cancel</button>' +
          '</div>' +
          '<p class="md-audio-fallback">Tip: Tap <strong>🎙️ Tune My Voice</strong> in Shift Hub to calibrate your Personal Dictionary in 60 seconds, or use your phone keyboard mic with the instant offline medical normalizer.</p>' +
        '</div>';
      document.body.appendChild(mask);
      mask.addEventListener('click', ev => { if (ev.target === mask) closeModal(); });
    }

    const modelToggle = mask.querySelector('#mdAudioModelToggle');
    const statusEl = mask.querySelector('#mdAudioStatus');
    const progWrap = mask.querySelector('#mdAudioProgWrap');
    const progBar = mask.querySelector('#mdAudioProgBar');
    const timerEl = mask.querySelector('#mdAudioTimer');
    const startBtn = mask.querySelector('#mdAudioStart');
    const stopBtn = mask.querySelector('#mdAudioStop');
    const cancelBtn = mask.querySelector('#mdAudioCancel');
    const closeBtn = mask.querySelector('#mdAudioClose');

    function setStatus(msg, isErr) {
      statusEl.textContent = msg;
      statusEl.className = 'md-audio-status' + (isErr ? ' is-err' : '');
    }
    function setProg(pct) {
      if (pct == null) { progWrap.hidden = true; return; }
      progWrap.hidden = false;
      progBar.style.width = Math.max(2, Math.min(100, pct)) + '%';
    }
    function fmtSec(sec) {
      const m = Math.floor(sec / 60), s = sec % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    function closeModal() {
      stopStream();
      mask.classList.remove('open');
      startBtn.hidden = false;
      startBtn.disabled = false;
      stopBtn.hidden = true;
      setProg(null);
      timerEl.textContent = '00:00 / 01:00';
    }

    renderModelToggle(modelToggle, next => {
      const cfg = getActiveModelConfig(next);
      setStatus('Model switched to ' + cfg.label + '. Ready to record.');
    });

    closeBtn.onclick = closeModal;
    cancelBtn.onclick = closeModal;

    let chunks = [];
    let cancelled = false;

    async function runBlob(blob) {
      if (cancelled) return;
      startBtn.hidden = true;
      stopBtn.hidden = true;
      try {
        const rawText = await transcribeBlob(blob, info => {
          if (info && info.text) setStatus(info.text);
          if (info && typeof info.pct === 'number') setProg(info.pct);
        });
        if (cancelled) return;
        if (!rawText) {
          setStatus('No speech detected. Try speaking closer to the mic, or use your keyboard mic.', true);
          startBtn.hidden = false;
          setProg(null);
          return;
        }
        setProg(100);
        closeModal();
        if (typeof opts.onTranscript === 'function') opts.onTranscript(rawText);
      } catch (err) {
        setProg(null);
        startBtn.hidden = false;
        setStatus('On-device transcription unavailable (' + ((err && err.message) || err) + '). Use your phone keyboard mic — offline medical normalizer still works 100% locally.', true);
      }
    }

    startBtn.onclick = async () => {
      cancelled = false;
      chunks = [];
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('Microphone API is not available in this browser context. Use your keyboard mic instead — offline medical normalizer is active.', true);
        return;
      }
      try {
        setStatus('Requesting microphone permission…');
        activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported)
          ? (['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '')
          : '';
        activeRecorder = mime ? new MediaRecorder(activeStream, { mimeType: mime }) : new MediaRecorder(activeStream);
        activeRecorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        activeRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: (activeRecorder && activeRecorder.mimeType) || 'audio/webm' });
          stopStream();
          if (!cancelled && blob.size > 0) runBlob(blob);
        };
        activeRecorder.start();
        startBtn.hidden = true;
        stopBtn.hidden = false;
        setStatus('Recording on-device… speak your brief recap, then tap Stop & Transcribe.');
        let elapsed = 0;
        timerEl.textContent = '00:00 / 01:00';
        timerHandle = setInterval(() => {
          elapsed++;
          timerEl.textContent = fmtSec(elapsed) + ' / 01:00';
          if (elapsed >= MAX_SECONDS && activeRecorder && activeRecorder.state === 'recording') {
            activeRecorder.stop();
          }
        }, 1000);
      } catch (err) {
        stopStream();
        const name = err && err.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('Microphone permission was denied. Allow mic access in Safari settings, or use your keyboard mic with the instant offline medical normalizer.', true);
        } else {
          setStatus('Could not start recording (' + ((err && err.message) || name || 'mic unavailable') + '). Keyboard dictation with the offline normalizer is ready right now.', true);
        }
      }
    };

    stopBtn.onclick = () => {
      if (activeRecorder && activeRecorder.state === 'recording') {
        activeRecorder.stop();
      }
    };

    const cfg = getActiveModelConfig(getModelPref());
    setStatus('Ready (' + cfg.shortLabel + '). Tap Start Recording for a 5–60s on-device recap.');
    setProg(null);
    timerEl.textContent = '00:00 / 01:00';
    startBtn.hidden = false;
    startBtn.disabled = false;
    stopBtn.hidden = true;
    mask.classList.add('open');
  }

  return {
    open: openModal,
    MODELS: MODELS,
    modelId: MODEL_ID,
    fallbackModelId: FALLBACK_MODEL_ID,
    baseModelId: MODELS.accurate.modelId,
    baseFallbackModelId: MODELS.accurate.fallbackModelId,
    getModelPref: getModelPref,
    setModelPref: setModelPref,
    getActiveModelConfig: getActiveModelConfig,
    renderModelToggle: renderModelToggle,
    transcribeBlob: transcribeBlob,
    maxSeconds: MAX_SECONDS,
    trimSilence: trimSilencePcm,
    collapseLoops: collapseLoops,
    decodingOptions: decodingOptions
  };
}));
