const canvas = document.querySelector('#fieldCanvas');
const context2d = canvas.getContext('2d');
const state = {
  audioContext: null,
  analyser: null,
  data: new Uint8Array(32),
  nodes: [],
  stream: null,
  mediaElementSource: null,
  inputType: 'idle',
  mode: 'field',
  palette: 'aurora',
  sensitivity: 1.2,
  smoothing: .82,
  trail: .12,
  startedAt: null,
  sessionPeak: 0,
  frames: 0,
  fpsStarted: performance.now()
};

const palettes = {
  aurora:['#6dfbd2','#9d79ff','#ff6bb0'],
  ember:['#ffd35c','#ff754d','#b6285e'],
  ice:['#e5fbff','#5bd4ff','#3850dd'],
  mono:['#ffffff','#8d949c','#3a4149']
};

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * scale));
  canvas.height = Math.max(1, Math.floor(rect.height * scale));
  context2d.setTransform(scale, 0, 0, scale, 0, 0);
}

function ensureAudio() {
  if (state.audioContext) return state.audioContext;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error('Web Audio is not supported by this browser.');
  state.audioContext = new AudioContext();
  state.analyser = state.audioContext.createAnalyser();
  state.analyser.fftSize = 64;
  state.analyser.smoothingTimeConstant = state.smoothing;
  state.data = new Uint8Array(state.analyser.frequencyBinCount);
  return state.audioContext;
}

async function stopInput(save) {
  state.nodes.forEach(node => {
    try { if (node.stop) node.stop(); } catch {}
    try { node.disconnect(); } catch {}
  });
  state.nodes = [];
  if (state.stream) {
    state.stream.getTracks().forEach(track => track.stop());
    state.stream = null;
  }
  const audio = document.querySelector('#fileAudio');
  audio.pause();
  try { if (state.analyser) state.analyser.disconnect(); } catch {}
  if (save && state.startedAt) await saveSession();
  state.startedAt = null;
  state.inputType = 'idle';
  setSignalStatus('Signal idle', false);
}

function connectAudible() {
  state.analyser.connect(state.audioContext.destination);
}

function setSignalStatus(label, live) {
  const status = document.querySelector('#signalStatus');
  status.classList.toggle('live', live);
  status.innerHTML = '<i></i> ' + escapeHtml(label);
  document.querySelectorAll('[data-input]').forEach(button => button.classList.toggle('active', button.dataset.input === state.inputType));
  document.querySelector('#centerStart').classList.toggle('hidden', live);
}

function beginSession(inputType) {
  state.inputType = inputType;
  state.startedAt = Date.now();
  state.sessionPeak = 0;
  setSignalStatus(inputType + ' signal live', true);
}

async function startDemo() {
  await stopInput(true);
  const audioContext = ensureAudio();
  await audioContext.resume();
  const master = audioContext.createGain();
  master.gain.value = .045;
  const compressor = audioContext.createDynamicsCompressor();
  master.connect(compressor);
  compressor.connect(state.analyser);
  connectAudible();

  [55, 110, 220].forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = index === 0 ? 'sine' : index === 1 ? 'triangle' : 'sawtooth';
    oscillator.frequency.value = frequency;
    gain.gain.value = index === 0 ? .9 : .35;
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start();
    state.nodes.push(oscillator, gain);
  });

  const lfo = audioContext.createOscillator();
  const lfoGain = audioContext.createGain();
  lfo.frequency.value = .85;
  lfoGain.gain.value = .028;
  lfo.connect(lfoGain);
  lfoGain.connect(master.gain);
  lfo.start();
  state.nodes.push(lfo, lfoGain, master, compressor);
  beginSession('demo');
}

async function startMicrophone() {
  await stopInput(true);
  const audioContext = ensureAudio();
  await audioContext.resume();
  state.stream = await navigator.mediaDevices.getUserMedia({audio:true});
  const source = audioContext.createMediaStreamSource(state.stream);
  source.connect(state.analyser);
  state.nodes.push(source);
  beginSession('microphone');
}

async function startFile(file) {
  await stopInput(true);
  const audioContext = ensureAudio();
  await audioContext.resume();
  const audio = document.querySelector('#fileAudio');
  audio.src = URL.createObjectURL(file);
  if (!state.mediaElementSource) state.mediaElementSource = audioContext.createMediaElementSource(audio);
  state.mediaElementSource.connect(state.analyser);
  connectAudible();
  state.nodes.push(state.mediaElementSource);
  await audio.play();
  beginSession('file');
}

async function saveSession() {
  const durationSeconds = Math.max(0, Math.round((Date.now() - state.startedAt) / 1000));
  await fetch('/api/sessions', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({inputType:state.inputType, mode:state.mode, durationSeconds, peakLevel:Number(state.sessionPeak.toFixed(3))})
  });
  loadSessions();
}

function measureSignal() {
  if (state.analyser) state.analyser.getByteFrequencyData(state.data); else state.data.fill(0);
  const values = Array.from(state.data, value => Math.min(1, value / 255 * state.sensitivity));
  const peak = Math.max(...values);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const dominantIndex = values.indexOf(peak);
  const dominantHz = state.audioContext ? Math.round(dominantIndex * state.audioContext.sampleRate / 64) : 0;
  state.sessionPeak = Math.max(state.sessionPeak, peak);
  document.querySelector('#peak').textContent = peak.toFixed(2);
  document.querySelector('#energy').textContent = Math.round(average * 100) + '%';
  document.querySelector('#dominant').textContent = dominantHz ? dominantHz + ' Hz' : '— Hz';
  return values;
}

function gradient(width, height) {
  const colors = palettes[state.palette];
  const value = context2d.createLinearGradient(0, 0, width, height);
  value.addColorStop(0, colors[0]);
  value.addColorStop(.5, colors[1]);
  value.addColorStop(1, colors[2]);
  return value;
}

function drawBars(values, width, height) {
  const gap = 3;
  const barWidth = (width - gap * (values.length - 1)) / values.length;
  context2d.fillStyle = gradient(width, 0);
  values.forEach((value, index) => {
    const barHeight = Math.max(2, value * height * .72);
    context2d.fillRect(index * (barWidth + gap), (height - barHeight) / 2, barWidth, barHeight);
  });
}

function drawRadial(values, width, height, time) {
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = Math.min(width, height) * .18;
  context2d.save();
  context2d.translate(centerX, centerY);
  context2d.rotate(time * .00008);
  context2d.strokeStyle = gradient(width, height);
  context2d.lineWidth = 2;
  values.forEach((value, index) => {
    const angle = index / values.length * Math.PI * 2;
    const length = radius + value * Math.min(width, height) * .28;
    context2d.beginPath();
    context2d.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    context2d.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
    context2d.stroke();
  });
  context2d.beginPath();
  context2d.arc(0, 0, radius * (1 + values[1] * .25), 0, Math.PI * 2);
  context2d.stroke();
  context2d.restore();
}

function drawField(values, width, height, time) {
  context2d.strokeStyle = gradient(width, height);
  context2d.lineWidth = 1.4;
  for (let row = 0; row < 9; row++) {
    const baseline = height * (.16 + row * .085);
    context2d.globalAlpha = .28 + row * .075;
    context2d.beginPath();
    values.forEach((value, index) => {
      const x = index / (values.length - 1) * width;
      const phase = Math.sin((index * .62) + (row * .8) + time * .0014);
      const y = baseline + phase * value * 54 + (value - .2) * (row - 4) * 5;
      if (index === 0) context2d.moveTo(x, y); else context2d.lineTo(x, y);
    });
    context2d.stroke();
  }
  context2d.globalAlpha = 1;
}

function animate(time) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  context2d.fillStyle = 'rgba(5,7,10,' + state.trail + ')';
  context2d.fillRect(0, 0, width, height);
  const values = measureSignal();
  if (state.mode === 'bars') drawBars(values, width, height);
  else if (state.mode === 'radial') drawRadial(values, width, height, time);
  else drawField(values, width, height, time);

  state.frames++;
  if (time - state.fpsStarted >= 1000) {
    document.querySelector('#fps').textContent = state.frames + ' FPS';
    state.frames = 0;
    state.fpsStarted = time;
  }
  requestAnimationFrame(animate);
}

function bindRange(id, property, format) {
  const input = document.querySelector('#' + id);
  const output = document.querySelector('#' + id + 'Output');
  input.addEventListener('input', () => {
    state[property] = Number(input.value);
    output.textContent = format(state[property]);
    if (property === 'smoothing' && state.analyser) state.analyser.smoothingTimeConstant = state.smoothing;
  });
}

function applyPreset(preset) {
  state.mode = preset.mode;
  state.palette = preset.palette;
  state.sensitivity = preset.sensitivity;
  state.smoothing = preset.smoothing;
  state.trail = preset.trail;
  ['sensitivity','smoothing','trail'].forEach(id => {
    document.querySelector('#' + id).value = state[id];
    document.querySelector('#' + id).dispatchEvent(new Event('input'));
  });
  document.querySelectorAll('[data-mode]').forEach(button => button.classList.toggle('active', button.dataset.mode === state.mode));
  document.querySelectorAll('[data-palette]').forEach(button => button.classList.toggle('active', button.dataset.palette === state.palette));
  document.querySelector('#modeOutput').textContent = state.mode.toUpperCase();
  document.querySelector('#paletteOutput').textContent = state.palette.toUpperCase();
  document.querySelector('#canvasMode').textContent = state.palette.toUpperCase() + ' ' + state.mode.toUpperCase();
}

async function loadPresets() {
  const presets = await fetch('/api/presets').then(response => response.json());
  const target = document.querySelector('#presetList');
  target.innerHTML = presets.map(preset =>
    '<button class="preset" data-preset="' + preset.id + '"><b>' + escapeHtml(preset.name) + '</b><span>' + escapeHtml(preset.palette) + ' · ' + escapeHtml(preset.mode) + ' · ' + preset.sensitivity.toFixed(2) + '×</span></button>'
  ).join('');
  target.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
    target.querySelectorAll('.preset').forEach(item => item.classList.toggle('active', item === button));
    applyPreset(presets.find(preset => preset.id === Number(button.dataset.preset)));
  }));
}

async function savePreset() {
  const message = document.querySelector('#saveMessage');
  const name = document.querySelector('#presetName').value.trim();
  message.textContent = '';
  const response = await fetch('/api/presets', {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name, mode:state.mode, palette:state.palette, sensitivity:state.sensitivity, smoothing:state.smoothing, trail:state.trail})
  });
  if (!response.ok) {
    const problem = await response.json();
    message.textContent = Object.values(problem.errors || {}).flat()[0] || 'Preset could not be saved.';
    return;
  }
  message.textContent = 'Preset saved.';
  document.querySelector('#presetName').value = '';
  loadPresets();
}

async function loadSessions() {
  const target = document.querySelector('#sessionRows');
  try {
    const sessions = await fetch('/api/sessions').then(response => response.json());
    target.innerHTML = sessions.length ? sessions.map(session =>
      '<div class="session-row"><code>#' + session.id + '</code><b>' + escapeHtml(session.inputType) + '</b><span>' + escapeHtml(session.mode) + ' geometry</span><span>' + session.durationSeconds + ' seconds</span><span>peak ' + session.peakLevel.toFixed(2) + '</span></div>'
    ).join('') : '<p class="muted">No sessions recorded yet.</p>';
  } catch {
    target.innerHTML = '<p class="muted">Session history is unavailable.</p>';
  }
}

document.querySelector('#demoButton').addEventListener('click', () => startDemo().catch(error => alert(error.message)));
document.querySelector('#centerStart').addEventListener('click', () => startDemo().catch(error => alert(error.message)));
document.querySelector('#micButton').addEventListener('click', () => startMicrophone().catch(error => alert('Microphone permission was not granted: ' + error.message)));
document.querySelector('#audioFile').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  document.querySelector('#fileName').textContent = file.name;
  startFile(file).catch(error => alert(error.message));
});
document.querySelector('#modeButtons').addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (!button) return;
  state.mode = button.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach(item => item.classList.toggle('active', item === button));
  document.querySelector('#modeOutput').textContent = state.mode.toUpperCase();
  document.querySelector('#canvasMode').textContent = state.palette.toUpperCase() + ' ' + state.mode.toUpperCase();
});
document.querySelector('#palettes').addEventListener('click', event => {
  const button = event.target.closest('[data-palette]');
  if (!button) return;
  state.palette = button.dataset.palette;
  document.querySelectorAll('[data-palette]').forEach(item => item.classList.toggle('active', item === button));
  document.querySelector('#paletteOutput').textContent = state.palette.toUpperCase();
  document.querySelector('#canvasMode').textContent = state.palette.toUpperCase() + ' ' + state.mode.toUpperCase();
});
document.querySelector('#savePreset').addEventListener('click', savePreset);
document.querySelector('#stopButton').addEventListener('click', () => stopInput(true));
bindRange('sensitivity', 'sensitivity', value => value.toFixed(2) + '×');
bindRange('smoothing', 'smoothing', value => value.toFixed(2));
bindRange('trail', 'trail', value => value.toFixed(2));
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
requestAnimationFrame(animate);
loadPresets();
loadSessions();
