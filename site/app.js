/* Cloud updates — renders data/updates.json (built daily by scripts/fetch_feeds.py). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  $("#year").textContent = new Date().getFullYear();

  const KIND = { news: "News", release: "Release", blog: "Blog" };
  const PAGE = 60;
  const state = { topic: "all", kind: "all", q: "", pre: false, newOnly: false, shown: PAGE };
  // "New" = published after your previous session. The baseline is fixed for this browser session, so
  // reloading doesn't clear the badges; the saved time only moves forward for the next session.
  const session = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  if (session.get("updates-baseline") === null) session.set("updates-baseline", store.get("updates-last-visit") || "");
  const lastVisit = Date.parse(session.get("updates-baseline") || "") || 0;
  const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "#";
  let DATA = null, TOPICS = {}, SOURCES = {};

  const fmtDay = d => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day = new Date(d); day.setHours(0, 0, 0, 0);
    const diff = Math.round((today - day) / 864e5);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: day.getFullYear() === today.getFullYear() ? undefined : "numeric" });
  };
  const ago = d => {
    const m = Math.round((Date.now() - d) / 6e4);
    if (m < 60) return `${Math.max(1, m)} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    return `${Math.round(h / 24)} d ago`;
  };
  const words = q => q.toLowerCase().split(/\s+/).filter(Boolean);
  const mark = (s, ws) => { let h = esc(s); for (const w of ws) h = h.replace(new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![^<]*>)", "gi"), "<mark>$1</mark>"); return h; };

  function matches(it, ignoreTopic) {
    if (!ignoreTopic && state.topic !== "all" && it.topic !== state.topic) return false;
    if (state.kind !== "all" && it.kind !== state.kind) return false;
    if (!state.pre && it.prerelease) return false;
    if (state.newOnly && Date.parse(it.date) <= lastVisit) return false;
    const ws = words(state.q);
    if (ws.length) { const hay = (it.title + " " + it.summary + " " + (SOURCES[it.source]?.name || "") + " " + (TOPICS[it.topic]?.name || "")).toLowerCase(); if (!ws.every(w => hay.includes(w))) return false; }
    return true;
  }

  function renderSide() {
    const counts = {};
    let all = 0;
    for (const it of DATA.items) if (matches(it, true)) { counts[it.topic] = (counts[it.topic] || 0) + 1; all++; }
    $("#topics").innerHTML = [`<li><button type="button" data-topic="all" class="${state.topic === "all" ? "is-active" : ""}"><span class="tl"><span class="dot-all" aria-hidden="true"></span>All topics</span><span class="n">${all}</span></button></li>`]
      .concat(DATA.topics.map(t => `<li><button type="button" data-topic="${t.id}" class="${state.topic === t.id ? "is-active" : ""}"><span class="tl"><img src="${esc(t.logo)}" alt="" />${esc(t.name)}</span><span class="n">${counts[t.id] || 0}</span></button></li>`)).join("");
    $("#sources").innerHTML = DATA.sources.filter(s => state.topic === "all" || s.topic === state.topic)
      .map(s => `<li class="${s.ok ? "" : "is-err"}" title="${esc(s.ok ? s.count + " items" : "Not refreshed today: " + (s.error || "error"))}"><span class="st" aria-hidden="true">${s.ok ? "●" : "▲"}</span><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a></li>`).join("");
  }

  function renderFeed() {
    const ws = words(state.q);
    const list = DATA.items.filter(it => matches(it));
    const shown = list.slice(0, state.shown);
    let html = "", day = "";
    for (const it of shown) {
      const d = new Date(it.date), dl = fmtDay(d);
      if (dl !== day) { if (day) html += "</ul>"; html += `<h2 class="day">${esc(dl)}</h2><ul class="items">`; day = dl; }
      const t = TOPICS[it.topic] || {}, s = SOURCES[it.source] || {};
      const isNew = lastVisit && Date.parse(it.date) > lastVisit;
      html += `<li class="item">
        <img class="logo" src="${esc(t.logo)}" alt="${esc(t.name)}" width="28" height="28" />
        <div class="body">
          <p class="meta"><span class="badge k-${it.kind}">${KIND[it.kind] || it.kind}</span>${it.prerelease ? '<span class="badge pre">Pre-release</span>' : ""}${isNew ? '<span class="badge new">New</span>' : ""}<span class="src">${esc(s.name || it.source)}</span><time datetime="${esc(it.date)}" title="${esc(d.toLocaleString())}">${ago(d)}</time></p>
          <h3><a href="${esc(safeUrl(it.link))}" target="_blank" rel="noopener noreferrer">${mark(it.title, ws)}</a></h3>
          ${it.summary ? `<p class="sum">${mark(it.summary, ws)}</p>` : ""}
        </div></li>`;
    }
    if (day) html += "</ul>";
    $("#feed").innerHTML = html;
    $("#empty").hidden = list.length > 0;
    $("#more").hidden = list.length <= state.shown;
    $("#more").textContent = `Show more (${list.length - shown.length} left)`;
    const ok = DATA.sources.filter(s => s.ok).length;
    const gen = new Date(DATA.generated_at);
    $("#stats").innerHTML = `${list.length} update${list.length === 1 ? "" : "s"} · last refreshed <time datetime="${esc(DATA.generated_at)}" title="${esc(gen.toLocaleString())}">${ago(gen)}</time> · ${ok}/${DATA.sources.length} sources OK · last ${DATA.days} days`;
  }

  const render = () => { renderSide(); renderFeed(); };

  // interactions
  $("#topics").addEventListener("click", e => { const b = e.target.closest("[data-topic]"); if (!b) return; state.topic = b.dataset.topic; state.shown = PAGE; render(); scrollTo({ top: 0 }); });
  $("#kinds").addEventListener("click", e => {
    const b = e.target.closest("[data-kind]"); if (!b) return;
    state.kind = b.dataset.kind; state.shown = PAGE;
    $$("#kinds [data-kind]").forEach(x => x.setAttribute("aria-checked", String(x === b)));
    render();
  });
  $("#pre").addEventListener("change", e => { state.pre = e.target.checked; render(); });
  $("#new-only").addEventListener("change", e => { state.newOnly = e.target.checked; render(); });
  $("#more").addEventListener("click", () => { state.shown += PAGE; renderFeed(); });
  let t;
  $("#q").addEventListener("input", e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim(); state.shown = PAGE; render(); }, 100); });
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); $("#q").focus(); }
    else if (e.key === "Escape" && document.activeElement === $("#q")) { $("#q").value = ""; state.q = ""; render(); $("#q").blur(); }
  });
  $("#mode").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "light" : "dark";
    store.set("visual-mode", dark ? "light" : "dark");
  });
  if (!lastVisit) $("#new-only").closest("label").hidden = true;

  fetch("data/updates.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
    DATA = d;
    d.topics.forEach(x => { TOPICS[x.id] = x; });
    d.sources.forEach(x => { SOURCES[x.id] = x; });
    const p = new URLSearchParams(location.search);
    if (p.get("topic") && TOPICS[p.get("topic")]) state.topic = p.get("topic");
    if (p.get("q")) { state.q = p.get("q"); $("#q").value = state.q; }
    render();
    store.set("updates-last-visit", new Date().toISOString());
  }).catch(() => {
    $("#stats").textContent = "Updates couldn't be loaded. Please refresh in a minute.";
  });
})();
