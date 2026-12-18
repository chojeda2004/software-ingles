(function () {
  "use strict";

  const ALL_MODULES = [...(window.CURRICULUM_A1 || []), ...(window.CURRICULUM_A2 || [])];
  const EXTRAS = window.EXTRAS_DATA || { irregularVerbs: [], phoneticsLab: [], placementTest: [], finalExam: [] };
  const STORAGE_KEY = "english_master_a1_a2_v1";
  const IS_HTTP = window.location.protocol === "http:" || window.location.protocol === "https:";

  const defaultState = () => ({
    studentName: "Estudiante",
    theme: "light",
    accent: "en-US",
    rate: 0.95,
    xp: 0,
    solvedExercises: {},    // { "a1-1:0": true }
    completedModules: {},   // { "a1-1": true }
    masteredVocab: {},      // { "a1-1:0": true }
    placementBest: null,
    finalExamBest: null,
    finalExamDate: null
  });

  let state = defaultState();
  let currentView = "dashboard";
  let currentModuleId = "a1-1";
  let currentModuleTab = "theory";
  let orderBuilders = {};
  let fcFilter = "all";
  let fcIndex = 0;
  let fcFlipped = false;
  let fcDeck = [];
  let verbSearch = "";
  let verbGroup = "all";

  // Exam session memory
  let examSessions = {
    placement: { answers: {}, submitted: false },
    final: { answers: {}, submitted: false }
  };

  // --- Utilities ---
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normAnswer(s) {
    return String(s ?? "")
      .trim()
      .toLowerCase()
      .replace(/[’`]/g, "'")
      .replace(/\s+/g, " ")
      .replace(/\s+([?.!,])/g, "$1");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  // --- Speech Synthesis (Windows Native Voices) ---
  function speakText(text, overrideRate) {
    if (!("speechSynthesis" in window)) {
      showToast("Tu navegador no soporta síntesis de voz.");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = state.accent || "en-US";
      utter.rate = overrideRate || Number(state.rate) || 0.95;

      const voices = window.speechSynthesis.getVoices() || [];
      const targetLang = (state.accent || "en-US").toLowerCase();
      let voice = voices.find(v => v.lang.toLowerCase() === targetLang && /natural|online|aria|guy|libby|ryan|zira|david|hazel|george/i.test(v.name));
      if (!voice) voice = voices.find(v => v.lang.toLowerCase() === targetLang);
      if (!voice) voice = voices.find(v => v.lang.toLowerCase().startsWith("en"));
      if (voice) utter.voice = voice;

      window.speechSynthesis.speak(utter);
    } catch (e) {
      showToast("No se pudo reproducir el audio.");
    }
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
  }

  // --- Persistence ---
  async function loadState() {
    let loaded = null;
    if (IS_HTTP) {
      try {
        const res = await fetch("/api/progress", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data && Object.keys(data).length > 0) loaded = data;
        }
      } catch (_) {}
    }
    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (_) {}
    }
    state = Object.assign(defaultState(), loaded || {});
    applyPreferences();
  }

  let saveTimer = null;
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}

    if (IS_HTTP) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(state)
        }).catch(() => {});
      }, 250);
    }
    updateGlobalStats();
  }

  function applyPreferences() {
    document.documentElement.setAttribute("data-theme", state.theme === "dark" ? "dark" : "light");
    const themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) themeBtn.textContent = state.theme === "dark" ? "☀️" : "🌙";
    const accentSel = document.getElementById("accent-select");
    if (accentSel) accentSel.value = state.accent || "en-US";
    const rateSel = document.getElementById("rate-select");
    if (rateSel) rateSel.value = String(state.rate || 0.95);
  }

  // --- Progress Helpers ---
  function getModuleSolvedCount(mod) {
    let count = 0;
    mod.exercises.forEach((_, idx) => {
      if (state.solvedExercises[`${mod.id}:${idx}`]) count++;
    });
    return count;
  }

  function isModuleComplete(mod) {
    const solved = getModuleSolvedCount(mod);
    return solved >= Math.ceil(mod.exercises.length * 0.8) || Boolean(state.completedModules[mod.id]);
  }

  function getTotals() {
    const totalMods = ALL_MODULES.length;
    const completedMods = ALL_MODULES.filter(isModuleComplete).length;
    const totalEx = ALL_MODULES.reduce((acc, m) => acc + m.exercises.length, 0);
    const solvedEx = Object.keys(state.solvedExercises).filter(k => state.solvedExercises[k]).length;
    const totalVocab = ALL_MODULES.reduce((acc, m) => acc + m.vocab.length, 0);
    const masteredVocab = Object.keys(state.masteredVocab).filter(k => state.masteredVocab[k]).length;
    const pct = totalEx ? Math.round((solvedEx / totalEx) * 100) : 0;
    return { totalMods, completedMods, totalEx, solvedEx, totalVocab, masteredVocab, pct };
  }

  function updateGlobalStats() {
    const t = getTotals();
    const xpEl = document.getElementById("xp-display");
    if (xpEl) xpEl.textContent = `${state.xp} XP`;
    const pctEl = document.getElementById("sidebar-pct");
    if (pctEl) pctEl.textContent = `${t.pct}%`;
    const barEl = document.getElementById("sidebar-bar");
    if (barEl) barEl.style.width = `${t.pct}%`;
    renderSidebarModules();
  }

  function renderSidebarModules() {
    const navA1 = document.getElementById("nav-a1");
    const navA2 = document.getElementById("nav-a2");
    if (!navA1 || !navA2) return;

    const makeBtns = (mods) => mods.map(m => {
      const active = currentView === "module" && currentModuleId === m.id ? "active" : "";
      const done = isModuleComplete(m);
      return `<button class="nav-item ${active}" data-view="module" data-mod="${esc(m.id)}" title="${esc(m.title)}">
        <span class="nav-code">${esc(m.code)}</span>
        <span class="nav-title">${esc(m.title)}</span>
        ${done ? '<span class="nav-check">✓</span>' : ""}
      </button>`;
    }).join("");

    navA1.innerHTML = makeBtns(ALL_MODULES.filter(m => m.level === "A1"));
    navA2.innerHTML = makeBtns(ALL_MODULES.filter(m => m.level === "A2"));
  }

  function setActiveNav() {
    document.querySelectorAll(".sidebar .nav-item").forEach(btn => {
      const v = btn.getAttribute("data-view");
      const m = btn.getAttribute("data-mod");
      const isMatch = v === currentView && (v !== "module" || m === currentModuleId);
      btn.classList.toggle("active", isMatch);
    });
  }

  function navigate(view, modId) {
    currentView = view;
    if (modId) {
      currentModuleId = modId;
      currentModuleTab = "theory";
      orderBuilders = {};
    }
    const sb = document.getElementById("sidebar");
    if (sb) sb.classList.remove("open");
    renderSidebarModules();
    setActiveNav();
    renderMain();
    const main = document.getElementById("main-content");
    if (main) main.scrollTop = 0;
  }

  // --- Render Views ---
  function renderMain() {
    const main = document.getElementById("main-content");
    const titleEl = document.getElementById("topbar-title");
    if (!main) return;

    if (currentView === "dashboard") {
      titleEl.textContent = "Panel Principal — Ruta Académica A1 → A2";
      main.innerHTML = renderDashboard();
    } else if (currentView === "module") {
      const mod = ALL_MODULES.find(m => m.id === currentModuleId) || ALL_MODULES[0];
      titleEl.textContent = `${mod.code} · ${mod.title}`;
      main.innerHTML = renderModuleView(mod);
    } else if (currentView === "flashcards") {
      titleEl.textContent = "Laboratorio de Flashcards (Repetición Espaciada)";
      buildFlashcardDeck();
      main.innerHTML = renderFlashcardsView();
    } else if (currentView === "phonetics") {
      titleEl.textContent = "Laboratorio de Fonética y Pronunciación IPA";
      main.innerHTML = renderPhoneticsView();
    } else if (currentView === "verbs") {
      titleEl.textContent = "Tabla Maestra de 65 Verbos Irregulares";
      main.innerHTML = renderVerbsView();
    } else if (currentView === "placement") {
      titleEl.textContent = "Examen Diagnóstico (Placement Test)";
      main.innerHTML = renderExamView("placement", EXTRAS.placementTest);
    } else if (currentView === "final-exam") {
      titleEl.textContent = "Examen Final Integrador estilo Cambridge A2 Key";
      main.innerHTML = renderExamView("final", EXTRAS.finalExam);
    }
  }

  // 1. Dashboard
  function renderDashboard() {
    const t = getTotals();
    const nextMod = ALL_MODULES.find(m => !isModuleComplete(m)) || ALL_MODULES[0];
    const renderCards = (mods) => mods.map(m => {
      const solved = getModuleSolvedCount(m);
      const total = m.exercises.length;
      const done = isModuleComplete(m);
      return `<div class="mod-card" data-open-mod="${esc(m.id)}">
        <div class="mod-head">
          <span class="badge ${m.level === "A1" ? "badge-a1" : "badge-a2"}">${esc(m.code)} · ${esc(m.level)}</span>
          ${done ? '<span class="badge badge-done">✓ Completado</span>' : `<span style="font-size:12px;color:var(--text-muted)">${solved}/${total} ejercicios</span>`}
        </div>
        <div style="font-weight:700;font-size:15px;">${esc(m.title)}</div>
        <div style="font-size:12.5px;color:var(--text-muted);">${esc(m.subtitle)}</div>
      </div>`;
    }).join("");

    return `<div class="container">
      <div class="hero">
        <h1>English Master Academy: De Cero (A1) a Sólido A2</h1>
        <p>Plan de estudios universitario alineado al Marco Común Europeo (MCER) y estándares de Cambridge y Oxford: teoría rigurosa, errores típicos del español al inglés, audio nativo US/UK, fonética IPA y más de 120 ejercicios interactivos.</p>
        <div class="hero-actions">
          <button class="btn btn-gold" data-open-mod="${esc(nextMod.id)}">▶ Continuar: ${esc(nextMod.code)}</button>
          <button class="btn btn-ghost" data-goto="placement">🧭 Hacer Examen Diagnóstico</button>
          <button class="btn btn-ghost" data-goto="flashcards">🗂️ Practicar Flashcards</button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Módulos Dominados</div>
          <div class="stat-value">${t.completedMods} / ${t.totalMods}</div>
          <div class="stat-sub">Meta: 80%+ por módulo</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Ejercicios Resueltos</div>
          <div class="stat-value">${t.solvedEx} / ${t.totalEx}</div>
          <div class="stat-sub">${t.pct}% del curso completado</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Vocabulario Dominado</div>
          <div class="stat-value">${t.masteredVocab} / ${t.totalVocab}</div>
          <div class="stat-sub">Con transcripción IPA y audio</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Examen Final A2 Key</div>
          <div class="stat-value">${state.finalExamBest !== null ? state.finalExamBest + "%" : "—"}</div>
          <div class="stat-sub">${state.finalExamBest >= 75 ? "🎓 Certificado desbloqueado" : "Aprueba con 75%+"}</div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <h2 style="margin:0;">📘 Nivel A1 — Breakthrough (Módulos 1 a 6)</h2>
          <span style="font-size:13px;color:var(--text-muted)">Base estructural desde cero absoluto</span>
        </div>
        <div class="module-grid">${renderCards(ALL_MODULES.filter(m => m.level === "A1"))}</div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <h2 style="margin:0;">📙 Nivel A2 — Waystage (Módulos 7 a 12)</h2>
          <span style="font-size:13px;color:var(--text-muted)">Pasados, futuro, Present Perfect, modales y condicionales</span>
        </div>
        <div class="module-grid">${renderCards(ALL_MODULES.filter(m => m.level === "A2"))}</div>
      </div>

      <div class="card">
        <h3>⚙️ Perfil y Respaldo de Progreso</h3>
        <div class="fill-row">
          <input type="text" class="text-input" id="student-name-input" value="${esc(state.studentName)}" placeholder="Tu nombre para el certificado..." />
          <button class="btn btn-primary" id="save-name-btn">Guardar nombre</button>
          <button class="btn btn-outline" id="export-btn">⬇ Exportar respaldo</button>
          <button class="btn btn-outline" id="reset-btn" style="color:var(--danger);">↺ Reiniciar progreso</button>
        </div>
      </div>
    </div>`;
  }

  // 2. Module View
  function renderModuleView(mod) {
    const solved = getModuleSolvedCount(mod);
    const modIdx = ALL_MODULES.findIndex(m => m.id === mod.id);
    const prevMod = modIdx > 0 ? ALL_MODULES[modIdx - 1] : null;
    const nextMod = modIdx < ALL_MODULES.length - 1 ? ALL_MODULES[modIdx + 1] : null;

    let tabHtml = "";
    if (currentModuleTab === "theory") tabHtml = renderTheoryTab(mod);
    else if (currentModuleTab === "reading") tabHtml = renderReadingTab(mod);
    else if (currentModuleTab === "vocab") tabHtml = renderVocabTab(mod);
    else if (currentModuleTab === "exercises") tabHtml = renderExercisesTab(mod);

    return `<div class="container">
      <div class="card" style="padding:18px 22px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
          <div>
            <span class="badge ${mod.level === "A1" ? "badge-a1" : "badge-a2"}">${esc(mod.code)} · Nivel ${esc(mod.level)}</span>
            <span style="font-size:12.5px;color:var(--text-muted);margin-left:8px;">⏱ Estudio recomendado: ${esc(mod.duration)}</span>
            <h1 style="margin:8px 0 4px;font-size:22px;">${esc(mod.title)}</h1>
            <div style="color:var(--text-muted);font-size:13.5px;">${esc(mod.subtitle)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px;color:var(--text-muted);font-weight:600;">DOMINIO DEL MÓDULO</div>
            <div style="font-size:22px;font-weight:800;color:var(--primary);">${solved} / ${mod.exercises.length}</div>
          </div>
        </div>
      </div>

      <div class="tab-bar">
        <button class="tab-btn ${currentModuleTab === "theory" ? "active" : ""}" data-mod-tab="theory">📖 1. Teoría Universitaria</button>
        <button class="tab-btn ${currentModuleTab === "reading" ? "active" : ""}" data-mod-tab="reading">📰 2. Lectura y Audio</button>
        <button class="tab-btn ${currentModuleTab === "vocab" ? "active" : ""}" data-mod-tab="vocab">🔤 3. Vocabulario (${mod.vocab.length})</button>
        <button class="tab-btn ${currentModuleTab === "exercises" ? "active" : ""}" data-mod-tab="exercises">✏️ 4. Ejercicios (${solved}/${mod.exercises.length})</button>
      </div>

      ${tabHtml}

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:24px;flex-wrap:wrap;gap:10px;">
        ${prevMod ? `<button class="btn btn-outline" data-open-mod="${esc(prevMod.id)}">← Anterior: ${esc(prevMod.code)}</button>` : "<span></span>"}
        ${nextMod ? `<button class="btn btn-primary" data-open-mod="${esc(nextMod.id)}">Siguiente módulo: ${esc(nextMod.code)} →</button>` : `<button class="btn btn-gold" data-goto="final-exam">🎓 Ir al Examen Final A2 →</button>`}
      </div>
    </div>`;
  }

  function renderTheoryTab(mod) {
    const sections = mod.theory.map(sec => {
      let formulasHtml = "";
      if (sec.formulas && sec.formulas.length) {
        formulasHtml = `<div class="formula-list">${sec.formulas.map(f => `<div class="formula-box">${esc(f)}</div>`).join("")}</div>`;
      }
      let tableHtml = "";
      if (sec.table) {
        tableHtml = `<div style="overflow-x:auto;"><table class="data-table">
          <thead><tr>${sec.table.headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
          <tbody>${sec.table.rows.map(r => `<tr>${r.map(cell => `<td>${esc(cell).replace(/\n/g, "<br>")}</td>`).join("")}</tr>`).join("")}</tbody>
        </table></div>`;
      }
      let bulletsHtml = "";
      if (sec.bullets && sec.bullets.length) {
        bulletsHtml = `<ul style="padding-left:20px;margin:10px 0;">${sec.bullets.map(b => `<li style="margin-bottom:7px;">${esc(b)}</li>`).join("")}</ul>`;
      }
      return `<div class="card">
        <h3>${esc(sec.heading)}</h3>
        <p>${esc(sec.body)}</p>
        ${formulasHtml}${tableHtml}${bulletsHtml}
      </div>`;
    }).join("");

    const mistakesHtml = `<div class="card">
      <h3>⚠️ Trampas Frecuentes de Hispanohablantes (Aprende a Evitarlas)</h3>
      ${mod.mistakes.map(ms => `<div class="mistake-card">
        <div class="mistake-wrong">❌ ${esc(ms.wrong)}</div>
        <div class="mistake-right">
          <span>✅ ${esc(ms.right)}</span>
          <button class="speak-btn" data-speak="${esc(ms.right)}">🔊 Escuchar correcta</button>
        </div>
        <div class="mistake-why"><strong>Por qué:</strong> ${esc(ms.why)}</div>
      </div>`).join("")}
    </div>`;

    return `<div class="cefr-box"><strong>🎯 Objetivo CEFR (Marco Común Europeo):</strong> ${esc(mod.cefr)}</div>
      ${sections}
      ${mistakesHtml}
      <div style="text-align:right;">
        <button class="btn btn-primary" data-mod-tab="reading">Continuar a Lectura y Audio →</button>
      </div>`;
  }

  function renderReadingTab(mod) {
    const r = mod.reading;
    return `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <h2 style="margin:0;">📖 ${esc(r.title)}</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" data-speak="${esc(r.en)}">🔊 Escuchar normal</button>
          <button class="btn btn-outline btn-sm" data-speak="${esc(r.en)}" data-rate="0.72">🐢 Escuchar lento</button>
        </div>
      </div>
      <p style="font-size:16px;line-height:1.85;background:var(--surface-alt);padding:18px 20px;border-radius:12px;border:1px solid var(--border);">${esc(r.en)}</p>
      <div style="margin-top:14px;">
        <button class="btn btn-outline btn-sm" id="toggle-translation-btn">👁 Mostrar / Ocultar traducción al español</button>
        <div id="reading-es-box" style="display:none;margin-top:12px;padding:15px 18px;border-radius:10px;background:var(--primary-soft);font-size:14.5px;">
          <strong>Traducción de referencia:</strong><br>${esc(r.es)}
        </div>
      </div>
      <div style="margin-top:18px;font-size:13px;color:var(--text-muted);">
        💡 <strong>Técnica universitaria (Shadowing):</strong> Escucha primero en velocidad lenta mientras lees, luego repite en voz alta imitando el ritmo y la entonación.
      </div>
    </div>
    <div style="text-align:right;">
      <button class="btn btn-primary" data-mod-tab="vocab">Ir al Vocabulario del Módulo →</button>
    </div>`;
  }

  function renderVocabTab(mod) {
    const cards = mod.vocab.map((v, idx) => {
      const key = `${mod.id}:${idx}`;
      const mastered = Boolean(state.masteredVocab[key]);
      return `<div class="vocab-card">
        <div class="vocab-top">
          <div>
            <div class="vocab-en">${esc(v.en)}</div>
            <div class="vocab-ipa">${esc(v.ipa)}</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="speak-btn" data-speak="${esc(v.en)}" title="Escuchar palabra">🔊</button>
            <button class="speak-btn" data-toggle-vocab="${esc(key)}" style="${mastered ? "background:var(--success-bg);color:var(--success);border-color:var(--success);" : ""}">${mastered ? "✓ Dominada" : "☆ Marcar"}</button>
          </div>
        </div>
        <div class="vocab-es">${esc(v.es)}</div>
        <div class="vocab-ex">"${esc(v.ex)}" <button class="speak-btn" style="padding:2px 7px;margin-left:4px;" data-speak="${esc(v.ex)}">▶ Frase</button></div>
      </div>`;
    }).join("");

    return `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <div>
          <h2 style="margin:0;">Vocabulario Esencial — ${esc(mod.code)}</h2>
          <div style="font-size:13px;color:var(--text-muted);">Haz clic en 🔊 para escuchar la pronunciación en el acento elegido arriba.</div>
        </div>
        <button class="btn btn-primary btn-sm" data-mod-tab="exercises">Ir a Ejercicios →</button>
      </div>
      <div class="vocab-grid">${cards}</div>
    </div>`;
  }

  function renderExercisesTab(mod) {
    const typeNames = {
      mcq: "Opción Múltiple",
      fill: "Completar Espacio",
      order: "Ordenar Oración",
      listen: "Comprensión Auditiva"
    };

    const items = mod.exercises.map((ex, idx) => {
      const exKey = `${mod.id}:${idx}`;
      const isSolved = Boolean(state.solvedExercises[exKey]);
      let body = "";

      if (ex.type === "mcq" || ex.type === "listen") {
        const audioBar = ex.type === "listen"
          ? `<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" data-speak="${esc(ex.audio)}">🔊 Reproducir audio</button>
              <button class="btn btn-outline btn-sm" data-speak="${esc(ex.audio)}" data-rate="0.72">🐢 Repetir lento</button>
            </div>`
          : "";
        body = `${audioBar}<div class="opt-list">
          ${ex.options.map((opt, oi) => `<button class="opt-btn" data-ex-mcq="${idx}" data-opt="${oi}">${String.fromCharCode(65 + oi)}. ${esc(opt)}</button>`).join("")}
        </div>`;
      } else if (ex.type === "fill") {
        body = `<div class="fill-row">
          <input type="text" class="text-input" id="fill-input-${idx}" placeholder="Escribe tu respuesta en inglés..." autocomplete="off" />
          <button class="btn btn-primary" data-ex-fill="${idx}">Comprobar</button>
        </div>`;
      } else if (ex.type === "order") {
        if (!orderBuilders[idx]) orderBuilders[idx] = [];
        const picked = orderBuilders[idx];
        body = `<div class="word-answer" id="order-ans-${idx}">
            ${picked.length === 0 ? '<span style="color:var(--text-muted);font-size:13px;">Haz clic en las palabras de abajo en orden...</span>' : picked.map((wi, pos) => `<button class="word-chip" data-order-remove="${idx}" data-pos="${pos}">${esc(ex.words[wi])}</button>`).join("")}
          </div>
          <div class="word-bank" id="order-bank-${idx}">
            ${ex.words.map((w, wi) => `<button class="word-chip ${picked.includes(wi) ? "used" : ""}" data-order-add="${idx}" data-wi="${wi}">${esc(w)}</button>`).join("")}
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary btn-sm" data-order-check="${idx}">Comprobar orden</button>
            <button class="btn btn-outline btn-sm" data-order-reset="${idx}">Limpiar</button>
          </div>`;
      }

      return `<div class="ex-item" id="ex-card-${idx}">
        <div class="ex-meta">
          <span class="ex-type">${typeNames[ex.type] || "Práctica"} · #${idx + 1}</span>
          <span style="font-size:12.5px;font-weight:700;color:${isSolved ? "var(--success)" : "var(--text-muted)"}" id="ex-status-${idx}">${isSolved ? "✓ Dominado" : "Pendiente"}</span>
        </div>
        <div class="ex-prompt">${esc(ex.prompt)}</div>
        ${body}
        <div id="ex-fb-${idx}"></div>
      </div>`;
    }).join("");

    return `<div>
      <div class="card" style="padding:14px 20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div><strong>Práctica Guiada — ${esc(mod.code)}:</strong> Resuelve al menos 8 de 10 ejercicios para marcar este módulo como completado.</div>
        <button class="btn btn-outline btn-sm" id="retry-mod-btn">↺ Reintentar vista</button>
      </div>
      ${items}
    </div>`;
  }

  function markExerciseSolved(mod, idx, isCorrect, explainText, correctDisplay) {
    const fb = document.getElementById(`ex-fb-${idx}`);
    const st = document.getElementById(`ex-status-${idx}`);
    if (isCorrect) {
      const key = `${mod.id}:${idx}`;
      if (!state.solvedExercises[key]) {
        state.solvedExercises[key] = true;
        state.xp += 15;
        if (getModuleSolvedCount(mod) >= Math.ceil(mod.exercises.length * 0.8) && !state.completedModules[mod.id]) {
          state.completedModules[mod.id] = true;
          state.xp += 50;
          showToast(`🎉 ¡Módulo ${mod.code} completado! +50 XP extra`);
        } else {
          showToast("✅ ¡Correcto! +15 XP");
        }
        saveState();
      }
      if (st) { st.textContent = "✓ Dominado"; st.style.color = "var(--success)"; }
      if (fb) fb.innerHTML = `<div class="feedback ok"><strong>✅ ¡Excelente!</strong> ${esc(explainText)}</div>`;
    } else {
      if (fb) fb.innerHTML = `<div class="feedback err"><strong>❌ Aún no es correcto.</strong> ${correctDisplay ? `Respuesta esperada: <strong>${esc(correctDisplay)}</strong>. ` : ""}${esc(explainText)}</div>`;
    }
  }

  // 3. Flashcards Lab
  function buildFlashcardDeck() {
    const all = [];
    ALL_MODULES.forEach(m => {
      m.vocab.forEach((v, idx) => {
        all.push({ ...v, modId: m.id, modCode: m.code, level: m.level, key: `${m.id}:${idx}` });
      });
    });

    fcDeck = all.filter(item => {
      if (fcFilter === "all") return true;
      if (fcFilter === "A1" || fcFilter === "A2") return item.level === fcFilter;
      if (fcFilter === "pending") return !state.masteredVocab[item.key];
      return item.modId === fcFilter;
    });
    if (fcIndex >= fcDeck.length) fcIndex = 0;
  }

  function renderFlashcardsView() {
    const options = [
      `<option value="all" ${fcFilter === "all" ? "selected" : ""}>Todo el curso (144 tarjetas)</option>`,
      `<option value="pending" ${fcFilter === "pending" ? "selected" : ""}>Solo pendientes de dominar</option>`,
      `<option value="A1" ${fcFilter === "A1" ? "selected" : ""}>Solo Nivel A1 (72)</option>`,
      `<option value="A2" ${fcFilter === "A2" ? "selected" : ""}>Solo Nivel A2 (72)</option>`,
      ...ALL_MODULES.map(m => `<option value="${esc(m.id)}" ${fcFilter === m.id ? "selected" : ""}>${esc(m.code)} · ${esc(m.title)}</option>`)
    ].join("");

    if (fcDeck.length === 0) {
      return `<div class="container"><div class="card" style="text-align:center;padding:40px;">
        <h2>🎉 ¡Dominaste todas las tarjetas de este filtro!</h2>
        <p>Cambia el filtro para repasar otro grupo de vocabulario.</p>
        <select class="text-input" id="fc-filter-select" style="max-width:360px;">${options}</select>
      </div></div>`;
    }

    const card = fcDeck[fcIndex];
    const mastered = Boolean(state.masteredVocab[card.key]);

    return `<div class="container">
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <strong>Filtro:</strong>
          <select class="text-input" id="fc-filter-select" style="min-width:260px;">${options}</select>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <span style="font-size:13px;color:var(--text-muted);">Tarjeta <strong>${fcIndex + 1}</strong> de <strong>${fcDeck.length}</strong></span>
          <button class="btn btn-outline btn-sm" id="fc-shuffle-btn">🔀 Mezclar</button>
        </div>
      </div>

      <div class="flashcard-stage">
        <div class="flashcard" id="fc-card-box">
          <span class="badge ${card.level === "A1" ? "badge-a1" : "badge-a2"}">${esc(card.modCode)} ${mastered ? "· ✓ Dominada" : ""}</span>
          <div class="fc-word">${esc(card.en)}</div>
          <div class="fc-ipa">${esc(card.ipa)}</div>
          <button class="speak-btn" data-speak="${esc(card.en)}" id="fc-speak-word">🔊 Escuchar pronunciación</button>
          ${fcFlipped
            ? `<hr style="width:60%;border:none;border-top:1px solid var(--border);margin:6px 0;">
               <div class="fc-es">${esc(card.es)}</div>
               <div class="fc-ex">"${esc(card.ex)}"</div>
               <button class="speak-btn" data-speak="${esc(card.ex)}">▶ Escuchar frase de ejemplo</button>`
            : `<div style="font-size:13.5px;color:var(--text-muted);margin-top:10px;">👆 Haz clic en la tarjeta para ver significado y ejemplo</div>`}
        </div>

        <div style="display:flex;justify-content:center;gap:10px;margin-top:18px;flex-wrap:wrap;">
          <button class="btn btn-outline" id="fc-prev-btn">← Anterior</button>
          <button class="btn btn-outline" id="fc-flip-btn">🔄 Voltear</button>
          <button class="btn btn-primary" id="fc-know-btn">${mastered ? "Marcar para repasar" : "✓ Ya la domino (+5 XP)"}</button>
          <button class="btn btn-outline" id="fc-next-btn">Siguiente →</button>
        </div>
      </div>
    </div>`;
  }

  // 4. Phonetics Lab
  function renderPhoneticsView() {
    const blocks = EXTRAS.phoneticsLab.map(item => `<div class="card">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:8px;">
        <span class="badge badge-a1" style="font-size:14px;padding:5px 12px;font-family:Consolas,monospace;">${esc(item.symbol)}</span>
        <h3 style="margin:0;">${esc(item.name)}</h3>
      </div>
      <p style="margin-top:4px;color:var(--text-muted);">${esc(item.tip)}</p>
      <div class="module-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
        ${item.pairs.map(p => `<div style="border:1px solid var(--border);border-radius:10px;padding:12px;background:var(--surface-alt);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong>${esc(p.a)}</strong>
            <button class="speak-btn" data-speak="${esc(p.speakA)}">🔊</button>
          </div>
          <div style="text-align:center;font-size:11px;color:var(--text-muted);font-weight:700;">VS</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong>${esc(p.b)}</strong>
            <button class="speak-btn" data-speak="${esc(p.speakB)}">🔊</button>
          </div>
        </div>`).join("")}
      </div>
    </div>`).join("");

    return `<div class="container">
      <div class="cefr-box"><strong>🎙️ Entrenamiento Fonético (Pares Mínimos):</strong> Compara cada par haciendo clic en 🔊 (prueba también cambiar entre acento US y UK y velocidad Lenta en la barra superior).</div>
      ${blocks}
    </div>`;
  }

  // 5. Irregular Verbs
  function renderVerbsView() {
    const groups = ["all", ...new Set(EXTRAS.irregularVerbs.map(v => v[4]))];
    const q = verbSearch.trim().toLowerCase();
    const filtered = EXTRAS.irregularVerbs.filter(v => {
      const okGroup = verbGroup === "all" || v[4] === verbGroup;
      const okSearch = !q || v.some(col => col.toLowerCase().includes(q));
      return okGroup && okSearch;
    });

    const rows = filtered.map(v => {
      const cleanPast = v[1].replace(/\s*\(.*?\)/g, "").split("/")[0].trim();
      const cleanPart = v[2].replace(/\s*\(.*?\)/g, "").split("/")[0].trim();
      const speakTriple = `${v[0]}, ${cleanPast}, ${cleanPart}`;
      return `<tr>
        <td><strong>${esc(v[0])}</strong></td>
        <td>${esc(v[1])}</td>
        <td>${esc(v[2])}</td>
        <td>${esc(v[3])}</td>
        <td><span class="badge badge-a1">${esc(v[4])}</span></td>
        <td><button class="speak-btn" data-speak="${esc(speakTriple)}" data-rate="0.82">🔊 3 formas</button></td>
      </tr>`;
    }).join("");

    return `<div class="container">
      <div class="card">
        <h2 style="margin-bottom:8px;">Tabla Maestra de 65 Verbos Irregulares (A1–A2)</h2>
        <p style="margin-top:0;color:var(--text-muted);font-size:13.5px;">Agrupados por patrón fonético (método Cambridge) para memorizarlos mucho más rápido. Haz clic en 🔊 para escuchar Base → Past Simple → Past Participle.</p>
        <div class="fill-row" style="margin-bottom:16px;">
          <input type="text" class="text-input" id="verb-search-input" value="${esc(verbSearch)}" placeholder="Buscar verbo en inglés o español (ej. buy, escribir, went)..." />
          <select class="text-input" id="verb-group-select" style="max-width:240px;">
            ${groups.map(g => `<option value="${esc(g)}" ${verbGroup === g ? "selected" : ""}>${g === "all" ? "Todos los patrones (65)" : esc(g)}</option>`).join("")}
          </select>
        </div>
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr><th>Forma Base</th><th>Past Simple (A2.1)</th><th>Past Participle (A2.5)</th><th>Significado</th><th>Patrón</th><th>Audio</th></tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">No se encontraron verbos con ese filtro.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  // 6. Placement & Final Exam
  function renderExamView(kind, questions) {
    const sess = examSessions[kind];
    const isFinal = kind === "final";
    const total = questions.length;
    const answeredCount = Object.keys(sess.answers).length;

    let resultBanner = "";
    if (sess.submitted) {
      let correct = 0;
      questions.forEach((q, idx) => {
        if (sess.answers[idx] === q.answer) correct++;
      });
      const pct = Math.round((correct / total) * 100);
      let advice = "";
      if (!isFinal) {
        if (pct < 45) advice = "Recomendación: Empieza desde el Módulo A1.1 para construir una base impecable desde cero.";
        else if (pct < 75) advice = "Recomendación: Tienes nociones de A1. Repasa A1.3–A1.6 y luego entra con fuerza a Nivel A2.";
        else advice = "Recomendación: ¡Muy buena base! Puedes empezar directo en Nivel A2 (A2.1) y usar A1 como repaso rápido.";
      } else {
        advice = pct >= 75
          ? "¡FELICIDADES! Has demostrado un dominio sólido equivalente al nivel MCER A2 (Cambridge Key)."
          : "Obtuviste menos de 75%. Revisa abajo las explicaciones de tus errores, repasa esos módulos y vuelve a intentarlo.";
      }

      const certHtml = isFinal && pct >= 75 ? `<div class="cert-box">
        <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:var(--accent);font-weight:800;">English Master Academy · Estándar MCER</div>
        <div class="cert-title">Certificado de Logro Académico — Nivel A1 a A2</div>
        <p style="margin:6px 0;">Se certifica que</p>
        <div style="font-size:26px;font-weight:800;margin:4px 0 8px;">${esc(state.studentName || "Estudiante")}</div>
        <p style="max-width:600px;margin:0 auto 12px;color:var(--text-muted);">ha completado satisfactoriamente la evaluación integradora de inglés (Gramática, Vocabulario, Uso y Lectura A1–A2) con un puntaje de <strong>${correct}/${total} (${pct}%)</strong>.</p>
        <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px;">Fecha: ${esc(state.finalExamDate || new Date().toLocaleDateString("es-PE"))}</div>
        <button class="btn btn-gold btn-sm" id="print-cert-btn">🖨️ Imprimir / Guardar PDF</button>
      </div>` : "";

      resultBanner = `<div class="card" style="border-left:5px solid ${pct >= 75 ? "var(--success)" : "var(--warning)"};">
        <h2 style="margin-bottom:6px;">Resultado: ${correct} / ${total} (${pct}%)</h2>
        <p style="margin:0 0 12px;">${esc(advice)}</p>
        <button class="btn btn-outline btn-sm" data-exam-reset="${kind}">↺ Realizar examen nuevamente</button>
        ${certHtml}
      </div>`;
    }

    const qCards = questions.map((item, idx) => {
      const chosen = sess.answers[idx];
      const tag = item.section || item.level || "";
      const opts = item.options.map((opt, oi) => {
        let cls = "opt-btn";
        if (sess.submitted) {
          if (oi === item.answer) cls += " correct";
          else if (chosen === oi && oi !== item.answer) cls += " wrong";
        } else if (chosen === oi) {
          cls += " correct";
        }
        return `<button class="${cls}" data-exam-kind="${kind}" data-exam-q="${idx}" data-exam-opt="${oi}" ${sess.submitted ? "disabled" : ""}>${String.fromCharCode(65 + oi)}. ${esc(opt)}</button>`;
      }).join("");

      const fb = sess.submitted
        ? `<div class="feedback ${chosen === item.answer ? "ok" : "err"}">${chosen === item.answer ? "✅ Correcto." : "❌ Incorrecto."} ${esc(item.explain)}</div>`
        : "";

      return `<div class="ex-item">
        <div class="ex-meta">
          <span class="ex-type">${esc(tag)}</span>
          <span style="font-size:12px;color:var(--text-muted);">Pregunta ${idx + 1} de ${total}</span>
        </div>
        <div class="ex-prompt">${esc(item.q)}</div>
        <div class="opt-list">${opts}</div>
        ${fb}
      </div>`;
    }).join("");

    return `<div class="container">
      <div class="card">
        <h2 style="margin-bottom:6px;">${isFinal ? "🎓 Examen Final Integrador A1 → A2 (Estilo Cambridge A2 Key)" : "🧭 Examen Diagnóstico (Placement Test)"}</h2>
        <p style="margin:0;color:var(--text-muted);font-size:14px;">${isFinal
          ? "30 preguntas progresivas que evalúan gramática A1–A2, vocabulario, colocaciones y comprensión de lectura. Aprueba con 75% o más para obtener tu certificado."
          : "12 preguntas clave (1 por módulo) para identificar tu punto de partida ideal en menos de 5 minutos."}</p>
      </div>
      ${resultBanner}
      ${qCards}
      ${!sess.submitted ? `<div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <span>Respondidas: <strong>${answeredCount} / ${total}</strong></span>
        <button class="btn btn-primary" data-exam-submit="${kind}">Calificar Examen ✓</button>
      </div>` : ""}
    </div>`;
  }

  // --- Global Event Delegation (Safe with all quotes & apostrophes!) ---
  document.addEventListener("click", (e) => {
    const speakBtn = e.target.closest("[data-speak]");
    if (speakBtn) {
      e.stopPropagation();
      const text = speakBtn.getAttribute("data-speak");
      const rate = speakBtn.getAttribute("data-rate");
      speakText(text, rate ? Number(rate) : undefined);
      return;
    }

    const navBtn = e.target.closest("[data-view]");
    if (navBtn) {
      navigate(navBtn.getAttribute("data-view"), navBtn.getAttribute("data-mod"));
      return;
    }

    const openMod = e.target.closest("[data-open-mod]");
    if (openMod) {
      navigate("module", openMod.getAttribute("data-open-mod"));
      return;
    }

    const gotoBtn = e.target.closest("[data-goto]");
    if (gotoBtn) {
      navigate(gotoBtn.getAttribute("data-goto"));
      return;
    }

    const modTab = e.target.closest("[data-mod-tab]");
    if (modTab) {
      currentModuleTab = modTab.getAttribute("data-mod-tab");
      renderMain();
      const main = document.getElementById("main-content");
      if (main) main.scrollTop = 0;
      return;
    }

    if (e.target.id === "toggle-translation-btn") {
      const box = document.getElementById("reading-es-box");
      if (box) box.style.display = box.style.display === "none" ? "block" : "none";
      return;
    }

    const vocabToggle = e.target.closest("[data-toggle-vocab]");
    if (vocabToggle) {
      const k = vocabToggle.getAttribute("data-toggle-vocab");
      if (state.masteredVocab[k]) {
        delete state.masteredVocab[k];
      } else {
        state.masteredVocab[k] = true;
        state.xp += 5;
        showToast("⭐ Palabra dominada (+5 XP)");
      }
      saveState();
      renderMain();
      return;
    }

    // Exercise: MCQ / Listening
    const mcqBtn = e.target.closest("[data-ex-mcq]");
    if (mcqBtn) {
      const mod = ALL_MODULES.find(m => m.id === currentModuleId);
      const idx = Number(mcqBtn.getAttribute("data-ex-mcq"));
      const opt = Number(mcqBtn.getAttribute("data-opt"));
      const ex = mod.exercises[idx];
      const card = document.getElementById(`ex-card-${idx}`);
      if (card) {
        card.querySelectorAll(".opt-btn").forEach((b, oi) => {
          b.classList.remove("correct", "wrong");
          if (oi === opt) b.classList.add(opt === ex.answer ? "correct" : "wrong");
        });
      }
      markExerciseSolved(mod, idx, opt === ex.answer, ex.explain);
      return;
    }

    // Exercise: Fill-in-the-blank
    const fillBtn = e.target.closest("[data-ex-fill]");
    if (fillBtn) {
      const mod = ALL_MODULES.find(m => m.id === currentModuleId);
      const idx = Number(fillBtn.getAttribute("data-ex-fill"));
      const ex = mod.exercises[idx];
      const input = document.getElementById(`fill-input-${idx}`);
      const val = normAnswer(input ? input.value : "");
      if (!val) { showToast("Escribe tu respuesta primero."); return; }
      const ok = ex.answers.some(a => normAnswer(a) === val);
      markExerciseSolved(mod, idx, ok, ex.explain, ex.answers[0]);
      return;
    }

    // Exercise: Word Order Builder
    const addChip = e.target.closest("[data-order-add]");
    if (addChip) {
      const idx = Number(addChip.getAttribute("data-order-add"));
      const wi = Number(addChip.getAttribute("data-wi"));
      if (!orderBuilders[idx]) orderBuilders[idx] = [];
      if (!orderBuilders[idx].includes(wi)) orderBuilders[idx].push(wi);
      renderMain();
      return;
    }

    const remChip = e.target.closest("[data-order-remove]");
    if (remChip) {
      const idx = Number(remChip.getAttribute("data-order-remove"));
      const pos = Number(remChip.getAttribute("data-pos"));
      if (orderBuilders[idx]) orderBuilders[idx].splice(pos, 1);
      renderMain();
      return;
    }

    const resetOrder = e.target.closest("[data-order-reset]");
    if (resetOrder) {
      const idx = Number(resetOrder.getAttribute("data-order-reset"));
      orderBuilders[idx] = [];
      renderMain();
      return;
    }

    const checkOrder = e.target.closest("[data-order-check]");
    if (checkOrder) {
      const mod = ALL_MODULES.find(m => m.id === currentModuleId);
      const idx = Number(checkOrder.getAttribute("data-order-check"));
      const ex = mod.exercises[idx];
      const built = (orderBuilders[idx] || []).map(wi => ex.words[wi]).join(" ");
      if (!built) { showToast("Selecciona las palabras primero."); return; }
      const ok = normAnswer(built) === normAnswer(ex.answer);
      markExerciseSolved(mod, idx, ok, ex.explain, ex.answer);
      return;
    }

    if (e.target.id === "retry-mod-btn") {
      orderBuilders = {};
      renderMain();
      return;
    }

    // Flashcards controls
    if (e.target.closest("#fc-card-box") || e.target.id === "fc-flip-btn") {
      fcFlipped = !fcFlipped;
      renderMain();
      return;
    }
    if (e.target.id === "fc-prev-btn") {
      fcIndex = (fcIndex - 1 + fcDeck.length) % fcDeck.length;
      fcFlipped = false;
      renderMain();
      return;
    }
    if (e.target.id === "fc-next-btn") {
      fcIndex = (fcIndex + 1) % fcDeck.length;
      fcFlipped = false;
      renderMain();
      return;
    }
    if (e.target.id === "fc-shuffle-btn") {
      for (let i = fcDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [fcDeck[i], fcDeck[j]] = [fcDeck[j], fcDeck[i]];
      }
      fcIndex = 0;
      fcFlipped = false;
      showToast("🔀 Tarjetas mezcladas");
      renderMain();
      return;
    }
    if (e.target.id === "fc-know-btn" && fcDeck[fcIndex]) {
      const key = fcDeck[fcIndex].key;
      if (state.masteredVocab[key]) {
        delete state.masteredVocab[key];
      } else {
        state.masteredVocab[key] = true;
        state.xp += 5;
        showToast("✓ Tarjeta dominada (+5 XP)");
      }
      saveState();
      fcIndex = (fcIndex + 1) % Math.max(1, fcDeck.length);
      fcFlipped = false;
      renderMain();
      return;
    }

    // Exams
    const exOpt = e.target.closest("[data-exam-opt]");
    if (exOpt) {
      const kind = exOpt.getAttribute("data-exam-kind");
      const qIdx = Number(exOpt.getAttribute("data-exam-q"));
      const opt = Number(exOpt.getAttribute("data-exam-opt"));
      if (!examSessions[kind].submitted) {
        examSessions[kind].answers[qIdx] = opt;
        renderMain();
      }
      return;
    }

    const exSub = e.target.closest("[data-exam-submit]");
    if (exSub) {
      const kind = exSub.getAttribute("data-exam-submit");
      const qs = kind === "final" ? EXTRAS.finalExam : EXTRAS.placementTest;
      const sess = examSessions[kind];
      if (Object.keys(sess.answers).length < qs.length) {
        showToast(`Responde todas las preguntas (${Object.keys(sess.answers).length}/${qs.length}).`);
        return;
      }
      sess.submitted = true;
      let correct = 0;
      qs.forEach((q, idx) => { if (sess.answers[idx] === q.answer) correct++; });
      const pct = Math.round((correct / qs.length) * 100);
      if (kind === "placement") {
        state.placementBest = Math.max(state.placementBest || 0, pct);
        state.xp += 40;
      } else {
        state.finalExamBest = Math.max(state.finalExamBest || 0, pct);
        state.finalExamDate = new Date().toLocaleDateString("es-PE");
        state.xp += pct >= 75 ? 150 : 50;
      }
      saveState();
      renderMain();
      const main = document.getElementById("main-content");
      if (main) main.scrollTop = 0;
      return;
    }

    const exReset = e.target.closest("[data-exam-reset]");
    if (exReset) {
      const kind = exReset.getAttribute("data-exam-reset");
      examSessions[kind] = { answers: {}, submitted: false };
      renderMain();
      return;
    }

    if (e.target.id === "print-cert-btn") {
      window.print();
      return;
    }

    // Dashboard profile controls
    if (e.target.id === "save-name-btn") {
      const inp = document.getElementById("student-name-input");
      state.studentName = (inp && inp.value.trim()) || "Estudiante";
      saveState();
      showToast("Nombre guardado correctamente.");
      return;
    }

    if (e.target.id === "export-btn") {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "EnglishMaster_Progreso.json";
      a.click();
      URL.revokeObjectURL(a.href);
      showToast("Respaldo descargado.");
      return;
    }

    if (e.target.id === "reset-btn") {
      if (confirm("¿Seguro que quieres borrar todo tu progreso y empezar desde cero?")) {
        state = defaultState();
        saveState();
        applyPreferences();
        renderMain();
        showToast("Progreso reiniciado.");
      }
      return;
    }
  });

  // Inputs & Selects
  document.addEventListener("change", (e) => {
    if (e.target.id === "accent-select") {
      state.accent = e.target.value;
      saveState();
      showToast(`Acento cambiado a ${state.accent}`);
    } else if (e.target.id === "rate-select") {
      state.rate = Number(e.target.value);
      saveState();
    } else if (e.target.id === "fc-filter-select") {
      fcFilter = e.target.value;
      fcIndex = 0;
      fcFlipped = false;
      renderMain();
    } else if (e.target.id === "verb-group-select") {
      verbGroup = e.target.value;
      renderMain();
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "verb-search-input") {
      verbSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderMain();
      const inp = document.getElementById("verb-search-input");
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.id && e.target.id.startsWith("fill-input-")) {
      const idx = e.target.id.replace("fill-input-", "");
      const btn = document.querySelector(`[data-ex-fill="${idx}"]`);
      if (btn) btn.click();
    }
  });

  document.getElementById("theme-toggle").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyPreferences();
    saveState();
  });

  document.getElementById("menu-toggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  // Boot
  loadState().then(() => {
    updateGlobalStats();
    navigate("dashboard");
  });
})();
