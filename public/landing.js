import "./snow.js";
import { launchDocsWave, prefetchDocs, switchLanguageSmoothly, toggleThemeWithWave, warmPageCapture } from "./wave.js";
import { attachLiquidMetal } from "./metal.js";

const root = document.documentElement;
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : darkQuery.matches);
root.dataset.mode = isDark() ? "dark" : "light";

document.querySelector(".rs-theme")?.addEventListener("click", event => {
  const next = isDark() ? "light" : "dark";
  toggleThemeWithWave(event.currentTarget, () => {
    root.dataset.theme = next;
    root.dataset.mode = next;
    try { localStorage.setItem("theme", next); } catch {}
    // Re-capture landing page snapshot in the newly selected theme
    warmPageCapture(true);
  });
});

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
warmPageCapture();
attachLiquidMetal(document.querySelector(".rs-cmd"));

// Preload /docs/ HTML + site.css on hover so clicking triggers the wave at 0ms!
document.addEventListener("pointerenter", event => {
  if (!document.body.classList.contains("rs-body")) return;
  const link = event.target.closest?.('a[href*="/docs/"]');
  if (link) prefetchDocs(link.href);
}, true);

// Launch 1-to-1 WebGL2 wave ONLY when navigating from the landing page into /docs/
document.addEventListener("click", event => {
  if (!document.body.classList.contains("rs-body")) return;
  const link = event.target.closest('a[href*="/docs/"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const rect = link.getBoundingClientRect();
  launchDocsWave(link.href, rect.left + rect.width / 2, rect.top + rect.height / 2, link);
});

// Exact Figma mascot + silky cursor-tracking & blinking eyes
const mascotIcon = document.querySelector("#mascot-icon");
const mascotCanvas = document.querySelector("#mascot-canvas");
const mascotImg = mascotIcon?.querySelector("img");

if (mascotIcon && mascotCanvas && mascotImg && !reducedMotion) {
  const ctx = mascotCanvas.getContext("2d");
  let eyeCurX = 0, eyeCurY = 0, eyeTarX = 0, eyeTarY = 0;
  let blinkScale = 1;

  function drawMascot() {
    if (!mascotImg.complete || !mascotImg.naturalWidth) return;
    ctx.clearRect(0, 0, 128, 128);
    ctx.drawImage(mascotImg, 0, 0, 128, 128);

    // Softly blend over static eye spots with exact inner face tone (#d76439)
    const cover = ctx.createRadialGradient(64, 52, 6, 64, 52, 34);
    cover.addColorStop(0, "rgba(215, 100, 57, 0.98)");
    cover.addColorStop(0.74, "rgba(215, 100, 57, 0.92)");
    cover.addColorStop(1, "rgba(215, 100, 57, 0)");
    ctx.fillStyle = cover;
    ctx.beginPath();
    ctx.ellipse(64, 52, 30, 19, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft-blurred white eyes tracking cursor
    ctx.save();
    ctx.filter = "blur(1.4px)";
    ctx.fillStyle = "rgba(248, 246, 248, 0.94)";
    const lx = 51 + eyeCurX;
    const rx = 77 + eyeCurX;
    const ey = 52 + eyeCurY;
    const ry = Math.max(1.2, 8.8 * blinkScale);
    ctx.beginPath(); ctx.ellipse(lx, ey, 6.2, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(rx, ey, 6.2, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  addEventListener("pointermove", event => {
    const r = mascotIcon.getBoundingClientRect();
    const dx = event.clientX - (r.left + r.width / 2);
    const dy = event.clientY - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy) || 1;
    const strength = Math.min(1, dist / 220);
    eyeTarX = (dx / dist) * 7.2 * strength;
    eyeTarY = (dy / dist) * 6.0 * strength;
  }, { passive: true });

  addEventListener("pointerleave", () => { eyeTarX = 0; eyeTarY = 0; });

  function tickEyes() {
    eyeCurX += (eyeTarX - eyeCurX) * 0.14;
    eyeCurY += (eyeTarY - eyeCurY) * 0.14;
    drawMascot();
    requestAnimationFrame(tickEyes);
  }
  if (mascotImg.complete) requestAnimationFrame(tickEyes);
  else mascotImg.addEventListener("load", () => requestAnimationFrame(tickEyes), { once: true });

  function scheduleBlink() {
    setTimeout(() => {
      blinkScale = 0.12;
      setTimeout(() => {
        blinkScale = 1;
        scheduleBlink();
      }, 125);
    }, 2800 + Math.random() * 3400);
  }
  scheduleBlink();
}

document.addEventListener("click", event => {
  const langLink = event.target.closest?.(".rs-lang");
  if (!langLink || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  switchLanguageSmoothly(langLink.href, "landing", langLink);
});

// Copy install command button (delegated so it keeps working after in-place language switch!)
document.addEventListener("click", async event => {
  const btn = event.target.closest(".rs-cmd");
  if (!btn) return;
  const cmd = btn.dataset.cmd;
  if (!cmd) return;
  try { await navigator.clipboard.writeText(cmd); } catch {}
  btn.classList.add("copied");
  setTimeout(() => btn.classList.remove("copied"), 1300);
});
