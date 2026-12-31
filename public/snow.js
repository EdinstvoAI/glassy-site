// Lightweight festive falling snow overlay (auto-pauses when hidden, respects prefers-reduced-motion)
if (typeof window !== "undefined" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("data-engine", "snow");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "9999",
  });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");

  if (ctx) {
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;

    const count = Math.min(72, Math.max(36, Math.round(window.innerWidth / 22)));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.9 + Math.random() * 2.2,
      vy: 18 + Math.random() * 34,
      vx: (Math.random() - 0.5) * 14,
      phase: Math.random() * Math.PI * 2,
      sway: 0.5 + Math.random() * 1.1,
      alpha: 0.25 + Math.random() * 0.55,
    }));

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener("resize", resize, { passive: true });

    const isDarkTheme = () => {
      const root = document.documentElement;
      return root.dataset.theme ? root.dataset.theme === "dark" : root.dataset.mode !== "light";
    };

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (document.visibilityState !== "visible") { last = now; return; }
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      ctx.clearRect(0, 0, width, height);
      const dark = isDarkTheme();
      const rgb = dark ? "255, 255, 255" : "148, 163, 184";
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += dt * f.sway;
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(f.phase) * 12) * dt;
        if (f.y > height + 6) { f.y = -6; f.x = Math.random() * width; }
        if (f.x < -8) f.x = width + 8;
        else if (f.x > width + 8) f.x = -8;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(dark ? f.alpha : f.alpha * 0.72).toFixed(2)})`;
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(tick);
  }
}
