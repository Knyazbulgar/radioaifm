const STREAM_URL = "https://radio.aifm.su/listen/aifm/radio.mp3";
const METADATA_URL = "https://radio.aifm.su/api/nowplaying/aifm";
const CONTACT_URL = "https://radioaifm-contact.pesnibulgara.workers.dev";
const DEFAULT_ART = "icons/icon-512.png";

const audio = document.getElementById("radioAudio");
const playBtn = document.getElementById("playBtn");
const playMini = document.getElementById("playMini");
const statusEl = document.getElementById("statusText");
const titleEl = document.getElementById("trackTitle");
const artistEl = document.getElementById("trackArtist");
const artEl = document.getElementById("coverArt");
const nextTitleEl = document.getElementById("nextTitle");
const nextArtEl = document.getElementById("nextArt");
const progressEl = document.getElementById("progressBar");
const elapsedEl = document.getElementById("elapsed");
const remainingEl = document.getElementById("remaining");
const volEl = document.getElementById("volume");
const historyEl = document.getElementById("historyList");
const mini = document.getElementById("miniPlayer");
const miniTitle = document.getElementById("miniTitle");
const miniArt = document.getElementById("miniArt");
const installBanner = document.getElementById("installBanner");

let playing = false;
let loading = false;
let metaTimer = null;
let nowPlaying = { title: "Radio AI FM", artist: "AI-радио будущего", art: DEFAULT_ART, elapsed: 0, duration: 0 };
let deferredPrompt = null;

function svgPlay() {
  return `<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
}
function svgPause() {
  return `<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
}
function svgPlaySm() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
}
function svgPauseSm() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
}

function setPlayIcons() {
  const icon = playing ? svgPause() : svgPlay();
  const iconSm = playing ? svgPauseSm() : svgPlaySm();
  playBtn.innerHTML = icon + `<span>${playing ? "Пауза" : "Слушать"}</span>`;
  playMini.innerHTML = iconSm;
  playBtn.classList.toggle("loading", loading && playing);
  for (const button of [playBtn, playMini]) {
    button.setAttribute("aria-label", playing ? "Пауза" : "Слушать эфир");
    button.setAttribute("aria-pressed", String(playing));
  }
}

function setStatus(text, isError = false) {
  statusEl.textContent = text || "";
  statusEl.classList.toggle("error", isError);
}

let playbackAttempt = 0;
async function togglePlay() {
  if (playing) {
    playbackAttempt++;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    playing = false;
    loading = false;
    setPlayIcons();
    setStatus("");
    updateMediaSession();
    return;
  }
  const attempt = ++playbackAttempt;
  loading = true;
  playing = true;
  setPlayIcons();
  setStatus("Буферизация…");
  try {
    audio.src = STREAM_URL + (STREAM_URL.includes("?") ? "&" : "?") + "t=" + Date.now();
    audio.load();
    await audio.play();
  } catch (err) {
    if (attempt !== playbackAttempt) return;
    playing = false;
    loading = false;
    setPlayIcons();
    setStatus(err.name === "NotAllowedError"
      ? "Нажмите «Слушать», чтобы включить эфир."
      : "Не удалось запустить эфир. Нажмите ещё раз.", err.name !== "NotAllowedError");
  }
}

audio.addEventListener("playing", () => {
  if (!playing) { audio.pause(); return; }
  loading = false;
  setPlayIcons();
  setStatus("В эфире");
  updateMediaSession();
});
audio.addEventListener("waiting", () => {
  if (!playing) return;
  loading = true;
  setPlayIcons();
  setStatus("Буферизация…");
});
audio.addEventListener("error", () => {
  if (!playing) return;
  playing = false;
  loading = false;
  setPlayIcons();
  setStatus("Нет соединения с потоком.", true);
});

volEl.addEventListener("input", () => {
  audio.volume = Number(volEl.value) / 100;
});
audio.volume = Number(volEl.value) / 100;

function fmt(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ":" + String(s).padStart(2, "0");
}

function parseTrack(song = {}) {
  let artist = (song.artist || "").trim();
  let title = (song.title || song.text || "").trim();
  if (!artist && title.includes(" — ")) {
    const parts = title.split(" — ");
    artist = parts.pop().trim();
    title = parts.join(" — ").trim();
  } else if (!artist && title.includes(". ")) {
    const parts = title.split(". ");
    if (parts.length > 1) {
      artist = parts.slice(1).join(". ").trim();
      title = parts[0].trim();
    }
  }
  if (!title) title = "Radio AI FM";
  if (!artist) artist = "AI-радио будущего";
  return { artist, title, art: song.art || DEFAULT_ART };
}

function setCover(el, src) {
  if (!el) return;
  const url = src || DEFAULT_ART;
  if (el.dataset.src === url) return;
  el.dataset.src = url;
  el.classList.remove("visible");
  const img = new Image();
  img.onload = () => {
    if (el.dataset.src !== url) return;
    el.src = url;
    el.classList.add("visible");
  };
  img.onerror = () => {
    if (el.dataset.src !== url) return;
    delete el.dataset.src;
    el.src = DEFAULT_ART;
    el.classList.add("visible");
  };
  img.src = url;
}

function renderNow() {
  titleEl.textContent = nowPlaying.title;
  artistEl.textContent = nowPlaying.artist;
  miniTitle.textContent = nowPlaying.title;
  setCover(artEl, nowPlaying.art);
  setCover(miniArt, nowPlaying.art);
  const dur = nowPlaying.duration || 0;
  const elapsed = nowPlaying.elapsed || 0;
  progressEl.style.width = dur ? Math.min(100, (elapsed / dur) * 100) + "%" : "0%";
  elapsedEl.textContent = fmt(elapsed);
  remainingEl.textContent = dur ? "-" + fmt(Math.max(0, dur - elapsed)) : "--:--";
}

function updateMediaSession() {
  if (!("mediaSession" in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: nowPlaying.title,
    artist: nowPlaying.artist,
    album: "Radio AI FM",
    artwork: [
      { src: nowPlaying.art || DEFAULT_ART, sizes: "512x512", type: "image/png" }
    ]
  });
  navigator.mediaSession.playbackState = playing ? "playing" : "paused";
}

if ("mediaSession" in navigator) {
  navigator.mediaSession.setActionHandler("play", () => { if (!playing) togglePlay(); });
  navigator.mediaSession.setActionHandler("pause", () => { if (playing) togglePlay(); });
  navigator.mediaSession.setActionHandler("stop", () => { if (playing) togglePlay(); });
}

let liveFeed, backupTimer;
function renderAir(data, changed) {
    const np = data.now_playing;
    const song = np.song;
    const parsed = parseTrack(song);
    nowPlaying = {
      ...parsed,
      elapsed: data.now_playing?.elapsed || 0,
      duration: data.now_playing?.duration || 0
    };
    renderNow();
    updateMediaSession();

    const next = data.playing_next?.song;
    if (next) {
      const n = parseTrack(next);
      nextTitleEl.textContent = n.artist === "AI-радио будущего" ? n.title : `${n.title} — ${n.artist}`;
      setCover(nextArtEl, n.art);
    } else {
      nextTitleEl.textContent = "";
      setCover(nextArtEl, DEFAULT_ART);
    }

    if (changed) renderHistory(data.song_history || []);
}
async function fetchNowPlaying() {
  if (liveFeed) return liveFeed.refresh();
  clearTimeout(backupTimer);
  try {
    const r = await fetch(METADATA_URL, {cache:'no-store'});
    if (r.ok && !liveFeed) renderAir(await r.json(), true);
  } catch {} finally {
    if (!liveFeed) backupTimer = setTimeout(fetchNowPlaying, 3000);
  }
}

function renderHistory(items) {
  if (!historyEl) return;
  historyEl.innerHTML = items.slice(0, 12).map((item) => {
    const t = parseTrack(item.song || {});
    const when = item.played_at ? new Date(item.played_at * 1000) : null;
    const hh = when ? when.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : "";
    return `<div class="history-item">
      <img src="${t.art}" alt="" onerror="this.src='${DEFAULT_ART}'">
      <div><b>${escapeHtml(t.title)}</b><span>${escapeHtml(t.artist)}${hh ? " · " + hh : ""}</span></div>
    </div>`;
  }).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let newsLoading = false;
let newsLoaded = false;
async function fetchNews() {
  if (newsLoading) return;
  newsLoading = true;
  const list = document.getElementById("newsList");
  try {
    const res = await fetch("../news.json", { cache: "no-store" });
    if (!res.ok) throw new Error("News unavailable");
    const items = await res.json();
    if (!Array.isArray(items)) throw new Error("Invalid news");
    const dateValue = value => {
      const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value || "");
      return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0;
    };
    list.innerHTML = items.slice().sort((a,b) => dateValue(b.date) - dateValue(a.date))
      .map(n => `<article class="news-card"><span class="news-tag">${escapeHtml(n.tag || "")} · ${escapeHtml(n.date || "")}</span><h3>${escapeHtml(n.title || "")}</h3><p>${escapeHtml(n.text || "")}</p></article>`).join("") || "Новостей пока нет.";
    newsLoaded = true;
  } catch {
    if (!newsLoaded) list.textContent = "Новости временно недоступны. Проверьте подключение к интернету.";
  } finally { newsLoading = false; }
}

function showScreen(id) {
  if (id === "news") fetchNews();
  document.querySelectorAll(".screen").forEach((el) => el.classList.toggle("active", el.id === "screen-" + id));
  document.querySelectorAll(".tab").forEach((el) => el.classList.toggle("active", el.dataset.screen === id));
  mini.classList.toggle("show", id !== "player");
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => showScreen(tab.dataset.screen));
});
mini.addEventListener("click", (e) => {
  if (e.target.closest("#playMini")) return;
  showScreen("player");
});

playBtn.addEventListener("click", togglePlay);
playMini.addEventListener("click", (e) => {
  e.stopPropagation();
  togglePlay();
});

document.getElementById("contactForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("button");
  const note = document.getElementById("formNote");
  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const message = document.getElementById("message").value.trim();
  btn.disabled = true;
  note.textContent = "Отправка…";
  note.className = "";
  try {
    const res = await fetch(CONTACT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, message })
    });
    const data = await res.json();
    if (data.ok) {
      note.textContent = "Сообщение отправлено!";
      note.className = "ok";
      e.target.reset();
    } else {
      note.textContent = data.error || "Не получилось отправить.";
      note.className = "err";
    }
  } catch {
    note.textContent = "Нет соединения. Попробуйте позже.";
    note.className = "err";
  } finally {
    btn.disabled = false;
  }
});

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBanner.classList.add("show");
});
document.getElementById("installBtn").addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBanner.classList.remove("show");
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
    .then(registration => registration.update()).catch(() => {});
}

setPlayIcons();
renderNow();
fetchNews();
liveFeed = window.aifmLive?.(renderAir);
if (!liveFeed) fetchNowPlaying();
async function backupTitle() {
  if (liveFeed?.fresh()) return;
  try {
    const r = await fetch("https://aifm-vote.pesnibulgara.workers.dev/api/web-voting-state", {cache:"no-store"});
    const d = await r.json();
    if (r.ok && !liveFeed?.fresh() && d.now_playing?.song) {
      nowPlaying = {...parseTrack(d.now_playing.song), elapsed:0, duration:0};
      renderNow();
      updateMediaSession();
    }
  } catch {}
}
if (liveFeed) {
  setTimeout(backupTitle, 1800);
  setInterval(backupTitle, 10000);
}

setInterval(() => {
  if (nowPlaying.duration) {
    nowPlaying.elapsed = Math.min(nowPlaying.duration, (nowPlaying.elapsed || 0) + 1);
    renderNow();
  }
}, 1000);
setInterval(fetchNews, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) { fetchNews(); if (!liveFeed) fetchNowPlaying(); }
});
window.addEventListener("load", () => { if (!playing && playbackAttempt === 0) togglePlay(); });

/* ===== Голосование за текущий трек =====
   Эндпоинт тот же, что и на сайте (aifm.su).
   Отправляем { title, artist } — ровно тот формат, что понимает воркер. */
const VOTE_API = "https://aifm-vote.pesnibulgara.workers.dev/api/vote";

const voteBtnEl = document.getElementById("voteBtn");
const voteResultEl = document.getElementById("voteResult");

function voteTrack() {
  const title = (nowPlaying && nowPlaying.title ? nowPlaying.title : "").trim();
  const artist = (nowPlaying && nowPlaying.artist ? nowPlaying.artist : "").trim();
  const placeholder = !title || title === "Radio AI FM";
  return { title, artist, placeholder };
}

function resetVoteBtn() {
  if (!voteBtnEl) return;
  voteBtnEl.disabled = false;
  voteBtnEl.innerHTML = '<span aria-hidden="true">👍</span><span>Проголосовать за этот трек</span>';
}

async function sendVote() {
  if (!voteBtnEl || !voteResultEl) return;

  let track = voteTrack();
  if (track.placeholder) {
    await fetchNowPlaying();
    track = voteTrack();
  }
  if (track.placeholder) {
    voteResultEl.textContent = "Определяем трек — попробуйте через пару секунд.";
    voteResultEl.className = "vote-result warning show";
    return;
  }

  voteBtnEl.disabled = true;
  voteBtnEl.innerHTML = '<span aria-hidden="true">⏳</span><span>Отправка голоса…</span>';
  voteResultEl.textContent = "";
  voteResultEl.className = "vote-result";

  try {
    const res = await fetch(VOTE_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: track.title, artist: track.artist })
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      voteResultEl.textContent = "✓ Ваш голос учтён! Итоги — в эфире Радио Ай ФМ.";
      voteResultEl.className = "vote-result success show";
      voteBtnEl.innerHTML = '<span aria-hidden="true">✓</span><span>Спасибо за голос</span>';
      setTimeout(resetVoteBtn, 4000);
      return;
    }

    if (res.status === 409) {
      voteResultEl.textContent = "Трек уже сменился — голосуйте за новый.";
      voteResultEl.className = "vote-result warning show";
    } else {
      voteResultEl.textContent = data.error || "Не удалось проголосовать.";
      voteResultEl.className = "vote-result warning show";
    }
  } catch (err) {
    voteResultEl.textContent = "Нет связи с сервером голосования.";
    voteResultEl.className = "vote-result warning show";
  }

  resetVoteBtn();
}

if (voteBtnEl) {
  voteBtnEl.addEventListener("click", sendVote);
}
