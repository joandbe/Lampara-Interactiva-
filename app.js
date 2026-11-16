(() => {
'use strict';

const particleCanvas = document.getElementById('particleCanvas');
const pCtx = particleCanvas.getContext('2d');
const chromaticCanvas = document.getElementById('chromaticCanvas');
const cCtx = chromaticCanvas.getContext('2d');

const btnToggleMic = document.getElementById('btnToggleMic');
const btnConnectSerial = document.getElementById('btnConnectSerial');
const btnRecalibrate = document.getElementById('btnRecalibrate');

const sliderThreshold = document.getElementById('sliderThreshold');
const lblThresholdVal = document.getElementById('lblThresholdVal');
const sliderPotSim = document.getElementById('sliderPotSim');
const btnToggleManual = document.getElementById('btnToggleManual');
const lblPotTitle = document.getElementById('lblPotTitle');

const selectTheme = document.getElementById('selectTheme');
const selectTransition = document.getElementById('selectTransition');
const selectPalette = document.getElementById('selectPalette');
const sliderSpeed = document.getElementById('sliderSpeed');
const lblSpeedVal = document.getElementById('lblSpeedVal');
const sliderBrightness = document.getElementById('sliderBrightness');
const lblBrightnessVal = document.getElementById('lblBrightnessVal');
const sliderSaturation = document.getElementById('sliderSaturation');
const lblSatVal = document.getElementById('lblSatVal');

const txtEmotion = document.getElementById('txtEmotion');
const txtGenre = document.getElementById('txtGenre');
const txtVolume = document.getElementById('txtVolume');
const txtColorRGB = document.getElementById('txtColorRGB');
const colorBox = document.getElementById('colorBox');

function checkThemeManagement() {
  const mode = selectTheme.value;
  let isDarkMode = false;
  if (mode === 'dark') isDarkMode = true;
  else if (mode === 'light') isDarkMode = false;
  else {
    const currentHour = new Date().getHours();
    isDarkMode = (currentHour >= 20 || currentHour < 7);
  }
  document.body.classList.toggle('dark-theme', isDarkMode);
}

selectTheme.addEventListener('change', checkThemeManagement);
setInterval(() => { if (selectTheme.value === 'auto') checkThemeManagement(); }, 60000);
checkThemeManagement();

const chromaticSectors = [
  { name: "Amarillo", hue: 60 },
  { name: "Verde amarillento", hue: 90 },
  { name: "Verde", hue: 120 },
  { name: "Turquesa", hue: 160 },
  { name: "Cían", hue: 180 },
  { name: "Azul oscuro", hue: 220 },
  { name: "Azul violáceo", hue: 240 },
  { name: "Morado", hue: 270 },
  { name: "Magenta", hue: 300 },
  { name: "Rosa", hue: 330 },
  { name: "Rojo", hue: 0 },
  { name: "Naranja", hue: 35 }
];

const emotionEmpatheticMessages = {
  "Tranquilidad": "Te sientes Relajado/a",
  "Felicidad": "Te sientes Feliz",
  "Euforia / Energía": "Te sientes Enérgico/a",
  "Tristeza / Melancolía": "Te sientes Colapsado/a",
  "Tensión / Ira": "Te sientes Frustrado/a"
};

const emotionSectorIndices = {
  "Tranquilidad": [0, 2, 3, 11],
  "Felicidad": [0, 1, 11],
  "Euforia / Energía": [8, 9, 10, 11],
  "Tristeza / Melancolía": [4, 5, 6],
  "Tensión / Ira": [7, 8, 10]
};

const genreToEmotionMap = {
  "jazz": "Tranquilidad",
  "ambient": "Tranquilidad",
  "classical": "Tranquilidad",
  "pop": "Felicidad",
  "rock": "Euforia / Energía",
  "electronic": "Euforia / Energía",
  "dance": "Euforia / Energía",
  "metal": "Tensión / Ira",
  "blues": "Tristeza / Melancolía"
};

let currentEmotion = null;
let isAnalyzingPhase = false;
let analysisStartTime = 0;
const ANALYSIS_DURATION_MS = 5000;

let rawPotValue = 512;
let selectedSectorIndex = 0;
let targetRGB = { r: 148, g: 163, b: 184 };
let activeRGB = { r: 148, g: 163, b: 184 };
let uiDisplayRGB = { r: 148, g: 163, b: 184 };
let isManualMode = false;
let patternSpeed = 1.0;

let serialPort = null;
let serialWriter = null;
const calibrationHistory = [];

let audioCtx, analyser, micStream, audioSourceMedia;
let isMicActive = false, prevVolume = 0;
let pulseFactor = 1.0;

let silenceStartTime = 0;
const SILENCE_TRIGGER_DURATION_MS = 800;
let wasInSilence = false;

function resizeCanvas() {
  particleCanvas.width = window.innerWidth;
  particleCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Particle {
  constructor() {
    this.reset();
  }
  reset() {
    this.x = Math.random() * particleCanvas.width;
    this.y = Math.random() * particleCanvas.height;
    this.baseSize = 1.2 + Math.pow(Math.random(), 2.4) * 4.8;
    this.size = this.baseSize;
    this.speedX = (Math.random() - 0.5) * 0.8;
    this.speedY = (Math.random() - 0.5) * 0.8;
    this.baseAlpha = 0.15 + Math.random() * 0.55;
    this.alpha = this.baseAlpha;
    this.phase = Math.random() * Math.PI * 2;
  }
  update(speedMultiplier) {
    this.phase += 0.02 * speedMultiplier;
    this.x += (this.speedX + Math.sin(this.phase) * 0.3) * speedMultiplier;
    this.y += (this.speedY + Math.cos(this.phase) * 0.3) * speedMultiplier;

    if (this.x < 0 || this.x > particleCanvas.width || this.y < 0 || this.y > particleCanvas.height) {
      this.reset();
    }
  }
  draw() {
    const r = uiDisplayRGB.r, g = uiDisplayRGB.g, b = uiDisplayRGB.b;
    const finalSize = Math.max(0.8, this.size * pulseFactor);

    pCtx.save();
    pCtx.beginPath();
    pCtx.arc(this.x, this.y, finalSize * 2.0, 0, Math.PI * 2);
    pCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(this.alpha * 0.22).toFixed(3)})`;
    pCtx.fill();

    pCtx.beginPath();
    pCtx.arc(this.x, this.y, finalSize, 0, Math.PI * 2);
    pCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${this.alpha.toFixed(3)})`;
    pCtx.fill();
    pCtx.restore();
  }
}

// Densidad incrementada a 350 partículas
const particles = Array.from({ length: 350 }, () => new Particle());

function drawCanvasOverlayText() {
  let message = "¿Cómo te sientes ahora?";
  let textColor = `rgb(${uiDisplayRGB.r}, ${uiDisplayRGB.g}, ${uiDisplayRGB.b})`;

  if (isAnalyzingPhase) {
    let elapsedSec = Math.floor((Date.now() - analysisStartTime) / 1000);
    message = `Calibrando atmósfera... (${Math.max(0, 5 - elapsedSec)}s)`;
    textColor = '#38bdf8';
  } else if (isManualMode) {
    message = "Modo Manual (Control Libre)";
  } else if (!currentEmotion) {
    textColor = document.body.classList.contains('dark-theme') ? '#94a3b8' : '#64748b';
  } else {
    message = emotionEmpatheticMessages[currentEmotion] || "¿Cómo te sientes ahora?";
  }

  const centerX = particleCanvas.width / 2;
  const centerY = particleCanvas.height / 2 - 30;

  pCtx.save();
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.font = '600 2.6rem "Playfair Display", Georgia, serif';
  pCtx.fillStyle = textColor;
  pCtx.fillText(message, centerX, centerY);
  pCtx.restore();
}

function hsvToRgb(h, s, v) {
  let r, g, b;
  let i = Math.floor(h / 60);
  let f = h / 60 - i;
  let p = v * (1 - s);
  let q = v * (1 - f * s);
  let t = v * (1 - (1 - f) * s);

  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = v; break;
    case 5: r = v; g = p; b = q; break;
  }
  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255)
  };
}

function getProcessedColor(baseHue, satVal, briVal) {
  let palette = selectPalette.value;
  let finalHue = baseHue;
  let finalSat = satVal;

  if (palette === 'cyberpunk') {
    finalHue = (baseHue + 180) % 360;
    finalSat = 1.0;
  } else if (palette === 'organic') {
    finalHue = (baseHue * 0.7 + 30) % 360;
    finalSat = 0.7;
  } else if (palette === 'monochrome') {
    finalHue = 210;
    finalSat = 0.4;
  }

  let rawColor = hsvToRgb(finalHue, finalSat, briVal);
  let safeUiBri = Math.max(briVal, 0.55);
  let uiColor = hsvToRgb(finalHue, finalSat, safeUiBri);

  uiDisplayRGB = uiColor;
  return rawColor;
}

function drawChromaticRose() {
  const w = chromaticCanvas.width;
  const h = chromaticCanvas.height;
  const centerX = w / 2;
  const centerY = h / 2;
  const outerRadius = 70;
  const innerRadius = 22;

  cCtx.clearRect(0, 0, w, h);

  const allowedIndices = isManualMode ? chromaticSectors.map((_, i) => i) : (currentEmotion ? (emotionSectorIndices[currentEmotion] || []) : []);
  const totalSectors = chromaticSectors.length;
  const sliceAngle = (2 * Math.PI) / totalSectors;
  const isDark = document.body.classList.contains('dark-theme');

  for (let i = 0; i < totalSectors; i++) {
    const startAngle = i * sliceAngle - Math.PI / 2;
    const endAngle = startAngle + sliceAngle;

    let isAllowed = allowedIndices.includes(i);
    let hueVal = chromaticSectors[i].hue;

    cCtx.beginPath();
    cCtx.arc(centerX, centerY, outerRadius, startAngle, endAngle);
    cCtx.arc(centerX, centerY, innerRadius, endAngle, startAngle, true);
    cCtx.closePath();

    if (isAllowed || isManualMode) {
      cCtx.fillStyle = `hsl(${hueVal}, 85%, 52%)`;
    } else {
      cCtx.fillStyle = isDark ? `hsl(${hueVal}, 10%, 20%)` : `hsl(${hueVal}, 12%, 90%)`;
    }
    cCtx.fill();
    cCtx.strokeStyle = isDark ? '#1e293b' : '#ffffff';
    cCtx.lineWidth = 1.8;
    cCtx.stroke();
  }

  if (allowedIndices.length > 0) {
    const pointerAngleRad = (selectedSectorIndex * sliceAngle + sliceAngle / 2) - Math.PI / 2;
    const pointerX = centerX + (outerRadius + 8) * Math.cos(pointerAngleRad);
    const pointerY = centerY + (outerRadius + 8) * Math.sin(pointerAngleRad);

    cCtx.beginPath();
    cCtx.arc(pointerX, pointerY, 5, 0, 2 * Math.PI);
    cCtx.fillStyle = `rgb(${uiDisplayRGB.r}, ${uiDisplayRGB.g}, ${uiDisplayRGB.b})`;
    cCtx.fill();
    cCtx.strokeStyle = isDark ? '#f8fafc' : '#0f172a';
    cCtx.lineWidth = 2;
    cCtx.stroke();
  }
}

function updateColorFromPot() {
  let briVal = parseInt(sliderBrightness.value) / 100;
  let satVal = parseInt(sliderSaturation.value) / 100;

  if (isManualMode) {
    selectedSectorIndex = Math.min(
      chromaticSectors.length - 1,
      Math.floor((rawPotValue / 1024) * chromaticSectors.length)
    );
    let activeHue = chromaticSectors[selectedSectorIndex].hue;
    targetRGB = getProcessedColor(activeHue, satVal, briVal);
  } else if (!currentEmotion) {
    targetRGB = { r: 148, g: 163, b: 184 };
    uiDisplayRGB = { r: 148, g: 163, b: 184 };
  } else {
    const allowedIndices = emotionSectorIndices[currentEmotion] || [0];
    const subIndex = Math.min(
      allowedIndices.length - 1,
      Math.floor((rawPotValue / 1024) * allowedIndices.length)
    );
    selectedSectorIndex = allowedIndices[subIndex];
    let activeHue = chromaticSectors[selectedSectorIndex].hue;
    targetRGB = getProcessedColor(activeHue, satVal, briVal);
  }

  if (selectTransition.value !== 'fade') {
    activeRGB = { ...targetRGB };
  }
}

sliderPotSim.addEventListener('input', (e) => {
  rawPotValue = parseInt(e.target.value);
  updateColorFromPot();
});

btnToggleManual.addEventListener('click', () => {
  isManualMode = !isManualMode;
  if (isManualMode) {
    btnToggleManual.textContent = "Cambiar a Modo Emocional";
    lblPotTitle.textContent = "Selector de color:";
    txtEmotion.textContent = "Manual";
  } else {
    btnToggleManual.textContent = "Cambiar a Modo Manual";
    lblPotTitle.textContent = "Selector de color:";
    txtEmotion.textContent = currentEmotion || "En Espera...";
  }
  updateColorFromPot();
});

sliderSpeed.addEventListener('input', (e) => {
  patternSpeed = parseFloat(e.target.value);
  lblSpeedVal.textContent = `${patternSpeed.toFixed(1)}x`;
  sendSerialLEDData();
});

sliderThreshold.addEventListener('input', (e) => { lblThresholdVal.textContent = `${e.target.value}%`; });
sliderBrightness.addEventListener('input', (e) => { lblBrightnessVal.textContent = `${e.target.value}%`; updateColorFromPot(); });
sliderSaturation.addEventListener('input', (e) => { lblSatVal.textContent = `${e.target.value}%`; updateColorFromPot(); });
selectTransition.addEventListener('change', () => { sendSerialLEDData(); });
selectPalette.addEventListener('change', () => { updateColorFromPot(); });

const hudContainer = document.getElementById('hudContainer');
const hudToggleBtn = document.getElementById('hudToggleBtn');
const collapseIcon = document.getElementById('collapseIcon');

hudToggleBtn.addEventListener('click', () => {
  hudContainer.classList.toggle('collapsed');
  collapseIcon.textContent = hudContainer.classList.contains('collapsed') ? "▼ Mostrar" : "▲ Ocultar";
});

function initAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

async function fetchGenreAndEmotionFromiTunes(searchQuery) {
  if (!searchQuery) return;
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=music&limit=1`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      const primaryGenre = data.results[0].primaryGenreName;
      txtGenre.textContent = primaryGenre;

      const lowerGenre = primaryGenre.toLowerCase();
      for (const [key, mappedEmotion] of Object.entries(genreToEmotionMap)) {
        if (lowerGenre.includes(key)) {
          if (!isManualMode) {
            currentEmotion = mappedEmotion;
            txtEmotion.textContent = currentEmotion;
            updateColorFromPot();
          }
          break;
        }
      }
    } else {
      txtGenre.textContent = "Sin coincidencia";
    }
  } catch (err) {
    txtGenre.textContent = "Error API";
  }
}

function startCalibration() {
  if (isManualMode) return;
  isAnalyzingPhase = true;
  analysisStartTime = Date.now();
  calibrationHistory.length = 0;
  currentEmotion = null;
  txtGenre.textContent = "Consultando...";
  wasInSilence = false;
  silenceStartTime = 0;
}

btnRecalibrate.addEventListener('click', () => {
  if (!analyser) {
    alert("Activa el micrófono primero para poder calibrar.");
    return;
  }
  startCalibration();
});

btnToggleMic.addEventListener('click', async () => {
  initAudioContext();
  if (!isMicActive) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (audioSourceMedia) audioSourceMedia.disconnect();
      audioSourceMedia = audioCtx.createMediaStreamSource(micStream);
      audioSourceMedia.connect(analyser);
      
      isMicActive = true;
      btnToggleMic.querySelector('span').textContent = "Detener";
      btnToggleMic.classList.add('btn-primary');
      startCalibration();
    } catch (err) {
      alert("Error en micrófono: " + err);
    }
  } else {
    if (micStream) micStream.getTracks().forEach(track => track.stop());
    isMicActive = false;
    isAnalyzingPhase = false;
    currentEmotion = null;
    txtGenre.textContent = "—";
    btnToggleMic.querySelector('span').textContent = "Micrófono";
    btnToggleMic.classList.remove('btn-primary');
    updateColorFromPot();
  }
});

function finalizeCalibration() {
  isAnalyzingPhase = false;
  currentEmotion = calibrationHistory.length === 0 ? "Tranquilidad" : Object.keys(calibrationHistory.reduce((acc, emo) => {
    acc[emo] = (acc[emo] || 0) + 1;
    return acc;
  }, {})).reduce((a, b) => calibrationHistory.filter(v => v === a).length > calibrationHistory.filter(v => v === b).length ? a : b);

  if (!isManualMode) {
    txtEmotion.textContent = currentEmotion;
    updateColorFromPot();
  }
}

function analyzeAudioSpectrum() {
  if (!analyser || !isMicActive) {
    particles.forEach(p => p.update(0.5 * patternSpeed));
    pulseFactor = 1.0;
    return;
  }

  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  analyser.getByteFrequencyData(dataArray);

  let sum = 0;
  for (let i = 0; i < bufferLength; i++) sum += dataArray[i] * dataArray[i];
  let rms = Math.sqrt(sum / bufferLength);
  let db = Math.round(20 * Math.log10(rms || 1));
  let threshold = parseInt(sliderThreshold.value);

  if (rms < threshold) {
    txtVolume.textContent = "- ∞ dB";
    if (!isAnalyzingPhase && !currentEmotion && !isManualMode) txtEmotion.textContent = "En Espera...";

    if (isMicActive && !isAnalyzingPhase && !isManualMode) {
      if (silenceStartTime === 0) {
        silenceStartTime = Date.now();
      } else if (Date.now() - silenceStartTime >= SILENCE_TRIGGER_DURATION_MS) {
        wasInSilence = true;
      }
    }

    particles.forEach(p => p.update(0.5 * patternSpeed));
    pulseFactor = 1.0;
    return;
  } else {
    if (isMicActive && !isAnalyzingPhase && !isManualMode) {
      if (wasInSilence && (Date.now() - silenceStartTime >= SILENCE_TRIGGER_DURATION_MS)) {
        wasInSilence = false;
        silenceStartTime = 0;
        startCalibration();
        return;
      }
    }
    silenceStartTime = 0;
  }

  let bassSum = 0;
  let bassCount = Math.floor(bufferLength * 0.1);
  for (let i = 0; i < bassCount; i++) bassSum += dataArray[i];
  let bassAvg = bassSum / bassCount;

  let mode = selectTransition.value;
  if (mode === 'pulse') {
    pulseFactor = 1.0 + (bassAvg / 255) * 0.6;
  } else if (mode === 'sparkle') {
    pulseFactor = Math.random() > 0.5 ? 1.3 : 0.85;
  } else {
    pulseFactor = 1.0;
  }

  let deltaVol = rms - prevVolume;
  prevVolume = rms;

  if (isMicActive && !isAnalyzingPhase && !isManualMode && deltaVol > 35 && rms > 70) {
    startCalibration();
    return;
  }

  let instantEmotion = "Tranquilidad";
  if (deltaVol > 18 && rms > 60) instantEmotion = "Tensión / Ira";
  else if (bassAvg > 120 && rms > 50) instantEmotion = "Euforia / Energía";

  if (isAnalyzingPhase && !isManualMode) {
    calibrationHistory.push(instantEmotion);
    txtEmotion.textContent = "Calibrando...";
    if (Date.now() - analysisStartTime >= ANALYSIS_DURATION_MS) finalizeCalibration();
  } else if (currentEmotion && !isManualMode) {
    txtEmotion.textContent = currentEmotion;
  }

  txtVolume.textContent = `${db} dB`;

  let speedMult = (currentEmotion ? 1.4 : 0.7) * patternSpeed;
  if (mode === 'wave') speedMult *= 2.0;
  if (mode === 'breath') speedMult *= 0.6;

  particles.forEach(p => p.update(speedMult));
}

btnConnectSerial.addEventListener('click', async () => {
  if ("serial" in navigator) {
    try {
      serialPort = await navigator.serial.requestPort();
      await serialPort.open({ baudRate: 9600 });
      const textEncoder = new TextEncoderStream();
      textEncoder.readable.pipeTo(serialPort.writable);
      serialWriter = textEncoder.writable.getWriter();
      btnConnectSerial.querySelector('span').textContent = "Conectado";
      btnConnectSerial.style.background = "#16a34a";
      btnConnectSerial.style.borderColor = "#16a34a";
      btnConnectSerial.style.color = "#ffffff";
      sendSerialLEDData();
    } catch (err) {
      alert("Error Serial: " + err);
    }
  } else {
    alert("Web Serial API no soportada en este navegador.");
  }
});

async function sendSerialLEDData() {
  if (!serialWriter) return;
  let transitionMode = selectTransition.value;
  let payload = `RGB:${activeRGB.r},${activeRGB.g},${activeRGB.b},${transitionMode},${patternSpeed}\n`;
  try {
    await serialWriter.write(payload);
  } catch (err) {
    console.error("Error al escribir por puerto serial:", err);
  }
}

let lastSerialTime = 0;

function animate(t) {
  const isDark = document.body.classList.contains('dark-theme');
  
  // Limpieza total del fondo según el tema activo para eliminar estelas grisáceas
  pCtx.fillStyle = isDark ? '#090d16' : '#f8fafc';
  pCtx.fillRect(0, 0, particleCanvas.width, particleCanvas.height);

  if (selectTransition.value === 'fade') {
    const ease = 0.08;
    activeRGB.r += Math.round((targetRGB.r - activeRGB.r) * ease);
    activeRGB.g += Math.round((targetRGB.g - activeRGB.g) * ease);
    activeRGB.b += Math.round((targetRGB.b - activeRGB.b) * ease);
  } else {
    activeRGB = { ...targetRGB };
  }

  colorBox.style.backgroundColor = `rgb(${activeRGB.r}, ${activeRGB.g}, ${activeRGB.b})`;
  txtColorRGB.textContent = `RGB(${activeRGB.r}, ${activeRGB.g}, ${activeRGB.b})`;

  if (serialWriter && t - lastSerialTime > 80) {
    lastSerialTime = t;
    sendSerialLEDData();
  }

  particles.forEach(p => p.draw());
  drawCanvasOverlayText();
  drawChromaticRose();
  analyzeAudioSpectrum();

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
})();