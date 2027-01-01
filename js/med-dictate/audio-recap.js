/* med-dictate/audio-recap.js — Opt-in "Brief Audio Recap (Beta · On-Device)" prototype.
 * Lazy-loaded ONLY when user taps the Audio Recap button.
 * 100% on-device: records a short 5–60s clip locally, runs quantized Moonshine/Whisper in-browser via
 * Transformers.js v3 (WebGPU with automatic WASM fallback), and feeds transcript through MedDictate.normalize().
 * Zero audio ever leaves the device. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(root);
  } else {
    root.MedDictateAudio = factory(root);
  }
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  const MODEL_ID = 'onnx-community/moonshine-tiny-ONNX';
  const FALLBACK_MODEL_ID = 'Xenova/whisper-tiny.en';
  const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js';
  const MAX_SECONDS = 60;

  let asrPipeline = null;
  let loadedModelId = '';
  let activeStream = null;
  let activeRecorder = null;
  let timerHandle = null;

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
      // Manual linear resample fallback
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

  /* v89: trim leading/trailing silence (and quiet room noise) before on-device transcription.
     Moonshine/Whisper tiny hallucinate repeated phrases ("She's a doctoral and she's a doctoral ...")
     when the clip ends with silence while the user reaches for Stop. RMS energy gate over 20 ms frames,
     threshold = max(absolute floor, 8% of the 95th-percentile frame RMS, 2.5x the noise floor), ~250 ms padding. */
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
    if (p95 < 0.002) return pcm; // essentially silent clip: leave as is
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

  /* Anti-repetition decoding options, only for Whisper fallback (Moonshine uses a different decoder). */
  function decodingOptions(modelId) {
    if (/whisper/i.test(String(modelId || ''))) return { repetition_penalty: 1.15, no_repeat_ngram_size: 4 };
    return {};
  }

  async function ensurePipeline(onProgress) {
    if (asrPipeline) return asrPipeline;
    onProgress && onProgress({ status: 'loading', pct: 5, text: 'Loading on-device speech engine…' });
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
        onProgress({ status: 'downloading', pct: Math.round(info.progress), text: 'Downloading local model (' + Math.round(info.progress) + '%)…' });
      } else if (info.status === 'ready') {
        onProgress({ status: 'ready', pct: 100, text: 'On-device model ready.' });
      }
    };
    try {
      asrPipeline = await pipeline('automatic-speech-recognition', MODEL_ID, {
        device: device,
        dtype: 'q4',
        progress_callback: progressCb
      });
      loadedModelId = MODEL_ID;
    } catch (_) {
      onProgress && onProgress({ status: 'loading', pct: 15, text: 'Falling back to compact Whisper Tiny (WASM)…' });
      asrPipeline = await pipeline('automatic-speech-recognition', FALLBACK_MODEL_ID, {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: progressCb
      });
      loadedModelId = FALLBACK_MODEL_ID;
    }
    return asrPipeline;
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
          '<p class="md-modal-sub"><strong>100% on-device — audio never leaves your phone.</strong> First run downloads ~35–41 MB speech model and caches it locally in your browser. Record a brief 5–60 second de-identified hallway recap (room, initials, clinical update).</p>' +
          '<div class="md-audio-status" id="mdAudioStatus" role="status">Ready. Tap Start Recording to begin.</div>' +
          '<div class="md-progress-wrap" id="mdAudioProgWrap" hidden><div class="md-progress-bar" id="mdAudioProgBar"></div></div>' +
          '<div class="md-timer" id="mdAudioTimer">00:00 / 01:00</div>' +
          '<div class="md-audio-actions">' +
            '<button type="button" class="md-btn-primary" id="mdAudioStart">Start Recording</button>' +
            '<button type="button" class="md-btn-stop" id="mdAudioStop" hidden>Stop &amp; Transcribe</button>' +
            '<button type="button" class="md-btn-sec" id="mdAudioCancel">Cancel</button>' +
          '</div>' +
          '<p class="md-audio-fallback">Tip: If iOS Home Screen PWA blocks microphone access or you are offline before the first download, you can always use your phone keyboard mic with the instant offline medical normalizer.</p>' +
        '</div>';
      document.body.appendChild(mask);
      mask.addEventListener('click', ev => { if (ev.target === mask) closeModal(); });
    }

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

    closeBtn.onclick = closeModal;
    cancelBtn.onclick = closeModal;

    let chunks = [];
    let cancelled = false;

    async function transcribeBlob(blob) {
      if (cancelled) return;
      startBtn.hidden = true;
      stopBtn.hidden = true;
      try {
        setStatus('Preparing audio locally…');
        setProg(10);
        const pcmRaw = await decodeTo16kMono(blob);
        const pcm = trimSilencePcm(pcmRaw, 16000);
        const pipe = await ensurePipeline(info => {
          setStatus(info.text || 'Loading model…');
          if (typeof info.pct === 'number') setProg(info.pct);
        });
        setStatus('Transcribing on-device…');
        setProg(85);
        let out;
        const genOpts = decodingOptions(loadedModelId);
        try {
          out = Object.keys(genOpts).length ? await pipe(pcm, genOpts) : await pipe(pcm);
        } catch (_) {
          out = await pipe(pcm); // decoding option unsupported by this model/runtime
        }
        const transcript = collapseLoops(String((out && out.text) || '').trim()).trim();
        setProg(100);
        if (!transcript) {
          setStatus('No speech detected. Try speaking closer to the mic or use keyboard dictation.', true);
          startBtn.hidden = false;
          startBtn.disabled = false;
          return;
        }
        closeModal();
        if (typeof opts.onTranscript === 'function') {
          opts.onTranscript(transcript, { model: loadedModelId });
        }
      } catch (err) {
        const msg = (err && err.message) || String(err || 'Transcription failed');
        setStatus('On-device transcription could not complete (' + msg + '). You can still use your keyboard mic with the instant offline medical normalizer.', true);
        startBtn.hidden = false;
        startBtn.disabled = false;
        setProg(null);
      }
    }

    startBtn.onclick = async () => {
      cancelled = false;
      chunks = [];
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('Microphone access is unavailable in this browser context (some iOS Home Screen PWAs restrict getUserMedia). Open in Safari or use keyboard dictation.', true);
        return;
      }
      if (typeof root.MediaRecorder === 'undefined') {
        setStatus('MediaRecorder is unavailable in this browser. Use keyboard dictation with the offline medical normalizer.', true);
        return;
      }
      try {
        setStatus('Requesting microphone permission…');
        activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        activeRecorder = new root.MediaRecorder(activeStream);
        activeRecorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        activeRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: (activeRecorder && activeRecorder.mimeType) || 'audio/webm' });
          stopStream();
          if (!cancelled && blob.size > 0) transcribeBlob(blob);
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

    setStatus('Ready. Tap Start Recording for a 5–60s on-device recap.');
    setProg(null);
    timerEl.textContent = '00:00 / 01:00';
    startBtn.hidden = false;
    startBtn.disabled = false;
    stopBtn.hidden = true;
    mask.classList.add('open');
  }

  return {
    open: openModal,
    modelId: MODEL_ID,
    fallbackModelId: FALLBACK_MODEL_ID,
    maxSeconds: MAX_SECONDS,
    trimSilence: trimSilencePcm,
    collapseLoops: collapseLoops,
    decodingOptions: decodingOptions
  };
}));
