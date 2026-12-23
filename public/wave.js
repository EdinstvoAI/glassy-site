// Seamless 60/120fps WebGL2 liquid-glass wave transition powered by @edinstvo/glass capture
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uFromTex;
uniform vec2 uRes;
uniform vec2 uOrigin;
uniform float uTime;
uniform float uRadius;
uniform float uEnergy;
uniform float uRimFade;
uniform float uHasTex;
uniform float uRingOnly; // 1 = pure wave crest + sparkles + rim (for ViewTransition theme switch)

vec3 orangePalette(float t) {
  float a = t * 6.2831853;
  vec3 c1 = vec3(0.95, 0.39, 0.18); // #f3632f brand orange
  vec3 c2 = vec3(1.00, 0.62, 0.24); // tangerine
  vec3 c3 = vec3(1.00, 0.84, 0.52); // warm gold
  float w1 = 0.5 + 0.5 * sin(a);
  float w2 = 0.5 + 0.5 * sin(a * 2.0 + 1.2);
  return mix(mix(c1, c2, w1), c3, w2 * 0.55);
}

vec3 sampleLensed(vec2 baseUv, vec2 dispPx, float blurPx) {
  float lod = log2(max(1.0, blurPx * 0.55));
  vec2 splitUv = (dispPx * 0.62) / uRes;
  vec2 dispUv = dispPx / uRes;
  vec3 col = vec3(0.0);
  col += textureLod(uFromTex, clamp(baseUv + dispUv - splitUv,       0.001, 0.999), lod).rgb * vec3(0.571, 0.000, 0.000);
  col += textureLod(uFromTex, clamp(baseUv + dispUv - splitUv * 0.5, 0.001, 0.999), lod).rgb * vec3(0.343, 0.206, 0.000);
  col += textureLod(uFromTex, clamp(baseUv + dispUv,                 0.001, 0.999), lod).rgb * vec3(0.086, 0.588, 0.086);
  col += textureLod(uFromTex, clamp(baseUv + dispUv + splitUv * 0.5, 0.001, 0.999), lod).rgb * vec3(0.000, 0.206, 0.343);
  col += textureLod(uFromTex, clamp(baseUv + dispUv + splitUv,       0.001, 0.999), lod).rgb * vec3(0.000, 0.000, 0.571);
  return col;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sparkles(vec2 px, float distBehind, float t) {
  if (distBehind < -6.0 || distBehind > 260.0) return 0.0;
  vec2 cellUv = px * 0.028;
  vec2 id = floor(cellUv);
  vec2 gv = fract(cellUv) - 0.5;
  float h = hash21(id);
  if (h < 0.68) return 0.0;
  vec2 jitter = vec2(hash21(id + 11.7) - 0.5, hash21(id + 29.3) - 0.5) * 0.58;
  float d = length(gv - jitter);
  float dotMask = smoothstep(0.045, 0.008, d);
  float twinkle = 0.5 + 0.5 * sin(t * 7.0 + h * 36.0);
  float env = smoothstep(-4.0, 22.0, distBehind) * (1.0 - smoothstep(90.0, 250.0, distBehind));
  return dotMask * twinkle * env;
}

void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 rel = px - uOrigin;

  vec2 shaped = vec2(rel.x * 0.94, rel.y);
  float dist = max(length(shaped), 0.001);
  vec2 normal = shaped / dist;
  float angle = atan(shaped.y, shaped.x);
  float swell = 16.0 * (0.62 * sin(angle * 2.0 + uTime * 1.4) + 0.38 * sin(angle * 3.0 - uTime * 1.8 + 1.7));
  float d = dist - (uRadius + swell);

  // Realistic physical optical lens refraction along the passing wave ring
  float invW = d > 0.0 ? 0.0095 : 0.0062;
  float dn = d * invW;
  float lensEnv = exp(-dn * dn);
  vec2 waveDisp = -normal * (uEnergy * 48.0 * lensEnv);
  float blurPx = uEnergy * 10.0 * lensEnv;

  // Crisp wipe: ahead of the wave shows the real landing page; behind reveals live /docs/
  float pageCover = uRingOnly > 0.5 ? 0.0 : smoothstep(-42.0, 42.0, d);
  vec3 fromCol = (uHasTex > 0.5 && pageCover > 0.002)
    ? sampleLensed(texUv, waveDisp, blurPx)
    : vec3(0.05);

  // Refined orange liquid-glass crest (luminous specular highlight, not muddy fog)
  float hueT = fract(angle * 0.159155 + 0.5 + uTime * 0.18);
  vec3 bandCol = orangePalette(hueT);
  float coreNorm = (d + 4.0) * 0.048;
  float core = exp(-coreNorm * coreNorm);
  bandCol = mix(bandCol, vec3(1.0, 0.97, 0.93), core * 0.62);

  float aT = 1.0 - clamp(d / 120.0, 0.0, 1.0);
  float bT = 1.0 - clamp(-d / 250.0, 0.0, 1.0);
  float bandA = (d > 0.0 ? aT * aT * aT : bT * bT * bT) * 0.58 * uEnergy;

  vec3 rgb = fromCol * pageCover;
  float alpha = pageCover;
  rgb = mix(rgb, bandCol, bandA) + bandCol * bandA * (1.0 - alpha);
  alpha = clamp(alpha + bandA * (1.0 - alpha), 0.0, 1.0);

  // Delicate sparkle particles trailing the glass crest
  float sp = sparkles(px, -d, uTime) * uEnergy;
  rgb += vec3(1.0, 0.97, 0.92) * sp * 0.85;
  alpha = clamp(alpha + sp * 0.75, 0.0, 1.0);

  // Soft orange perimeter glow + hairline as the wave exits
  float edgeDist = min(min(px.x, uRes.x - px.x), min(px.y, uRes.y - px.y));
  if (edgeDist < 42.0 && uRimFade > 0.002) {
    float perim = fract((px.x + px.y) / (uRes.x + uRes.y) + uTime * 0.15);
    float rNorm = edgeDist * 0.068;
    float hNorm = edgeDist * 0.65;
    float rimA = exp(-rNorm * rNorm) * 0.55 * uRimFade;
    float hairA = exp(-hNorm * hNorm) * 0.80 * uRimFade;
    vec3 rimCol = orangePalette(perim + 0.2);
    rgb += rimCol * rimA + mix(rimCol, vec3(1.0), 0.82) * hairA;
    alpha = clamp(max(alpha, max(rimA, hairA)), 0.0, 1.0);
  }

  outColor = vec4(rgb, alpha);
}`;

// Natural fluid wave momentum: gentle launch -> steady glide -> smooth settle (no sprint-then-stall!)
function easeFluid(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5
    ? 2 * x * x
    : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

let cachedShot = null;
let cachedTarget = null;
let capturePromise = null;
const prefetched = new Map();

export function prefetchDocs(href) {
  if (!href || prefetched.has(href)) return prefetched.get(href);
  const base = document.body.dataset.base ?? "";
  // Preload site.css into HTTP cache WITHOUT applying it to the landing page!
  if (!document.head.querySelector(`link[rel="preload"][href="${base}/site.css"]`)) {
    const preload = document.createElement("link");
    preload.rel = "preload";
    preload.as = "style";
    preload.href = `${base}/site.css`;
    document.head.append(preload);
  }
  const p = (async () => {
    try {
      const res = await fetch(href, { headers: { Accept: "text/html" } });
      if (!res.ok) return null;
      const html = await res.text();
      const parsed = new DOMParser().parseFromString(html, "text/html");
      return parsed.querySelector("main") && parsed.querySelector(".sidebar") ? parsed : null;
    } catch {
      return null;
    }
  })();
  prefetched.set(href, p);
  return p;
}

export function warmPageCapture(immediate = false) {
  if (reduced()) return Promise.resolve(null);
  if (capturePromise && !immediate) return capturePromise;
  const base = document.body.dataset.base ?? "";
  capturePromise = (async () => {
    try {
      await document.fonts?.ready;
      if (!immediate) {
        await new Promise(resolve => {
          const last = document.querySelector(".rs-footer");
          if (!last) { setTimeout(resolve, 1300); return; }
          let done = false;
          const finish = () => { if (!done) { done = true; resolve(); } };
          last.addEventListener("animationend", finish, { once: true });
          setTimeout(finish, 1350);
        });
      }
      const target = document.querySelector(".rs-wrap") || document.body;
      cachedTarget = target;
      const { captured } = await import(`${base}/glass/capture.js`);
      await new Promise(resolve => {
        const done = () => {
          try {
            const c = captured(target, true, () => {});
            if (c) cachedShot = c;
          } catch {}
          resolve();
        };
        const existing = captured(target, true, done);
        if (existing) {
          cachedShot = existing;
          resolve();
        }
        setTimeout(resolve, 1500);
      });
    } catch {}
    return cachedShot;
  })();
  return capturePromise;
}

function createGL(canvas, sourceCanvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(prog);

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  let hasTex = 0;
  if (sourceCanvas && sourceCanvas.width > 0 && sourceCanvas.height > 0 && cachedTarget) {
    const viewCanvas = document.createElement("canvas");
    viewCanvas.width = Math.min(1024, Math.round(innerWidth));
    viewCanvas.height = Math.min(640, Math.round(innerHeight));
    const sx = viewCanvas.width / innerWidth;
    const sy = viewCanvas.height / innerHeight;
    const vc = viewCanvas.getContext("2d");
    vc.fillStyle = getComputedStyle(document.body).backgroundColor || "#ffffff";
    vc.fillRect(0, 0, viewCanvas.width, viewCanvas.height);
    const tr = cachedTarget.getBoundingClientRect();
    vc.drawImage(sourceCanvas, tr.left * sx, tr.top * sy, tr.width * sx, tr.height * sy);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, viewCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    hasTex = 1;
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  const uni = name => gl.getUniformLocation(prog, name);
  gl.uniform1i(uni("uFromTex"), 0);
  return {
    gl,
    hasTex,
    uRes: uni("uRes"),
    uOrigin: uni("uOrigin"),
    uTime: uni("uTime"),
    uRadius: uni("uRadius"),
    uEnergy: uni("uEnergy"),
    uRimFade: uni("uRimFade"),
    uHasTex: uni("uHasTex"),
    uRingOnly: uni("uRingOnly"),
  };
}

function mountOverlay() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100dvh",
    zIndex: "99999",
    pointerEvents: "none",
  });
  document.documentElement.append(canvas);
  canvas.width = Math.round(innerWidth);
  canvas.height = Math.round(innerHeight);
  return canvas;
}

function loadStylesheet(href) {
  return new Promise(resolve => {
    const existing = [...document.head.querySelectorAll('link[rel="stylesheet"]')].find(l => l.getAttribute("href") === href);
    if (existing) { resolve(existing); return; }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve(link);
    link.onerror = () => resolve(link);
    document.head.append(link);
  });
}

let inFlight = false;

export async function launchDocsWave(href, originX, originY, triggerEl) {
  if (inFlight) return;
  if (reduced()) {
    location.href = href;
    return;
  }
  inFlight = true;

  const ox = originX ?? innerWidth * 0.5;
  const oy = originY ?? innerHeight * 0.5;
  const base = document.body.dataset.base ?? "";

  if (triggerEl) {
    triggerEl.style.transition = "transform 220ms cubic-bezier(.22,1,.36,1)";
    triggerEl.style.transform = "scale(0.96)";
  }

  if (!cachedShot) {
    for (const el of document.querySelectorAll(".anim-in")) {
      el.style.animation = "none";
      el.style.opacity = "1";
      el.style.transform = "none";
      el.style.filter = "none";
    }
    await Promise.race([warmPageCapture(true), new Promise(r => setTimeout(r, 400))]);
  }

  const docsDoc = await prefetchDocs(href);
  if (!docsDoc) {
    inFlight = false;
    location.href = href;
    return;
  }

  const canvas = mountOverlay();
  const state = createGL(canvas, cachedShot);
  if (!state) {
    canvas.remove();
    inFlight = false;
    location.href = href;
    return;
  }

  const renderFrame = (timeSec, radius, energy, rimFade) => {
    const { gl } = state;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(state.uRes, innerWidth, innerHeight);
    gl.uniform2f(state.uOrigin, ox, oy);
    gl.uniform1f(state.uTime, timeSec);
    gl.uniform1f(state.uRadius, radius);
    gl.uniform1f(state.uEnergy, energy);
    gl.uniform1f(state.uRimFade, rimFade);
    gl.uniform1f(state.uHasTex, state.hasTex);
    gl.uniform1f(state.uRingOnly, 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  // Paint frame 0 immediately (exact landing page, radius = -80 so zero jump!)
  renderFrame(0, -80, 0, 0);

  // Now that the opaque WebGL2 canvas covers the viewport, swap stylesheets + <body> invisibly!
  await loadStylesheet(`${base}/site.css`);
  try {
    const savedTheme = localStorage.getItem("theme");
    document.documentElement.dataset.theme = savedTheme || "dark";
    document.documentElement.dataset.mode = document.documentElement.dataset.theme;
  } catch {
    document.documentElement.dataset.theme = "dark";
    document.documentElement.dataset.mode = "dark";
  }
  for (const link of document.head.querySelectorAll('link[rel="stylesheet"]')) {
    if (link.getAttribute("href")?.includes("landing.css")) link.remove();
  }
  for (const link of docsDoc.head.querySelectorAll('link[href*="fonts.googleapis.com"]')) {
    if (!document.head.querySelector(`link[href="${link.getAttribute("href")}"]`)) {
      document.head.append(document.importNode(link, true));
    }
  }
  document.title = docsDoc.title;
  document.body.className = docsDoc.body.className;
  for (const key of Object.keys(document.body.dataset)) delete document.body.dataset[key];
  for (const [key, val] of Object.entries(docsDoc.body.dataset)) document.body.dataset[key] = val;
  document.body.replaceChildren(...[...docsDoc.body.childNodes].map(n => document.importNode(n, true)));
  history.pushState({ docScroll: 0 }, "", href);
  scrollTo({ top: 0, behavior: "instant" });

  // Natural, continuous, silky fluid wave from the button across the entire screen
  const maxR = Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy)) * 1.24;
  const start = performance.now();
  const travelMs = 1550;
  const totalMs = 2050;
  let booted = false;

  function frame(now) {
    const elapsed = now - start;
    const p = Math.min(1, elapsed / travelMs);
    const radius = -60 + (maxR + 60) * easeFluid(p);
    // Smooth ramp-in over first 180ms and ramp-out as wave leaves the corners
    const rampIn = Math.min(1, elapsed / 180);
    const rampOut = 1 - Math.max(0, (elapsed - 1250) / 700);
    const energy = rampIn * rampOut;
    const rimFade = Math.sin(Math.min(1, elapsed / totalMs) * Math.PI);

    renderFrame(elapsed * 0.0008, radius, Math.max(0, energy), Math.max(0, rimFade));

    if (!booted && elapsed >= travelMs - 120) {
      booted = true;
      import(`${base}/site.js?v=${Date.now()}`).catch(() => {});
      import(`${base}/chrome.js?v=${Date.now()}`).catch(() => {});
    }

    if (elapsed < totalMs) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
      inFlight = false;
    }
  }
  requestAnimationFrame(frame);
}

export function resumeDocsWave() {}

// Locked 120fps GPU circular wipe (zero capture.js, zero extra WebGL context, zero lag!)
function runCircularWipe(button, onSwap, duration = 600) {
  if (reduced() || !document.startViewTransition) {
    onSwap();
    return Promise.resolve();
  }
  const rect = button?.getBoundingClientRect();
  const ox = rect ? Math.round(rect.left + rect.width / 2) : innerWidth - 48;
  const oy = rect ? Math.round(rect.top + rect.height / 2) : 32;
  const maxR = Math.ceil(Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy)));

  const transition = document.startViewTransition(() => {
    onSwap();
  });

  transition.ready.then(() => {
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${ox}px ${oy}px)`,
          `circle(${maxR}px at ${ox}px ${oy}px)`,
        ],
      },
      {
        duration,
        easing: "cubic-bezier(.22, 1, .36, 1)",
        pseudoElement: "::view-transition-new(root)",
      },
    );
  }).catch(() => {});

  return transition.finished.catch(() => {});
}

// Theme toggle: 120fps circular wipe from the Theme button
export function toggleThemeWithWave(button, applyTheme) {
  runCircularWipe(button, () => {
    applyTheme();
    dispatchEvent(new Event("docs:theme"));
  }, 580);
}

// Language switch (EN <-> RU): 120fps circular wipe from the EN/RU button
let langInFlight = false;
export async function switchLanguageSmoothly(href, mode = "docs", button = null) {
  if (langInFlight) return;
  if (reduced()) {
    location.href = href;
    return;
  }
  langInFlight = true;

  try {
    const res = await fetch(href, { headers: { Accept: "text/html" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");

    const applyLangDom = () => {
      document.documentElement.lang = doc.documentElement.lang;
      document.title = doc.title;
      history.pushState(history.state, "", href);

      if (mode === "landing") {
        for (const sel of [".rs-hero", ".rs-pillars", ".rs-open", ".rs-footer"]) {
          const cur = document.querySelector(sel);
          const nxt = doc.querySelector(sel);
          if (cur && nxt) {
            const clone = document.importNode(nxt, true);
            for (const el of [clone, ...clone.querySelectorAll(".anim-in")]) {
              el.classList?.remove("anim-in");
            }
            cur.replaceWith(clone);
          }
        }
        const curLang = document.querySelector(".rs-lang");
        const nxtLang = doc.querySelector(".rs-lang");
        if (curLang && nxtLang) {
          curLang.href = nxtLang.getAttribute("href");
          curLang.textContent = nxtLang.textContent;
        }
        import("./metal.js").then(({ attachLiquidMetal }) => {
          attachLiquidMetal(document.querySelector(".rs-cmd"));
        }).catch(() => {});
        warmPageCapture(true);
      } else {
        document.body.dataset.home = doc.body.dataset.home;
        for (const sel of ["main", ".toc", "footer.site"]) {
          const cur = document.querySelector(sel);
          const nxt = doc.querySelector(sel);
          if (cur && nxt) cur.replaceWith(document.importNode(nxt, true));
        }
        const curNav = document.querySelector(".sidebar nav");
        const nxtNav = doc.querySelector(".sidebar nav");
        if (curNav && nxtNav) {
          const indicator = curNav.querySelector(".nav-indicator");
          const groups = [...nxtNav.children].map(n => document.importNode(n, true));
          curNav.replaceChildren(...(indicator ? [indicator, ...groups] : groups));
        }
        const curPill = document.querySelector(".sidebar-pill");
        const nxtPill = doc.querySelector(".sidebar-pill");
        if (curPill && nxtPill) curPill.replaceWith(document.importNode(nxtPill, true));
        const curLang = document.querySelector(".lang");
        const nxtLang = doc.querySelector(".lang");
        if (curLang && nxtLang) {
          curLang.href = nxtLang.getAttribute("href");
          curLang.textContent = nxtLang.textContent;
        }
        const curLogo = document.querySelector(".logo");
        const nxtLogo = doc.querySelector(".logo");
        if (curLogo && nxtLogo) curLogo.href = nxtLogo.getAttribute("href");
        const curVer = document.querySelector(".version");
        const nxtVer = doc.querySelector(".version");
        if (curVer && nxtVer) {
          curVer.href = nxtVer.getAttribute("href");
          curVer.title = nxtVer.title;
        }
        const curNavHeading = document.querySelector(".nav-heading span");
        const nxtNavHeading = doc.querySelector(".nav-heading span");
        if (curNavHeading && nxtNavHeading) curNavHeading.textContent = nxtNavHeading.textContent;
        const curSearch = document.querySelector(".search-open span");
        const nxtSearch = doc.querySelector(".search-open span");
        if (curSearch && nxtSearch) curSearch.textContent = nxtSearch.textContent;
        const curInput = document.querySelector("dialog.search input");
        const nxtInput = doc.querySelector("dialog.search input");
        if (curInput && nxtInput) curInput.placeholder = nxtInput.placeholder;
        const newMain = document.querySelector("main");
        if (newMain?.querySelector("[data-stage], [data-playground]")) {
          const b = document.body.dataset.base ?? "";
          import(`${b}/demo.js`).then(m => m.mountDemos?.(newMain)).catch(() => {});
        }
        dispatchEvent(new Event("docs:lang"));
        dispatchEvent(new Event("docs:route"));
      }
    };

    await runCircularWipe(button, applyLangDom, 620);
  } catch {
    location.href = href;
  } finally {
    langInFlight = false;
  }
}
