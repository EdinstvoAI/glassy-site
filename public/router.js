const getHome = () => document.body.dataset.home;
const base = document.body.dataset.base;
const isRussian = () => document.documentElement.lang === "ru";
let navigation = 0;
let request;
let transition;
let dispose = () => {};
let displayed = location.href;
let examples;
const prefetchCache = new Map();

function glideIn(element, duration = 220) {
  if (!element) return;
  const current = element.animate(
    [
      { opacity: 0, transform: "translateY(6px)", filter: "blur(2px)" },
      { opacity: 1, transform: "translateY(0)", filter: "blur(0px)" },
    ],
    { duration, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "both" }
  );
  transition = current;
  current.finished.catch(() => {}).finally(() => {
    current.cancel();
    if (transition === current) transition = null;
  });
}

function saveScroll() {
  history.replaceState({ ...history.state, docScroll: scrollY }, "");
}

async function prepare(main) {
  if (!main.querySelector("[data-stage], [data-playground]")) return null;
  const ver = document.body.dataset.version ? `?v=${encodeURIComponent(document.body.dataset.version)}` : "";
  examples ??= import(`${base}/demo.js${ver}`);
  return examples;
}
async function mount(main, id) {
  const module = await prepare(main);
  if (module && id === navigation && main.isConnected) dispose = module.mountDemos(main);
}

function scrollToPage(url, position) {
  let target;
  try { target = document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch {}
  if (target) target.scrollIntoView();
  else scrollTo({ top: position, behavior: "instant" });
}

function setSidebarActive(pathname, sync = true) {
  for (const link of document.querySelectorAll(".sidebar a")) {
    const linkUrl = new URL(link.href);
    if (!linkUrl.hash && linkUrl.pathname === pathname) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  dispatchEvent(new Event(sync ? "docs:route" : "docs:nav-pending"));
}

function prefetchUrl(href) {
  if (prefetchCache.has(href)) return;
  const p = fetch(href, { headers: { Accept: "text/html" } })
    .then(async res => {
      if (!res.ok) return null;
      if (new URL(res.url).origin !== location.origin || !res.headers.get("content-type")?.includes("text/html")) return null;
      return res.text();
    })
    .catch(() => null);
  prefetchCache.set(href, p);
  // Keep cache fresh (30s) and bounded
  if (prefetchCache.size > 24) prefetchCache.delete(prefetchCache.keys().next().value);
  setTimeout(() => { if (prefetchCache.get(href) === p) prefetchCache.delete(href); }, 30000);
}

async function navigate(url, { pop = false, position = 0 } = {}) {
  const id = ++navigation;
  const previousPath = new URL(displayed).pathname;
  request?.abort();
  transition?.cancel();
  request = new AbortController();
  if (!pop) saveScroll();
  document.body.dataset.navigating = "";
  document.querySelector("main").setAttribute("aria-busy", "true");
  dispatchEvent(new Event("docs:close-menu"));
  document.querySelector("dialog.search")?.close();

  // Immediately glide the WebGL glass sidebar indicator without mutating subsections yet
  setSidebarActive(url.pathname, false);

  try {
    let htmlText = null;
    const cached = prefetchCache.get(url.href);
    if (cached) {
      prefetchCache.delete(url.href);
      htmlText = await cached;
    }
    if (htmlText === null) {
      const response = await fetch(url.href, { signal: request.signal, headers: { Accept: "text/html" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (new URL(response.url).origin !== location.origin || !response.headers.get("content-type")?.includes("text/html")) throw new Error("Unexpected document response");
      htmlText = await response.text();
    }
    const page = new DOMParser().parseFromString(htmlText, "text/html");
    const article = page.querySelector("main"), contents = page.querySelector(".toc");
    if (!article || !contents || page.documentElement.lang !== document.documentElement.lang) throw new Error("Invalid documentation page");
    const module = await prepare(article);
    if (id !== navigation) return;

    const replace = () => {
      if (id !== navigation) return;
      dispose(); dispose = () => {};
      const main = document.importNode(article, true);
      const toc = document.importNode(contents, true);
      document.querySelector("main").replaceWith(main);
      document.querySelector(".toc").replaceWith(toc);
      document.title = page.title;
      displayed = url.href;
      document.querySelector(".lang").href = page.querySelector(".lang").getAttribute("href");
      setSidebarActive(url.pathname);
      if (!pop) history.pushState({ docScroll: 0 }, "", url.href);
      scrollToPage(url, position);
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
      if (module) dispose = module.mountDemos(main);
      scrollToPage(url, position);
      return { main, toc };
    };

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const swapped = replace();
    if (!reduced && swapped) {
      glideIn(swapped.main, 220);
      swapped.toc?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
    }
  } catch (error) {
    if (id !== navigation || error.name === "AbortError") return;
    setSidebarActive(previousPath);
    const main = document.querySelector("main");
    main.querySelector(".nav-error")?.remove();
    const notice = document.createElement("p"), retry = document.createElement("a");
    notice.className = "nav-error"; notice.setAttribute("role", "alert");
    notice.append(isRussian() ? "Не удалось загрузить страницу. " : "Could not load this page. ");
    retry.href = url.href; retry.textContent = isRussian() ? "Повторить" : "Try again";
    notice.append(retry); main.prepend(notice);
    console.warn("Documentation navigation failed.", error);
  } finally {
    if (id === navigation) {
      delete document.body.dataset.navigating;
      document.querySelector("main").removeAttribute("aria-busy");
    }
  }
}

// Prefetch docs pages on mouse hover so clicking feels instantaneous (0ms)
document.addEventListener("pointerenter", event => {
  if (event.pointerType !== "mouse") return;
  const link = event.target?.closest?.("a[href]");
  if (!link || link.target || link.hasAttribute("download") || link.classList.contains("lang")) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(`${getHome()}/`)) return;
  if (url.pathname === new URL(displayed).pathname) return;
  prefetchUrl(url.href);
}, true);

document.addEventListener("click", event => {
  const link = event.target.closest("a[href]");
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute("download") || link.classList.contains("lang")) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(`${getHome()}/`)) return;
  const current = new URL(displayed);
  if (url.pathname === current.pathname && url.search === current.search) {
    dispatchEvent(new Event("docs:close-menu"));
    if (!url.hash) { event.preventDefault(); scrollTo({ top: 0, behavior: "instant" }); }
    return;
  }
  event.preventDefault();
  navigate(url);
});
addEventListener("docs:lang", () => {
  displayed = location.href;
  prefetchCache.clear();
});
addEventListener("popstate", event => {
  if (!location.pathname.startsWith(`${getHome()}/`)) { location.reload(); return; }
  const next = new URL(location.href);
  const current = new URL(displayed);
  if (next.pathname === current.pathname && next.search === current.search) {
    displayed = next.href;
    scrollToPage(next, event.state?.docScroll ?? 0);
    return;
  }
  navigate(next, { pop: true, position: event.state?.docScroll ?? 0 });
});
addEventListener("pagehide", saveScroll);
history.scrollRestoration = "manual";
saveScroll();
mount(document.querySelector("main"), navigation).catch(error => console.warn("Documentation examples could not initialize.", error));
