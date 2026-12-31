import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";

const base = process.env.BASE ?? "";
const github = "https://github.com/EdinstvoAI/glassy";
const localEngine = "../edinstvo-glass";
const engineSource = process.env.GLASS_SOURCE ?? (existsSync(join(localEngine, "dist/index.js")) ? localEngine : "node_modules/@edinstvo/glass");
const version = JSON.parse(readFileSync(join(engineSource, "package.json"), "utf8")).version;
const parseVer = (v) => String(v).split(".").map((n) => Number(n) || 0);
const [curMajor, curMinor] = parseVer(version);
const isActiveSince = (since) => {
  if (!since) return false;
  const [maj, min] = parseVer(since);
  return maj === curMajor && min === curMinor;
};
const compareVer = (a, b) => {
  const pa = parseVer(a), pb = parseVer(b);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};
const latestActiveSince = (slug, explicitSince) => {
  const raw = readFileSync(`content/${slug || "index"}.html`, "utf8");
  const found = [];
  if (explicitSince && isActiveSince(explicitSince)) found.push(explicitSince);
  for (const [, v] of raw.matchAll(/data-since="([^"]+)"/g)) {
    if (isActiveSince(v)) found.push(v);
  }
  if (!found.length) return null;
  return found.sort(compareVer).at(-1);
};

const nav = [
  ["Getting started", [["", "Introduction"], ["installation", "Installation"], ["first", "Your first glass"], ["frameworks", "Frameworks"], ["ai", "AI & Agents", { since: "1.2.0", kind: "new" }]]],
  ["Interactive", [["examples", "Examples", { since: "1.2.0", kind: "new" }], ["playground", "Playground"], ["debugger", "Debugger", { since: "1.2.3", kind: "new" }], ["performance", "Load test"]]],
  ["Architecture", [["how", "How glass works"], ["web-components", "Web components"], ["backdrop", "Backdrop", { since: "1.2.0", kind: "updated" }], ["layers", "Layers"]]],
  ["Optics & Physics", [["material", "Material"], ["themes", "Themes & Variants", { since: "1.2.5", kind: "new" }], ["optics", "Optics", { since: "1.2.0", kind: "updated" }], ["lighting", "Lighting"], ["geometry", "Geometry", { since: "1.2.0", kind: "updated" }], ["motion", "Motion", { since: "1.2.0", kind: "updated" }], ["effects", "Click effects", { since: "1.2.4", kind: "new" }], ["merge", "Merge", { since: "1.2.0", kind: "updated" }], ["adaptation", "Adaptation"]]],
  ["Guides", [["text-on-glass", "Text on glass"], ["text-behind-glass", "Text behind glass"], ["gradients", "CSS gradients"], ["cross-origin", "Images from other domains"], ["figma", "Figma"]]],
  ["Reference", [["reference", "API"], ["changelog", "Changelog", { since: "1.2.5", kind: "updated" }]]],
];

const ru = JSON.parse(readFileSync("content/ru.json", "utf8"));
const icons = {
  "Getting started": '<path d="M5 19c2-6 6-10 14-14-4 8-8 12-14 14Zm0 0 3-1M9 11l4 4"/>',
  Interactive: '<path d="M8 6v12l10-6Z"/>',
  Architecture: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  "Optics & Physics": '<path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4Zm16 0h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6Z"/>',
  Guides: '<path d="M6 4h12v16l-6-4-6 4Z"/>',
  Reference: '<path d="m8 8-4 4 4 4m8-8 4 4-4 4M14 5l-4 14"/>',
};
const icon = (group) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[group]}</svg>`;
const pages = nav.flatMap(([group, items]) => items.map(([slug, title, meta]) => ({ group, slug, title, meta })));
const pageLatestSince = new Map(pages.map(({ slug, meta }) => [slug, latestActiveSince(slug, meta?.since)]));
let lang = "en";
const t = (text) => (lang === "ru" ? ru.ui[text] ?? text : text);
const home = (language) => `${base}${language === "ru" ? "/ru" : ""}/docs`;
const href = (slug, language = lang) => `${home(language)}/${slug ? `${slug}/` : ""}`;
function versionChip(since, kind = "new") {
  if (!isActiveSince(since)) return "";
  const label = escape(String(since));
  const title = lang === "ru"
    ? (kind === "updated" ? `Обновлено в v${label}` : `Новое в v${label}`)
    : (kind === "updated" ? `Updated in v${label}` : `New in v${label}`);
  return `<span class="ver-chip" data-since="${label}" title="${title}">${label}</span>`;
}

function translate(slug, raw) {
  if (lang === "en") return raw.replaceAll("{{version}}", version);
  const standalone = `content/ru/${slug || "index"}.html`;
  if (existsSync(standalone)) return readFileSync(standalone, "utf8").replaceAll("{{version}}", version);
  const strings = [...ru[slug || "index"]];
  const pattern = /<(p|h2|th|b|span)>(.*?)<\/\1>|<td>(?!<code>)(.*?)<\/td>/g;
  const result = raw.replace(pattern, (match, tag, inner, cell) => {
    if (cell !== undefined && /^-?\d/.test(cell)) return `<td>${cell.replace(" to ", " – ")}</td>`;
    const next = strings.shift();
    if (next === undefined) throw new Error(`ru.json is short for ${slug}: ${match}`);
    return tag ? `<${tag}>${next}</${tag}>` : `<td>${next}</td>`;
  });
  if (strings.length) throw new Error(`ru.json has extra strings for ${slug}: ${strings[0]}`);
  return result.replace(/>(Get started|Open the playground)</g, (_, text) => `>${t(text)}<`).replaceAll("{{version}}", version);
}
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function highlight(text) {
  const tokens = /<!--[^]*?-->|\/\*[^]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[\w-]+\b[^>]*>|\b(?:import|from|export|default|const|let|return|function|new|await|async|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b/g;
  let result = "", end = 0;
  for (const match of text.matchAll(tokens)) {
    const value = match[0];
    const kind = /^(?:<!--|\/\/|\/\*)/.test(value) ? "comment" : /^["'`]/.test(value) ? "string" : value.startsWith("<") ? "tag" : /^\d/.test(value) ? "number" : "keyword";
    result += escape(text.slice(end, match.index)) + `<span class="syntax-${kind}">${escape(value)}</span>`;
    end = match.index + value.length;
  }
  return result + escape(text.slice(end));
}
const plain = (html) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
const anchor = (text) => plain(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

const origin = "https://glass.makark.ru";
const ogImage = `${origin}/og-image.png`;
const buildDate = new Date().toISOString().slice(0, 10);

function seoMeta({ title, description, pathEn, pathRu, language, type = "website", jsonLd }) {
  const canonicalPath = language === "ru" ? pathRu : pathEn;
  const canonical = `${origin}${canonicalPath}`;
  const altEn = `${origin}${pathEn}`;
  const altRu = `${origin}${pathRu}`;
  const locale = language === "ru" ? "ru_RU" : "en_US";
  const altLocale = language === "ru" ? "en_US" : "ru_RU";
  const desc = escape(description.slice(0, 165));
  const safeTitle = escape(title);
  const keywords = language === "ru"
    ? "Glassy, @edinstvo/glass, жидкое стекло, liquid glass, WebGL2, веб-компонент, преломление, дисперсия, glassmorphism, эффект стекла"
    : "Glassy, @edinstvo/glass, liquid glass, WebGL2 glass, refractive glass web component, glassmorphism, dispersion, frost, zero dependencies";
  return `<meta name="description" content="${desc}">
<meta name="keywords" content="${keywords}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="theme-color" content="#09090b" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${altEn}">
<link rel="alternate" hreflang="ru" href="${altRu}">
<link rel="alternate" hreflang="x-default" href="${altEn}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Glassy (@edinstvo/glass)">
<meta property="og:locale" content="${locale}">
<meta property="og:locale:alternate" content="${altLocale}">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="690">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${safeTitle}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${ogImage}">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;
}

const landingHref = (language = lang) => `${base}${language === "ru" ? "/ru/" : "/"}`;
const fontsLink = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap">`;
const themeBoot = `<script>try{var t=localStorage.getItem("theme");document.documentElement.dataset.theme=t||"dark"}catch(e){document.documentElement.dataset.theme="dark"}</script>`;

function render(page, index) {
  const raw = translate(page.slug, readFileSync(`content/${page.slug || "index"}.html`, "utf8"));
  const toc = [];
  const body = raw
    .replace(/<pre data-code="(\w+)">([\s\S]*?)<\/pre>/g, (_, language, code) => `<div class="code" data-language="${language}"><button class="copy" type="button">${t("Copy")}</button><pre><code data-language="${language}">${highlight(code.trim())}</code></pre></div>`)
    .replace(/href="([a-z][a-z-]*)\/"/g, (_, slug) => `href="${href(slug)}"`)
    .replace(/<h2(?:\s+data-since="([^"]+)")?(?:\s+data-kind="([^"]+)")?>([\s\S]*?)<\/h2>/g, (_, since, kind, text) => {
      const cleanText = text.replace(/\s*\(v\d+\.\d+(?:\.\d+)?\)\s*$/i, "").trim();
      const id = anchor(cleanText);
      const activeSince = since && isActiveSince(since) ? since : null;
      const chip = activeSince ? versionChip(activeSince, kind || "new") : "";
      toc.push([id, plain(cleanText), activeSince, kind || "new"]);
      return `<h2 id="${id}"${activeSince ? ` data-since="${escape(activeSince)}"` : ""}><a href="#${id}">${cleanText}</a>${chip}</h2>`;
    })
    .replace(/<table\b[\s\S]*?<\/table>/g, (tbl) => `<div class="table-wrap">${tbl}</div>`);
  const sidebar = nav.map(([group, items]) => `<section class="nav-group"><h2 class="nav-caption">${icon(group)}<span>${t(group)}</span></h2><ul>${items.map(([slug, title, meta]) => {
    const badgeSince = pageLatestSince.get(slug);
    return `<li><a href="${href(slug)}"${slug === page.slug ? ' aria-current="page"' : ""}><span class="nav-label">${t(title)}</span>${badgeSince ? versionChip(badgeSince, meta?.kind || "new") : ""}</a></li>`;
  }).join("")}</ul></section>`).join("");
  const links = [[github, "GitHub"], ["https://www.npmjs.com/package/@edinstvo/glass", "npm"], [`${base}/llms.txt`, "llms.txt"]];
  const prev = pages[index - 1];
  const next = pages[index + 1];
  const firstParagraph = plain(raw.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? "") || (lang === "ru" ? "Настоящее преломляющее стекло на WebGL2 без зависимостей." : "Real refractive liquid glass for the web, powered by WebGL2 with zero dependencies.");
  const pageTitle = `${t(page.title)} / Glassy`;
  const pathEn = `/docs/${page.slug ? `${page.slug}/` : ""}`;
  const pathRu = `/ru/docs/${page.slug ? `${page.slug}/` : ""}`;
  const docLd = [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: t(page.title),
      description: firstParagraph.slice(0, 165),
      url: `${origin}${lang === "ru" ? pathRu : pathEn}`,
      inLanguage: lang,
      dateModified: buildDate,
      image: ogImage,
      author: { "@type": "Organization", name: "Edinstvo", url: github },
      publisher: { "@type": "Organization", name: "Edinstvo", url: origin },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Glassy", item: `${origin}${lang === "ru" ? "/ru/" : "/"}` },
        { "@type": "ListItem", position: 2, name: t("Docs"), item: `${origin}${lang === "ru" ? "/ru/docs/" : "/docs/"}` },
        { "@type": "ListItem", position: 3, name: t(page.title), item: `${origin}${lang === "ru" ? pathRu : pathEn}` },
      ],
    },
  ];
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle}</title>
${seoMeta({ title: pageTitle, description: firstParagraph, pathEn, pathRu, language: lang, type: "article", jsonLd: docLd })}
<link rel="icon" href="${base}/icon.png">
${fontsLink}
<link rel="stylesheet" href="${base}/site.css?v=${version}">
${themeBoot}
<script type="module" src="${base}/site.js?v=${version}"></script>
<script type="module" src="${base}/chrome.js?v=${version}"></script>
</head>
<body data-base="${base}" data-home="${home(lang)}" data-version="${version}">
<canvas id="site-scene" aria-hidden="true"></canvas>
<header>
  <span class="frame-node left" aria-hidden="true"></span>
  <span class="frame-node right" aria-hidden="true"></span>
  <div class="brand">
  <a class="logo" href="${landingHref()}"><img class="logo-dark" src="${base}/logo.png" alt="Glassy" width="94" height="34"><img class="logo-light" src="${base}/logo-light.png" alt="Glassy" width="94" height="34"></a>
  <a class="version" href="${href("changelog")}" title="${t("Changelog")}"><span>v${version}</span></a>
  </div>
  <button class="search-open" type="button" aria-label="${t("Search")}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><span>${t("Search the docs")}</span><kbd data-search-shortcut>⌘ K</kbd></button>
  <div class="tools">
    <a class="tool lang" href="${href(page.slug, lang === "ru" ? "en" : "ru")}">${lang === "ru" ? "EN" : "RU"}</a>
    <button class="tool theme" type="button" aria-label="Theme"><svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg><svg class="moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg></button>
    <a class="tool" href="${github}" aria-label="GitHub"><svg viewBox="0 0 24 24" class="solid"><path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.700c-2.800.6-3.400-1.300-3.400-1.300-.4-1.200-1.100-1.500-1.100-1.500-.9-.6.1-.6.1-.6 1 .1 1.500 1 1.500 1 .9 1.500 2.300 1.100 2.900.8.1-.6.3-1.100.6-1.300-2.200-.3-4.500-1.100-4.500-5a3.900 3.900 0 0 1 1-2.700c-.1-.3-.4-1.300.1-2.600 0 0 .8-.3 2.700 1a9.400 9.400 0 0 1 5 0c1.900-1.300 2.700-1 2.700-1 .5 1.300.2 2.300.1 2.600a3.900 3.900 0 0 1 1 2.700c0 3.900-2.300 4.700-4.500 5 .4.300.7.900.7 1.900V21c0 .3.200.6.700.5A10 10 0 0 0 12 2Z"/></svg></a>
    <button class="tool menu" type="button" aria-label="${t("Menu")}" aria-controls="docs-navigation" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M4 8h16M4 16h16"/></svg></button>
  </div>
</header>
<div class="nav-scrim" aria-hidden="true"></div>
<div class="layout">
  <aside class="sidebar" id="docs-navigation" aria-label="${t("Docs")}">
    <div class="nav-heading"><span>${t("Docs")}</span><button class="tool nav-close" type="button" aria-label="${t("Close")}"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg></button></div>
    <nav>${sidebar}</nav>
  </aside>
  <main>
    <div class="doc-head">
      <p class="crumbs">${t(page.group)}<span>›</span><b>${t(page.title)}</b></p>
      <div class="doc-pager">
        ${prev ? `<a href="${href(prev.slug)}" aria-label="${t("Previous")}: ${t(prev.title)}" title="${t(prev.title)}"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></a>` : `<span class="disabled" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></span>`}
        ${next ? `<a href="${href(next.slug)}" aria-label="${t("Next")}: ${t(next.title)}" title="${t(next.title)}"><svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg></a>` : `<span class="disabled" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg></span>`}
      </div>
    </div>
    <h1>${t(page.title)}</h1>
    <div class="doc-actions">
      <button class="doc-action copy-page" type="button"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>${t("Copy page")}</span></button>
      <a class="doc-action" href="${base}/llms-full.txt"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg><span>llms.txt</span></a>
      <a class="doc-action" href="${github}"><svg viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg><span>${t("Source")}</span></a>
    </div>
    ${body}
    <footer>
      ${prev ? `<a href="${href(prev.slug)}"><small>${t("Previous")}</small>${t(prev.title)}</a>` : "<span></span>"}
      ${next ? `<a class="next" href="${href(next.slug)}"><small>${t("Next")}</small>${t(next.title)}</a>` : ""}
    </footer>
  </main>
  <aside class="toc">
    ${toc.length ? `<p>${t("On this page")}</p><ul class="toc-list">${toc.map(([id, text, since, kind]) => `<li><a href="#${id}"><span>${text}</span>${since ? versionChip(since, kind) : ""}</a></li>`).join("")}</ul>` : ""}
    <button class="back-to-top" type="button">↑ ${t("Back to top")}</button>
    <div class="toc-card">
      <p>${t("Links")}</p>
      <ul>${links.map(([url, text]) => `<li><a href="${url}">${text} ↗</a></li>`).join("")}</ul>
    </div>
  </aside>
</div>
<footer class="site">
  <div>
    <img class="logo-dark" src="${base}/logo.png" alt="Glassy" width="88" height="32"><img class="logo-light" src="${base}/logo-light.png" alt="Glassy" width="88" height="32">
    <p>${t("Docs")}<a href="${href("installation")}">${t("Installation")}</a><a href="${href("playground")}">${t("Playground")}</a><a href="${href("examples")}">${t("Examples")}</a></p>
    <p>${t("Project")}<a href="${github}">GitHub</a><a href="https://www.npmjs.com/package/@edinstvo/glass">npm</a><a href="${href("changelog")}">${t("Changelog")}</a><a href="${github}/releases">${t("Releases")}</a><a href="${github}/issues">${t("Issues")}</a></p>
    <small>MIT / Edinstvo</small>
  </div>
</footer>
<dialog class="search"><input type="search" placeholder="${t("Search the docs")}" aria-label="${t("Search the docs")}"><ul></ul></dialog>
</body>
</html>
`;
}

function renderLanding(language) {
  lang = language;
  const isRu = language === "ru";
  const docsUrl = href("");
  const copy = isRu
    ? {
        title: "Glassy — Настоящее стекло для веба на WebGL",
        h1Pre: "Настоящее стекло для веба, на ",
        leadA: "Один нативный веб-компонент: честное преломление, гауссово размытие и слияние капель — ",
        leadB: "одинаково на macOS и Windows",
        leadC: ", с ",
        leadD: "нулевыми зависимостями",
        leadE: ".",
        btnDocs: "Документация",
        btnPlay: "Песочница",
        metaExamples: "Примеры",
        metaApi: "Справочник API",
        metaRest: "Открытый код, MIT. Работает в HTML, React, Vue и Svelte.",
        stageHint: "Потяните стекло",
        modeMerge: "Слияние",
        modeFrost: "Матовость",
        modePrism: "Призма",
        pillLabel: "Живой WebGL · 60 fps",
        pillars: [
          ["Преломление и спектр", "Один общий WebGL-контекст рисует честное преломление кромки, хроматическую дисперсию, гауссово размытие и направленный свет."],
          ["Физика слияния", "Соседние стеклянные поверхности мягко тянутся друг к другу и физически сливаются в одну форму с пружинной динамикой."],
          ["Ноль зависимостей", "Нативный тег <code>&lt;edinstvo-glass&gt;</code> работает в HTML, React, Vue и Svelte без обёрток. Если GPU недоступен — плавный CSS-фолбэк."],
        ],
        openTitle: "О проекте",
        openTextPre: "Glassy разрабатывается командой Edinstvo как открытый инструмент. Исходники и релизы доступны на ",
        openTextMid: ", а все параметры оптики можно покрутить в ",
        openTextPost: ".",
        openLink2: "живой песочнице",
        legal: `MIT / Edinstvo · v${version}`,
      }
    : {
        title: "Glassy — Real glass for the web, built on WebGL",
        h1Pre: "Real glass for the web, built on ",
        leadA: "One native web component: true refraction, gaussian frost and liquid merge — ",
        leadB: "identical on macOS and Windows",
        leadC: ", with ",
        leadD: "zero dependencies",
        leadE: ".",
        btnDocs: "Documentation",
        btnPlay: "Playground",
        metaExamples: "Examples",
        metaApi: "API reference",
        metaRest: "Free and open source, MIT. Works in HTML, React, Vue and Svelte.",
        stageHint: "Drag the glass",
        modeMerge: "Merge",
        modeFrost: "Frost",
        modePrism: "Prism",
        pillLabel: "Live WebGL · 60 fps",
        pillars: [
          ["Refraction & spectrum", "One shared WebGL context renders physical edge refraction, chromatic dispersion, true gaussian frost and angled rim light."],
          ["Liquid merge physics", "Neighboring glass surfaces stretch toward each other and physically fuse into a single body with spring dynamics."],
          ["Zero dependencies", "Native <code>&lt;edinstvo-glass&gt;</code> works in HTML, React, Vue and Svelte with no wrappers. Automatic CSS fallback when WebGL is unavailable."],
        ],
        openTitle: "About the project",
        openTextPre: "Glassy is built in the open by Edinstvo. Source code and releases live on ",
        openTextMid: ", and you can tune every optical parameter in the ",
        openTextPost: ".",
        openLink2: "live playground",
        legal: `MIT / Edinstvo · v${version}`,
      };

  const webglBadge = `<span class="rs-webgl"><img class="webgl-logo" src="${base}/webgl.svg" alt="WebGL" width="76" height="32"></span>`;

  const landingDesc = `${copy.leadA}${copy.leadB}${copy.leadC}${copy.leadD}${copy.leadE}`;
  const landingAbstract = isRu
    ? "Glassy (@edinstvo/glass) — бесплатная open-source библиотека с нулевыми зависимостями для создания физически достоверного жидкого стекла (liquid glass) в вебе на базе WebGL2. Один нативный веб-компонент <edinstvo-glass> и контейнер слияния <edinstvo-glass-group> работают одинаково в Chrome, Safari, Firefox и Edge на macOS, Windows, Linux, iOS и Android, а также в обычном HTML, React, Vue, Svelte и Next.js. Движок использует один общий WebGL2-контекст с аппаратным преломлением краёв, хроматической дисперсией, гауссовым размытием (frost), направленным и окружающим светом (env-light), интерактивными эффектами по клику (заморозка, трещины, линза, ударная волна, разморозка), пользовательскими темами и ролевыми вариантами (button, card, dock, pill, sheet). Три уровня качества WebGL2 (low, medium, high) и адаптивный CSS-фолбэк с сохранением всех настроек материала обеспечивают стабильные 60 fps."
    : "Glassy (@edinstvo/glass) is a free, open-source, zero-dependency WebGL2 library for rendering physically based refractive liquid glass in the browser. A single native web component <edinstvo-glass> and liquid merge container <edinstvo-glass-group> render consistently across Chrome, Safari, Firefox, and Edge on macOS, Windows, Linux, iOS, and Android, with first-class support for vanilla HTML, React, Vue, Svelte, and Next.js. Powered by one shared WebGL2 context, Glassy provides edge refraction, chromatic dispersion, true Gaussian frost, directional and environment lighting (env-light), interactive click effects (freeze, crack, magnifier lens, shockwave, defrost), persistent custom themes, role variants (button, card, dock, pill, sheet), three WebGL2 quality tiers (low, medium, high), and a material-synced CSS fallback when WebGL is unavailable.";
  const landingFeatures = isRu
    ? [
        "Один общий WebGL2-контекст для всех стеклянных элементов на странице без лишних контекстов GPU",
        "Физическое преломление кромки (refraction, IOR, thickness, depth) и хроматическая дисперсия спектра",
        "Честное гауссово размытие (frost), настройка прозрачности, оттенка (tint) и отражений",
        "Направленный свет, блики (glint) и динамическое окружающее освещение от фона (env-light)",
        "Физика слияния капель стекла (<edinstvo-glass-group>) с пружинной динамикой и общим контуром",
        "Интерактивные оптические эффекты по клику: заморозка (freeze), трещины (crack), лупа (magnifier), ударная волна (prism/ripple) и оттаивание (defrost)",
        "Пользовательские темы (registerGlassTheme, saveGlassTheme, export/import) и ролевые пресеты (button, card, dock, pill, sheet)",
        "Три уровня качества WebGL2 (low, medium, high) с плавными переходами и автоматическим восстановлением",
        "Адаптивный CSS-фолбэк (engine=\"css\" или автофолбэк) с синхронизацией параметров материала",
        "Нативный веб-компонент <edinstvo-glass>, готовые обёртки для React, Vue и Svelte, встроенный инспектор-дебаггер и нулевые зависимости",
      ]
    : [
        "Single shared WebGL2 context across all glass surfaces on the page with zero runtime dependencies",
        "Physical edge refraction (IOR, refraction, thickness, depth) and spectral chromatic dispersion",
        "True Gaussian frost blur, configurable transparency, tint, rim light, and specular reflections",
        "Directional lighting, specular glint, and real-time backdrop environment lighting (env-light)",
        "Liquid droplet merge physics (<edinstvo-glass-group>) with spring dynamics and smooth SDF fusion",
        "Interactive click optics: realistic freeze, refractive crack, magnifier lens, tunable prism/ripple shockwaves, and defrost",
        "Persistent custom themes (registerGlassTheme, saveGlassTheme, export/import), branded custom tags (defineGlass), and role variants (button, card, dock, pill, sheet)",
        "Three WebGL2 quality tiers (low, medium, high) with seamless animated transitions and idle auto-recovery",
        "Material-synced CSS fallback (engine=\"css\" or automatic GPU fallback) with automatic WebGL recovery",
        "Native <edinstvo-glass> web component plus first-class React, Vue, and Svelte bindings and an interactive live inspector debugger",
      ];
  const landingLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "@id": `${origin}${isRu ? "/ru/" : "/"}#software`,
        name: "Glassy (@edinstvo/glass)",
        alternateName: ["@edinstvo/glass", "Glassy", "edinstvo-glass"],
        applicationCategory: "DeveloperApplication",
        applicationSubCategory: "Web UI & WebGL2 Graphics Library",
        operatingSystem: "Web, macOS, Windows, Linux, iOS, Android",
        browserRequirements: "Modern browser with WebGL2 (automatic CSS fallback when unavailable)",
        softwareVersion: version,
        releaseNotes: `${origin}${isRu ? "/ru/docs/changelog/" : "/docs/changelog/"}`,
        license: "https://opensource.org/licenses/MIT",
        isAccessibleForFree: true,
        inLanguage: language,
        url: `${origin}${isRu ? "/ru/" : "/"}`,
        codeRepository: github,
        downloadUrl: "https://www.npmjs.com/package/@edinstvo/glass",
        installUrl: `${origin}${isRu ? "/ru/docs/installation/" : "/docs/installation/"}`,
        softwareHelp: {
          "@type": "CreativeWork",
          name: isRu ? "Документация Glassy" : "Glassy Documentation",
          url: `${origin}${isRu ? "/ru/docs/" : "/docs/"}`,
        },
        description: landingDesc,
        abstract: landingAbstract,
        featureList: landingFeatures,
        keywords: isRu
          ? "Glassy, @edinstvo/glass, жидкое стекло, liquid glass, WebGL2, веб-компонент, преломление, дисперсия, glassmorphism, React, Vue, Svelte, CSS fallback"
          : "Glassy, @edinstvo/glass, liquid glass, WebGL2 glass, refractive glass web component, glassmorphism, chromatic dispersion, gaussian frost, React, Vue, Svelte, CSS fallback, zero dependencies",
        image: ogImage,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        author: { "@type": "Organization", name: "Edinstvo", url: github },
        publisher: { "@type": "Organization", name: "Edinstvo", url: origin },
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: "Glassy",
        url: `${origin}/`,
        inLanguage: ["en", "ru"],
        description: landingAbstract,
        publisher: { "@type": "Organization", name: "Edinstvo", url: github },
      },
    ],
  };

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${copy.title}</title>
${seoMeta({ title: copy.title, description: landingDesc, pathEn: "/", pathRu: "/ru/", language, type: "website", jsonLd: landingLd })}
<link rel="icon" href="${base}/icon.png">
<link rel="stylesheet" href="${base}/landing.css?v=${version}">
<script>try{var t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
<script type="module" src="${base}/landing.js?v=${version}"></script>
</head>
<body class="rs-body" data-base="${base}" data-copied="${t("Copied")}">
<div class="rs-wrap">
  <header class="rs-header anim-in" style="--delay:0ms">
    <a class="mascot-icon" href="${landingHref(language)}" aria-label="Glassy" id="mascot-icon">
      <img src="${base}/icon.png" alt="Glassy" width="64" height="64">
      <canvas class="mascot-canvas" id="mascot-canvas" width="128" height="128" aria-hidden="true"></canvas>
    </a>
    <div class="rs-top-tools">
      <button class="rs-theme" type="button" aria-label="Theme">
        <svg class="sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>
        <svg class="moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>
      </button>
      <a class="rs-lang" href="${landingHref(isRu ? "en" : "ru")}">${isRu ? "EN" : "RU"}</a>
    </div>
  </header>

  <section class="rs-hero">
    <h1 class="anim-in" style="--delay:60ms">${copy.h1Pre}${webglBadge}</h1>
    <p class="rs-lead anim-in" style="--delay:120ms">${copy.leadA}<strong>${copy.leadB}</strong>${copy.leadC}<strong>${copy.leadD}</strong>${copy.leadE}</p>

    <div class="rs-cta anim-in" style="--delay:180ms">
      <button class="rs-cmd" type="button" data-cmd="npm i @edinstvo/glass" aria-label="Copy npm i @edinstvo/glass">
        <span class="cmd-dollar" aria-hidden="true">$</span>
        <span class="cmd-text">npm i @edinstvo/glass</span>
        <span class="cmd-icon" aria-hidden="true">
          <svg class="ic-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          <svg class="ic-check" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>
        </span>
      </button>
      <a class="rs-btn primary" href="${docsUrl}">
        <span>${copy.btnDocs}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
      </a>
      <a class="rs-btn" href="${href("playground")}">
        <span>${copy.btnPlay}</span>
      </a>
    </div>

    <p class="rs-meta anim-in" style="--delay:240ms">
      <a href="${href("examples")}">${copy.metaExamples}</a> ·
      <a href="${href("reference")}">${copy.metaApi}</a> ·
      ${copy.metaRest}
    </p>
  </section>

  <section class="rs-pillars anim-in" style="--delay:300ms">
    ${copy.pillars.map(([title, text], idx) => `<article class="pillar"><span class="pillar-num">0${idx + 1}</span><h2>${title}</h2><p>${text}</p></article>`).join("")}
  </section>

  <section class="rs-open anim-in" style="--delay:360ms">
    <h2>${copy.openTitle}</h2>
    <p>${copy.openTextPre}<a href="${github}">GitHub</a>${copy.openTextMid}<a href="${href("playground")}">${copy.openLink2}</a>${copy.openTextPost}</p>
  </section>

  <footer class="rs-footer anim-in" style="--delay:400ms">
    <nav aria-label="${t("Docs")}">
      <a href="${href("")}">${t("Docs")}</a>
      <a href="${href("installation")}">${t("Installation")}</a>
      <a href="${href("playground")}">${t("Playground")}</a>
      <a href="${href("examples")}">${t("Examples")}</a>
      <a href="${href("reference")}">${t("API")}</a>
      <a href="${href("performance")}">${t("Load test")}</a>
      <a href="${base}/llms.txt">llms.txt</a>
      <a href="${github}">GitHub</a>
      <a href="https://www.npmjs.com/package/@edinstvo/glass">npm</a>
    </nav>
    <p class="rs-legal">${copy.legal}</p>
  </footer>
</div>
</body>
</html>`;
}

rmSync("dist", { recursive: true, force: true });
cpSync("public", "dist", { recursive: true });
cpSync(join(engineSource, "dist"), "dist/glass", { recursive: true, filter: (file) => !/\.(map|d\.ts)$/.test(file) });
if (existsSync(join(engineSource, "SKILL.md"))) cpSync(join(engineSource, "SKILL.md"), "dist/SKILL.md");
else if (existsSync("public/SKILL.md")) cpSync("public/SKILL.md", "dist/SKILL.md");

for (lang of ["en", "ru"]) {
  const search = [];
  const root = lang === "ru" ? "dist/ru/docs" : "dist/docs";
  pages.forEach((page, index) => {
    const file = join(root, page.slug, "index.html");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(page, index));
    const raw = translate(page.slug, readFileSync(`content/${page.slug || "index"}.html`, "utf8"));
    search.push({ title: t(page.title), url: href(page.slug), text: plain(raw) });
    for (const [, heading] of raw.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)) search.push({ title: `${t(page.title)} › ${plain(heading)}`, url: `${href(page.slug)}#${anchor(heading)}`, text: "" });
  });
  writeFileSync(`${root}/search.json`, JSON.stringify(search));
}
writeFileSync("dist/404.html", readFileSync("dist/docs/index.html"));
lang = "en";
const asText = (html) => html
  .replaceAll("{{version}}", version)
  .replace(/<div class="(stage|lights|readout)[\s\S]*?<\/div>\n/g, "")
  .replace(/<h2[^>]*>(.*?)<\/h2>/g, "\n## $1\n")
  .replace(/<pre data-code="(\w+)">([\s\S]*?)<\/pre>/g, "\n```$1\n$2\n```\n")
  .replace(/<\/t[dh]>\s*<t[dh]>/g, " | ")
  .replace(/<\/?(?!edinstvo|my-glass|style|script)[a-z][^>]*>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/\n{3,}/g, "\n\n").trim();
const site = "https://glass.makark.ru/docs";
const url = (slug) => `${site}/${slug ? `${slug}/` : ""}`;
const summary = "Glassy (@edinstvo/glass) is a zero-dependency WebGL2 web component that draws real refractive liquid glass over a page.";
writeFileSync("dist/llms.txt", `# Glassy (@edinstvo/glass)\n\n> ${summary}\n\nFull text: https://glass.makark.ru/llms-full.txt\n\n${nav.map(([group, items]) => `## ${group}\n\n${items.map(([slug, title]) => `- [${title}](${url(slug)})`).join("\n")}`).join("\n\n")}\n`);
writeFileSync("dist/llms-full.txt", `# Glassy (@edinstvo/glass)\n\n> ${summary}\n\n${pages.map((page) => `# ${page.title}\n\nSource: ${url(page.slug)}\n\n${asText(readFileSync(`content/${page.slug || "index"}.html`, "utf8"))}`).join("\n\n")}\n`);
writeFileSync("dist/index.html", renderLanding("en"));
writeFileSync("dist/ru/index.html", renderLanding("ru"));

// SEO: sitemap.xml with bilingual hreflang links + robots.txt
const sitemapEntries = [
  ["/", "/ru/", "1.0"],
  ...pages.map(p => [
    `/docs/${p.slug ? `${p.slug}/` : ""}`,
    `/ru/docs/${p.slug ? `${p.slug}/` : ""}`,
    ["", "examples", "playground", "installation", "reference", "ai"].includes(p.slug) ? "0.9" : "0.8",
  ]),
];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${sitemapEntries.flatMap(([enPath, ruPath, prio]) => [enPath, ruPath].map(loc => `  <url>
    <loc>${origin}${loc}</loc>
    <lastmod>${buildDate}</lastmod>
    <priority>${prio}</priority>
    <xhtml:link rel="alternate" hreflang="en" href="${origin}${enPath}"/>
    <xhtml:link rel="alternate" hreflang="ru" href="${origin}${ruPath}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}${enPath}"/>
  </url>`)).join("\n")}
</urlset>
`;
writeFileSync("dist/sitemap.xml", sitemapXml);
writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
