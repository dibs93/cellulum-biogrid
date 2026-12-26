/**
 * Cellulum BioGrid — Daily 4x4 Biology Grouping Puzzle (Frosted Glass Edition)
 * Backdated to 2026-12-17 so 2026-12-26 launches at Puzzle #10 (#1-#9 in Archive).
 */

const LAUNCH_DATE = "2026-12-17";
const MAX_MISTAKES = 4;
const TIER_EMOJI = ["🟨", "🟩", "🟦", "🟪"];
const STORAGE_KEY = "cellulum_biogrid_v2";
const THEME_KEY = "cellulum_biogrid_theme";

const PUZZLES = window.BIOGRID_PUZZLES || [];

// DOM elements
const puzzleTitleEl = document.getElementById("puzzle-title");
const puzzleTagEl = document.getElementById("puzzle-tag");
const streakCountEl = document.getElementById("streak-count");
const toastEl = document.getElementById("toast");
const solvedListEl = document.getElementById("solved-list");
const gridEl = document.getElementById("grid");
const dotsEl = document.getElementById("mistakes-dots");
const btnShuffle = document.getElementById("btn-shuffle");
const btnDeselect = document.getElementById("btn-deselect");
const btnSubmit = document.getElementById("btn-submit");
const resultCard = document.getElementById("result-card");
const resultHeading = document.getElementById("result-heading");
const resultSummary = document.getElementById("result-summary");
const sharePreview = document.getElementById("share-preview");
const btnShare = document.getElementById("btn-share");
const btnArchive = document.getElementById("btn-archive");
const btnOpenArchiveEnd = document.getElementById("btn-open-archive-end");
const btnHelp = document.getElementById("btn-help");
const btnTheme = document.getElementById("btn-theme");
const modalArchive = document.getElementById("modal-archive");
const modalHelp = document.getElementById("modal-help");
const archiveGrid = document.getElementById("archive-grid");

function localDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return localDateStr(d);
}

function getDaysSinceLaunch() {
  const start = new Date(`${LAUNCH_DATE}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today - start) / 86400000));
}

function getUnlockedCount() {
  return Math.min(PUZZLES.length, getDaysSinceLaunch() + 1);
}

function getTodayPuzzleIndex() {
  return getDaysSinceLaunch() % PUZZLES.length;
}

function dailyPuzzleId() {
  return PUZZLES[getTodayPuzzleIndex()].id;
}

function applyTheme(theme) {
  const t = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
  btnTheme.textContent = t === "dark" ? "☀️" : "🌙";
  localStorage.setItem(THEME_KEY, t);
}

function loadStore() {
  const fresh = { streak: 0, lastWinDate: null, progress: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!parsed || typeof parsed !== "object") return fresh;
    return {
      streak: Number(parsed.streak) || 0,
      lastWinDate: parsed.lastWinDate || null,
      progress: parsed.progress && typeof parsed.progress === "object" ? parsed.progress : {}
    };
  } catch {
    return fresh;
  }
}

function saveStore() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function normalizeStreak() {
  if (!store.lastWinDate) {
    store.streak = 0;
    return;
  }
  if (store.lastWinDate !== localDateStr() && store.lastWinDate !== yesterdayStr()) {
    store.streak = 0;
  }
}

function getPuzzleState(puzzleId) {
  if (!store.progress[puzzleId]) {
    store.progress[puzzleId] = {
      solvedTiers: [],
      mistakesLeft: MAX_MISTAKES,
      guesses: [],
      guessKeys: [],
      status: "playing",
      date: localDateStr()
    };
  }
  return store.progress[puzzleId];
}

let store = loadStore();
normalizeStreak();
let currentPuzzle = null;
let boardOrder = [];
let selected = new Set();
let isShaking = false;
let toastTimer = null;

function loadPuzzleById(id) {
  currentPuzzle = PUZZLES.find((p) => p.id === Number(id)) || PUZZLES[0];
  selected.clear();
  isShaking = false;

  if (currentPuzzle.id === dailyPuzzleId()) {
    const existing = store.progress[currentPuzzle.id];
    if (existing && existing.date !== localDateStr()) {
      delete store.progress[currentPuzzle.id];
      saveStore();
    }
  }

  const pState = getPuzzleState(currentPuzzle.id);
  const unsolvedItems = currentPuzzle.groups
    .filter((g) => !pState.solvedTiers.includes(g.tier))
    .flatMap((g) => g.items);

  boardOrder = seededShuffle(unsolvedItems, currentPuzzle.id * 97 + 13);
  puzzleTitleEl.textContent = `BioGrid #${currentPuzzle.id}`;

  const isToday = currentPuzzle.id === dailyPuzzleId();
  puzzleTagEl.textContent = isToday ? "TODAY" : "ARCHIVE";
  puzzleTagEl.className = `tag-pill ${isToday ? "tag-today" : "tag-archive"}`;
  renderAll();
}

function renderAll() {
  const pState = getPuzzleState(currentPuzzle.id);
  normalizeStreak();
  streakCountEl.textContent = String(store.streak);

  // Solved banners with Cellulum reading links
  solvedListEl.innerHTML = "";
  const tiersToShow = pState.status === "lost" ? [0, 1, 2, 3] : pState.solvedTiers;
  tiersToShow.forEach((tier) => {
    const grp = currentPuzzle.groups.find((g) => g.tier === tier);
    if (!grp) return;
    const div = document.createElement("div");
    div.className = `solved-banner tier-${grp.tier}`;

    const h3 = document.createElement("h3");
    h3.textContent = grp.title;
    div.appendChild(h3);

    const p = document.createElement("p");
    p.textContent = grp.items.join(" • ");
    div.appendChild(p);

    if (grp.link && grp.link.url) {
      const a = document.createElement("a");
      a.className = "banner-read-link";
      a.href = grp.link.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = `${grp.link.label} ↗`;
      div.appendChild(a);
    }

    solvedListEl.appendChild(div);
  });

  // Remaining tiles
  gridEl.innerHTML = "";
  if (pState.status === "playing") {
    boardOrder.forEach((word) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tile${selected.has(word) ? " selected" : ""}`;
      const label = document.createElement("span");
      label.className = "tile-label";
      label.textContent = word;
      btn.appendChild(label);
      btn.setAttribute("aria-label", word);
      btn.dataset.word = word;
      btn.addEventListener("click", () => toggleTile(word, btn));
      gridEl.appendChild(btn);
    });
  }

  fitTiles();

  // Mistakes dots
  dotsEl.innerHTML = "";
  for (let i = 0; i < MAX_MISTAKES; i++) {
    const dot = document.createElement("span");
    dot.className = `dot${i >= pState.mistakesLeft ? " used" : ""}`;
    dotsEl.appendChild(dot);
  }

  updateControlStates();

  // Result card
  if (pState.status !== "playing") {
    resultCard.hidden = false;
    resultHeading.textContent = pState.status === "won" ? "Brilliant! Puzzle Solved" : "Better Luck Tomorrow!";
    resultSummary.textContent =
      pState.status === "won"
        ? `Cleared with ${pState.mistakesLeft} mistake${pState.mistakesLeft === 1 ? "" : "s"} remaining.`
        : "All four categories and reading links have been revealed above.";
    sharePreview.textContent = buildShareText(currentPuzzle.id, pState);
  } else {
    resultCard.hidden = true;
  }
}

function updateControlStates() {
  const pState = getPuzzleState(currentPuzzle.id);
  const isPlaying = pState.status === "playing" && !isShaking;
  btnShuffle.disabled = !isPlaying;
  btnDeselect.disabled = !isPlaying || selected.size === 0;
  btnSubmit.disabled = !isPlaying || selected.size !== 4;
}

function toggleTile(word, btn) {
  if (isShaking) return;
  if (selected.has(word)) {
    selected.delete(word);
    btn.classList.remove("selected");
  } else if (selected.size < 4) {
    selected.add(word);
    btn.classList.add("selected");
  }
  updateControlStates();
}

const TILE_MIN_FONT_PX = 9.5;
const TILE_SPLIT_MIN_FONT_PX = 8.5;
const WORD_BREAKS = {
  ACETYLATION: "ACETYL|ATION",
  ARABIDOPSIS: "ARABI|DOPSIS",
  BICARBONATE: "BICAR|BONATE",
  BLADDERWORT: "BLADDER|WORT",
  BRIGHTFIELD: "BRIGHT|FIELD",
  CAENORHABDITIS: "CAENO|RHABDITIS",
  CHLOROPHYLL: "CHLORO|PHYLL",
  COMMENSALISM: "COMMEN|SALISM",
  DINOFLAGELLATE: "DINO|FLAGELLATE",
  GIBBERELLIN: "GIBBER|ELLIN",
  HUMMINGBIRD: "HUMMING|BIRD",
  KINETOCHORE: "KINETO|CHORE",
  METHYLATION: "METHYL|ATION",
  PHOSPHOLIPID: "PHOSPHO|LIPID",
  PHOSPHORYLATION: "PHOSPHO|RYLATION",
  PHYLOGENETIC: "PHYLO|GENETIC",
  PRECAMBRIAN: "PRE|CAMBRIAN",
  STREPTOMYCIN: "STREPTO|MYCIN",
  TETRACYCLINE: "TETRA|CYCLINE",
  THERMOPHILE: "THERMO|PHILE",
  TRIGLYCERIDE: "TRIGLY|CERIDE",
  TUBERCULOSIS: "TUBER|CULOSIS"
};

function splitWordForTile(word) {
  const upper = word.toUpperCase();
  if (WORD_BREAKS[upper]) {
    const [a, b] = WORD_BREAKS[upper].split("|");
    return [a + "-", b];
  }
  const spaceIdx = word.indexOf(" ");
  if (spaceIdx > 0 && spaceIdx < word.length - 1) {
    return [word.slice(0, spaceIdx), word.slice(spaceIdx + 1)];
  }
  const hyphenIdx = word.indexOf("-");
  if (hyphenIdx > 0 && hyphenIdx < word.length - 1) {
    return [word.slice(0, hyphenIdx + 1), word.slice(hyphenIdx + 1)];
  }
  const mid = Math.ceil(word.length / 2);
  return [word.slice(0, mid) + "-", word.slice(mid)];
}

function fitTiles() {
  gridEl.querySelectorAll(".tile").forEach((tile) => {
    const label = tile.firstElementChild;
    if (!label) return;
    const word = tile.dataset.word;

    const shrinkToFit = (avail, floor) => {
      tile.style.fontSize = "";
      let size = parseFloat(getComputedStyle(tile).fontSize);
      while (label.getBoundingClientRect().width > avail && size > floor) {
        size = Math.max(floor, size - 0.5);
        tile.style.fontSize = `${size}px`;
      }
      return label.getBoundingClientRect().width <= avail;
    };

    label.textContent = word;
    tile.style.fontSize = "";
    const cs = getComputedStyle(tile);
    const avail = tile.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (avail <= 0) return;
    if (shrinkToFit(avail, TILE_MIN_FONT_PX)) return;

    const [first, second] = splitWordForTile(word);
    label.textContent = "";
    label.append(first, document.createElement("br"), second);
    shrinkToFit(avail, TILE_SPLIT_MIN_FONT_PX);
  });
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(fitTiles, 120);
});
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTiles);

function showToast(msg) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = `<span>${msg}</span>`;
  toastEl.classList.add("show");
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2100);
}

function handleSubmit() {
  if (selected.size !== 4 || isShaking) return;
  const pState = getPuzzleState(currentPuzzle.id);
  if (pState.status !== "playing") return;

  const picked = Array.from(selected);
  const key = [...picked].sort().join("|");

  if (pState.guessKeys.includes(key)) {
    showToast("Already guessed!");
    return;
  }

  const pickedTiers = picked.map((word) => {
    const grp = currentPuzzle.groups.find((g) => g.items.includes(word));
    return grp ? grp.tier : 0;
  });

  pState.guessKeys.push(key);
  pState.guesses.push(pickedTiers);

  const matchedGroup = currentPuzzle.groups.find(
    (g) => !pState.solvedTiers.includes(g.tier) && picked.every((w) => g.items.includes(w))
  );

  if (matchedGroup) {
    pState.solvedTiers.push(matchedGroup.tier);
    boardOrder = boardOrder.filter((w) => !matchedGroup.items.includes(w));
    selected.clear();

    if (pState.solvedTiers.length === 4) {
      pState.status = "won";
      if (currentPuzzle.id === dailyPuzzleId()) {
        const today = localDateStr();
        if (store.lastWinDate !== today) {
          store.streak = store.lastWinDate === yesterdayStr() ? store.streak + 1 : 1;
          store.lastWinDate = today;
        }
      }
      showToast("Perfectly grouped!");
    }
    saveStore();
    renderAll();
    return;
  }

  const isOneAway = currentPuzzle.groups.some((g) => {
    if (pState.solvedTiers.includes(g.tier)) return false;
    return picked.filter((w) => g.items.includes(w)).length === 3;
  });

  pState.mistakesLeft = Math.max(0, pState.mistakesLeft - 1);
  if (pState.mistakesLeft === 0) {
    pState.status = "lost";
    selected.clear();
    showToast("Out of mistakes — revealing answers");
    saveStore();
    renderAll();
    return;
  }

  showToast(isOneAway ? "One away!" : "Not quite — try again");
  saveStore();

  isShaking = true;
  updateControlStates();
  gridEl.querySelectorAll(".tile.selected").forEach((el) => {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  });
  setTimeout(() => {
    isShaking = false;
    renderAll();
  }, 380);
}

function buildShareText(puzzleId, pState) {
  const rows = pState.guesses.map((tiers) => tiers.map((t) => TIER_EMOJI[t]).join("")).join("\n");
  const url = window.location.origin + window.location.pathname;
  return `Cellulum BioGrid #${puzzleId}\n${rows}\n${url}`;
}

function seededShuffle(arr, seed) {
  const copy = [...arr];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function openArchiveModal() {
  const unlocked = getUnlockedCount();
  const todayId = dailyPuzzleId();
  archiveGrid.innerHTML = "";

  for (let i = unlocked - 1; i >= 0; i--) {
    const p = PUZZLES[i];
    const pState = store.progress[p.id];
    const btn = document.createElement("button");
    btn.type = "button";
    let cls = "arch-btn";
    let badge = p.id === todayId ? "Today" : "Play";
    if (pState?.status === "won") {
      cls += " won";
      badge = "✓";
    } else if (pState?.status === "lost") {
      cls += " lost";
      badge = "✗";
    } else if (pState && pState.guesses.length > 0) {
      badge = "•••";
    }
    if (currentPuzzle && p.id === currentPuzzle.id) cls += " current";

    btn.className = cls;
    btn.innerHTML = `<span>#${p.id}</span><span class="arch-status">${badge}</span>`;
    btn.addEventListener("click", () => {
      modalArchive.hidden = true;
      loadPuzzleById(p.id);
    });
    archiveGrid.appendChild(btn);
  }

  modalArchive.hidden = false;
}

// Event listeners
btnShuffle.addEventListener("click", () => {
  if (isShaking) return;
  boardOrder.sort(() => Math.random() - 0.5);
  renderAll();
});

btnDeselect.addEventListener("click", () => {
  if (isShaking) return;
  selected.clear();
  gridEl.querySelectorAll(".tile.selected").forEach((el) => el.classList.remove("selected"));
  updateControlStates();
});

btnSubmit.addEventListener("click", handleSubmit);
btnArchive.addEventListener("click", openArchiveModal);
btnOpenArchiveEnd.addEventListener("click", openArchiveModal);
btnHelp.addEventListener("click", () => (modalHelp.hidden = false));

btnTheme.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark");
});

document.querySelectorAll(".modal-close").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.getElementById(btn.dataset.close).hidden = true;
  });
});

[modalArchive, modalHelp].forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.hidden = true;
  });
});

btnShare.addEventListener("click", async () => {
  const pState = getPuzzleState(currentPuzzle.id);
  const text = buildShareText(currentPuzzle.id, pState);
  try {
    await navigator.clipboard.writeText(text);
    btnShare.textContent = "Copied to Clipboard!";
    setTimeout(() => (btnShare.textContent = "Copy Share Result"), 1600);
  } catch {
    showToast("Copy failed — select text above manually");
  }
});


document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!modalArchive.hidden) modalArchive.hidden = true;
    if (!modalHelp.hidden) modalHelp.hidden = true;
  }
});

// Boot
applyTheme(localStorage.getItem(THEME_KEY) || "dark");
loadPuzzleById(dailyPuzzleId());
