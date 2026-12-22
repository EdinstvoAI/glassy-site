// Interactive Glassy v1.2.0 Showreel with real nature photography presets
// & scoped WebGL2 Slide-to-Confirm shockwave
const base = document.body.dataset.base ?? "";
const PHOTO_PRESETS = [
  { id: "alpine", src: `${base}/bg-nature.jpg`, en: "Alpine", ru: "Альпы" },
  { id: "tulips", src: `${base}/bg-tulips.jpg`, en: "Tulips", ru: "Тюльпаны" },
  { id: "aurora", src: `${base}/bg-aurora.jpg`, en: "Aurora", ru: "Сияние" },
];

const presetImages = new Map();
function getPresetImage(id, onLoad) {
  const preset = PHOTO_PRESETS.find(p => p.id === id) ?? PHOTO_PRESETS[0];
  let img = presetImages.get(preset.id);
  if (!img) {
    img = new Image();
    img.src = preset.src;
    presetImages.set(preset.id, img);
  }
  if (!img.complete && onLoad) img.addEventListener("load", onLoad, { once: true });
  return img;
}

function paintBackdrop(canvas, mode, photoId, fallbackPaint, onReady) {
  if (!canvas || !canvas.parentElement) return;
  if (mode === "photo" && document.documentElement.hasAttribute("data-photo")) {
    fallbackPaint(canvas);
    return;
  }
  const { width, height } = canvas.parentElement.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);

  if (mode === "light" || mode === "type") {
    c.fillStyle = "#f2f2f4";
    c.fillRect(0, 0, width, height);
    c.strokeStyle = "rgba(0,0,0,0.055)";
    c.lineWidth = 1;
    for (let x = 0; x < width; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, height); c.stroke(); }
    for (let y = 0; y < height; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(width, y); c.stroke(); }
    return;
  }
  if (mode === "dark" || mode === "grid") {
    c.fillStyle = "#141417";
    c.fillRect(0, 0, width, height);
    c.strokeStyle = "rgba(255,255,255,0.065)";
    c.lineWidth = 1;
    for (let x = 0; x < width; x += 32) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, height); c.stroke(); }
    for (let y = 0; y < height; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(width, y); c.stroke(); }
    return;
  }

  const img = getPresetImage(photoId, onReady);
  if (img.complete && img.naturalWidth > 0) {
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    c.drawImage(img, (width - img.naturalWidth * scale) / 2, (height - img.naturalHeight * scale) / 2, img.naturalWidth * scale, img.naturalHeight * scale);
    return;
  }
  const grad = c.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#2c6eb5");
  grad.addColorStop(0.55, "#1d6f7a");
  grad.addColorStop(1, "#0f3d47");
  c.fillStyle = grad;
  c.fillRect(0, 0, width, height);
}

// Scoped WebGL2 shockwave clipped strictly inside a stage's nature backdrop
const STAGE_WAVE_VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const STAGE_WAVE_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uRadius;
uniform float uEnergy;
uniform float uTime;

vec3 orangeGlow(float t) {
  vec3 c1 = vec3(0.95, 0.39, 0.18);
  vec3 c2 = vec3(1.00, 0.68, 0.28);
  vec3 c3 = vec3(1.00, 0.88, 0.58);
  float w = 0.5 + 0.5 * sin(t * 6.28318);
  return mix(mix(c1, c2, w), c3, 0.35);
}

void main() {
  vec2 px = vUv * uRes;
  vec2 delta = px - uOrigin;
  float dist = length(delta);
  vec2 dir = dist > 0.5 ? delta / dist : vec2(1.0, 0.0);
  float ring = dist - uRadius;

  float band = exp(-(ring * ring) / (2.0 * 44.0 * 44.0));
  float ridge = -ring / 44.0 * band;
  vec2 dispUv = (dir * ridge * 38.0 * uEnergy) / uRes;
  vec2 splitUv = (dir * band * 12.0 * uEnergy) / uRes;

  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 col;
  col.r = texture(uTex, clamp(uv + dispUv + splitUv, 0.001, 0.999)).r;
  col.g = texture(uTex, clamp(uv + dispUv,           0.001, 0.999)).g;
  col.b = texture(uTex, clamp(uv + dispUv - splitUv, 0.001, 0.999)).b;

  float crest = exp(-(ring * ring) / (2.0 * 14.0 * 14.0)) * uEnergy;
  float angle = atan(dir.y, dir.x) / 6.28318 + uTime * 0.4;
  col += orangeGlow(angle) * crest * 0.55;
  col += vec3(1.0, 0.96, 0.9) * exp(-(ring * ring) / (2.0 * 4.5 * 4.5)) * uEnergy * 0.65;

  float alpha = clamp(band * 1.35 * uEnergy, 0.0, 1.0);
  outColor = vec4(col, alpha);
}`;

function fireStageWave(stage, sourceCanvas, originX, originY) {
  if (!stage || !sourceCanvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = stage.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));

  const overlay = document.createElement("canvas");
  overlay.className = "stage-wave-overlay";
  overlay.width = w;
  overlay.height = h;
  stage.append(overlay);

  const gl = overlay.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: false });
  if (!gl) { overlay.remove(); return; }

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, STAGE_WAVE_VERT);
  const fs = compile(gl.FRAGMENT_SHADER, STAGE_WAVE_FRAG);
  if (!vs || !fs) { overlay.remove(); return; }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { overlay.remove(); return; }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(prog);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

  const uRes = gl.getUniformLocation(prog, "uRes");
  const uOrigin = gl.getUniformLocation(prog, "uOrigin");
  const uRadius = gl.getUniformLocation(prog, "uRadius");
  const uEnergy = gl.getUniformLocation(prog, "uEnergy");
  const uTime = gl.getUniformLocation(prog, "uTime");

  const maxR = Math.hypot(Math.max(originX, w - originX), Math.max(originY, h - originY)) + 80;
  const start = performance.now();
  const duration = 920;

  function tick(now) {
    if (!overlay.isConnected) return;
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 2.6);
    const energy = Math.sin(Math.min(1, p * 1.05) * Math.PI) * (1 - p * 0.25);

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uRes, w, h);
    gl.uniform2f(uOrigin, originX, h - originY);
    gl.uniform1f(uRadius, eased * maxR);
    gl.uniform1f(uEnergy, energy);
    gl.uniform1f(uTime, (now - start) * 0.001);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (p < 1) requestAnimationFrame(tick);
    else overlay.remove();
  }
  requestAnimationFrame(tick);
}

export function mountShowcase(root, engine, { paint, drag }) {
  const ru = document.documentElement.lang === "ru";
  const text = (en, russian) => ru ? russian : en;
  const stage = root.querySelector("[data-showcase-stage]"), canvas = stage.querySelector(":scope > canvas");
  stage.id = "showcase-scene"; stage.setAttribute("role", "tabpanel");
  const panel = root.querySelector(".showcase-controls"), code = document.createElement("code");
  root.querySelector("[data-example-code]").append(code);
  const scene = document.createElement("div"); scene.className = "showcase-content"; stage.append(scene);
  const events = new AbortController();

  const svg = path => `<svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const icGrid = svg("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z");
  const icPrism = svg("M12 3 3 19h18L12 3Zm0 0v16");
  const icSpark = svg("M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z");
  const icSearch = svg("M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0");
  const icClose = svg("M6 6l12 12M18 6 6 18");

  let backdropMode = document.documentElement.hasAttribute("data-photo") ? "photo" : "preset";
  let activePhoto = "alpine";
  let fpsActive = false;
  let fpsRaf = 0;
  let sceneCleanup = () => {};

  const presets = {
    regular: {
      ...(engine.materialPresets?.regular ?? {}),
      frost: 0.42, refraction: 0.85, depth: 22, thickness: 24, dispersion: 0.35,
      transparency: 0.94, shadow: 0.28, adaptation: "full", adaptationStrength: 1, foreground: "auto",
    },
    clear: {
      ...(engine.materialPresets?.clear ?? {}),
      frost: 0, refraction: 0.96, depth: 32, thickness: 28, dispersion: 0.88,
      transparency: 0.99, shadow: 0.28, glint: 0.6, rim: 0.35, adaptation: "off",
    },
  };

  const defaults = {
    transparency: 0.97,
    frost: 0,
    refraction: 0.94,
    depth: 28,
    thickness: 24,
    dispersion: 0.82,
    shadow: 0.28,
    rim: 0.35,
    light: 0.32,
    glint: 0.56,
    reflection: 0.16,
    lightSoftness: 0.24,
    lift: 0.02,
    bloom: 0.04,
    adaptation: "contrast",
    adaptationStrength: 1,
    foreground: "auto",
  };

  const init = (obj) => `data-init='${JSON.stringify(obj)}'`;

  const scenes = [
    ["card", text("Regular / Clear", "Материалы"), () => `
      <div class="sr-materials-grid">
        <div class="sr-mat-col">
          <edinstvo-glass class="sr-mat-tile" data-preset="regular" data-label="Regular" data-drag></edinstvo-glass>
          <span class="sr-mat-name">Regular</span>
        </div>
        <div class="sr-mat-col">
          <edinstvo-glass class="sr-mat-tile" data-preset="clear" data-label="Clear" data-drag></edinstvo-glass>
          <span class="sr-mat-name">Clear</span>
        </div>
      </div>`],
    ["search", text("Search", "Поиск"), () => `
      <div class="sr-search-scene">
        <edinstvo-glass class="sr-search-pill is-folded" data-label="${text("Expandable search", "Раскрывающийся поиск")}" tempo="quick" ${init({ frost: 0.08, refraction: 0.94, depth: 28, dispersion: 0.78, shadow: 0.3 })}>
          <form>
            <button type="button" class="sr-search-trigger" data-demo-action="expand-search" aria-label="${text("Open search", "Открыть поиск")}">${icSearch}</button>
            <input type="search" aria-label="${text("Search documentation", "Поиск по документации")}" placeholder="${text("Search docs…", "Поиск по доке…")}">
            <button type="button" class="sr-search-close" data-demo-action="collapse-search" aria-label="${text("Close search", "Свернуть")}">${icClose}</button>
          </form>
        </edinstvo-glass>
      </div>`],
    ["layers", text("Layers", "Слои"), () => `
      ${[
        { layer: 0, label: text("Base layer", "Нижний слой"), x: -120, y: -52, tag: text("Background", "Нижний"), frost: 0.26 },
        { layer: 1, label: text("Middle layer", "Средний слой"), x: 0, y: 0, tag: text("Middle", "Средний"), frost: 0.08 },
        { layer: 2, label: text("Top layer", "Верхний слой"), x: 120, y: 52, tag: text("Foreground", "Верхний"), frost: 0 },
      ].map(({ layer, label, x, y, tag, frost }) => `
        <edinstvo-glass class="example-layer" layer="${layer}" data-label="${label}" data-drag ${init({ frost, refraction: 0.94, depth: 28, dispersion: 0.78, shadow: 0.3 })} style="left:calc(50% + ${x - 96}px);top:calc(50% + ${y - 62}px)">
          <span class="example-layer-number">0${layer + 1}</span>
          <div><strong>${tag}</strong><small>layer="${layer}"</small></div>
        </edinstvo-glass>`).join("")}`],
    ["merge", text("Merge", "Слияние"), () => `
      <edinstvo-glass-group class="example-merge" merge="38" ${init({ frost: 0, refraction: 0.95, depth: 28, dispersion: 0.82, shadow: 0.3, transparency: 0.9 })}>
        <edinstvo-glass data-label="${text("Orange droplet", "Оранжевая капля")}" tint="#f3632f" data-drag style="left:16px">${icPrism}</edinstvo-glass>
        <edinstvo-glass data-label="${text("Blue droplet", "Голубая капля")}" tint="#38bdf8" data-drag style="left:112px">${icSpark}</edinstvo-glass>
        <edinstvo-glass data-label="${text("Independent", "Отдельная")}" tint="#ffffff" merge="0" data-drag style="left:226px">${icGrid}</edinstvo-glass>
      </edinstvo-glass-group>`],
    ["confirm", text("Slide to Confirm", "Свайп-волна"), () => `
      <div class="sr-confirm-track" data-slide-track>
        <span class="sr-confirm-label">${text("Slide to confirm", "Потяни для подтверждения")}</span>
        <edinstvo-glass class="sr-confirm-thumb" data-label="${text("Confirm thumb", "Бегунок свайпа")}" pull="0.85" tempo="quick" ${init({ frost: 0.04, refraction: 0.08, depth: 6, thickness: 8, dispersion: 0, transparency: 0.96, shadow: 0.24, glint: 0.4, rim: 0.3, adaptation: "off" })}>→</edinstvo-glass>
      </div>`],
  ];

  const toolbar = document.createElement("div");
  toolbar.className = "showcase-toolbar";
  toolbar.innerHTML = `
    <div class="tb-modes" role="group" aria-label="${text("Backdrop mode", "Режим фона")}">
      <button type="button" data-bg-mode="light">${text("Light", "Светлый")}</button>
      <button type="button" data-bg-mode="dark">${text("Dark", "Тёмный")}</button>
      <button type="button" data-bg-mode="preset" aria-pressed="true">${text("Photo", "Фото")}</button>
    </div>
    <div class="tb-photos" role="group" aria-label="${text("Nature presets", "Фото природы")}">
      ${PHOTO_PRESETS.map(p => `<button type="button" class="tb-thumb" data-photo-preset="${p.id}" title="${ru ? p.ru : p.en}" aria-label="${ru ? p.ru : p.en}" style="background-image:url('${p.src}')"></button>`).join("")}
    </div>
    <button type="button" class="tb-fps" data-fps-toggle aria-pressed="false">FPS</button>
  `;
  root.querySelector(".showcase-workspace").prepend(toolbar);

  const fpsBadge = document.createElement("span");
  fpsBadge.className = "stage-fps-badge";
  fpsBadge.hidden = true;
  stage.append(fpsBadge);

  const headerRow = document.createElement("div");
  headerRow.className = "showcase-controls-head";
  const title = document.createElement("p");
  title.className = "selection-caption";
  title.setAttribute("aria-live", "polite");

  const quickRow = document.createElement("div");
  quickRow.className = "showcase-quick-presets";
  quickRow.innerHTML = `
    <button type="button" data-apply-preset="clear">Clear</button>
    <button type="button" data-apply-preset="regular">Regular</button>
  `;
  headerRow.append(title, quickRow);

  const slidersGrid = document.createElement("div");
  slidersGrid.className = "showcase-sliders";
  panel.append(headerRow, slidersGrid);

  const fields = new Map();
  let selected, owner;
  const kebab = key => key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

  function syncToolbarState() {
    for (const btn of toolbar.querySelectorAll("[data-bg-mode]")) {
      const m = btn.dataset.bgMode;
      const on = m === backdropMode || (m === "preset" && backdropMode === "photo");
      btn.setAttribute("aria-pressed", String(on));
    }
    for (const thumb of toolbar.querySelectorAll("[data-photo-preset]")) {
      thumb.setAttribute("aria-pressed", String(backdropMode === "preset" && thumb.dataset.photoPreset === activePhoto));
    }
    stage.dataset.background = backdropMode === "light" ? "type" : backdropMode === "dark" ? "grid" : backdropMode;
  }

  function paintCurrent() {
    syncToolbarState();
    paintBackdrop(canvas, backdropMode, activePhoto, paint, () => paintCurrent());
    for (const piece of scene.querySelectorAll("edinstvo-glass,edinstvo-glass-group")) piece.invalidate?.();
  }

  function write() {
    const attributes = Object.entries(owner.material).map(([key, value]) => ` ${kebab(key)}="${value}"`).join("");
    const motion = ["follow", "jelly", "pull", "glow", "morph", "tempo"].filter(key => selected.hasAttribute(key)).map(key => ` ${key}="${selected.getAttribute(key)}"`).join("");
    code.textContent = owner.matches("edinstvo-glass-group")
      ? `<edinstvo-glass-group${attributes} merge="38">\n  <edinstvo-glass tint="#f3632f"></edinstvo-glass>\n  <edinstvo-glass tint="#38bdf8"></edinstvo-glass>\n  <edinstvo-glass merge="0"></edinstvo-glass>\n</edinstvo-glass-group>`
      : `<edinstvo-glass${attributes}${motion}>\n  ${selected.dataset.label}\n</edinstvo-glass>`;
  }

  function select(piece) {
    selected?.removeAttribute("data-selected"); selected = piece; selected.setAttribute("data-selected", "");
    owner = selected.hasAttribute("data-grouped") ? selected.closest("edinstvo-glass-group") : selected;
    title.textContent = selected.dataset.label;
    for (const [key, field] of fields) {
      field.input.value = field.motion ? selected.getAttribute(key) ?? engine.motionDefaults[key] : owner.material[key] ?? engine.defaults[key];
      field.output.textContent = Number(field.input.value).toFixed(2);
    }
    write();
  }

  for (const [key, label] of [
    ["refraction", text("Refraction", "Преломление")],
    ["dispersion", text("Dispersion", "Дисперсия")],
    ["depth", text("Depth", "Глубина")],
    ["frost", text("Frost", "Матовость")],
    ["shadow", text("SDF Shadow", "Тень SDF")],
    ["transparency", text("Transparency", "Прозрачность")],
    ["thickness", text("Thickness", "Толщина")],
    ["pull", text("Pull", "Натяжение")],
    ["jelly", text("Jelly", "Желе")],
  ]) {
    const motion = Object.hasOwn(engine.motionRanges, key), limits = (motion ? engine.motionRanges : engine.ranges)[key];
    if (!limits) continue;
    const row = document.createElement("label"), output = document.createElement("output"), input = document.createElement("input");
    input.type = "range"; input.min = limits[0]; input.max = limits[1]; input.step = limits[1] > 2 ? "1" : "0.01"; input.setAttribute("aria-label", label);
    row.append(label, output, input); slidersGrid.append(row); fields.set(key, { input, output, motion });
    input.addEventListener("input", () => {
      if (motion) selected.setAttribute(key, input.value);
      else owner.material = { ...owner.material, [key]: Number(input.value) };
      output.textContent = Number(input.value).toFixed(2);
      write();
    });
  }

  quickRow.addEventListener("click", e => {
    const btn = e.target.closest("[data-apply-preset]");
    if (!btn || !owner) return;
    const p = presets[btn.dataset.applyPreset];
    if (!p) return;
    owner.material = { ...owner.material, ...p };
    select(selected);
  });

  toolbar.addEventListener("click", e => {
    const modeBtn = e.target.closest("[data-bg-mode]");
    if (modeBtn) { backdropMode = modeBtn.dataset.bgMode; paintCurrent(); return; }
    const thumb = e.target.closest("[data-photo-preset]");
    if (thumb) { backdropMode = "preset"; activePhoto = thumb.dataset.photoPreset; paintCurrent(); return; }
    const fpsBtn = e.target.closest("[data-fps-toggle]");
    if (fpsBtn) {
      fpsActive = !fpsActive;
      fpsBtn.setAttribute("aria-pressed", String(fpsActive));
      fpsBadge.hidden = !fpsActive;
      if (fpsActive) {
        let frames = 0, last = performance.now();
        const tick = (now) => {
          if (!fpsActive) return;
          frames++;
          if (now - last >= 400) {
            fpsBadge.textContent = `${Math.round((frames * 1000) / (now - last))} FPS`;
            frames = 0;
            last = now;
          }
          fpsRaf = requestAnimationFrame(tick);
        };
        fpsRaf = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(fpsRaf);
      }
    }
  });

  addEventListener("docs:photo", () => {
    backdropMode = document.documentElement.hasAttribute("data-photo") ? "photo" : "preset";
    paintCurrent();
  }, { signal: events.signal });

  const resize = new ResizeObserver(() => paintCurrent());
  resize.observe(stage);

  function render(id) {
    const template = scenes.find(([key]) => key === id);
    scene.innerHTML = template[2]();
    stage.setAttribute("aria-labelledby", `scene-${id}`);
    stage.dataset.sceneId = id;
    for (const piece of scene.querySelectorAll("edinstvo-glass,edinstvo-glass-group")) {
      piece.source = canvas;
      const presetKey = piece.dataset.preset;
      let initLayer = {};
      if (piece.dataset.init) {
        try { initLayer = JSON.parse(piece.dataset.init); } catch {}
      }
      const tintAttr = piece.getAttribute("tint");
      if (tintAttr) initLayer.tint = tintAttr;
      piece.material = {
        ...defaults,
        ...(presetKey && presets[presetKey] ? presets[presetKey] : {}),
        ...initLayer,
      };
      if (piece.matches("edinstvo-glass")) {
        piece.tabIndex = 0;
        piece.setAttribute("role", "group");
        piece.setAttribute("aria-label", piece.dataset.label);
      }
    }
    for (const piece of scene.querySelectorAll("[data-drag]")) drag(piece);
    for (const tab of root.querySelectorAll("[data-scene]")) { const active = tab.dataset.scene === id; tab.setAttribute("aria-selected", String(active)); tab.tabIndex = active ? 0 : -1; }
    select(scene.querySelector("edinstvo-glass"));
    sceneCleanup();
    sceneCleanup = () => {};
    if (id === "confirm") {
      const track = scene.querySelector("[data-slide-track]");
      const thumb = track?.querySelector(".sr-confirm-thumb");
      const label = track?.querySelector(".sr-confirm-label");
      if (track && thumb) {
        const restMat = { frost: 0.04, refraction: 0.08, depth: 6, thickness: 8, dispersion: 0, transparency: 0.96, shadow: 0.24, glint: 0.4, rim: 0.3, adaptation: "off" };
        const dragMat = { frost: 0, refraction: 0.94, depth: 22, thickness: 26, dispersion: 0.72, transparency: 1, shadow: 0.34, glint: 0.65, rim: 0.42, adaptation: "off" };
        let active = false, locked = false, startX = 0, dx = 0;
        const max = () => Math.max(0, track.clientWidth - thumb.offsetWidth - 10);
        const onDown = (e) => {
          if (locked) return;
          active = true;
          startX = e.clientX - dx;
          thumb.setPointerCapture(e.pointerId);
          thumb.material = dragMat;
          thumb.style.transition = "scale .2s cubic-bezier(.22,1,.36,1)";
          thumb.style.scale = "1.22";
          e.preventDefault();
        };
        const onMove = (e) => {
          if (!active) return;
          dx = Math.max(0, Math.min(max(), e.clientX - startX));
          thumb.style.translate = `${dx}px 0px`;
          thumb.invalidate?.();
          if (label) label.style.opacity = String(Math.max(0.12, 1 - (dx / Math.max(1, max())) * 1.15));
        };
        const onUp = async () => {
          if (!active) return;
          active = false;
          if (dx <= max() * 0.72) {
            dx = 0;
            thumb.material = restMat;
            thumb.style.transition = "translate .32s cubic-bezier(.22,1,.36,1), scale .24s cubic-bezier(.22,1,.36,1)";
            thumb.style.scale = "1";
            thumb.style.translate = "0px 0px";
            if (label) label.style.opacity = "1";
            const endAt = performance.now() + 340;
            const pump = (now) => { thumb.invalidate?.(); if (now < endAt) requestAnimationFrame(pump); };
            requestAnimationFrame(pump);
            return;
          }
          locked = true;
          dx = max();
          thumb.style.transition = "translate .18s cubic-bezier(.22,1,.36,1), scale .18s cubic-bezier(.22,1,.36,1)";
          thumb.style.translate = `${dx}px 0px`;
          thumb.style.scale = "1.28";
          track.classList.add("is-confirmed");
          if (label) { label.textContent = text("✓ Confirmed", "✓ Подтверждено"); label.style.opacity = "1"; }
          const stageRect = stage.getBoundingClientRect();
          const thumbRect = thumb.getBoundingClientRect();
          fireStageWave(stage, canvas, thumbRect.left + thumbRect.width / 2 - stageRect.left, thumbRect.top + thumbRect.height / 2 - stageRect.top);
          await thumb.hide();
          setTimeout(async () => {
            if (!thumb.isConnected) return;
            dx = 0;
            thumb.material = restMat;
            thumb.style.transition = "none";
            thumb.style.translate = "0px 0px";
            thumb.style.scale = "1";
            track.classList.remove("is-confirmed");
            if (label) label.textContent = text("Slide to confirm", "Потяни для подтверждения");
            await thumb.show();
            locked = false;
          }, 1150);
        };
        thumb.addEventListener("pointerdown", onDown);
        thumb.addEventListener("pointermove", onMove);
        thumb.addEventListener("pointerup", onUp);
        thumb.addEventListener("pointercancel", onUp);
        sceneCleanup = () => {
          thumb.removeEventListener("pointerdown", onDown);
          thumb.removeEventListener("pointermove", onMove);
          thumb.removeEventListener("pointerup", onUp);
          thumb.removeEventListener("pointercancel", onUp);
        };
      }
    }
    paintCurrent();
  }

  const tabs = root.querySelector(".scene-picker");
  scenes.forEach(([id, label], idx) => {
    const button = document.createElement("button");
    button.type = "button"; button.id = `scene-${id}`; button.dataset.scene = id;
    button.setAttribute("role", "tab"); button.setAttribute("aria-controls", "showcase-scene");
    button.innerHTML = `<span class="scene-idx">0${idx + 1}</span><span>${label}</span>`;
    button.addEventListener("click", () => render(id));
    tabs.append(button);
  });
  tabs.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); const buttons = [...tabs.querySelectorAll("button")], index = buttons.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next].click(); buttons[next].focus();
  });
  scene.addEventListener("pointerdown", event => { const piece = event.target.closest("edinstvo-glass"); if (piece) select(piece); });
  scene.addEventListener("focusin", event => { const piece = event.target.closest("edinstvo-glass"); if (piece && piece !== selected) select(piece); });
  scene.addEventListener("click", event => {
    const button = event.target.closest("[data-demo-action]"); if (!button) return;
    const action = button.dataset.demoAction;
    if (action === "expand-search") {
      const pill = scene.querySelector(".sr-search-pill");
      if (!pill) return;
      pill.classList.remove("is-folded");
      setTimeout(() => pill.querySelector("input")?.focus(), 140);
      const endAt = performance.now() + 380;
      const pump = (now) => { pill.invalidate?.(); if (now < endAt) requestAnimationFrame(pump); };
      requestAnimationFrame(pump);
    }
    if (action === "collapse-search") {
      const pill = scene.querySelector(".sr-search-pill");
      if (!pill) return;
      const input = pill.querySelector("input");
      if (input) input.value = "";
      pill.classList.add("is-folded");
      const endAt = performance.now() + 380;
      const pump = (now) => { pill.invalidate?.(); if (now < endAt) requestAnimationFrame(pump); };
      requestAnimationFrame(pump);
    }
  });
  scene.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      const pill = scene.querySelector(".sr-search-pill");
      if (pill && !pill.classList.contains("is-folded")) pill.classList.add("is-folded");
    }
  });
  scene.addEventListener("submit", event => { event.preventDefault(); dispatchEvent(new CustomEvent("docs:search", { detail: event.target.querySelector("input").value })); });
  render("card");
  return () => { sceneCleanup(); fpsActive = false; cancelAnimationFrame(fpsRaf); resize.disconnect(); events.abort(); };
}

export function mountRecipes() {
  return () => {};
}
