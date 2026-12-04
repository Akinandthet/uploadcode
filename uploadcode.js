// ============================================================================
// VERSIONS-MARKER -- damit wir sicher wissen, ob der Browser/jsDelivr wirklich
// die AKTUELLE Datei laedt und nicht eine alte gecachte Version. Nach dem Laden
// muss in der Konsole "DERCODEAD BUILD ..." erscheinen. Fehlt sie -> alter Cache.
console.log(
  "%c DERCODEAD BUILD 2026-12-04 · #36 (GALERIE-FIX: Projekt-Galeriebilder immer volle Zellenbreite, gegen schmale Bilder in iOS-Safari beim Erstbesuch) · #35 (PROJEKT-NAVIGATION: Weiter/Zurueck auf der Projektseite -> Home -> Slider ein Projekt weiter -> Oeffnen-Morph ins naechste Projekt; eigenes Tempo-Profil fuer X vs. Weiter [PROJECT_NAV]; Rueckweg in ueberlappenden Phasen mit Easing; Nachbarkarten kommen beim Rueckweg gespiegelt zurueck) ",
  "background:#111;color:#39FF14;font-weight:bold;padding:2px 6px;border-radius:3px"
);
// ============================================================================
// MOTION-SYSTEM · zentrale EASE-Palette
// ----------------------------------------------------------------------------
// Damit alle Animationen "aus einem Guss" wirken und miteinander abgestimmt
// sind, laufen ab sofort ALLE Eases ueber diese eine Palette. Wenn wir das
// Feeling der Seite anpassen wollen, aendern wir es hier EINMAL zentral --
// nicht mehr an 60+ verstreuten Stellen.
//   morph  -> die Signatur-Bewegung: alles was waechst/schrumpft/expandiert
//             (Controller auf/zu, Projekt-Morph vor/zurueck, Overlay-Wipe,
//             Karten-Rausschieben, Thumbnail-Ruecksprung). Symmetrisch -- vor-
//             und rueckwaerts MUSS dieselbe Kurve sein, sonst wirkt der
//             Uebergang gebrochen.
//   out    -> der EINE einheitliche "Reinkommen/Absetzen"-Decel fuer alle
//             Reveals, Einblendungen, Slider-Settles, Menue-Chrome.
//   text   -> die dramatische skewUp-Text-Signatur (bewusst eigener Charakter).
//   in     -> beschleunigtes Ausblenden (Exits/Crossfades, die "weggehen").
//   linear -> NUR zum Scrubben von Timelines (gsap.to(tl,{time:...})). Niemals
//             fuer sichtbare Bewegung -- muss linear bleiben.
const EASE = {
  morph: "expo.inOut",
  out: "power3.out",
  text: "expo.out",
  in: "power2.in",
  linear: "none",
};
// ============================================================================
// PROJEKT-NAVIGATION · Tempo-Profile  (HIER wird das Feeling eingestellt)
// ----------------------------------------------------------------------------
// Alle Zeiten in Sekunden. Ein Uebergang besteht aus Phasen, die sich bewusst
// UEBERLAPPEN -- keine Phase wartet, bis die vorige komplett stillsteht, und
// jede Phase, die aus dem Stillstand startet, beschleunigt weich (inOut):
//   A  Rueckzug auf der Projektseite:  Scroll nach oben  ∥  Text skewt raus
//   B  Seitentausch (unsichtbar, vom Vollflaechen-Bild maskiert)
//   C  Bild schrumpft auf die Karte  ∥  Nachbarkarten kommen gespiegelt zurueck
//      ∥  Pille wird wieder rund (nur bei X)
//   D  (nur Weiter/Zurueck) Slider gleitet ein Projekt weiter
//   E  (nur Weiter/Zurueck) Oeffnen-Morph ins naechste Projekt
//
//   close -> X-Klick: ruhig, "nach Hause kommen"
//   step  -> Weiter/Zurueck: deutlich zuegiger, die Pille bleibt offen,
//            alles fuehlt sich wie EIN Fluss an
//   open  -> normaler Klick auf die Karte auf Home (Original-Werte)
//
// scrollSpeed = px pro Sekunde fuer den Weg nach oben (wird auf scrollMin/
// scrollMax begrenzt). textAt = ab welchem Anteil der Scroll-Dauer der Text
// schon rausgeht (0 = sofort, 1 = erst wenn oben). openAt = ab welchem Anteil
// der Slider-Gleitbewegung der Oeffnen-Morph schon startet.
const PROJECT_NAV = {
  stepEnabled: true,     // false -> Pfeile auf der Projektseite verhalten sich wieder wie X
  arrivalDelayMs: 40,    // Pause nach dem Seitentausch bis Phase C (vorher fest 200ms Stillstand)
  open: {
    popDur: 0.35, popEase: EASE.out,
    expandDur: 0.75, expandEase: EASE.morph,
    slidesOutDur: 0.95,
    pillDur: 0.8,
  },
  close: {
    scrollSpeed: 2500, scrollMin: 0.7, scrollMax: 1.6, scrollEase: "power2.inOut",
    textAt: 0.45, textDur: 0.9, textStagger: 0.3, textEase: "power3.in",
    shrinkDur: 0.75, shrinkEase: EASE.morph,
    settleDur: 0.35, settleEase: EASE.out,
    revealDur: 0.95, revealEase: EASE.morph,
    pillAt: 0.25, pillDur: 0.8,
  },
  step: {
    scrollSpeed: 4000, scrollMin: 0.4, scrollMax: 0.9, scrollEase: "power2.inOut",
    textAt: 0.3, textDur: 0.5, textStagger: 0.15, textEase: "power3.in",
    shrinkDur: 0.55, shrinkEase: EASE.morph,
    settleDur: 0.25, settleEase: "power2.out",
    revealDur: 0.7, revealEase: EASE.morph,
    holdDur: 0.06,
    shiftDur: 0.6, shiftEase: "power3.inOut",
    openAt: 0.9,
    popDur: 0.25, popEase: "power2.out",
    expandDur: 0.6, expandEase: EASE.morph,
    slidesOutDur: 0.75,
    pillDur: 0.6,
  },
};
let sliderInstance = null;
let damsoIntroPlayed = false;
let freieGalleryInstance = null;
let controllerChromeInstance = null;
let siteMenuInstance = null;
let backgroundTimelineInstance = null;
let skipControllerReset = false;
// Haelt den Übergangs-Stil (style) des GERADE laufenden Barba-Wechsels fest, gesetzt in
// beforeLeave -- so weiss der after-Hook, WIE man auf Home gekommen ist:
//   "overlay"   = Logo-Klick (oder Browser-Zurück) -> KOMPLETTE Intro wie beim ersten
//                 Laden, inklusive Controller-Reinfaden (revealWheelUp).
//   "crossfade" = Menü-Navigation -> Karten-Intro laeuft neu, Controller bleibt stehen.
//   "silent"    = Projekt öffnen / X-Klick-Rueckweg -> keine Karten-Intro.
let __lastNavStyle = null;
// Wird von reverseProjectMorph() gesetzt, kurz bevor es zurueck zu Home navigiert --
// signalisiert dem naechsten initProjectSlider()-Aufruf "keine Karten-Intro replayen,
// wir kommen gerade von der X-Klick-Rueckanimation, die hat den Slider schon sauber
// hingestellt".
let skipSliderIntroReplay = false;
// Merkt sich EINMAL fuer die gesamte Sitzung, ob der Controller schon per
// revealWheelUp() von unten reingefahren ist. Sobald das beim allerersten
// Seitenladen passiert ist, bleibt es true -- und revealWheelUp() ist danach
// fuer immer ein No-Op. Dadurch faehrt/hovert der Controller AUSSCHLIESSLICH
// beim ersten Laden rein und bei keiner einzigen Intro-Wiederholung mehr.
let controllerIntroRevealed = false;
// Merkt sich modulweit, welches Projekt im Slider zentriert war, als man Home
// zuletzt verlassen hat. So landet man beim Zurueckkehren (per X-Klick ODER per
// Menü/Logo) wieder auf genau diesem Projekt -- statt jedes Mal auf das erste
// Projekt zurueckzuspringen, weil initProjectSlider() currentIndex sonst hart auf
// 1 zuruecksetzt. null = noch nie gesetzt (allererstes Laden -> Default 1).
let lastCenterProjectIndex = null;
// Wird true gesetzt, wenn man im Menü auf einen Seiten-Link klickt. Signalisiert:
// das Menü NICHT sofort schliessen, sondern offen ueber den Seitenwechsel tragen
// und erst auf der Zielseite SYNCHRON mit deren Intro rueckwaerts ausblenden
// (dieselbe Öffnen-Animation, nur rueckwaerts). Wird im after-Hook konsumiert.
let menuSyncClose = false;
// Auf der Background-Seite: haelt die GLOBALE skewUp zurueck, solange das graue
// Panel noch reinfaehrt. Sonst skewt der Inhalt (title_company etc. sind selbst
// .skew-up) schon durch, waehrend das Panel versteckt ist -- danach steht er
// einfach "fertig" da. playBackgroundIntro startet skewUp selbst, sobald das
// Panel in Position ist, und setzt das Flag dann auf false.
let bgIntroDeferSkew = false;
// Menü-Icon als SVG "+": zwei exakt um die Mitte (12,12) gezeichnete Linien.
// GSAP rotiert das Element um 45° -> "×". Weil das Kreuz mathematisch symmetrisch
// ist, sitzt es IMMER mittig, unabhaengig von Schriftart -- kein Pixel-Offset noetig.
const MENU_PLUS_SVG = '<svg class="controller-menu-icon-svg" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="4.5" x2="12" y2="19.5"></line><line x1="4.5" y1="12" x2="19.5" y2="12"></line></svg>';
const X_ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:100%;height:100%;display:block;overflow:visible"><line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></line><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></line></svg>';
const FREIE_ARBEITEN_IMAGES = [
  "https://picsum.photos/id/1015/600/800",
  "https://picsum.photos/id/1016/600/800",
  "https://picsum.photos/id/1018/600/800",
  "https://picsum.photos/id/1019/600/800",
  "https://picsum.photos/id/1021/600/800",
  "https://picsum.photos/id/1024/600/800",
  "https://picsum.photos/id/1027/600/800",
  "https://picsum.photos/id/1035/600/800",
  "https://picsum.photos/id/1041/600/800",
  "https://picsum.photos/id/1043/600/800",
  "https://picsum.photos/id/1050/600/800",
  "https://picsum.photos/id/1052/600/800",
];
function initProjectSlider(forceReplayIntro) {
  if (typeof gsap === "undefined") {
    console.error("GSAP wurde nicht gefunden.");
    return null;
  }
  const list = document.querySelector(".cms-projects-list");
  const cmsItems = [...document.querySelectorAll(".widget-cms-item, .cms-project-item")];
  const controller = document.querySelector(".controller");
  const controllerInner = document.querySelector(".controller-inner");
  const prevBtn = document.querySelector(".controller-prev");
  const nextBtn = document.querySelector(".controller-next");
  if (!list || !cmsItems.length || !controller || !controllerInner || !prevBtn || !nextBtn) {
    console.error("Projekt-Slider: erforderliche Elemente fehlen.");
    return null;
  }
  if (list.dataset.projectSliderInit === "true") {
    return null;
  }
  list.dataset.projectSliderInit = "true";
  // War der Controller VOR diesem Aufruf schon einmal eingeblendet/reingerutscht?
  // Falls ja, darf revealWheelUp() (s.u.) ihn in dieser Instanz nicht nochmal
  // anfassen -- egal ob hier gleich die Karten-Intro erneut abgespielt wird oder
  // nicht. Nur beim allerersten Laden der Seite ist das false.
  const controllerAlreadyRevealed = damsoIntroPlayed;
  // ── State ──────────────────────────────────────────────────
  const centerBtn = controllerInner;
  const mobileQuery = window.matchMedia("(max-width: 767px)");
  const BUFFER_SIZE = Math.max(5, cmsItems.length);
  // Zuletzt zentriertes Projekt wiederherstellen (siehe lastCenterProjectIndex oben).
  // Nur beim allerersten Laden (null) oder bei ungueltigem Wert faellt es auf 1 zurueck.
  let currentIndex =
    (lastCenterProjectIndex != null &&
      lastCenterProjectIndex >= 0 &&
      lastCenterProjectIndex < cmsItems.length)
      ? lastCenterProjectIndex
      : 1;
  let slideItems = [];
  let isMorphing = false;
  // Laeuft gerade eine automatische Projekt-Navigation (Landung nach X bzw. die
  // Weiter/Zurueck-Kette)? Dann ignoriert der Slider Klicks und Resizes, damit
  // niemand die Choreografie mittendrin umwirft. Resize wird danach nachgeholt.
  let isTransit = false;
  let resizeDeferred = false;
  let stepCall = null;
  let destroyed = false;
  let isOpenForMenu = false;
  let resizeTimer = null;
  let introTl = null;
  let isIntroPlaying = false;
  let wheelShown = controllerAlreadyRevealed;
  function getLayoutConfig() {
    if (mobileQuery.matches) {
      return {
        isMobile: true,
        slideWidth: window.innerWidth / 2,
        closedOuterWidth: 178, closedOuterHeight: 178,
        closedInnerWidth: 68, closedInnerHeight: 68,
        openOuterWidth: Math.min(253, window.innerWidth - 50),
        openOuterHeight: 78,
        openInnerWidth: Math.min(246, window.innerWidth - 57),
        openInnerHeight: 71,
        closedBottom: "calc(1.75rem + env(safe-area-inset-bottom))",
        openBottom: "calc(0.65rem + env(safe-area-inset-bottom))",
        closedArrowSideOffset: 12,
        openArrowSideOffset: 24
      };
    }
    return {
      isMobile: false,
      slideWidth: 375,
      closedOuterWidth: 200, closedOuterHeight: 200,
      closedInnerWidth: 78, closedInnerHeight: 78,
      openOuterWidth: 244, openOuterHeight: 78,
      openInnerWidth: 235, openInnerHeight: 69,
      closedBottom: 32, openBottom: 32,
      closedArrowSideOffset: 10,
      openArrowSideOffset: 22
    };
  }
  let layout = getLayoutConfig();
  function getDamsoConfig() {
    const cfg = {
      X: 100, FOCUS: 0, ASPECT: "1 / 1", ASPECT_H: 1,
      WHITE_FRAME: 6, RADIUS: 2, INTRO_ON: true,
      EASE: "expo.inOut",
      SWEEP_START: 12, SWEEP_DUR: 3.0, SWEEP_DELAY: -0.15,
      SWEEP_EASE: "power3.inOut",
      SPREAD_DUR: 2.1, SPREAD_DELAY: -0.2,
      ZOOM_START: 2.5, ZOOM_DUR: 2.2,
      BUILD_DUR: 0.85, BUILD_POS: 2.1, BUILD_EASE: "power2.out",
      RISE_PCT: 10, RISE_DUR: 2.8, RISE_POS: 0.2,
      POP_START: 0.72, POP_DUR: 0.9, POP_EASE: "back.out(1.5)",
      SHIFT_VW: 6, SHIFT_OUT_DUR: 0.7, SHIFT_OUT_EASE: "power2.out",
      SHIFT_BACK_DUR: 1.4, SHIFT_BACK_EASE: "power2.inOut",
      N_REF: 1440, B: 397, W: 335, G: 124,
      J_VIS: 3, VISIBLE: 2
    };
    if (window.innerWidth < 480) {
      cfg.N_REF = 390; cfg.B = 221; cfg.W = 110; cfg.G = 160;
      cfg.J_VIS = 2; cfg.VISIBLE = 1;
    }
    return cfg;
  }
  let DAMSO = getDamsoConfig();
  function getFrameColor() {
    var c = document.body && getComputedStyle(document.body).backgroundColor;
    if (!c || c === "rgba(0, 0, 0, 0)" || c === "transparent") {
      c = getComputedStyle(document.documentElement).backgroundColor;
    }
    return (!c || c === "rgba(0, 0, 0, 0)" || c === "transparent") ? "#ffffff" : c;
  }
  let frameColor = getFrameColor();
  function damsoSize(item) {
    item.style.width = (DAMSO.X / DAMSO.N_REF * 100).toFixed(3) + "vw";
    item.style.aspectRatio = DAMSO.ASPECT;
    item.style.height = "auto";
    item.style.boxSizing = "border-box";
    item.style.transformOrigin = "50% 50%";
    item.style.borderRadius = (DAMSO.RADIUS || 0) + "px";
    if (DAMSO.WHITE_FRAME > 0) {
      item.style.background = frameColor;
      item.style.border = DAMSO.WHITE_FRAME + "px solid " + frameColor;
    } else {
      item.style.border = "0";
    }
    const img = item.querySelector("img");
    if (img) { img.style.width = "100%"; img.style.height = "100%"; img.style.objectFit = "cover"; img.style.display = "block"; }
  }
 function damsoOffset() {
    const SLIDER_Y_OFFSET = layout.isMobile ? -60 : -60; // mobile : desktop
    const boxW = window.innerWidth * DAMSO.X / DAMSO.N_REF;
    return { x: (list.offsetWidth - boxW) / 2, y: (list.offsetHeight - boxW * DAMSO.ASPECT_H) / 2 + SLIDER_Y_OFFSET };
  }
  function damsoRest(rel) {
    const r = window.innerWidth / DAMSO.N_REF, off = damsoOffset();
    const a = Math.abs(rel), s = rel < 0 ? -1 : rel > 0 ? 1 : 0;
    const nsp = DAMSO.W * r, lsp = DAMSO.B * r;
    const dx = a > 1 ? rel * nsp + (lsp - nsp) * s : rel * lsp;
    return {
      x: dx + off.x,
      y: off.y,
      scale: a < 1 ? (DAMSO.X + DAMSO.G) / 100 : 1,
      opacity: a > DAMSO.VISIBLE + 0.4 ? 0 : 1,
      zIndex: rel === 0 ? 100 : Math.max(1, Math.round(20 - a))
    };
  }
  // ── DOM-Hilfsfunktionen ────────────────────────────────────
  function ensureControllerIcon() {
    let icon = controllerInner.querySelector(".controller-state-icon");
    if (!icon) {
      icon = document.createElement("div");
      icon.className = "controller-state-icon";
      icon.innerHTML = X_ICON_SVG;
      controllerInner.appendChild(icon);
    }
    return icon;
  }
  function ensureControllerMenuLabel() {
    let label = controller.querySelector(".controller-menu-label");
    if (!label) {
      label = document.createElement("div");
      label.className = "controller-menu-label";
      label.textContent = "MENU";
      controller.appendChild(label);
    }
    return label;
  }
  function ensureControllerMenuIcon() {
    let icon = controller.querySelector(".controller-menu-icon");
    if (!icon) {
      icon = document.createElement("div");
      icon.className = "controller-menu-icon";
      icon.innerHTML = MENU_PLUS_SVG;
      controller.appendChild(icon);
    }
    return icon;
  }
  function ensureControllerArrows() {
    let layer = controller.querySelector(".controller-arrows");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "controller-arrows";
      controller.appendChild(layer);
    }
    if (prevBtn.parentElement !== layer) layer.appendChild(prevBtn);
    if (nextBtn.parentElement !== layer) layer.appendChild(nextBtn);
    return layer;
  }
  function ensureArrowTrack(button, selector, direction) {
    let track = button.querySelector(".controller-arrow-track");
    if (track) return track;
    const original = button.querySelector(selector);
    if (!original) {
      console.error("Pfeilgrafik nicht gefunden:", selector);
      return null;
    }
    track = document.createElement("div");
    track.className = `controller-arrow-track controller-arrow-track--${direction}`;
    button.insertBefore(track, original);
    track.appendChild(original);
    const clone = original.cloneNode(true);
    clone.classList.add("controller-arrow-clone");
    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    if (clone.tagName === "IMG") clone.alt = "";
    track.appendChild(clone);
    return track;
  }
  const arrowLayer = ensureControllerArrows();
  const prevArrowTrack = ensureArrowTrack(prevBtn, ".controller-img-left", "prev");
  const nextArrowTrack = ensureArrowTrack(nextBtn, ".controller-img-right", "next");
 const controllerIcon = ensureControllerIcon();
  const controllerMenuLabel = ensureControllerMenuLabel();
  const controllerMenuIcon = ensureControllerMenuIcon();
  // ── Projekt-Titel: schreibt den aktiven Projektnamen ins Webflow-Element .project_title ──
  const homeTitleEl = document.querySelector(".project_title");
  function updateHomeTitle() {
    if (!homeTitleEl) return;
    homeTitleEl.textContent = getProject(currentIndex).title || "";
  }

  // ── Signatur (handgeschriebener Project-Type unter der Karte) ──────
  const signatureEl = document.querySelector(".project-signature");
  let signatureTl = null;
  // ── Signatur-SVGs ──────────────────────────────────────────────────
  // Schluessel = der "Project Type"-Text des Projekts (genau wie im CMS).
  // Gross/klein und Leerzeichen sind egal. Neue Signatur hinzufuegen:
  // einen Eintrag ergaenzen und das SVG zwischen die Backticks setzen.
 // ── Signatur-SVGs ──────────────────────────────────────────────────
  // Schluessel = der "Project Type"-Text des Projekts (genau wie im CMS).
  // Gross/klein und Leerzeichen sind egal. Neue Signatur hinzufuegen:
  // einen Eintrag ergaenzen und das SVG zwischen die Backticks setzen.
  const SIGNATURES = {
    "Kampagne / 2021": `<svg width="597" height="128" viewBox="0 0 597 128" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M88.3302 33.4652C87.8952 32.7533 87.737 31.9623 87.8556 31.0922C88.0138 30.2221 88.2116 29.3718 88.4489 28.5413C88.7257 27.7107 88.9828 26.9197 89.2201 26.1683C89.497 25.3773 89.5365 24.7049 89.3388 24.1512C89.1806 23.5975 88.706 23.1823 87.915 22.9054C87.1635 22.589 85.9177 22.4704 84.1775 22.5495C82.8724 22.6286 81.152 22.9648 79.0163 23.558C76.9202 24.1512 74.6065 24.9225 72.0753 25.8717C69.5441 26.7813 66.8943 27.7898 64.1258 28.8972C61.3969 30.0046 58.7668 31.1318 56.2357 32.2787C53.7045 33.3861 51.3908 34.4539 49.2947 35.4822C47.1986 36.5105 45.5177 37.3806 44.2521 38.0925C44.0148 38.2112 43.7973 38.3496 43.5995 38.5078C43.4413 38.6264 43.2436 38.7253 43.0063 38.8044C43.1645 39.2394 43.4216 39.4372 43.7775 39.3976C44.173 39.3185 44.5487 39.279 44.9047 39.279C46.8426 39.279 48.741 39.2197 50.5998 39.101C52.4982 38.9824 54.4164 38.9824 56.3543 39.101C58.1736 39.2197 60.3488 39.4767 62.88 39.8722C65.4112 40.2677 67.9424 40.8017 70.4736 41.474C73.0047 42.1068 75.3777 42.8978 77.5925 43.847C79.8073 44.7962 81.5277 45.864 82.7537 47.0505V48.1184L81.9232 48.237C80.183 47.011 78.2451 46.0815 76.1094 45.4487C73.9737 44.816 71.838 44.2029 69.7023 43.6097C64.5213 42.1068 59.1623 41.3356 53.6254 41.296C48.128 41.2169 42.5515 41.8497 36.8959 43.1944C34.5624 46.5561 32.3081 49.9376 30.1329 53.3389C27.9576 56.7006 26.0988 60.2403 24.5564 63.958C23.7258 63.958 23.3105 63.5427 23.3105 62.7122C23.271 61.9212 23.4885 60.8929 23.9631 59.6273C24.4377 58.3617 25.0903 56.9775 25.9208 55.4746C26.7514 53.9717 27.5819 52.5281 28.4125 51.1439C29.243 49.7201 30.0142 48.4743 30.7261 47.4065C31.438 46.2991 31.9126 45.5476 32.1499 45.1521C31.9126 45.0335 31.616 44.9939 31.26 45.0335C30.9041 45.0335 30.5284 45.0928 30.1329 45.2115C29.7374 45.2906 29.3419 45.3894 28.9464 45.5081C28.5509 45.6267 28.2147 45.7256 27.9379 45.8047L26.7514 44.4402L27.2853 43.4317C28.274 42.9176 29.3023 42.4232 30.3702 41.9486C31.438 41.474 32.4663 40.9599 33.455 40.4062C34.4438 39.8525 35.3732 39.2394 36.2433 38.5671C37.1529 37.8552 37.9637 37.0247 38.6756 36.0755C40.0203 34.2562 41.5627 32.2392 43.3029 30.0244C45.0431 27.8096 46.8822 25.6146 48.8201 23.4393C50.758 21.2246 52.7157 19.1482 54.6932 17.2103C56.6707 15.2328 58.5691 13.5915 60.3884 12.2863L61.9308 13.4135C58.6086 16.8543 55.3853 20.3347 52.2609 23.8546C49.176 27.3745 46.1703 31.0131 43.2436 34.7703C43.4413 35.2054 43.8764 35.324 44.5487 35.1263C46.8031 34.3353 49.0376 33.3465 51.2524 32.1601C53.5067 30.934 55.7413 29.8464 57.9561 28.8972C59.103 28.3831 60.4873 27.77 62.1088 27.0581C63.7699 26.3463 65.5298 25.6344 67.3887 24.9225C69.2871 24.171 71.225 23.4591 73.2025 22.7868C75.2195 22.0749 77.1377 21.5212 78.957 21.1257C80.8158 20.6906 82.5164 20.4336 84.0589 20.3545C85.6409 20.2358 86.946 20.394 87.9743 20.8291C89.2399 21.3828 90.1693 22.1342 90.7625 23.0834C91.3953 23.993 91.6129 25.1993 91.4151 26.7022C91.2569 27.8491 90.9207 28.9565 90.4066 30.0244C89.8925 31.0527 89.497 32.1403 89.2201 33.2872L88.3302 33.4652ZM90.3579 51.6185C90.0811 51.3021 89.7845 51.0055 89.4681 50.7286C89.1517 50.4122 88.8946 50.0958 88.6968 49.7794C88.4595 49.4235 88.3409 49.0675 88.3409 48.7116C88.3013 48.3161 88.4398 47.8811 88.7562 47.4065C89.2703 46.6155 89.9427 45.8442 90.7732 45.0928C91.6037 44.3018 92.5332 43.5306 93.5615 42.7791C94.9457 41.7509 96.3893 40.8214 97.8921 39.9909C99.395 39.1603 100.72 38.4682 101.867 37.9145C102.816 37.4795 103.587 37.3411 104.181 37.4993C104.774 37.6179 105.308 38.1716 105.782 39.1603L105.486 40.1095C104.378 40.2282 103.33 40.505 102.341 40.9401C101.353 41.3356 100.404 41.83 99.4939 42.4232C98.5843 43.0164 97.6944 43.6492 96.8243 44.3216C95.9542 44.9939 95.0841 45.6465 94.214 46.2793C94.4909 46.5957 95.1039 46.5759 96.0531 46.22C97.0418 45.8245 98.1097 45.3103 99.2566 44.6775C100.404 44.0447 101.511 43.4119 102.579 42.7791C103.647 42.1464 104.398 41.7311 104.833 41.5333C105.585 41.2169 106.158 41.2169 106.554 41.5333C106.989 41.8102 107.404 42.2848 107.799 42.9571C107.72 43.6295 107.522 44.2425 107.206 44.7962C106.89 45.3499 106.554 45.9233 106.198 46.5166C105.881 47.0703 105.585 47.6438 105.308 48.237C105.07 48.7907 104.972 49.4037 105.011 50.0761C105.486 50.5111 106.02 50.7286 106.613 50.7286C107.246 50.6891 107.859 50.61 108.452 50.4913C113.752 49.463 118.972 48.2766 124.114 46.9319C129.255 45.5872 134.456 44.3414 139.716 43.1944C139.914 43.4713 140.092 43.7481 140.25 44.025C140.408 44.2623 140.586 44.5193 140.784 44.7962C140.032 45.1521 138.767 45.6069 136.987 46.1606C135.247 46.7143 133.23 47.3076 130.936 47.9404C128.642 48.5732 126.21 49.206 123.639 49.8388C121.108 50.4716 118.676 51.045 116.342 51.5592C114.009 52.0338 111.913 52.4293 110.054 52.7457C108.234 53.0621 106.909 53.2005 106.079 53.1609C104.972 53.1214 104.161 52.8445 103.647 52.3304C103.132 51.8163 102.816 51.1835 102.697 50.432C102.579 49.641 102.599 48.8302 102.757 47.9997C102.915 47.1296 103.093 46.3584 103.291 45.686C102.223 46.1606 101.155 46.7143 100.087 47.3471C99.0589 47.9404 98.0306 48.5336 97.0023 49.1269C95.974 49.6806 94.9061 50.1947 93.7988 50.6693C92.6914 51.1044 91.5444 51.4208 90.3579 51.6185ZM208.625 44.2623C207.794 44.816 206.588 45.3697 205.006 45.9233C203.424 46.477 201.644 46.9912 199.667 47.4658C197.689 47.9404 195.613 48.3754 193.438 48.7709C191.262 49.1664 189.146 49.5026 187.09 49.7794C185.073 50.0563 183.214 50.2738 181.513 50.432C179.813 50.5507 178.468 50.5902 177.479 50.5507C175.897 50.4716 174.612 50.2145 173.623 49.7794C172.634 49.3444 171.804 48.7314 171.132 47.9404C170.222 46.8725 169.55 45.9233 169.114 45.0928C168.719 44.2227 168.264 43.5899 167.75 43.1944C167.275 42.7594 166.564 42.6209 165.614 42.7791C164.705 42.8978 163.281 43.4119 161.343 44.3216C160.315 44.7962 159.267 45.3301 158.199 45.9233C157.17 46.477 156.182 47.0307 155.233 47.5844C154.323 48.1381 153.492 48.6523 152.741 49.1269C152.029 49.5619 151.475 49.9179 151.08 50.1947C150.052 49.7201 149.379 49.3048 149.063 48.9489C148.746 48.5534 148.628 48.1579 148.707 47.7624C148.826 47.3274 149.023 46.8528 149.3 46.3386C149.616 45.7849 149.893 45.0928 150.131 44.2623C150.249 43.8668 150.289 43.4713 150.249 43.0758C150.21 42.6407 150.23 42.2057 150.309 41.7706C148.687 42.2848 147.244 42.9373 145.978 43.7283C144.752 44.5193 143.565 45.3894 142.418 46.3386C141.311 47.2878 140.223 48.2963 139.156 49.3642C138.048 50.432 136.881 51.4801 135.655 52.5084C135.339 52.3502 135.023 52.1722 134.706 51.9744C134.39 51.7767 134.054 51.5987 133.698 51.4405C133.777 51.1637 134.073 50.61 134.588 49.7794C135.062 48.9093 135.675 47.9206 136.427 46.8132C137.139 45.6663 137.93 44.46 138.8 43.1944C139.63 41.9288 140.441 40.7423 141.232 39.6349C142.023 38.488 142.715 37.519 143.308 36.728C143.941 35.937 144.396 35.4229 144.673 35.1856C144.989 35.3834 145.306 35.6207 145.622 35.8975C145.938 36.1348 146.255 36.3523 146.571 36.5501C146.373 36.9456 146.136 37.3411 145.859 37.7366C145.582 38.0925 145.306 38.4682 145.029 38.8637C144.752 39.2197 144.495 39.5954 144.258 39.9909C144.02 40.3864 143.882 40.8017 143.842 41.2367C145.424 40.6039 146.888 40.1293 148.232 39.8129C149.616 39.457 150.763 39.3779 151.673 39.5756C152.622 39.7338 153.275 40.2282 153.631 41.0587C153.987 41.8893 153.987 43.1549 153.631 44.8555C154.659 44.6182 155.687 44.2623 156.716 43.7877C157.784 43.3131 158.812 42.8187 159.801 42.3045C160.829 41.7904 161.837 41.296 162.826 40.8214C163.815 40.3468 164.764 40.0304 165.674 39.8722C166.583 39.6745 167.434 39.6943 168.225 39.9316C169.016 40.1293 169.747 40.6237 170.42 41.4147C171.487 42.7594 172.259 43.8865 172.733 44.7962C173.247 45.6663 173.821 46.3386 174.454 46.8132C175.126 47.2878 176.036 47.6042 177.183 47.7624C178.33 47.8811 180.09 47.8415 182.463 47.6438C184.796 47.446 187.169 47.1494 189.581 46.7539C191.994 46.3584 194.327 45.9431 196.582 45.5081C198.836 45.073 200.932 44.638 202.87 44.2029C204.848 43.7679 206.548 43.3922 207.972 43.0758L208.625 44.2623ZM191.616 73.0347C191.221 72.7974 190.825 72.5601 190.43 72.3228C190.034 72.0855 189.678 71.8086 189.362 71.4922C189.56 69.9102 190.133 68.0909 191.082 66.0344C191.992 63.9778 193.119 61.8421 194.464 59.6273C195.808 57.4521 197.291 55.2768 198.913 53.1016C200.495 50.9264 202.037 48.9489 203.54 47.1692C205.043 45.3499 206.408 43.8074 207.634 42.5418C208.86 41.2763 209.789 40.4457 210.422 40.0502C211.134 40.0898 211.668 40.2875 212.024 40.6435C212.419 40.9994 212.558 41.5531 212.439 42.3045C211.846 42.5023 211.035 43.1153 210.007 44.1436C209.018 45.1324 207.93 46.3782 206.744 47.8811C205.557 49.3444 204.351 50.9462 203.125 52.6863C201.859 54.387 200.693 56.0481 199.625 57.6696C198.518 59.3307 197.568 60.8336 196.777 62.1783C195.947 63.523 195.373 64.5315 195.057 65.2038C195.373 65.2829 195.63 65.2236 195.828 65.0258C196.026 64.8676 196.224 64.6897 196.421 64.4919C197.727 63.0286 199.249 61.2884 200.989 59.2714C202.73 57.2543 204.588 55.178 206.566 53.0423C208.543 50.8671 210.62 48.7116 212.795 46.5759C215.01 44.4402 217.225 42.5023 219.439 40.7621C221.694 39.0219 223.908 37.5784 226.084 36.4314C228.298 35.2449 230.434 34.5528 232.491 34.3551C234.073 34.7506 235.141 35.3438 235.694 36.1348C236.248 36.9258 236.406 37.8157 236.169 38.8044C235.932 39.7931 235.378 40.8412 234.508 41.9486C233.638 43.0164 232.57 44.0447 231.304 45.0335C230.039 45.9827 228.635 46.8528 227.092 47.6438C225.589 48.3952 224.067 48.9687 222.524 49.3642C220.982 49.7201 219.499 49.8388 218.075 49.7201C216.691 49.6015 215.484 49.1466 214.456 48.3557C212.36 49.8585 210.382 51.6778 208.524 53.8135C206.665 55.9492 204.845 58.164 203.066 60.4579C201.246 62.7913 199.407 65.0654 197.549 67.2802C195.65 69.495 193.673 71.4131 191.616 73.0347ZM233.44 36.1348C232.056 36.2534 230.573 36.6687 228.991 37.3806C227.448 38.053 225.925 38.8637 224.423 39.8129C222.92 40.7621 221.496 41.7904 220.151 42.8978C218.807 44.0052 217.66 45.0533 216.71 46.042C216.038 46.7143 216.137 47.268 217.007 47.7031C217.758 47.624 218.727 47.446 219.914 47.1692C221.14 46.8528 222.425 46.4375 223.77 45.9233C225.115 45.4092 226.44 44.816 227.745 44.1436C229.089 43.4317 230.236 42.6605 231.186 41.83C232.174 40.9994 232.886 40.1095 233.321 39.1603C233.796 38.1716 233.835 37.1631 233.44 36.1348ZM260.548 37.8552C261.338 37.4202 262.11 37.0247 262.861 36.6687C263.613 36.2732 264.384 35.858 265.175 35.4229C265.491 35.7393 265.808 36.0557 266.124 36.3721C266.48 36.6489 266.816 36.9456 267.133 37.262C265.709 39.714 264.008 42.4825 262.031 45.5674C260.053 48.6127 257.898 51.6383 255.564 54.6441C253.27 57.6103 250.858 60.4183 248.327 63.0681C245.835 65.718 243.383 67.8536 240.97 69.4752C238.993 70.7803 236.956 71.7888 234.86 72.5007C232.764 73.2126 230.707 73.5093 228.69 73.3906C226.673 73.3115 224.755 72.7578 222.936 71.7295C221.077 70.7012 219.416 69.1192 217.952 66.9836C217.399 66.1926 217.122 65.4807 217.122 64.8479C217.122 64.2151 217.221 63.4439 217.419 62.5342C218.012 62.4551 218.447 62.5342 218.724 62.7715C219.001 63.0484 219.179 63.4636 219.258 64.0173C219.495 65.4016 220.009 66.5881 220.8 67.5768C221.591 68.5655 222.54 69.317 223.648 69.8311C224.715 70.3848 225.922 70.7012 227.266 70.7803C228.572 70.899 229.896 70.7803 231.241 70.4244C234.326 69.5543 237.213 68.0909 239.903 66.0344C242.552 63.9778 245.044 61.6443 247.377 59.0341C249.75 56.4633 251.965 53.774 254.022 50.9659C256.078 48.1184 258.016 45.4883 259.836 43.0758C259.44 42.8385 258.708 43.0164 257.641 43.6097C256.612 44.1634 255.406 44.8951 254.022 45.8047C252.638 46.7143 251.154 47.6438 249.572 48.593C248.03 49.5421 246.527 50.2738 245.064 50.788C243.6 51.3021 242.276 51.4603 241.089 51.2626C239.903 51.0648 238.993 50.2738 238.36 48.8896C238.321 48.0195 238.617 47.0901 239.25 46.1013C239.883 45.1126 240.713 44.1238 241.742 43.1351C242.77 42.1464 243.937 41.1972 245.242 40.2875C246.547 39.3383 247.852 38.488 249.157 37.7366C250.502 36.9851 251.767 36.3523 252.954 35.8382C254.18 35.324 255.208 34.9879 256.039 34.8297C256.632 34.711 257.265 34.711 257.937 34.8297C258.61 34.9483 259.183 35.1461 259.658 35.4229C260.172 35.6998 260.528 36.0557 260.725 36.4907C260.963 36.8862 260.903 37.3411 260.548 37.8552ZM250.462 40.3468C248.683 41.5333 247.022 42.8582 245.479 44.3216C243.937 45.7849 242.77 47.2087 241.979 48.593L242.276 48.7116C243.62 48.3557 245.004 47.8415 246.428 47.1692C247.892 46.4573 249.335 45.6663 250.759 44.7962C252.183 43.9261 253.547 43.0362 254.852 42.1266C256.197 41.1774 257.403 40.2875 258.471 39.457C258.352 38.4287 257.977 37.8157 257.344 37.6179C256.751 37.4202 256.039 37.4597 255.208 37.7366C254.417 38.0134 253.587 38.4287 252.717 38.9824C251.847 39.4965 251.095 39.9513 250.462 40.3468ZM271.228 51.6185C270.951 51.3021 270.655 51.0055 270.338 50.7286C270.022 50.4122 269.765 50.0958 269.567 49.7794C269.33 49.4235 269.211 49.0675 269.211 48.7116C269.172 48.3161 269.31 47.8811 269.626 47.4065C270.141 46.6155 270.813 45.8442 271.643 45.0928C272.474 44.3018 273.403 43.5306 274.432 42.7791C275.816 41.7509 277.26 40.8214 278.762 39.9909C280.265 39.1603 281.59 38.4682 282.737 37.9145C283.686 37.4795 284.458 37.3411 285.051 37.4993C285.644 37.6179 286.178 38.1716 286.653 39.1603L286.356 40.1095C285.249 40.2282 284.201 40.505 283.212 40.9401C282.223 41.3356 281.274 41.83 280.364 42.4232C279.455 43.0164 278.565 43.6492 277.695 44.3216C276.825 44.9939 275.954 45.6465 275.084 46.2793C275.361 46.5957 275.974 46.5759 276.923 46.22C277.912 45.8245 278.98 45.3103 280.127 44.6775C281.274 44.0447 282.381 43.4119 283.449 42.7791C284.517 42.1464 285.268 41.7311 285.703 41.5333C286.455 41.2169 287.028 41.2169 287.424 41.5333C287.859 41.8102 288.274 42.2848 288.67 42.9571C288.591 43.6295 288.393 44.2425 288.076 44.7962C287.76 45.3499 287.424 45.9233 287.068 46.5166C286.751 47.0703 286.455 47.6438 286.178 48.237C285.941 48.7907 285.842 49.4037 285.881 50.0761C286.356 50.5111 286.89 50.7286 287.483 50.7286C288.116 50.6891 288.729 50.61 289.322 50.4913C294.622 49.463 299.842 48.2766 304.984 46.9319C310.125 45.5872 315.326 44.3414 320.586 43.1944C320.784 43.4713 320.962 43.7481 321.12 44.025C321.278 44.2623 321.456 44.5193 321.654 44.7962C320.903 45.1521 319.637 45.6069 317.857 46.1606C316.117 46.7143 314.1 47.3076 311.806 47.9404C309.512 48.5732 307.08 49.206 304.509 49.8388C301.978 50.4716 299.546 51.045 297.212 51.5592C294.879 52.0338 292.783 52.4293 290.924 52.7457C289.105 53.0621 287.78 53.2005 286.949 53.1609C285.842 53.1214 285.031 52.8445 284.517 52.3304C284.003 51.8163 283.686 51.1835 283.568 50.432C283.449 49.641 283.469 48.8302 283.627 47.9997C283.785 47.1296 283.963 46.3584 284.161 45.686C283.093 46.1606 282.025 46.7143 280.957 47.3471C279.929 47.9404 278.901 48.5336 277.873 49.1269C276.844 49.6806 275.776 50.1947 274.669 50.6693C273.562 51.1044 272.415 51.4208 271.228 51.6185ZM377.689 43.7877L376.918 44.8555C374.545 45.7651 372.152 46.6352 369.74 47.4658C367.327 48.2963 364.954 48.9884 362.621 49.5421C360.327 50.0563 358.132 50.3925 356.036 50.5507C353.94 50.6693 352.022 50.4913 350.281 50.0167C348.541 49.5026 347.038 48.6325 345.773 47.4065C344.507 46.1804 343.538 44.4798 342.866 42.3045C342.391 40.7621 341.62 39.7734 340.552 39.3383C339.484 38.8637 338.278 38.7451 336.933 38.9824C335.589 39.2197 334.185 39.714 332.721 40.4655C331.258 41.1774 329.894 41.9091 328.628 42.6605C327.877 43.0955 326.888 43.8074 325.662 44.7962C324.436 45.7849 323.19 46.7934 321.924 47.8217C320.698 48.85 319.551 49.7794 318.483 50.61C317.376 51.4405 316.605 51.9349 316.17 52.0931C315.814 51.8953 315.458 51.6976 315.102 51.4999C314.746 51.3021 314.39 51.1044 314.034 50.9066C313.955 50.4716 314.153 49.8981 314.627 49.1862C315.062 48.4348 315.656 47.624 316.407 46.7539C317.119 45.8838 317.93 44.9742 318.839 44.025C319.749 43.0362 320.619 42.1068 321.45 41.2367C322.28 40.3271 323.032 39.4965 323.704 38.7451C324.376 37.9936 324.851 37.3806 325.128 36.906C326.196 36.7478 327.145 37.1038 327.975 37.9739C327.896 38.2112 327.738 38.4287 327.501 38.6264C327.264 38.8242 327.026 39.0219 326.789 39.2197C326.591 39.3779 326.413 39.5756 326.255 39.8129C326.136 40.0107 326.117 40.2677 326.196 40.5841C326.828 40.2677 327.639 39.8525 328.628 39.3383C329.656 38.8242 330.764 38.31 331.95 37.7959C333.137 37.2817 334.343 36.8467 335.569 36.4907C336.835 36.0952 338.021 35.8975 339.128 35.8975C340.275 35.858 341.304 36.0557 342.213 36.4907C343.123 36.9258 343.835 37.697 344.349 38.8044C344.665 39.5558 345.002 40.4062 345.357 41.3554C345.713 42.265 346.109 43.1746 346.544 44.0843C347.019 44.9544 347.572 45.7454 348.205 46.4573C348.838 47.1296 349.589 47.5844 350.459 47.8217C351.962 48.2568 353.841 48.3754 356.095 48.1777C358.35 47.9404 360.703 47.5449 363.155 46.9912C365.646 46.3979 368.079 45.7454 370.452 45.0335C372.825 44.3216 374.881 43.669 376.622 43.0758L377.689 43.7877ZM400.313 37.8552C400.155 38.4089 399.661 38.9626 398.83 39.5163C398.039 40.07 397.05 40.6039 395.864 41.1181C394.677 41.5927 393.392 42.0475 392.008 42.4825C390.624 42.878 389.259 43.234 387.914 43.5504C386.609 43.8668 385.403 44.1238 384.296 44.3216C383.228 44.4798 382.417 44.5589 381.863 44.5589C381.191 44.5589 380.538 44.5589 379.906 44.5589C379.273 44.5193 378.62 44.5193 377.948 44.5589C377.394 44.9939 376.999 45.5476 376.761 46.22C376.524 46.8528 376.307 47.4856 376.109 48.1184C376.386 48.3161 376.623 48.5336 376.821 48.7709C377.058 49.0082 377.335 49.1664 377.651 49.2455C378.838 49.5224 380.321 49.6608 382.101 49.6608C383.88 49.6212 385.818 49.5026 387.914 49.3048C390.011 49.0675 392.186 48.7709 394.44 48.415C396.694 48.059 398.89 47.6833 401.025 47.2878C403.161 46.8923 405.178 46.5166 407.076 46.1606C408.975 45.8047 410.596 45.5278 411.941 45.3301C413.76 45.0533 415.639 44.6578 417.577 44.1436C419.515 43.6295 421.393 43.2933 423.213 43.1351C423.648 43.0955 424.023 43.1549 424.34 43.3131C424.696 43.4317 424.913 43.7283 424.992 44.2029C424.518 44.4798 423.766 44.7764 422.738 45.0928C421.71 45.3697 420.543 45.6663 419.238 45.9827C417.933 46.2991 416.529 46.6155 415.026 46.9319C413.562 47.2087 412.139 47.4658 410.754 47.7031C409.37 47.9404 408.085 48.1777 406.898 48.415C405.751 48.6127 404.822 48.7709 404.11 48.8896C403.082 49.0873 401.836 49.3444 400.373 49.6608C398.909 49.9376 397.327 50.2343 395.627 50.5507C393.966 50.8275 392.225 51.1044 390.406 51.3812C388.626 51.6185 386.906 51.7965 385.245 51.9151C383.623 51.9942 382.101 51.9744 380.677 51.8558C379.293 51.7372 378.165 51.4603 377.295 51.0253C375.792 50.2738 374.824 49.3642 374.388 48.2963C373.914 47.1889 374.052 45.8838 374.804 44.3809C375.397 43.1549 376.406 42.0079 377.829 40.9401C379.253 39.8722 380.855 38.9428 382.635 38.1518C384.414 37.3213 386.273 36.6687 388.211 36.1941C390.189 35.68 392.008 35.4031 393.669 35.3636C395.37 35.2845 396.813 35.4427 398 35.8382C399.226 36.2337 399.997 36.906 400.313 37.8552ZM380.143 42.4232C381.25 42.4232 382.555 42.3243 384.058 42.1266C385.601 41.9288 387.143 41.6322 388.686 41.2367C390.228 40.8017 391.691 40.2875 393.076 39.6943C394.499 39.101 395.627 38.4287 396.457 37.6772C395.073 37.6772 393.649 37.7563 392.186 37.9145C390.722 38.0727 389.279 38.3496 387.855 38.7451C386.471 39.101 385.106 39.5954 383.762 40.2282C382.457 40.8214 381.25 41.5531 380.143 42.4232ZM445.536 59.0934C444.864 58.777 444.409 58.3617 444.172 57.8476C443.895 57.3334 443.737 56.7995 443.697 56.2458C443.658 55.7317 443.677 55.2571 443.756 54.822C443.836 54.387 443.895 54.0904 443.934 53.9322C444.251 52.4293 444.844 50.6693 445.714 48.6523C446.584 46.6352 447.613 44.5193 448.799 42.3045C449.986 40.0502 451.291 37.7761 452.714 35.4822C454.138 33.1883 455.562 31.0131 456.986 28.9565C458.41 26.8999 459.794 25.0411 461.139 23.38C462.523 21.6794 463.749 20.3149 464.817 19.2866C465.291 19.6821 465.647 20.0183 465.885 20.2951C466.122 20.572 466.28 20.8093 466.359 21.007C466.438 21.1652 466.438 21.3037 466.359 21.4223C466.32 21.5014 466.28 21.5805 466.24 21.6596C465.212 22.6879 463.966 24.1512 462.503 26.0496C461.04 27.948 459.497 30.0837 457.876 32.4567C456.294 34.7901 454.712 37.262 453.13 39.8722C451.587 42.443 450.203 44.9544 448.977 47.4065C447.791 49.819 446.861 52.0535 446.189 54.1101C445.556 56.1667 445.338 57.8278 445.536 59.0934ZM483.893 50.1354C487.175 50.5704 490.3 50.5902 493.266 50.1947C496.272 49.7597 499.357 49.1269 502.521 48.2963C502.956 48.4941 503.292 48.7511 503.529 49.0675C503.806 49.3444 503.846 49.7597 503.648 50.3134C502.303 50.788 500.8 51.223 499.139 51.6185C497.518 52.014 495.837 52.3304 494.097 52.5677C492.396 52.7654 490.715 52.8643 489.054 52.8643C487.393 52.8643 485.87 52.6863 484.486 52.3304C483.814 52.1722 483.24 51.8953 482.766 51.4999C482.331 51.0648 481.915 50.5704 481.52 50.0167C481.401 48.9884 481.718 48.1381 482.469 47.4658C484.565 45.5278 486.819 43.669 489.232 41.8893C491.644 40.1095 493.998 38.2507 496.292 36.3128C498.585 34.3748 500.721 32.3183 502.699 30.143C504.676 27.9678 506.278 25.5157 507.504 22.7868C508.097 21.5212 508.315 20.5127 508.156 19.7612C507.998 19.0098 507.603 18.4759 506.97 18.1595C506.337 17.8431 505.526 17.7046 504.538 17.7442C503.589 17.7837 502.62 17.9419 501.631 18.2188C498.823 19.0493 496.351 20.3347 494.215 22.0749C492.08 23.8151 490.339 26.0101 488.995 28.6599C488.678 29.2136 488.5 29.8068 488.461 30.4396C488.421 31.0329 488.362 31.6459 488.283 32.2787C487.769 32.3578 487.373 32.2787 487.096 32.0414C486.859 31.7646 486.661 31.4086 486.503 30.9736C486.108 29.9453 486.187 28.7588 486.74 27.4141C487.294 26.0694 488.144 24.7247 489.291 23.38C490.478 22.0353 491.862 20.7895 493.444 19.6426C495.066 18.4561 496.727 17.4871 498.427 16.7357C500.167 15.9842 501.868 15.5492 503.529 15.4305C505.23 15.3119 506.733 15.6283 508.038 16.3797C509.066 17.0125 509.758 17.8233 510.114 18.812C510.51 19.8008 510.589 20.8686 510.351 22.0156C510.075 23.2811 509.58 24.5863 508.868 25.931C508.196 27.2361 507.346 28.561 506.317 29.9057C505.329 31.2109 504.221 32.4962 502.995 33.7618C501.809 35.0274 500.603 36.2534 499.376 37.4399C498.15 38.5869 496.924 39.6547 495.698 40.6435C494.512 41.6322 493.424 42.5023 492.435 43.2537C490.933 44.4007 489.449 45.5081 487.986 46.5759C486.562 47.6438 485.198 48.8302 483.893 50.1354ZM513.647 54.5254C512.935 54.2486 512.263 53.9717 511.63 53.6949C511.037 53.418 510.503 53.1016 510.028 52.7457C509.553 52.3502 509.158 51.8756 508.842 51.3219C508.565 50.7286 508.387 49.9772 508.308 49.0675C508.149 47.4856 508.268 45.6465 508.664 43.5504C509.099 41.4542 509.731 39.2988 510.562 37.084C511.392 34.8297 512.401 32.5753 513.587 30.321C514.774 28.0667 516.059 25.9903 517.444 24.0919C518.867 22.154 520.35 20.4929 521.893 19.1087C523.435 17.7244 524.998 16.7554 526.58 16.2018C527.687 15.8063 528.735 15.6876 529.724 15.8458C530.712 15.9645 531.583 16.3006 532.334 16.8543C533.125 17.3685 533.758 18.0804 534.232 18.99C534.747 19.8601 535.043 20.8686 535.122 22.0156C535.32 24.7049 534.964 27.2757 534.054 29.7277C533.58 31.0329 532.947 32.516 532.156 34.1771C531.405 35.8382 530.515 37.5388 529.486 39.279C528.458 41.0192 527.311 42.7396 526.046 44.4402C524.82 46.1409 523.534 47.7031 522.19 49.1269C520.845 50.5111 519.441 51.6976 517.977 52.6863C516.554 53.6355 515.11 54.2486 513.647 54.5254ZM511.748 52.0338C512.183 52.0338 512.638 52.0338 513.113 52.0338C513.627 51.9942 514.102 51.8756 514.537 51.6778C515.565 51.2032 516.712 50.3925 517.977 49.2455C519.243 48.0986 520.509 46.7737 521.774 45.2708C523.04 43.7679 524.266 42.1464 525.452 40.4062C526.678 38.6264 527.766 36.8862 528.715 35.1856C529.664 33.4454 530.455 31.8041 531.088 30.2617C531.721 28.7192 532.097 27.3745 532.215 26.2276C532.294 25.318 532.393 24.349 532.512 23.3207C532.67 22.2924 532.71 21.3234 532.631 20.4138C532.552 19.2669 532.136 18.555 531.385 18.2781C530.673 17.9617 529.842 17.9419 528.893 18.2188C528.379 18.377 527.924 18.5945 527.529 18.8714C527.133 19.1087 526.698 19.3064 526.224 19.4646C526.026 19.9392 525.868 20.4336 525.749 20.9477C525.63 21.4223 525.531 21.9167 525.452 22.4308H523.139C522.269 23.4591 521.399 24.4281 520.528 25.3377C519.658 26.2474 518.867 27.2757 518.155 28.4226C517.602 29.2927 516.969 30.3408 516.257 31.5668C515.585 32.7928 514.912 34.1178 514.24 35.5416C513.607 36.9653 513.014 38.4287 512.46 39.9316C511.907 41.4345 511.472 42.9176 511.155 44.3809C510.878 45.8442 510.76 47.2483 510.799 48.593C510.878 49.8981 511.195 51.045 511.748 52.0338ZM534.817 50.1354C538.099 50.5704 541.224 50.5902 544.19 50.1947C547.196 49.7597 550.281 49.1269 553.445 48.2963C553.88 48.4941 554.216 48.7511 554.453 49.0675C554.73 49.3444 554.77 49.7597 554.572 50.3134C553.227 50.788 551.724 51.223 550.063 51.6185C548.442 52.014 546.761 52.3304 545.021 52.5677C543.32 52.7654 541.639 52.8643 539.978 52.8643C538.317 52.8643 536.794 52.6863 535.41 52.3304C534.738 52.1722 534.164 51.8953 533.69 51.4999C533.255 51.0648 532.839 50.5704 532.444 50.0167C532.325 48.9884 532.642 48.1381 533.393 47.4658C535.489 45.5278 537.744 43.669 540.156 41.8893C542.569 40.1095 544.922 38.2507 547.216 36.3128C549.51 34.3748 551.645 32.3183 553.623 30.143C555.6 27.9678 557.202 25.5157 558.428 22.7868C559.021 21.5212 559.239 20.5127 559.081 19.7612C558.922 19.0098 558.527 18.4759 557.894 18.1595C557.261 17.8431 556.451 17.7046 555.462 17.7442C554.513 17.7837 553.544 17.9419 552.555 18.2188C549.747 19.0493 547.275 20.3347 545.139 22.0749C543.004 23.8151 541.263 26.0101 539.919 28.6599C539.602 29.2136 539.424 29.8068 539.385 30.4396C539.345 31.0329 539.286 31.6459 539.207 32.2787C538.693 32.3578 538.297 32.2787 538.02 32.0414C537.783 31.7646 537.585 31.4086 537.427 30.9736C537.032 29.9453 537.111 28.7588 537.664 27.4141C538.218 26.0694 539.068 24.7247 540.215 23.38C541.402 22.0353 542.786 20.7895 544.368 19.6426C545.99 18.4561 547.651 17.4871 549.351 16.7357C551.092 15.9842 552.792 15.5492 554.453 15.4305C556.154 15.3119 557.657 15.6283 558.962 16.3797C559.99 17.0125 560.682 17.8233 561.038 18.812C561.434 19.8008 561.513 20.8686 561.276 22.0156C560.999 23.2811 560.504 24.5863 559.792 25.931C559.12 27.2361 558.27 28.561 557.242 29.9057C556.253 31.2109 555.145 32.4962 553.919 33.7618C552.733 35.0274 551.527 36.2534 550.301 37.4399C549.075 38.5869 547.848 39.6547 546.622 40.6435C545.436 41.6322 544.348 42.5023 543.36 43.2537C541.857 44.4007 540.374 45.5081 538.91 46.5759C537.486 47.6438 536.122 48.8302 534.817 50.1354ZM584.267 16.0238C582.606 16.6566 580.984 17.3091 579.402 17.9815C577.86 18.6143 576.357 19.346 574.893 20.1765C573.43 20.9675 572.006 21.8574 570.622 22.8461C569.277 23.8348 567.952 24.962 566.647 26.2276C566.291 26.5835 566.014 26.8802 565.817 27.1175C565.619 27.3548 565.461 27.5921 565.342 27.8294C565.263 28.0667 565.184 28.3435 565.105 28.6599C565.065 28.9763 565.026 29.3916 564.986 29.9057C563.879 29.9453 563.068 29.6486 562.554 29.0159C562.079 28.3831 562.158 27.5921 562.791 26.6429C563.187 26.0496 563.681 25.4366 564.274 24.8038C564.907 24.1315 565.5 23.558 566.054 23.0834C567.161 22.0947 568.387 21.1455 569.732 20.2358C571.116 19.2866 572.54 18.4363 574.004 17.6849C575.506 16.8939 577.029 16.2018 578.571 15.6085C580.114 14.9757 581.597 14.4418 583.021 14.0067C584.959 13.4531 586.422 14.0858 587.411 15.9051C587.411 16.8939 587.114 17.7837 586.521 18.5747C585.928 19.3657 585.334 20.0974 584.741 20.7697C583.753 21.8771 582.507 23.2614 581.004 24.9225C579.501 26.544 577.919 28.3237 576.258 30.2617C574.636 32.1601 572.995 34.1573 571.334 36.2534C569.673 38.3496 568.19 40.4259 566.885 42.4825C565.579 44.4996 564.512 46.4375 563.681 48.2963C562.85 50.1552 562.435 51.8163 562.435 53.2796C562.712 53.6355 562.989 53.9915 563.266 54.3474C563.543 54.7034 563.8 55.0791 564.037 55.4746C563.523 55.9492 562.989 56.1272 562.435 56.0085C561.921 55.9294 561.446 55.6921 561.011 55.2966C560.576 54.9011 560.22 54.4068 559.944 53.8135C559.706 53.2203 559.607 52.6666 559.647 52.1524C559.726 51.401 559.864 50.6693 560.062 49.9574C560.26 49.206 560.497 48.4941 560.774 47.8217C561.763 45.3697 563.048 42.8978 564.63 40.4062C566.252 37.9145 567.992 35.4822 569.851 33.1092C571.749 30.6967 573.707 28.4028 575.724 26.2276C577.78 24.0128 579.738 21.9562 581.597 20.0578C582.269 19.3855 582.803 18.7923 583.199 18.2781C583.594 17.7244 583.95 16.973 584.267 16.0238Z" fill="black"/>
<path d="M0.151855 126.832C119.986 110.803 407.054 83.5539 596.652 102.788" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "AI Project/ 2026": `<svg width="597" height="128" viewBox="0 0 597 128" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M70.8295 34.889C67.3491 35.8777 63.8688 36.8467 60.3884 37.7959C56.908 38.7055 53.4276 39.6349 49.9473 40.5841C47.5743 43.669 45.32 46.833 43.1843 50.0761C41.0881 53.2796 39.4666 56.8193 38.3197 60.6952C37.3705 60.8929 36.797 60.4381 36.5992 59.3307C36.4015 57.9465 36.5399 56.5029 37.0145 55C37.5287 53.5367 38.201 52.0931 39.0315 50.6693C39.8621 49.2455 40.7322 47.8613 41.6418 46.5166C42.591 45.1324 43.382 43.8668 44.0148 42.7198C41.2463 43.6295 38.4779 44.5193 35.7094 45.3894C32.9804 46.2595 30.3108 47.3471 27.7006 48.6523L27.6412 50.6693C26.8502 50.9066 26.1581 50.9066 25.5649 50.6693C24.9321 50.432 24.3388 49.9772 23.7851 49.3048C23.7851 48.8698 24.0224 48.415 24.497 47.9404C24.9321 47.4658 25.5451 46.9912 26.3361 46.5166C27.0875 46.042 27.9774 45.5872 29.0057 45.1521C29.9944 44.6775 31.0623 44.2227 32.2092 43.7877C33.4748 43.3131 34.7602 42.8582 36.0653 42.4232C37.3705 41.9882 38.5965 41.5927 39.7434 41.2367C40.8904 40.8808 41.8989 40.5841 42.769 40.3468C43.6786 40.07 44.351 39.8722 44.786 39.7536C46.2889 39.2394 47.6336 38.2903 48.8201 36.906C50.8371 34.5726 52.8739 32.338 54.9305 30.2023C57.0267 28.0271 59.2019 25.9903 61.4562 24.0919C63.7106 22.154 66.0638 20.3545 68.5158 18.6934C70.9679 17.0323 73.5584 15.5492 76.2874 14.244C77.632 13.5322 79.1547 13.0773 80.8553 12.8796C81.6068 12.8005 82.2594 12.8796 82.8131 13.1169C83.4063 13.3146 83.8809 13.631 84.2368 14.0661C84.5928 14.5011 84.8301 15.035 84.9487 15.6678C85.1069 16.3006 85.1069 16.9927 84.9487 17.7442C84.7905 18.4561 84.4346 19.4251 83.8809 20.6511C83.3668 21.8376 82.7735 23.0834 82.1012 24.3885C81.4288 25.6541 80.7367 26.8604 80.0248 28.0073C79.3525 29.1543 78.779 30.0244 78.3044 30.6176C78.8185 30.6176 79.5107 30.6176 80.3808 30.6176C81.2508 30.5781 82.1407 30.5781 83.0504 30.6176C83.9995 30.6572 84.8894 30.7363 85.72 30.8549C86.5505 30.9736 87.1833 31.1318 87.6183 31.3295C87.9347 31.4877 88.2511 31.7646 88.5675 32.1601C88.8839 32.516 89.1608 32.8126 89.3981 33.0499C88.963 33.2477 88.5675 33.3465 88.2116 33.3465C87.8556 33.307 87.4997 33.2477 87.1437 33.1686C86.7878 33.0499 86.4319 32.9708 86.0759 32.9313C85.7595 32.8522 85.4233 32.8324 85.0674 32.8719C83.5645 33.1488 82.0616 33.3465 80.5587 33.4652C79.0558 33.5443 77.5332 33.7025 75.9907 33.9398C72.3522 38.8835 68.7136 43.8074 65.075 48.7116C61.4364 53.6158 57.7781 58.5397 54.1 63.4834L52.7948 62.2969C52.8344 61.7432 53.2299 60.794 53.9813 59.4493C54.7723 58.1047 55.7611 56.582 56.9476 54.8814C58.1736 53.1412 59.4985 51.3021 60.9223 49.3642C62.3856 47.4262 63.7897 45.5674 65.1343 43.7877C66.479 41.9684 67.6853 40.3271 68.7531 38.8637C69.821 37.3608 70.5922 36.1941 71.0668 35.3636L70.8295 34.889ZM82.7537 15.3712C81.6463 15.0548 80.2621 15.2328 78.601 15.9051C76.9795 16.5379 75.2195 17.4871 73.3211 18.7527C71.4623 19.9787 69.5441 21.4025 67.5667 23.0241C65.5892 24.6456 63.7106 26.2672 61.9308 27.8887C60.1511 29.5102 58.5493 31.0329 57.1255 32.4567C55.7413 33.8805 54.6932 34.9879 53.9813 35.7789L53.744 36.7874C55.9984 36.2337 58.2131 35.5811 60.3884 34.8297C62.5636 34.0782 64.7784 33.4652 67.0327 32.9906C68.1006 32.7137 69.1684 32.4962 70.2363 32.338C71.3436 32.1403 72.4313 31.9228 73.4991 31.6855C74.3296 30.6572 75.2393 29.4904 76.228 28.1853C77.2168 26.8802 78.166 25.5157 79.0756 24.0919C80.0248 22.6681 80.8356 21.2246 81.5079 19.7612C82.1803 18.2583 82.5955 16.795 82.7537 15.3712ZM72.1671 56.2458C73.0767 55.8899 74.1841 55.5537 75.4893 55.2373C76.7548 54.9605 78.0995 54.6836 79.5233 54.4068C80.9076 54.0904 82.3313 53.774 83.7947 53.4576C85.258 53.1016 86.6225 52.6863 87.8881 52.2117C88.4418 50.9462 89.2328 49.2653 90.2611 47.1692C91.3289 45.073 92.5352 42.8187 93.8799 40.4062C95.2641 37.9541 96.7472 35.4625 98.3292 32.9313C99.9112 30.4001 101.513 28.0667 103.134 25.931C104.756 23.7953 106.358 21.9958 107.94 20.5324C109.522 19.0296 110.985 18.1001 112.33 17.7442C112.646 18.1001 112.844 18.3572 112.923 18.5154C113.002 18.6341 113.141 18.9109 113.338 19.346C111.203 21.2839 109.067 23.558 106.931 26.1683C104.835 28.7786 102.798 31.5273 100.821 34.4144C98.8433 37.3015 96.9845 40.2282 95.2443 43.1944C93.5041 46.1606 91.9617 48.9687 90.617 51.6185C91.6058 51.6581 93.0691 51.5394 95.007 51.2626C96.9845 50.9462 99.1597 50.5902 101.533 50.1947C103.945 49.7597 106.437 49.3246 109.008 48.8896C111.618 48.4545 114.05 48.0986 116.305 47.8217C118.598 47.5053 120.596 47.3471 122.296 47.3471C123.997 47.3076 125.164 47.5053 125.796 47.9404C126.152 48.1777 126.37 48.5139 126.449 48.9489C126.528 49.3839 126.548 49.7992 126.508 50.1947C120.615 50.3134 114.564 50.7484 108.355 51.4999C102.146 52.2513 96.154 53.1807 90.3797 54.2881C90.0633 54.8418 89.8853 55.3559 89.8458 55.8305C89.8458 56.3051 89.8062 56.8193 89.7271 57.373C88.9361 56.5029 88.0661 55.6921 87.1169 54.9407C86.7609 55.0198 86.227 55.1582 85.5151 55.3559C84.8032 55.5932 83.9924 55.8305 83.0828 56.0678C82.1732 56.3051 81.2437 56.5622 80.2945 56.8391C79.3058 57.1159 78.3962 57.373 77.5656 57.6103C76.6955 57.8476 75.9441 58.0256 75.3113 58.1442C74.6785 58.3024 74.2632 58.3815 74.0655 58.3815C73.4722 58.3815 73.0372 58.1442 72.7603 57.6696C72.4439 57.2346 72.2462 56.76 72.1671 56.2458ZM146.026 18.1595C137.958 15.5096 129.613 14.244 120.991 14.3627C112.369 14.4813 103.827 16.182 95.363 19.4646L94.8884 18.1595C98.1315 16.4588 101.73 15.1537 105.685 14.244C109.64 13.3344 113.694 12.7412 117.847 12.4643C122.039 12.1875 126.192 12.227 130.305 12.583C134.418 12.8994 138.255 13.4728 141.814 14.3034C142.486 14.4616 143.04 14.6395 143.475 14.8373C143.95 14.9955 144.325 15.2328 144.602 15.5492C144.919 15.826 145.176 16.182 145.374 16.617C145.571 17.0125 145.789 17.5267 146.026 18.1595ZM173.961 16.4984C171.272 17.1312 168.721 18.021 166.309 19.168C163.896 20.3149 161.622 21.7783 159.486 23.558C159.803 23.6766 160.119 23.736 160.435 23.736C160.791 23.6964 161.108 23.7162 161.385 23.7953C161.701 23.8348 161.958 23.9535 162.156 24.1512C162.354 24.3094 162.472 24.6456 162.512 25.1598C162.037 25.4762 161.325 25.7135 160.376 25.8717C159.427 25.9903 158.537 26.0101 157.707 25.931C156.916 25.8123 156.322 25.5553 155.927 25.1598C155.571 24.7247 155.69 24.0919 156.283 23.2614C157.351 21.7585 158.814 20.394 160.673 19.168C162.532 17.9419 164.628 16.8741 166.961 15.9645C169.295 15.0548 171.826 14.3231 174.555 13.7694C177.284 13.1762 180.052 12.7609 182.86 12.5236C185.668 12.2468 188.456 12.1479 191.225 12.227C194.033 12.3061 196.683 12.583 199.174 13.0576C201.666 13.4926 203.94 14.1056 205.997 14.8966C208.053 15.6876 209.774 16.6764 211.158 17.8628C212.542 19.0889 213.333 20.5127 213.531 22.1342C213.729 23.7557 213.195 25.2784 211.929 26.7022C211.138 27.6118 210.209 28.4424 209.141 29.1938C208.113 29.9057 207.065 30.5583 205.997 31.1515C202.2 33.2872 198.344 35.0472 194.428 36.4314C190.553 37.7761 186.598 38.9033 182.564 39.8129C178.569 40.683 174.495 41.4147 170.343 42.0079C166.23 42.5616 162.077 43.0955 157.885 43.6097C156.5 45.8245 155.136 48.0393 153.791 50.254C152.446 52.4688 151.082 54.6836 149.698 56.8984C149.223 56.8984 148.847 56.7402 148.571 56.4238C148.254 56.1469 148.017 55.791 147.859 55.3559C148.215 54.3672 148.669 53.3785 149.223 52.3897C149.737 51.3614 150.291 50.3529 150.884 49.3642C151.438 48.3754 151.972 47.4262 152.486 46.5166C153.04 45.5674 153.495 44.638 153.85 43.7283C153.613 43.4119 153.237 43.1746 152.723 43.0164C152.249 42.8187 151.774 42.6209 151.3 42.4232C150.825 42.1859 150.429 41.9288 150.113 41.652C149.797 41.3356 149.698 40.9005 149.816 40.3468C150.41 40.2677 150.963 40.2875 151.477 40.4062C151.992 40.5248 152.506 40.6632 153.02 40.8214C153.534 40.9401 154.048 41.0192 154.562 41.0587C155.116 41.0983 155.729 40.9796 156.401 40.7028C159.289 36.5501 162.176 32.4962 165.063 28.5413C167.989 24.5467 170.956 20.5324 173.961 16.4984ZM176.453 17.4476C175.306 18.9505 173.961 20.6709 172.419 22.6088C170.916 24.5072 169.393 26.5044 167.851 28.6006C166.309 30.6572 164.865 32.7138 163.52 34.7703C162.215 36.8269 161.207 38.7253 160.495 40.4655L161.444 40.7028C163.54 40.4259 165.972 40.07 168.741 39.6349C171.509 39.1999 174.416 38.666 177.462 38.0332C180.547 37.3608 183.671 36.5896 186.835 35.7195C189.999 34.8494 193.005 33.8805 195.852 32.8126C198.739 31.7448 201.369 30.5781 203.742 29.3125C206.155 28.0469 208.113 26.6626 209.616 25.1598C210.96 23.8151 211.573 22.6286 211.455 21.6003C211.336 20.572 210.822 19.6821 209.912 18.9307C209.003 18.1792 207.856 17.5662 206.471 17.0916C205.127 16.5775 203.92 16.1622 202.853 15.8458C199.491 14.9362 195.991 14.4616 192.352 14.422C188.714 14.3825 185.154 14.5604 181.674 14.9559C180.764 15.035 179.835 15.1735 178.885 15.3712C177.976 15.5294 177.066 15.7272 176.156 15.9645L176.453 17.4476ZM210.698 36.1348C211.015 36.2534 211.39 36.3919 211.825 36.5501C212.26 36.6687 212.636 36.7676 212.953 36.8467C212.28 37.8354 211.588 38.8242 210.876 39.8129C210.204 40.8017 209.571 41.8497 208.978 42.9571C208.899 43.1153 208.859 43.1944 208.859 43.1944C211.074 41.2565 213.566 39.6152 216.334 38.2705C216.73 38.1123 217.105 37.9343 217.461 37.7366C217.817 37.5388 218.213 37.3806 218.648 37.262C219.597 37.0247 220.447 37.0247 221.199 37.262C221.99 37.4597 222.524 37.8948 222.8 38.5671C222.959 38.9231 223.077 39.2988 223.156 39.6943C223.275 40.0898 223.354 40.4655 223.394 40.8214C223.473 41.1774 223.552 41.5333 223.631 41.8893C223.75 42.2452 223.908 42.5814 224.106 42.8978C224.778 43.8074 225.727 44.4798 226.953 44.9148C228.219 45.3499 229.623 45.6267 231.165 45.7454C232.708 45.8245 234.309 45.8047 235.97 45.686C237.671 45.5674 239.312 45.3894 240.894 45.1521C242.516 44.8753 243.999 44.5984 245.344 44.3216C246.688 44.0052 247.776 43.7283 248.607 43.491C249.081 43.3328 249.437 43.3328 249.674 43.491C249.912 43.6097 250.03 43.8074 250.03 44.0843C250.03 44.3216 249.912 44.5984 249.674 44.9148C249.437 45.2312 249.101 45.4685 248.666 45.6267C247.44 46.1013 245.957 46.5561 244.217 46.9912C242.516 47.3867 240.716 47.7031 238.818 47.9404C236.959 48.1381 235.081 48.2172 233.182 48.1777C231.284 48.1381 229.504 47.9206 227.843 47.5251C226.221 47.1296 224.798 46.5364 223.572 45.7454C222.385 44.9544 221.535 43.9063 221.021 42.6012C220.823 42.0079 220.645 41.474 220.487 40.9994C220.368 40.4853 220.21 40.0898 220.012 39.8129C219.814 39.5361 219.518 39.4174 219.122 39.457C218.766 39.457 218.252 39.6745 217.58 40.1095C216.552 40.6237 215.563 41.1972 214.614 41.83C213.664 42.4232 212.735 43.0362 211.825 43.669C210.916 44.4205 210.085 45.1324 209.334 45.8047C208.582 46.4375 207.87 47.0901 207.198 47.7624C206.526 48.3952 205.873 49.0675 205.24 49.7794C204.608 50.4913 203.955 51.2626 203.283 52.0931C203.164 52.2908 203.026 52.4886 202.867 52.6863C202.709 52.8841 202.511 53.1016 202.274 53.3389C202.274 53.418 202.037 53.4971 201.562 53.5762C201.364 53.5367 201.147 53.4773 200.91 53.3982C200.633 53.2796 200.396 53.1609 200.198 53.0423C200 52.6072 200.079 52.1129 200.435 51.5592C200.751 50.9659 201.048 50.5309 201.325 50.254C202.037 49.1862 202.768 47.9997 203.52 46.6946C204.271 45.3499 205.043 44.025 205.834 42.7198C206.625 41.3751 207.416 40.1293 208.207 38.9824C209.037 37.7959 209.868 36.8467 210.698 36.1348ZM265.67 47.7031C263.891 48.7709 262.131 49.819 260.39 50.8473C258.69 51.8756 256.831 52.7061 254.814 53.3389C252.797 53.9322 251.175 54.0113 249.949 53.5762C248.763 53.1016 247.952 52.3304 247.517 51.2626C247.042 50.1947 246.943 48.9489 247.22 47.5251C247.458 46.0618 248.031 44.6775 248.941 43.3724C249.376 42.7396 249.89 42.1464 250.483 41.5927C251.076 40.9994 251.729 40.4853 252.441 40.0502L254.221 41.7706C253.667 42.2452 253.093 42.8187 252.5 43.491C251.947 44.1634 251.452 44.8951 251.017 45.686C250.582 46.477 250.226 47.3076 249.949 48.1777C249.672 49.0082 249.574 49.8388 249.653 50.6693C250.483 51.0648 251.452 51.1835 252.56 51.0253C253.667 50.8275 254.774 50.5111 255.882 50.0761C257.029 49.6015 258.096 49.0675 259.085 48.4743C260.114 47.8415 260.964 47.268 261.636 46.7539C259.303 45.686 257.661 44.5391 256.712 43.3131C255.803 42.0475 255.387 40.8214 255.466 39.6349C255.585 38.4089 256.079 37.2817 256.95 36.2534C257.859 35.2252 258.947 34.3946 260.212 33.7618C261.518 33.129 262.902 32.7731 264.365 32.694C265.868 32.5753 267.252 32.8324 268.518 33.4652C270.1 34.2957 271.128 35.2054 271.603 36.1941C272.077 37.1433 272.196 38.1518 271.959 39.2197C271.721 40.248 271.227 41.296 270.476 42.3639C269.764 43.3922 269.032 44.3809 268.281 45.3301C270.812 45.3301 273.382 45.3103 275.993 45.2708C278.603 45.1917 281.213 45.073 283.824 44.9148C286.434 44.7171 289.024 44.4402 291.595 44.0843C294.166 43.7283 296.697 43.234 299.189 42.6012L298.892 44.5589C298.457 44.9544 297.666 45.3103 296.519 45.6267C295.372 45.9036 294.027 46.1804 292.485 46.4573C290.943 46.6946 289.281 46.9121 287.502 47.1098C285.761 47.268 284.061 47.4065 282.4 47.5251C280.778 47.6438 279.275 47.7624 277.891 47.8811C276.546 47.9602 275.498 48.0195 274.747 48.059C273.284 48.1777 271.761 48.1777 270.179 48.059C268.636 47.9404 267.134 47.8217 265.67 47.7031ZM264.068 44.7962C264.701 44.3611 265.354 43.8668 266.026 43.3131C266.699 42.7594 267.292 42.1464 267.806 41.474C268.36 40.8017 268.795 40.0898 269.111 39.3383C269.467 38.5869 269.665 37.7959 269.704 36.9653C269.348 36.1743 268.775 35.6602 267.984 35.4229C267.232 35.1461 266.382 35.067 265.433 35.1856C264.523 35.3043 263.594 35.5811 262.645 36.0161C261.696 36.4512 260.845 36.9653 260.094 37.5586C259.342 38.1518 258.769 38.8044 258.373 39.5163C258.017 40.2282 257.938 40.9203 258.136 41.5927C258.334 42.265 258.887 42.8978 259.797 43.491C260.746 44.0447 262.17 44.4798 264.068 44.7962ZM300.257 41.5333C301.206 42.0475 301.76 42.7198 301.918 43.5504C302.116 44.3809 302.254 45.2708 302.333 46.22C302.017 46.4573 301.7 46.5364 301.384 46.4573C301.107 46.3782 300.811 46.2397 300.494 46.042C300.178 46.2793 299.921 46.5364 299.723 46.8132C299.565 47.0505 299.387 47.3274 299.189 47.6438C297.963 49.6608 296.579 51.9349 295.036 54.4661C293.454 56.9577 291.754 59.4098 289.934 61.8223C288.076 64.2349 286.118 66.4496 284.061 68.4667C282.005 70.4837 279.909 71.9668 277.773 72.916C276.547 73.4697 275.222 73.7861 273.798 73.8652C272.335 73.9443 270.891 73.8257 269.467 73.5093C268.044 73.2324 266.679 72.7578 265.374 72.0855C264.069 71.4527 262.942 70.6617 261.993 69.7125C261.043 68.8028 260.331 67.7745 259.857 66.6276C259.382 65.4807 259.264 64.2546 259.501 62.9495C259.778 62.7122 260.035 62.6726 260.272 62.8308C260.509 62.989 260.707 63.2066 260.865 63.4834C261.024 63.7998 261.162 64.1162 261.281 64.4326C261.399 64.749 261.478 64.9863 261.518 65.1445C261.874 66.331 262.487 67.3593 263.357 68.2294C264.188 69.139 265.176 69.8509 266.323 70.3651C267.431 70.9187 268.617 71.2549 269.883 71.3736C271.109 71.5318 272.295 71.4329 273.442 71.0769C275.736 70.4046 277.892 69.2379 279.909 67.5768C281.926 65.9553 283.824 64.0964 285.604 62.0003C287.344 59.9042 288.965 57.7092 290.468 55.4153C291.932 53.1214 293.276 51.0055 294.502 49.0675C295.728 47.0901 296.816 45.4092 297.765 44.025C298.714 42.6407 299.545 41.8102 300.257 41.5333ZM302.986 37.0247C302.788 36.9851 302.59 36.9258 302.393 36.8467C302.234 36.7676 302.116 36.6292 302.037 36.4314C301.641 35.9964 301.562 35.502 301.799 34.9483C302.076 34.3946 302.393 33.8409 302.749 33.2872C303.302 32.3776 303.935 31.6064 304.647 30.9736C305.359 30.3012 306.031 29.8662 306.664 29.6684C307.336 29.4311 307.89 29.4509 308.325 29.7277C308.8 30.0046 309.057 30.5978 309.096 31.5075L302.986 37.0247ZM335.949 37.8552C335.79 38.4089 335.296 38.9626 334.465 39.5163C333.674 40.07 332.686 40.6039 331.499 41.1181C330.313 41.5927 329.027 42.0475 327.643 42.4825C326.259 42.878 324.894 43.234 323.55 43.5504C322.245 43.8668 321.038 44.1238 319.931 44.3216C318.863 44.4798 318.052 44.5589 317.499 44.5589C316.826 44.5589 316.174 44.5589 315.541 44.5589C314.908 44.5193 314.256 44.5193 313.583 44.5589C313.029 44.9939 312.634 45.5476 312.397 46.22C312.159 46.8528 311.942 47.4856 311.744 48.1184C312.021 48.3161 312.258 48.5336 312.456 48.7709C312.693 49.0082 312.97 49.1664 313.287 49.2455C314.473 49.5224 315.956 49.6608 317.736 49.6608C319.516 49.6212 321.454 49.5026 323.55 49.3048C325.646 49.0675 327.821 48.7709 330.075 48.415C332.33 48.059 334.525 47.6833 336.66 47.2878C338.796 46.8923 340.813 46.5166 342.712 46.1606C344.61 45.8047 346.231 45.5278 347.576 45.3301C349.395 45.0533 351.274 44.6578 353.212 44.1436C355.15 43.6295 357.029 43.2933 358.848 43.1351C359.283 43.0955 359.659 43.1549 359.975 43.3131C360.331 43.4317 360.548 43.7283 360.628 44.2029C360.153 44.4798 359.401 44.7764 358.373 45.0928C357.345 45.3697 356.178 45.6663 354.873 45.9827C353.568 46.2991 352.164 46.6155 350.661 46.9319C349.198 47.2087 347.774 47.4658 346.39 47.7031C345.005 47.9404 343.72 48.1777 342.534 48.415C341.387 48.6127 340.457 48.7709 339.745 48.8896C338.717 49.0873 337.471 49.3444 336.008 49.6608C334.545 49.9376 332.963 50.2343 331.262 50.5507C329.601 50.8275 327.861 51.1044 326.041 51.3812C324.262 51.6185 322.541 51.7965 320.88 51.9151C319.259 51.9942 317.736 51.9744 316.312 51.8558C314.928 51.7372 313.801 51.4603 312.931 51.0253C311.428 50.2738 310.459 49.3642 310.024 48.2963C309.549 47.1889 309.688 45.8838 310.439 44.3809C311.032 43.1549 312.041 42.0079 313.465 40.9401C314.888 39.8722 316.49 38.9428 318.27 38.1518C320.05 37.3213 321.908 36.6687 323.846 36.1941C325.824 35.68 327.643 35.4031 329.304 35.3636C331.005 35.2845 332.448 35.4427 333.635 35.8382C334.861 36.2337 335.632 36.906 335.949 37.8552ZM315.778 42.4232C316.886 42.4232 318.191 42.3243 319.694 42.1266C321.236 41.9288 322.778 41.6322 324.321 41.2367C325.863 40.8017 327.327 40.2875 328.711 39.6943C330.135 39.101 331.262 38.4287 332.092 37.6772C330.708 37.6772 329.284 37.7563 327.821 37.9145C326.358 38.0727 324.914 38.3496 323.49 38.7451C322.106 39.101 320.742 39.5954 319.397 40.2282C318.092 40.8214 316.886 41.5531 315.778 42.4232ZM358.305 48.415C360.401 48.7314 362.774 48.85 365.424 48.7709C368.074 48.6523 370.862 48.415 373.789 48.059C376.755 47.7031 379.8 47.268 382.925 46.7539C386.049 46.2397 389.134 45.7256 392.179 45.2115C395.225 44.6973 398.171 44.2425 401.019 43.847C403.866 43.4119 406.516 43.1351 408.968 43.0164C409.522 43.2537 409.917 43.6492 410.155 44.2029L409.502 44.9742C404.954 45.7651 400.386 46.4968 395.798 47.1692C391.25 47.8415 386.702 48.5732 382.154 49.3642C379.187 49.8783 376.182 50.3925 373.136 50.9066C370.13 51.3812 367.144 51.6778 364.178 51.7965C363.506 51.836 362.794 51.8162 362.042 51.7372C361.331 51.6581 360.619 51.5196 359.907 51.3219C359.195 51.0846 358.523 50.788 357.89 50.432C357.257 50.0365 356.743 49.5619 356.347 49.0082C355.556 47.9008 355.457 46.7539 356.051 45.5674C356.644 44.3414 357.613 43.1944 358.958 42.1266C360.342 41.0192 361.983 40.0304 363.882 39.1603C365.819 38.2903 367.718 37.6377 369.577 37.2026C371.475 36.728 373.195 36.5501 374.738 36.6687C376.32 36.7478 377.487 37.2026 378.238 38.0332C378.515 38.3496 378.752 38.7055 378.95 39.101C379.187 39.4965 379.405 39.8525 379.603 40.1689C379.088 41.2763 378.357 42.1464 377.408 42.7791C376.458 43.4119 375.43 43.9063 374.323 44.2623C374.125 43.8668 373.848 43.5306 373.492 43.2537C373.136 42.9373 372.8 42.6605 372.484 42.4232C373.156 42.1068 373.769 41.7311 374.323 41.296C374.876 40.861 375.232 40.248 375.391 39.457C372.227 39.6547 369.221 40.3271 366.373 41.474C363.565 42.6209 361.093 44.4007 358.958 46.8132L358.305 48.415ZM405.113 25.9903C405.231 26.0299 405.37 26.0694 405.528 26.109C405.646 26.1485 405.765 26.1485 405.884 26.109C408.217 25.7926 410.59 25.4168 413.003 24.9818C415.455 24.5072 417.808 23.993 420.062 23.4393C421.288 23.1625 422.317 22.4902 423.147 21.4223C424.057 20.2754 424.986 19.1087 425.935 17.9222C426.885 16.7357 427.834 15.569 428.783 14.422C429.495 13.5519 430.227 12.6818 430.978 11.8117C431.769 10.9416 432.58 10.1309 433.41 9.37943C434.004 9.33988 434.498 9.45853 434.893 9.73538C435.289 10.0122 435.467 10.4868 435.427 11.1592C433.925 12.7807 432.481 14.422 431.097 16.0831C429.752 17.7442 428.447 19.4646 427.181 21.2443C428.605 21.6003 430.286 21.7585 432.224 21.7189C434.162 21.6398 436.218 21.4816 438.394 21.2443C440.608 21.007 442.883 20.7302 445.216 20.4138C447.589 20.0974 449.883 19.8601 452.098 19.7019C454.312 19.5437 456.389 19.5239 458.327 19.6426C460.304 19.7217 462.025 20.0578 463.488 20.6511V22.1935C461.985 22.0749 460.166 22.0156 458.03 22.0156C455.934 21.976 453.68 22.0156 451.267 22.1342C448.855 22.2133 446.363 22.3517 443.792 22.5495C441.261 22.7472 438.789 22.9845 436.377 23.2614C433.964 23.5382 431.71 23.8546 429.614 24.2106C427.517 24.527 425.738 24.8829 424.274 25.2784C423.088 26.5835 421.783 28.1655 420.359 30.0244C418.975 31.8437 417.551 33.8409 416.088 36.0161C414.624 38.1518 413.141 40.3864 411.638 42.7198C410.135 45.0137 408.712 47.2878 407.367 49.5421C405.983 51.7569 404.697 53.8926 403.511 55.9492C402.285 58.0058 401.217 59.8251 400.307 61.407C399.951 62.0398 399.674 62.6726 399.477 63.3054C399.279 63.9382 399.398 64.5908 399.833 65.2631C398.923 66.6474 398.013 68.0316 397.104 69.4159C396.194 70.8397 395.284 72.2634 394.375 73.6872C394.098 73.6081 393.861 73.5488 393.663 73.5093C393.426 73.4697 393.228 73.4104 393.07 73.3313C392.872 73.2522 392.714 73.1335 392.595 72.9753C392.437 72.8567 392.298 72.6392 392.18 72.3228V71.6702C393.841 67.5966 395.739 63.5823 397.875 59.6273C399.971 55.7119 402.225 51.8558 404.638 48.059C407.011 44.2623 409.463 40.5248 411.994 36.8467C414.565 33.1686 417.136 29.5498 419.706 25.9903C418.995 25.9508 418.026 26.0299 416.8 26.2276C415.573 26.3858 414.209 26.6231 412.706 26.9395C411.203 27.2559 409.641 27.6118 408.019 28.0073C406.398 28.4028 404.836 28.7983 403.333 29.1938C401.83 29.5893 400.446 29.9848 399.18 30.3803C397.915 30.7363 396.886 31.0329 396.095 31.2702C395.581 31.4284 394.968 31.6261 394.256 31.8634C393.544 32.0612 392.911 32.1601 392.358 32.1601C391.132 32.1601 390.618 31.4877 390.815 30.143C392.714 28.9961 394.632 27.9678 396.57 27.0581C398.508 26.109 400.485 25.1598 402.502 24.2106L403.57 24.3885L405.113 25.9903ZM426.012 59.0934C425.34 58.777 424.885 58.3617 424.648 57.8476C424.371 57.3334 424.213 56.7995 424.173 56.2458C424.134 55.7317 424.154 55.2571 424.233 54.822C424.312 54.387 424.371 54.0904 424.411 53.9322C424.727 52.4293 425.32 50.6693 426.19 48.6523C427.06 46.6352 428.089 44.5193 429.275 42.3045C430.462 40.0502 431.767 37.7761 433.191 35.4822C434.614 33.1883 436.038 31.0131 437.462 28.9565C438.886 26.8999 440.27 25.0411 441.615 23.38C442.999 21.6794 444.225 20.3149 445.293 19.2866C445.767 19.6821 446.123 20.0183 446.361 20.2951C446.598 20.572 446.756 20.8093 446.835 21.007C446.914 21.1652 446.914 21.3037 446.835 21.4223C446.796 21.5014 446.756 21.5805 446.717 21.6596C445.688 22.6879 444.443 24.1512 442.979 26.0496C441.516 27.948 439.973 30.0837 438.352 32.4567C436.77 34.7901 435.188 37.262 433.606 39.8722C432.064 42.443 430.679 44.9544 429.453 47.4065C428.267 49.819 427.337 52.0535 426.665 54.1101C426.032 56.1667 425.815 57.8278 426.012 59.0934ZM464.369 50.1354C467.652 50.5704 470.776 50.5902 473.742 50.1947C476.748 49.7597 479.833 49.1269 482.997 48.2963C483.432 48.4941 483.768 48.7511 484.005 49.0675C484.282 49.3444 484.322 49.7597 484.124 50.3134C482.779 50.788 481.276 51.223 479.615 51.6185C477.994 52.014 476.313 52.3304 474.573 52.5677C472.872 52.7654 471.191 52.8643 469.53 52.8643C467.869 52.8643 466.346 52.6863 464.962 52.3304C464.29 52.1722 463.716 51.8953 463.242 51.4999C462.807 51.0648 462.391 50.5704 461.996 50.0167C461.877 48.9884 462.194 48.1381 462.945 47.4658C465.041 45.5278 467.296 43.669 469.708 41.8893C472.121 40.1095 474.474 38.2507 476.768 36.3128C479.062 34.3748 481.197 32.3183 483.175 30.143C485.152 27.9678 486.754 25.5157 487.98 22.7868C488.573 21.5212 488.791 20.5127 488.633 19.7612C488.474 19.0098 488.079 18.4759 487.446 18.1595C486.813 17.8431 486.003 17.7046 485.014 17.7442C484.065 17.7837 483.096 17.9419 482.107 18.2188C479.299 19.0493 476.827 20.3347 474.691 22.0749C472.556 23.8151 470.816 26.0101 469.471 28.6599C469.154 29.2136 468.976 29.8068 468.937 30.4396C468.897 31.0329 468.838 31.6459 468.759 32.2787C468.245 32.3578 467.849 32.2787 467.572 32.0414C467.335 31.7646 467.137 31.4086 466.979 30.9736C466.584 29.9453 466.663 28.7588 467.217 27.4141C467.77 26.0694 468.621 24.7247 469.767 23.38C470.954 22.0353 472.338 20.7895 473.92 19.6426C475.542 18.4561 477.203 17.4871 478.903 16.7357C480.644 15.9842 482.344 15.5492 484.005 15.4305C485.706 15.3119 487.209 15.6283 488.514 16.3797C489.542 17.0125 490.234 17.8233 490.59 18.812C490.986 19.8008 491.065 20.8686 490.828 22.0156C490.551 23.2811 490.056 24.5863 489.345 25.931C488.672 27.2361 487.822 28.561 486.794 29.9057C485.805 31.2109 484.697 32.4962 483.471 33.7618C482.285 35.0274 481.079 36.2534 479.853 37.4399C478.627 38.5869 477.401 39.6547 476.175 40.6435C474.988 41.6322 473.9 42.5023 472.912 43.2537C471.409 44.4007 469.926 45.5081 468.462 46.5759C467.039 47.6438 465.674 48.8302 464.369 50.1354ZM494.123 54.5254C493.411 54.2486 492.739 53.9717 492.106 53.6949C491.513 53.418 490.979 53.1016 490.504 52.7457C490.03 52.3502 489.634 51.8756 489.318 51.3219C489.041 50.7286 488.863 49.9772 488.784 49.0675C488.626 47.4856 488.744 45.6465 489.14 43.5504C489.575 41.4542 490.208 39.2988 491.038 37.084C491.869 34.8297 492.877 32.5753 494.064 30.321C495.25 28.0667 496.536 25.9903 497.92 24.0919C499.344 22.154 500.827 20.4929 502.369 19.1087C503.912 17.7244 505.474 16.7554 507.056 16.2018C508.163 15.8063 509.211 15.6876 510.2 15.8458C511.189 15.9645 512.059 16.3006 512.81 16.8543C513.601 17.3685 514.234 18.0804 514.709 18.99C515.223 19.8601 515.519 20.8686 515.598 22.0156C515.796 24.7049 515.44 27.2757 514.531 29.7277C514.056 31.0329 513.423 32.516 512.632 34.1771C511.881 35.8382 510.991 37.5388 509.963 39.279C508.934 41.0192 507.787 42.7396 506.522 44.4402C505.296 46.1409 504.01 47.7031 502.666 49.1269C501.321 50.5111 499.917 51.6976 498.454 52.6863C497.03 53.6355 495.586 54.2486 494.123 54.5254ZM492.225 52.0338C492.66 52.0338 493.114 52.0338 493.589 52.0338C494.103 51.9942 494.578 51.8756 495.013 51.6778C496.041 51.2032 497.188 50.3925 498.454 49.2455C499.719 48.0986 500.985 46.7737 502.25 45.2708C503.516 43.7679 504.742 42.1464 505.929 40.4062C507.155 38.6264 508.242 36.8862 509.191 35.1856C510.141 33.4454 510.932 31.8041 511.564 30.2617C512.197 28.7192 512.573 27.3745 512.692 26.2276C512.771 25.318 512.87 24.349 512.988 23.3207C513.146 22.2924 513.186 21.3234 513.107 20.4138C513.028 19.2669 512.612 18.555 511.861 18.2781C511.149 17.9617 510.319 17.9419 509.369 18.2188C508.855 18.377 508.4 18.5945 508.005 18.8714C507.609 19.1087 507.174 19.3064 506.7 19.4646C506.502 19.9392 506.344 20.4336 506.225 20.9477C506.107 21.4223 506.008 21.9167 505.929 22.4308H503.615C502.745 23.4591 501.875 24.4281 501.005 25.3377C500.135 26.2474 499.344 27.2757 498.632 28.4226C498.078 29.2927 497.445 30.3408 496.733 31.5668C496.061 32.7928 495.389 34.1178 494.716 35.5416C494.083 36.9653 493.49 38.4287 492.937 39.9316C492.383 41.4345 491.948 42.9176 491.631 44.3809C491.355 45.8442 491.236 47.2483 491.275 48.593C491.355 49.8981 491.671 51.045 492.225 52.0338ZM515.293 50.1354C518.576 50.5704 521.7 50.5902 524.666 50.1947C527.672 49.7597 530.757 49.1269 533.921 48.2963C534.356 48.4941 534.692 48.7511 534.929 49.0675C535.206 49.3444 535.246 49.7597 535.048 50.3134C533.703 50.788 532.201 51.223 530.539 51.6185C528.918 52.014 527.237 52.3304 525.497 52.5677C523.796 52.7654 522.115 52.8643 520.454 52.8643C518.793 52.8643 517.271 52.6863 515.886 52.3304C515.214 52.1722 514.64 51.8953 514.166 51.4999C513.731 51.0648 513.316 50.5704 512.92 50.0167C512.801 48.9884 513.118 48.1381 513.869 47.4658C515.965 45.5278 518.22 43.669 520.632 41.8893C523.045 40.1095 525.398 38.2507 527.692 36.3128C529.986 34.3748 532.121 32.3183 534.099 30.143C536.076 27.9678 537.678 25.5157 538.904 22.7868C539.497 21.5212 539.715 20.5127 539.557 19.7612C539.399 19.0098 539.003 18.4759 538.37 18.1595C537.738 17.8431 536.927 17.7046 535.938 17.7442C534.989 17.7837 534.02 17.9419 533.031 18.2188C530.223 19.0493 527.751 20.3347 525.616 22.0749C523.48 23.8151 521.74 26.0101 520.395 28.6599C520.079 29.2136 519.901 29.8068 519.861 30.4396C519.821 31.0329 519.762 31.6459 519.683 32.2787C519.169 32.3578 518.773 32.2787 518.497 32.0414C518.259 31.7646 518.062 31.4086 517.903 30.9736C517.508 29.9453 517.587 28.7588 518.141 27.4141C518.694 26.0694 519.545 24.7247 520.692 23.38C521.878 22.0353 523.262 20.7895 524.844 19.6426C526.466 18.4561 528.127 17.4871 529.828 16.7357C531.568 15.9842 533.268 15.5492 534.929 15.4305C536.63 15.3119 538.133 15.6283 539.438 16.3797C540.466 17.0125 541.159 17.8233 541.515 18.812C541.91 19.8008 541.989 20.8686 541.752 22.0156C541.475 23.2811 540.981 24.5863 540.269 25.931C539.596 27.2361 538.746 28.561 537.718 29.9057C536.729 31.2109 535.622 32.4962 534.396 33.7618C533.209 35.0274 532.003 36.2534 530.777 37.4399C529.551 38.5869 528.325 39.6547 527.099 40.6435C525.912 41.6322 524.825 42.5023 523.836 43.2537C522.333 44.4007 520.85 45.5081 519.386 46.5759C517.963 47.6438 516.598 48.8302 515.293 50.1354ZM539.589 43.3724C540.103 42.1068 540.815 40.5644 541.725 38.7451C542.674 36.9258 543.742 35.0274 544.928 33.0499C546.154 31.0724 547.479 29.095 548.903 27.1175C550.327 25.1004 551.771 23.2811 553.234 21.6596C554.737 19.9985 556.22 18.6143 557.683 17.5069C559.147 16.3995 560.551 15.7272 561.895 15.4899C563.042 15.7667 563.616 16.5577 563.616 17.8628C562.548 18.0606 561.44 18.5352 560.293 19.2866C559.147 19.9985 558.019 20.8884 556.912 21.9562C555.805 22.9845 554.717 24.1315 553.649 25.3971C552.581 26.6626 551.593 27.948 550.683 29.2532C549.773 30.5583 548.943 31.8239 548.191 33.0499C547.479 34.276 546.886 35.3834 546.412 36.3721C546.728 36.8071 547.025 36.9653 547.301 36.8467C547.618 36.6885 547.934 36.5303 548.251 36.3721C549.437 35.8975 550.762 35.4822 552.225 35.1263C553.728 34.7703 555.192 34.6319 556.615 34.711C558.079 34.7506 559.423 35.1065 560.649 35.7789C561.915 36.4116 562.904 37.4597 563.616 38.9231C564.011 39.7536 564.031 40.7423 563.675 41.8893C563.359 43.0362 562.785 44.2227 561.955 45.4487C561.164 46.6748 560.155 47.8811 558.929 49.0675C557.743 50.2145 556.457 51.2428 555.073 52.1524C553.689 53.0621 552.265 53.774 550.802 54.2881C549.338 54.7627 547.954 54.9407 546.649 54.822C545.383 54.7034 544.217 54.2288 543.149 53.3982C542.12 52.5281 541.31 51.1835 540.716 49.3642C540.44 48.4545 540.202 47.5647 540.004 46.6946C539.807 45.7849 539.609 44.8753 539.411 43.9656L539.589 43.3724ZM561.717 39.279C560.254 38.2112 558.356 37.7366 556.022 37.8552C553.728 37.9739 551.316 38.5078 548.785 39.457C547.519 39.9316 546.392 40.6039 545.403 41.474C544.454 42.3441 543.742 43.3526 543.267 44.4996C542.793 45.6069 542.615 46.8132 542.733 48.1184C542.852 49.3839 543.406 50.6693 544.394 51.9744C545.976 52.0535 547.717 51.7569 549.615 51.0846C551.553 50.4122 553.372 49.5026 555.073 48.3557C556.813 47.2087 558.296 45.864 559.522 44.3216C560.788 42.7396 561.52 41.0587 561.717 39.279Z" fill="black"/>
<path d="M0.151855 126.832C119.986 110.803 407.054 83.5539 596.652 102.788" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "Corporate Design / 2022": `<svg width="851" height="151" viewBox="0 0 851 151" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M2.90692 48.7116C3.42107 50.4518 4.48891 51.7372 6.11045 52.5677C7.77153 53.3982 9.80834 53.8926 12.2209 54.0508C14.6334 54.209 17.303 54.0904 20.2297 53.6949C23.1959 53.2598 26.2412 52.6468 29.3657 51.8558C32.4901 51.0648 35.5947 50.1552 38.6796 49.1269C41.7645 48.059 44.6318 46.9912 47.2817 45.9233C49.9711 44.816 52.344 43.7283 54.4006 42.6605C56.4572 41.5927 58.0194 40.6632 59.0873 39.8722L60.1551 41.652C59.8387 42.3243 59.4432 42.8385 58.9686 43.1944C58.494 43.5504 57.9205 43.8668 57.2482 44.1436C55.864 44.6973 54.104 45.429 51.9683 46.3386C49.8722 47.2087 47.5387 48.1381 44.968 49.1269C42.4368 50.0761 39.7475 51.0253 36.8999 51.9744C34.0523 52.9236 31.185 53.7542 28.2978 54.4661C25.4107 55.178 22.5829 55.7317 19.8144 56.1272C17.0855 56.5227 14.5345 56.6215 12.1615 56.4238C9.03712 56.1865 6.58504 55.6723 4.80531 54.8814C3.06512 54.0904 1.81931 53.1214 1.06786 51.9744C0.355967 50.8275 0.079119 49.5619 0.237318 48.1777C0.395517 46.7539 0.870113 45.2906 1.66111 43.7877C2.4521 42.2452 3.46062 40.7028 4.68666 39.1603C5.9127 37.6179 7.21784 36.1743 8.60208 34.8297C10.0259 33.4454 11.4299 32.1996 12.8141 31.0922C14.2379 29.9453 15.5233 29.0159 16.6702 28.304C18.7268 27.0384 20.9614 25.7135 23.3739 24.3292C25.826 22.945 28.3374 21.6398 30.9081 20.4138C33.4788 19.1482 36.0496 18.0013 38.6203 16.973C41.2306 15.9051 43.7222 15.0944 46.0952 14.5407C48.4682 13.9474 50.6829 13.631 52.7395 13.5915C54.8357 13.5519 56.655 13.9079 58.1974 14.6593C59.6607 15.3712 60.4913 16.2413 60.689 17.2696C60.8868 18.2979 60.6297 19.4053 59.9178 20.5918C59.2455 21.7783 58.1974 23.0241 56.7736 24.3292C55.3498 25.6344 53.748 26.9197 51.9683 28.1853C50.2281 29.4114 48.3891 30.5781 46.4511 31.6855C44.5132 32.7533 42.6741 33.7025 40.9339 34.533C39.1938 35.324 37.6315 35.937 36.2473 36.3721C34.9026 36.8071 33.9139 36.9851 33.2811 36.906L32.3319 35.3636L32.8065 34.4144C34.9422 33.3465 37.2163 32.2985 39.6288 31.2702C42.0413 30.2419 44.3945 29.1147 46.6884 27.8887C48.9823 26.6231 51.0982 25.1993 53.0362 23.6173C55.0136 21.9958 56.6154 20.0776 57.8414 17.8628C56.6154 16.9532 54.8554 16.5379 52.5616 16.617C50.2677 16.6566 47.6772 17.0718 44.79 17.8628C41.9029 18.6143 38.818 19.7019 35.5354 21.1257C32.2528 22.5099 29.0097 24.0721 25.8062 25.8123C22.6027 27.5525 19.5573 29.4311 16.6702 31.4482C13.7831 33.4652 11.2717 35.502 9.136 37.5586C7.00031 39.5756 5.359 41.5531 4.21206 43.491C3.06512 45.3894 2.63007 47.1296 2.90692 48.7116ZM78.6778 47.7031C76.8981 48.7709 75.1381 49.819 73.3979 50.8473C71.6973 51.8756 69.8384 52.7061 67.8214 53.3389C65.8044 53.9322 64.1828 54.0113 62.9568 53.5762C61.7703 53.1016 60.9595 52.3304 60.5245 51.2626C60.0499 50.1947 59.951 48.9489 60.2279 47.5251C60.4652 46.0618 61.0386 44.6775 61.9483 43.3724C62.3833 42.7396 62.8975 42.1464 63.4907 41.5927C64.084 40.9994 64.7365 40.4853 65.4484 40.0502L67.2282 41.7706C66.6745 42.2452 66.101 42.8187 65.5077 43.491C64.954 44.1634 64.4597 44.8951 64.0246 45.686C63.5896 46.477 63.2336 47.3076 62.9568 48.1777C62.6799 49.0082 62.5811 49.8388 62.6602 50.6693C63.4907 51.0648 64.4597 51.1835 65.5671 51.0253C66.6745 50.8275 67.7819 50.5111 68.8892 50.0761C70.0362 49.6015 71.104 49.0675 72.0928 48.4743C73.1211 47.8415 73.9714 47.268 74.6437 46.7539C72.3103 45.686 70.669 44.5391 69.7198 43.3131C68.8101 42.0475 68.3949 40.8214 68.474 39.6349C68.5926 38.4089 69.087 37.2817 69.9571 36.2534C70.8667 35.2252 71.9543 34.3946 73.2199 33.7618C74.5251 33.129 75.9093 32.7731 77.3727 32.694C78.8755 32.5753 80.2598 32.8324 81.5254 33.4652C83.1074 34.2957 84.1356 35.2054 84.6102 36.1941C85.0848 37.1433 85.2035 38.1518 84.9662 39.2197C84.7289 40.248 84.2345 41.296 83.4831 42.3639C82.7712 43.3922 82.0395 44.3809 81.2881 45.3301C83.8193 45.3301 86.39 45.3103 89.0003 45.2708C91.6105 45.1917 94.2208 45.073 96.8311 44.9148C99.4414 44.7171 102.032 44.4402 104.603 44.0843C107.173 43.7283 109.705 43.234 112.196 42.6012L111.9 44.5589C111.464 44.9544 110.673 45.3103 109.527 45.6267C108.38 45.9036 107.035 46.1804 105.492 46.4573C103.95 46.6946 102.289 46.9121 100.509 47.1098C98.769 47.268 97.0684 47.4065 95.4073 47.5251C93.7858 47.6438 92.2829 47.7624 90.8986 47.8811C89.554 47.9602 88.5059 48.0195 87.7544 48.059C86.2911 48.1777 84.7684 48.1777 83.1865 48.059C81.644 47.9404 80.1411 47.8217 78.6778 47.7031ZM77.076 44.7962C77.7088 44.3611 78.3614 43.8668 79.0337 43.3131C79.7061 42.7594 80.2993 42.1464 80.8135 41.474C81.3672 40.8017 81.8022 40.0898 82.1186 39.3383C82.4746 38.5869 82.6723 37.7959 82.7119 36.9653C82.3559 36.1743 81.7824 35.6602 80.9914 35.4229C80.24 35.1461 79.3897 35.067 78.4405 35.1856C77.5309 35.3043 76.6014 35.5811 75.6522 36.0161C74.703 36.4512 73.8527 36.9653 73.1013 37.5586C72.3498 38.1518 71.7764 38.8044 71.3809 39.5163C71.0249 40.2282 70.9458 40.9203 71.1436 41.5927C71.3413 42.265 71.895 42.8978 72.8047 43.491C73.7539 44.0447 75.1776 44.4798 77.076 44.7962ZM116.053 36.1348C116.369 36.2534 116.745 36.3919 117.18 36.5501C117.615 36.6687 117.991 36.7676 118.307 36.8467C117.635 37.8354 116.943 38.8242 116.231 39.8129C115.558 40.8017 114.926 41.8497 114.332 42.9571C114.253 43.1153 114.214 43.1944 114.214 43.1944C116.428 41.2565 118.92 39.6152 121.689 38.2705C122.084 38.1123 122.46 37.9343 122.816 37.7366C123.172 37.5388 123.567 37.3806 124.002 37.262C124.951 37.0247 125.802 37.0247 126.553 37.262C127.344 37.4597 127.878 37.8948 128.155 38.5671C128.313 38.9231 128.432 39.2988 128.511 39.6943C128.63 40.0898 128.709 40.4655 128.748 40.8214C128.827 41.1774 128.906 41.5333 128.985 41.8893C129.104 42.2452 129.262 42.5814 129.46 42.8978C130.132 43.8074 131.082 44.4798 132.308 44.9148C133.573 45.3499 134.977 45.6267 136.52 45.7454C138.062 45.8245 139.664 45.8047 141.325 45.686C143.026 45.5674 144.667 45.3894 146.249 45.1521C147.87 44.8753 149.354 44.5984 150.698 44.3216C152.043 44.0052 153.131 43.7283 153.961 43.491C154.436 43.3328 154.792 43.3328 155.029 43.491C155.266 43.6097 155.385 43.8074 155.385 44.0843C155.385 44.3216 155.266 44.5984 155.029 44.9148C154.792 45.2312 154.455 45.4685 154.02 45.6267C152.794 46.1013 151.311 46.5561 149.571 46.9912C147.87 47.3867 146.071 47.7031 144.173 47.9404C142.314 48.1381 140.435 48.2172 138.537 48.1777C136.638 48.1381 134.859 47.9206 133.198 47.5251C131.576 47.1296 130.152 46.5364 128.926 45.7454C127.74 44.9544 126.889 43.9063 126.375 42.6012C126.177 42.0079 125.999 41.474 125.841 40.9994C125.723 40.4853 125.564 40.0898 125.367 39.8129C125.169 39.5361 124.872 39.4174 124.477 39.457C124.121 39.457 123.607 39.6745 122.934 40.1095C121.906 40.6237 120.917 41.1972 119.968 41.83C119.019 42.4232 118.09 43.0362 117.18 43.669C116.27 44.4205 115.44 45.1324 114.688 45.8047C113.937 46.4375 113.225 47.0901 112.553 47.7624C111.88 48.3952 111.228 49.0675 110.595 49.7794C109.962 50.4913 109.309 51.2626 108.637 52.0931C108.518 52.2908 108.38 52.4886 108.222 52.6863C108.064 52.8841 107.866 53.1016 107.629 53.3389C107.629 53.418 107.391 53.4971 106.917 53.5762C106.719 53.5367 106.501 53.4773 106.264 53.3982C105.987 53.2796 105.75 53.1609 105.552 53.0423C105.355 52.6072 105.434 52.1129 105.79 51.5592C106.106 50.9659 106.403 50.5309 106.679 50.254C107.391 49.1862 108.123 47.9997 108.874 46.6946C109.626 45.3499 110.397 44.025 111.188 42.7198C111.979 41.3751 112.77 40.1293 113.561 38.9824C114.392 37.7959 115.222 36.8467 116.053 36.1348ZM138.278 73.0347C137.882 72.7974 137.487 72.5601 137.091 72.3228C136.696 72.0855 136.34 71.8086 136.023 71.4922C136.221 69.9102 136.795 68.0909 137.744 66.0344C138.653 63.9778 139.781 61.8421 141.125 59.6273C142.47 57.4521 143.953 55.2768 145.575 53.1016C147.157 50.9264 148.699 48.9489 150.202 47.1692C151.705 45.3499 153.069 43.8074 154.295 42.5418C155.521 41.2763 156.451 40.4457 157.083 40.0502C157.795 40.0898 158.329 40.2875 158.685 40.6435C159.081 40.9994 159.219 41.5531 159.101 42.3045C158.507 42.5023 157.697 43.1153 156.668 44.1436C155.679 45.1324 154.592 46.3782 153.405 47.8811C152.219 49.3444 151.013 50.9462 149.787 52.6863C148.521 54.387 147.354 56.0481 146.286 57.6696C145.179 59.3307 144.23 60.8336 143.439 62.1783C142.608 63.523 142.035 64.5315 141.718 65.2038C142.035 65.2829 142.292 65.2236 142.49 65.0258C142.687 64.8676 142.885 64.6897 143.083 64.4919C144.388 63.0286 145.911 61.2884 147.651 59.2714C149.391 57.2543 151.25 55.178 153.227 53.0423C155.205 50.8671 157.281 48.7116 159.456 46.5759C161.671 44.4402 163.886 42.5023 166.101 40.7621C168.355 39.0219 170.57 37.5784 172.745 36.4314C174.96 35.2449 177.096 34.5528 179.152 34.3551C180.734 34.7506 181.802 35.3438 182.356 36.1348C182.909 36.9258 183.068 37.8157 182.83 38.8044C182.593 39.7931 182.039 40.8412 181.169 41.9486C180.299 43.0164 179.231 44.0447 177.966 45.0335C176.7 45.9827 175.296 46.8528 173.754 47.6438C172.251 48.3952 170.728 48.9687 169.186 49.3642C167.643 49.7201 166.16 49.8388 164.736 49.7201C163.352 49.6015 162.146 49.1466 161.118 48.3557C159.021 49.8585 157.044 51.6778 155.185 53.8135C153.326 55.9492 151.507 58.164 149.727 60.4579C147.908 62.7913 146.069 65.0654 144.21 67.2802C142.312 69.495 140.334 71.4131 138.278 73.0347ZM180.101 36.1348C178.717 36.2534 177.234 36.6687 175.652 37.3806C174.11 38.053 172.587 38.8637 171.084 39.8129C169.581 40.7621 168.157 41.7904 166.813 42.8978C165.468 44.0052 164.321 45.0533 163.372 46.042C162.7 46.7143 162.798 47.268 163.669 47.7031C164.42 47.624 165.389 47.446 166.575 47.1692C167.801 46.8528 169.087 46.4375 170.432 45.9233C171.776 45.4092 173.101 44.816 174.406 44.1436C175.751 43.4317 176.898 42.6605 177.847 41.83C178.836 40.9994 179.548 40.1095 179.983 39.1603C180.457 38.1716 180.497 37.1631 180.101 36.1348ZM205.785 47.7031C204.005 48.7709 202.246 49.819 200.505 50.8473C198.805 51.8756 196.946 52.7061 194.929 53.3389C192.912 53.9322 191.29 54.0113 190.064 53.5762C188.878 53.1016 188.067 52.3304 187.632 51.2626C187.157 50.1947 187.058 48.9489 187.335 47.5251C187.573 46.0618 188.146 44.6775 189.056 43.3724C189.491 42.7396 190.005 42.1464 190.598 41.5927C191.191 40.9994 191.844 40.4853 192.556 40.0502L194.336 41.7706C193.782 42.2452 193.208 42.8187 192.615 43.491C192.061 44.1634 191.567 44.8951 191.132 45.686C190.697 46.477 190.341 47.3076 190.064 48.1777C189.787 49.0082 189.689 49.8388 189.768 50.6693C190.598 51.0648 191.567 51.1835 192.675 51.0253C193.782 50.8275 194.889 50.5111 195.997 50.0761C197.144 49.6015 198.211 49.0675 199.2 48.4743C200.228 47.8415 201.079 47.268 201.751 46.7539C199.418 45.686 197.776 44.5391 196.827 43.3131C195.918 42.0475 195.502 40.8214 195.581 39.6349C195.7 38.4089 196.194 37.2817 197.065 36.2534C197.974 35.2252 199.062 34.3946 200.327 33.7618C201.633 33.129 203.017 32.7731 204.48 32.694C205.983 32.5753 207.367 32.8324 208.633 33.4652C210.215 34.2957 211.243 35.2054 211.718 36.1941C212.192 37.1433 212.311 38.1518 212.074 39.2197C211.836 40.248 211.342 41.296 210.591 42.3639C209.879 43.3922 209.147 44.3809 208.396 45.3301C210.927 45.3301 213.497 45.3103 216.108 45.2708C218.718 45.1917 221.328 45.073 223.939 44.9148C226.549 44.7171 229.139 44.4402 231.71 44.0843C234.281 43.7283 236.812 43.234 239.304 42.6012L239.007 44.5589C238.572 44.9544 237.781 45.3103 236.634 45.6267C235.487 45.9036 234.142 46.1804 232.6 46.4573C231.057 46.6946 229.396 46.9121 227.617 47.1098C225.876 47.268 224.176 47.4065 222.515 47.5251C220.893 47.6438 219.39 47.7624 218.006 47.8811C216.661 47.9602 215.613 48.0195 214.862 48.059C213.399 48.1777 211.876 48.1777 210.294 48.059C208.751 47.9404 207.249 47.8217 205.785 47.7031ZM204.183 44.7962C204.816 44.3611 205.469 43.8668 206.141 43.3131C206.814 42.7594 207.407 42.1464 207.921 41.474C208.475 40.8017 208.91 40.0898 209.226 39.3383C209.582 38.5869 209.78 37.7959 209.819 36.9653C209.463 36.1743 208.89 35.6602 208.099 35.4229C207.347 35.1461 206.497 35.067 205.548 35.1856C204.638 35.3043 203.709 35.5811 202.76 36.0161C201.81 36.4512 200.96 36.9653 200.209 37.5586C199.457 38.1518 198.884 38.8044 198.488 39.5163C198.132 40.2282 198.053 40.9203 198.251 41.5927C198.449 42.265 199.002 42.8978 199.912 43.491C200.861 44.0447 202.285 44.4798 204.183 44.7962ZM243.16 36.1348C243.477 36.2534 243.852 36.3919 244.287 36.5501C244.722 36.6687 245.098 36.7676 245.414 36.8467C244.742 37.8354 244.05 38.8242 243.338 39.8129C242.666 40.8017 242.033 41.8497 241.44 42.9571C241.361 43.1153 241.321 43.1944 241.321 43.1944C243.536 41.2565 246.028 39.6152 248.796 38.2705C249.191 38.1123 249.567 37.9343 249.923 37.7366C250.279 37.5388 250.675 37.3806 251.11 37.262C252.059 37.0247 252.909 37.0247 253.661 37.262C254.452 37.4597 254.986 37.8948 255.262 38.5671C255.421 38.9231 255.539 39.2988 255.618 39.6943C255.737 40.0898 255.816 40.4655 255.856 40.8214C255.935 41.1774 256.014 41.5333 256.093 41.8893C256.212 42.2452 256.37 42.5814 256.567 42.8978C257.24 43.8074 258.189 44.4798 259.415 44.9148C260.681 45.3499 262.085 45.6267 263.627 45.7454C265.17 45.8245 266.771 45.8047 268.432 45.686C270.133 45.5674 271.774 45.3894 273.356 45.1521C274.978 44.8753 276.461 44.5984 277.806 44.3216C279.15 44.0052 280.238 43.7283 281.069 43.491C281.543 43.3328 281.899 43.3328 282.136 43.491C282.374 43.6097 282.492 43.8074 282.492 44.0843C282.492 44.3216 282.374 44.5984 282.136 44.9148C281.899 45.2312 281.563 45.4685 281.128 45.6267C279.902 46.1013 278.419 46.5561 276.679 46.9912C274.978 47.3867 273.178 47.7031 271.28 47.9404C269.421 48.1381 267.543 48.2172 265.644 48.1777C263.746 48.1381 261.966 47.9206 260.305 47.5251C258.683 47.1296 257.26 46.5364 256.034 45.7454C254.847 44.9544 253.997 43.9063 253.483 42.6012C253.285 42.0079 253.107 41.474 252.949 40.9994C252.83 40.4853 252.672 40.0898 252.474 39.8129C252.276 39.5361 251.98 39.4174 251.584 39.457C251.228 39.457 250.714 39.6745 250.042 40.1095C249.014 40.6237 248.025 41.1972 247.076 41.83C246.126 42.4232 245.197 43.0362 244.287 43.669C243.378 44.4205 242.547 45.1324 241.796 45.8047C241.044 46.4375 240.332 47.0901 239.66 47.7624C238.988 48.3952 238.335 49.0675 237.702 49.7794C237.069 50.4913 236.417 51.2626 235.745 52.0931C235.626 52.2908 235.488 52.4886 235.329 52.6863C235.171 52.8841 234.973 53.1016 234.736 53.3389C234.736 53.418 234.499 53.4971 234.024 53.5762C233.826 53.5367 233.609 53.4773 233.372 53.3982C233.095 53.2796 232.857 53.1609 232.66 53.0423C232.462 52.6072 232.541 52.1129 232.897 51.5592C233.213 50.9659 233.51 50.5309 233.787 50.254C234.499 49.1862 235.23 47.9997 235.982 46.6946C236.733 45.3499 237.505 44.025 238.296 42.7198C239.087 41.3751 239.878 40.1293 240.669 38.9824C241.499 37.7959 242.33 36.8467 243.16 36.1348ZM278.199 51.6185C277.922 51.3021 277.626 51.0055 277.309 50.7286C276.993 50.4122 276.736 50.0958 276.538 49.7794C276.301 49.4235 276.182 49.0675 276.182 48.7116C276.143 48.3161 276.281 47.8811 276.597 47.4065C277.112 46.6155 277.784 45.8442 278.614 45.0928C279.445 44.3018 280.374 43.5306 281.403 42.7791C282.787 41.7509 284.23 40.8214 285.733 39.9909C287.236 39.1603 288.561 38.4682 289.708 37.9145C290.657 37.4795 291.429 37.3411 292.022 37.4993C292.615 37.6179 293.149 38.1716 293.624 39.1603L293.327 40.1095C292.22 40.2282 291.171 40.505 290.183 40.9401C289.194 41.3356 288.245 41.83 287.335 42.4232C286.425 43.0164 285.536 43.6492 284.666 44.3216C283.795 44.9939 282.925 45.6465 282.055 46.2793C282.332 46.5957 282.945 46.5759 283.894 46.22C284.883 45.8245 285.951 45.3103 287.098 44.6775C288.245 44.0447 289.352 43.4119 290.42 42.7791C291.488 42.1464 292.239 41.7311 292.674 41.5333C293.426 41.2169 293.999 41.2169 294.395 41.5333C294.83 41.8102 295.245 42.2848 295.641 42.9571C295.561 43.6295 295.364 44.2425 295.047 44.7962C294.731 45.3499 294.395 45.9233 294.039 46.5166C293.722 47.0703 293.426 47.6438 293.149 48.237C292.912 48.7907 292.813 49.4037 292.852 50.0761C293.327 50.5111 293.861 50.7286 294.454 50.7286C295.087 50.6891 295.7 50.61 296.293 50.4913C301.593 49.463 306.813 48.2766 311.955 46.9319C317.096 45.5872 322.297 44.3414 327.557 43.1944C327.755 43.4713 327.933 43.7481 328.091 44.025C328.249 44.2623 328.427 44.5193 328.625 44.7962C327.874 45.1521 326.608 45.6069 324.828 46.1606C323.088 46.7143 321.071 47.3076 318.777 47.9404C316.483 48.5732 314.051 49.206 311.48 49.8388C308.949 50.4716 306.517 51.045 304.183 51.5592C301.85 52.0338 299.754 52.4293 297.895 52.7457C296.076 53.0621 294.751 53.2005 293.92 53.1609C292.813 53.1214 292.002 52.8445 291.488 52.3304C290.974 51.8163 290.657 51.1835 290.539 50.432C290.42 49.641 290.44 48.8302 290.598 47.9997C290.756 47.1296 290.934 46.3584 291.132 45.686C290.064 46.1606 288.996 46.7143 287.928 47.3471C286.9 47.9404 285.872 48.5336 284.844 49.1269C283.815 49.6806 282.747 50.1947 281.64 50.6693C280.533 51.1044 279.386 51.4208 278.199 51.6185ZM323.734 25.9903C323.853 26.0299 323.991 26.0694 324.149 26.109C324.268 26.1485 324.387 26.1485 324.505 26.109C326.839 25.7926 329.212 25.4168 331.624 24.9818C334.076 24.5072 336.429 23.993 338.684 23.4393C339.91 23.1625 340.938 22.4902 341.769 21.4223C342.678 20.2754 343.608 19.1087 344.557 17.9222C345.506 16.7357 346.455 15.569 347.404 14.422C348.116 13.5519 348.848 12.6818 349.599 11.8117C350.39 10.9416 351.201 10.1309 352.032 9.37943C352.625 9.33988 353.119 9.45853 353.515 9.73538C353.91 10.0122 354.088 10.4868 354.049 11.1592C352.546 12.7807 351.102 14.422 349.718 16.0831C348.373 17.7442 347.068 19.4646 345.803 21.2443C347.226 21.6003 348.907 21.7585 350.845 21.7189C352.783 21.6398 354.84 21.4816 357.015 21.2443C359.23 21.007 361.504 20.7302 363.837 20.4138C366.21 20.0974 368.504 19.8601 370.719 19.7019C372.934 19.5437 375.01 19.5239 376.948 19.6426C378.926 19.7217 380.646 20.0578 382.109 20.6511V22.1935C380.606 22.0749 378.787 22.0156 376.651 22.0156C374.555 21.976 372.301 22.0156 369.888 22.1342C367.476 22.2133 364.984 22.3517 362.414 22.5495C359.882 22.7472 357.411 22.9845 354.998 23.2614C352.585 23.5382 350.331 23.8546 348.235 24.2106C346.139 24.527 344.359 24.8829 342.896 25.2784C341.709 26.5835 340.404 28.1655 338.98 30.0244C337.596 31.8437 336.172 33.8409 334.709 36.0161C333.246 38.1518 331.763 40.3864 330.26 42.7198C328.757 45.0137 327.333 47.2878 325.988 49.5421C324.604 51.7569 323.319 53.8926 322.132 55.9492C320.906 58.0058 319.838 59.8251 318.929 61.407C318.573 62.0398 318.296 62.6726 318.098 63.3054C317.9 63.9382 318.019 64.5908 318.454 65.2631C317.544 66.6474 316.635 68.0316 315.725 69.4159C314.816 70.8397 313.906 72.2634 312.996 73.6872C312.719 73.6081 312.482 73.5488 312.284 73.5093C312.047 73.4697 311.849 73.4104 311.691 73.3313C311.493 73.2522 311.335 73.1335 311.217 72.9753C311.058 72.8567 310.92 72.6392 310.801 72.3228V71.6702C312.462 67.5966 314.361 63.5823 316.496 59.6273C318.593 55.7119 320.847 51.8558 323.259 48.059C325.632 44.2623 328.084 40.5248 330.616 36.8467C333.186 33.1686 335.757 29.5498 338.328 25.9903C337.616 25.9508 336.647 26.0299 335.421 26.2276C334.195 26.3858 332.83 26.6231 331.328 26.9395C329.825 27.2559 328.262 27.6118 326.641 28.0073C325.019 28.4028 323.457 28.7983 321.954 29.1938C320.451 29.5893 319.067 29.9848 317.802 30.3803C316.536 30.7363 315.508 31.0329 314.717 31.2702C314.203 31.4284 313.589 31.6261 312.878 31.8634C312.166 32.0612 311.533 32.1601 310.979 32.1601C309.753 32.1601 309.239 31.4877 309.437 30.143C311.335 28.9961 313.253 27.9678 315.191 27.0581C317.129 26.109 319.107 25.1598 321.124 24.2106L322.192 24.3885L323.734 25.9903ZM367.889 37.8552C367.731 38.4089 367.236 38.9626 366.406 39.5163C365.615 40.07 364.626 40.6039 363.44 41.1181C362.253 41.5927 360.968 42.0475 359.584 42.4825C358.199 42.878 356.835 43.234 355.49 43.5504C354.185 43.8668 352.979 44.1238 351.871 44.3216C350.804 44.4798 349.993 44.5589 349.439 44.5589C348.767 44.5589 348.114 44.5589 347.481 44.5589C346.849 44.5193 346.196 44.5193 345.524 44.5589C344.97 44.9939 344.574 45.5476 344.337 46.22C344.1 46.8528 343.882 47.4856 343.685 48.1184C343.961 48.3161 344.199 48.5336 344.397 48.7709C344.634 49.0082 344.911 49.1664 345.227 49.2455C346.414 49.5224 347.897 49.6608 349.676 49.6608C351.456 49.6212 353.394 49.5026 355.49 49.3048C357.586 49.0675 359.762 48.7709 362.016 48.415C364.27 48.059 366.465 47.6833 368.601 47.2878C370.737 46.8923 372.754 46.5166 374.652 46.1606C376.55 45.8047 378.172 45.5278 379.517 45.3301C381.336 45.0533 383.215 44.6578 385.152 44.1436C387.09 43.6295 388.969 43.2933 390.788 43.1351C391.223 43.0955 391.599 43.1549 391.915 43.3131C392.271 43.4317 392.489 43.7283 392.568 44.2029C392.093 44.4798 391.342 44.7764 390.314 45.0928C389.285 45.3697 388.119 45.6663 386.814 45.9827C385.508 46.2991 384.104 46.6155 382.602 46.9319C381.138 47.2087 379.714 47.4658 378.33 47.7031C376.946 47.9404 375.661 48.1777 374.474 48.415C373.327 48.6127 372.398 48.7709 371.686 48.8896C370.658 49.0873 369.412 49.3444 367.948 49.6608C366.485 49.9376 364.903 50.2343 363.202 50.5507C361.541 50.8275 359.801 51.1044 357.982 51.3812C356.202 51.6185 354.482 51.7965 352.821 51.9151C351.199 51.9942 349.676 51.9744 348.253 51.8558C346.868 51.7372 345.741 51.4603 344.871 51.0253C343.368 50.2738 342.399 49.3642 341.964 48.2963C341.49 47.1889 341.628 45.8838 342.379 44.3809C342.973 43.1549 343.981 42.0079 345.405 40.9401C346.829 39.8722 348.431 38.9428 350.21 38.1518C351.99 37.3213 353.849 36.6687 355.787 36.1941C357.764 35.68 359.584 35.4031 361.245 35.3636C362.945 35.2845 364.389 35.4427 365.575 35.8382C366.801 36.2337 367.573 36.906 367.889 37.8552ZM347.719 42.4232C348.826 42.4232 350.131 42.3243 351.634 42.1266C353.177 41.9288 354.719 41.6322 356.261 41.2367C357.804 40.8017 359.267 40.2875 360.651 39.6943C362.075 39.101 363.202 38.4287 364.033 37.6772C362.649 37.6772 361.225 37.7563 359.762 37.9145C358.298 38.0727 356.855 38.3496 355.431 38.7451C354.047 39.101 352.682 39.5954 351.337 40.2282C350.032 40.8214 348.826 41.5531 347.719 42.4232ZM400.95 52.2117C402.137 52.8445 403.402 53.24 404.747 53.3982C406.092 53.5564 407.456 53.596 408.841 53.5169C410.185 53.4378 411.53 53.2796 412.875 53.0423C414.219 52.805 415.524 52.627 416.79 52.5084C417.897 50.1749 419.064 47.7624 420.29 45.2708C421.556 42.7791 422.703 40.2875 423.731 37.7959C424.759 35.3043 425.59 32.8522 426.223 30.4396C426.895 28.0271 427.211 25.7332 427.172 23.558C427.686 23.3602 428.062 23.3998 428.299 23.6766C428.536 23.9139 428.695 24.2699 428.774 24.7445C428.892 25.1795 428.971 25.6541 429.011 26.1683C429.05 26.6824 429.149 27.1175 429.308 27.4734C429.703 26.6429 430.099 25.7332 430.494 24.7445C430.929 23.7557 431.364 22.767 431.799 21.7783C432.234 20.75 432.669 19.7612 433.104 18.812C433.539 17.8233 433.974 16.9334 434.409 16.1424C433.302 16.182 432.076 16.4984 430.731 17.0916C429.426 17.6453 428.081 18.377 426.697 19.2866C425.313 20.1963 423.929 21.2246 422.545 22.3715C421.2 23.5184 419.895 24.7049 418.629 25.931C417.403 27.1175 416.276 28.304 415.248 29.4905C414.219 30.6769 413.369 31.7448 412.697 32.694L410.798 31.1515C411.787 29.1345 413.211 27.157 415.07 25.2191C416.968 23.2811 419.163 21.4619 421.655 19.7612C424.146 18.0606 426.855 16.5182 429.782 15.1339C432.748 13.7497 435.794 12.6027 438.918 11.6931C440.263 11.2976 441.924 10.9812 443.901 10.7439C445.879 10.5066 447.995 10.388 450.249 10.388C452.503 10.388 454.797 10.5066 457.131 10.7439C459.504 10.9812 461.758 11.3767 463.894 11.9304C466.029 12.4841 467.948 13.2158 469.648 14.1254C471.349 15.035 472.674 16.1622 473.623 17.5069C474.572 18.8516 475.047 20.4138 475.047 22.1935C475.086 23.9337 474.473 25.9508 473.208 28.2446C472.1 30.143 470.538 32.0019 468.521 33.8211C466.504 35.6009 464.171 37.3213 461.521 38.9824C458.91 40.6039 456.043 42.1661 452.919 43.669C449.794 45.1324 446.591 46.4968 443.308 47.7624C440.026 49.028 436.723 50.1947 433.401 51.2626C430.118 52.2908 426.954 53.2005 423.909 53.9915C420.864 54.7429 418.036 55.3559 415.426 55.8305C412.855 56.3051 410.62 56.6215 408.722 56.7797C408.01 56.8588 407.199 56.8391 406.29 56.7204C405.38 56.6413 404.53 56.4436 403.739 56.1272C402.948 55.8108 402.295 55.3362 401.781 54.7034C401.227 54.0706 400.95 53.24 400.95 52.2117ZM420.112 52.0338C422.802 51.3219 425.649 50.5111 428.655 49.6015C431.661 48.6523 434.686 47.6438 437.732 46.5759C440.816 45.4685 443.862 44.282 446.868 43.0164C449.913 41.7509 452.78 40.3864 455.47 38.9231C458.199 37.4597 460.69 35.9173 462.945 34.2957C465.238 32.6742 467.176 30.9538 468.758 29.1345C470.578 27.0779 471.645 25.2191 471.962 23.558C472.278 21.8574 472.061 20.3545 471.309 19.0493C470.558 17.7442 469.352 16.6368 467.691 15.7272C466.069 14.8175 464.21 14.0858 462.114 13.5321C460.018 12.9389 457.803 12.5434 455.47 12.3457C453.136 12.1084 450.882 12.049 448.707 12.1677C446.571 12.2863 444.613 12.583 442.834 13.0576C441.054 13.5322 439.67 14.1649 438.681 14.9559C437.138 17.8431 435.596 20.8686 434.054 24.0326C432.511 27.157 430.969 30.321 429.426 33.5245C427.884 36.728 426.322 39.892 424.74 43.0164C423.197 46.1409 421.655 49.1466 420.112 52.0338ZM497.082 37.8552C496.924 38.4089 496.43 38.9626 495.599 39.5163C494.808 40.07 493.819 40.6039 492.633 41.1181C491.446 41.5927 490.161 42.0475 488.777 42.4825C487.392 42.878 486.028 43.234 484.683 43.5504C483.378 43.8668 482.172 44.1238 481.064 44.3216C479.997 44.4798 479.186 44.5589 478.632 44.5589C477.96 44.5589 477.307 44.5589 476.674 44.5589C476.042 44.5193 475.389 44.5193 474.717 44.5589C474.163 44.9939 473.768 45.5476 473.53 46.22C473.293 46.8528 473.075 47.4856 472.878 48.1184C473.155 48.3161 473.392 48.5336 473.59 48.7709C473.827 49.0082 474.104 49.1664 474.42 49.2455C475.607 49.5224 477.09 49.6608 478.869 49.6608C480.649 49.6212 482.587 49.5026 484.683 49.3048C486.779 49.0675 488.955 48.7709 491.209 48.415C493.463 48.059 495.658 47.6833 497.794 47.2878C499.93 46.8923 501.947 46.5166 503.845 46.1606C505.744 45.8047 507.365 45.5278 508.71 45.3301C510.529 45.0533 512.408 44.6578 514.346 44.1436C516.283 43.6295 518.162 43.2933 519.981 43.1351C520.416 43.0955 520.792 43.1549 521.109 43.3131C521.465 43.4317 521.682 43.7283 521.761 44.2029C521.287 44.4798 520.535 44.7764 519.507 45.0928C518.479 45.3697 517.312 45.6663 516.007 45.9827C514.702 46.2991 513.297 46.6155 511.795 46.9319C510.331 47.2087 508.907 47.4658 507.523 47.7031C506.139 47.9404 504.854 48.1777 503.667 48.415C502.52 48.6127 501.591 48.7709 500.879 48.8896C499.851 49.0873 498.605 49.3444 497.141 49.6608C495.678 49.9376 494.096 50.2343 492.395 50.5507C490.734 50.8275 488.994 51.1044 487.175 51.3812C485.395 51.6185 483.675 51.7965 482.014 51.9151C480.392 51.9942 478.869 51.9744 477.446 51.8558C476.061 51.7372 474.934 51.4603 474.064 51.0253C472.561 50.2738 471.592 49.3642 471.157 48.2963C470.683 47.1889 470.821 45.8838 471.573 44.3809C472.166 43.1549 473.174 42.0079 474.598 40.9401C476.022 39.8722 477.624 38.9428 479.403 38.1518C481.183 37.3213 483.042 36.6687 484.98 36.1941C486.957 35.68 488.777 35.4031 490.438 35.3636C492.138 35.2845 493.582 35.4427 494.768 35.8382C495.995 36.2337 496.766 36.906 497.082 37.8552ZM476.912 42.4232C478.019 42.4232 479.324 42.3243 480.827 42.1266C482.37 41.9288 483.912 41.6322 485.455 41.2367C486.997 40.8017 488.46 40.2875 489.845 39.6943C491.268 39.101 492.395 38.4287 493.226 37.6772C491.842 37.6772 490.418 37.7563 488.955 37.9145C487.491 38.0727 486.048 38.3496 484.624 38.7451C483.24 39.101 481.875 39.5954 480.531 40.2282C479.225 40.8214 478.019 41.5531 476.912 42.4232ZM532.371 46.3386C533.004 46.1804 534.072 45.9233 535.575 45.5674C537.117 45.1719 538.858 44.7764 540.796 44.3809C542.733 43.9854 544.75 43.6295 546.847 43.3131C548.982 42.9571 550.96 42.7396 552.779 42.6605C554.598 42.5418 556.141 42.6012 557.406 42.8385C558.712 43.0758 559.522 43.5504 559.839 44.2623C558.059 44.3809 556.022 44.5589 553.728 44.7962C551.434 44.9939 549.081 45.2708 546.669 45.6267C544.296 45.9827 541.982 46.3979 539.728 46.8725C537.473 47.3471 535.516 47.9008 533.855 48.5336C533.261 51.1044 532.292 53.3191 530.948 55.178C529.603 57.0764 528.061 58.6583 526.32 59.9239C524.62 61.2291 522.82 62.2178 520.922 62.8902C519.063 63.6021 517.323 64.0371 515.701 64.1953C514.04 64.3535 512.616 64.2546 511.43 63.8987C510.204 63.5823 509.413 63.0484 509.057 62.2969C508.701 61.5455 508.859 60.5765 509.531 59.39C510.164 58.2431 511.529 56.9182 513.625 55.4153C515.761 53.9124 517.975 52.627 520.269 51.5592C522.563 50.4913 524.897 49.4235 527.27 48.3557C527.744 48.1579 528.219 47.9602 528.693 47.7624C529.168 47.5251 529.662 47.3076 530.176 47.1098C530.295 46.6748 530.157 46.3188 529.761 46.042C529.405 45.7651 528.891 45.5476 528.219 45.3894C527.586 45.1917 526.834 45.0533 525.964 44.9742C525.134 44.8951 524.323 44.8555 523.532 44.8555C522.741 44.816 522.029 44.7962 521.396 44.7962C520.803 44.7962 520.388 44.7962 520.151 44.7962C519.755 44.7566 519.478 44.6775 519.32 44.5589C519.162 44.4007 519.023 44.2227 518.905 44.025C518.786 43.7877 518.687 43.5306 518.608 43.2537C518.489 42.9769 518.292 42.7 518.015 42.4232C518.41 41.9486 519.221 41.3554 520.447 40.6435C521.673 39.892 523.057 39.1603 524.6 38.4485C526.182 37.7366 527.803 37.1038 529.465 36.5501C531.165 35.9964 532.668 35.6602 533.973 35.5416C535.081 35.4229 535.812 35.5811 536.168 36.0161C536.524 36.4512 536.821 37.0444 537.058 37.7959C536.03 37.6377 534.843 37.697 533.499 37.9739C532.193 38.2112 530.869 38.5671 529.524 39.0417C528.179 39.5163 526.894 40.0502 525.668 40.6435C524.442 41.1972 523.453 41.7113 522.702 42.1859C523.572 42.3045 524.461 42.4627 525.371 42.6605C526.281 42.8187 527.151 43.056 527.981 43.3724C528.812 43.6492 529.603 44.025 530.354 44.4996C531.106 44.9742 531.778 45.5872 532.371 46.3386ZM530.414 49.7201C529.781 49.9574 528.871 50.3331 527.685 50.8473C526.498 51.3219 525.213 51.8953 523.829 52.5677C522.444 53.2005 521.04 53.9124 519.617 54.7034C518.153 55.4548 516.848 56.2458 515.701 57.0764C514.515 57.9069 513.566 58.7374 512.854 59.568C512.142 60.4381 511.806 61.2489 511.845 62.0003C512.755 62.3958 513.823 62.4947 515.049 62.2969C516.275 62.1387 517.54 61.7432 518.845 61.1104C520.151 60.5172 521.436 59.7657 522.702 58.8561C524.007 57.986 525.213 57.017 526.32 55.9492C527.428 54.9209 528.357 53.8926 529.109 52.8643C529.9 51.7965 530.433 50.8077 530.71 49.8981L530.414 49.7201ZM564.558 37.2026C565.072 37.519 565.428 37.8948 565.626 38.3298C565.863 38.7649 565.765 39.2592 565.329 39.8129C564.934 40.2875 564.637 40.6632 564.44 40.9401C564.281 41.1774 564.123 41.4147 563.965 41.652C563.807 41.8893 563.609 42.1266 563.372 42.3639C563.174 42.6012 562.858 42.9176 562.423 43.3131C560.643 44.9346 559.496 46.2397 558.982 47.2285C558.507 48.1777 558.448 48.9291 558.804 49.4828C559.199 49.997 559.911 50.3134 560.939 50.432C561.968 50.5507 563.134 50.5704 564.44 50.4913C565.784 50.4122 567.149 50.254 568.533 50.0167C569.917 49.7794 571.163 49.5619 572.27 49.3642C574.446 48.9687 576.502 48.4941 578.44 47.9404C580.378 47.3867 582.356 46.8132 584.373 46.22C586.39 45.6267 588.525 45.0533 590.78 44.4996C593.034 43.9063 595.545 43.4119 598.314 43.0164L598.966 43.9656L598.611 44.7369C598.255 44.9346 597.899 45.073 597.543 45.1521C597.187 45.2312 596.831 45.3103 596.475 45.3894C592.362 46.4177 588.367 47.5449 584.491 48.7709C580.615 49.997 576.7 50.9857 572.745 51.7372C572.033 51.8558 571.064 52.0338 569.838 52.2711C568.652 52.4688 567.346 52.627 565.923 52.7457C564.538 52.8643 563.134 52.9236 561.711 52.9236C560.287 52.8841 559.041 52.7061 557.973 52.3897C557.182 52.1524 556.53 51.8163 556.016 51.3812C555.462 50.9462 555.126 50.3925 555.007 49.7201C554.849 49.0478 554.948 48.2568 555.304 47.3471C555.66 46.4375 556.332 45.4092 557.321 44.2623C558.705 42.6407 559.97 41.2565 561.117 40.1095C562.264 38.9626 563.411 37.9936 564.558 37.2026ZM573.872 31.2702C573.872 31.3888 573.635 31.6459 573.16 32.0414C572.686 32.3974 572.152 32.7928 571.559 33.2279C570.965 33.6629 570.392 34.0782 569.838 34.4737C569.284 34.8297 568.889 35.067 568.652 35.1856C568.256 34.6715 568.098 34.1178 568.177 33.5245C568.296 32.9313 568.533 32.3776 568.889 31.8634C569.245 31.3097 569.7 30.8351 570.253 30.4396C570.807 30.0441 571.341 29.7871 571.855 29.6684C572.369 29.5498 572.824 29.6091 573.22 29.8464C573.615 30.0837 573.833 30.5583 573.872 31.2702ZM616.108 37.8552C616.899 37.4202 617.67 37.0247 618.422 36.6687C619.173 36.2732 619.944 35.858 620.735 35.4229C621.052 35.7393 621.368 36.0557 621.684 36.3721C622.04 36.6489 622.377 36.9456 622.693 37.262C621.269 39.714 619.569 42.4825 617.591 45.5674C615.614 48.6127 613.458 51.6383 611.125 54.6441C608.831 57.6103 606.418 60.4183 603.887 63.0681C601.395 65.718 598.943 67.8536 596.531 69.4752C594.553 70.7803 592.517 71.7888 590.42 72.5007C588.324 73.2126 586.268 73.5093 584.251 73.3906C582.234 73.3115 580.315 72.7578 578.496 71.7295C576.637 70.7012 574.976 69.1192 573.513 66.9836C572.959 66.1926 572.682 65.4807 572.682 64.8479C572.682 64.2151 572.781 63.4439 572.979 62.5342C573.572 62.4551 574.007 62.5342 574.284 62.7715C574.561 63.0484 574.739 63.4636 574.818 64.0173C575.055 65.4016 575.57 66.5881 576.361 67.5768C577.152 68.5655 578.101 69.317 579.208 69.8311C580.276 70.3848 581.482 70.7012 582.827 70.7803C584.132 70.899 585.457 70.7803 586.802 70.4244C589.887 69.5543 592.774 68.0909 595.463 66.0344C598.113 63.9778 600.604 61.6443 602.938 59.0341C605.311 56.4633 607.526 53.774 609.582 50.9659C611.639 48.1184 613.577 45.4883 615.396 43.0758C615.001 42.8385 614.269 43.0164 613.201 43.6097C612.173 44.1634 610.966 44.8951 609.582 45.8047C608.198 46.7143 606.715 47.6438 605.133 48.593C603.59 49.5421 602.088 50.2738 600.624 50.788C599.161 51.3021 597.836 51.4603 596.65 51.2626C595.463 51.0648 594.553 50.2738 593.921 48.8896C593.881 48.0195 594.178 47.0901 594.81 46.1013C595.443 45.1126 596.274 44.1238 597.302 43.1351C598.33 42.1464 599.497 41.1972 600.802 40.2875C602.107 39.3383 603.413 38.488 604.718 37.7366C606.062 36.9851 607.328 36.3523 608.514 35.8382C609.74 35.324 610.769 34.9879 611.599 34.8297C612.193 34.711 612.825 34.711 613.498 34.8297C614.17 34.9483 614.743 35.1461 615.218 35.4229C615.732 35.6998 616.088 36.0557 616.286 36.4907C616.523 36.8862 616.464 37.3411 616.108 37.8552ZM606.023 40.3468C604.243 41.5333 602.582 42.8582 601.04 44.3216C599.497 45.7849 598.33 47.2087 597.539 48.593L597.836 48.7116C599.181 48.3557 600.565 47.8415 601.989 47.1692C603.452 46.4573 604.896 45.6663 606.319 44.7962C607.743 43.9261 609.108 43.0362 610.413 42.1266C611.757 41.1774 612.964 40.2875 614.032 39.457C613.913 38.4287 613.537 37.8157 612.904 37.6179C612.311 37.4202 611.599 37.4597 610.769 37.7366C609.978 38.0134 609.147 38.4287 608.277 38.9824C607.407 39.4965 606.656 39.9513 606.023 40.3468ZM687.656 43.7877L686.884 44.8555C684.511 45.7651 682.119 46.6352 679.706 47.4658C677.294 48.2963 674.921 48.9884 672.587 49.5421C670.293 50.0563 668.098 50.3925 666.002 50.5507C663.906 50.6693 661.988 50.4913 660.248 50.0167C658.508 49.5026 657.005 48.6325 655.739 47.4065C654.474 46.1804 653.505 44.4798 652.832 42.3045C652.358 40.7621 651.586 39.7734 650.519 39.3383C649.451 38.8637 648.244 38.7451 646.9 38.9824C645.555 39.2197 644.151 39.714 642.688 40.4655C641.224 41.1774 639.86 41.9091 638.594 42.6605C637.843 43.0955 636.854 43.8074 635.628 44.7962C634.402 45.7849 633.156 46.7934 631.891 47.8217C630.665 48.85 629.518 49.7794 628.45 50.61C627.342 51.4405 626.571 51.9349 626.136 52.0931C625.78 51.8953 625.424 51.6976 625.068 51.4999C624.712 51.3021 624.356 51.1044 624 50.9066C623.921 50.4716 624.119 49.8981 624.594 49.1862C625.029 48.4348 625.622 47.624 626.373 46.7539C627.085 45.8838 627.896 44.9742 628.806 44.025C629.715 43.0362 630.585 42.1068 631.416 41.2367C632.247 40.3271 632.998 39.4965 633.67 38.7451C634.343 37.9936 634.817 37.3806 635.094 36.906C636.162 36.7478 637.111 37.1038 637.942 37.9739C637.863 38.2112 637.704 38.4287 637.467 38.6264C637.23 38.8242 636.993 39.0219 636.755 39.2197C636.557 39.3779 636.38 39.5756 636.221 39.8129C636.103 40.0107 636.083 40.2677 636.162 40.5841C636.795 40.2677 637.606 39.8525 638.594 39.3383C639.623 38.8242 640.73 38.31 641.916 37.7959C643.103 37.2817 644.309 36.8467 645.535 36.4907C646.801 36.0952 647.987 35.8975 649.095 35.8975C650.242 35.858 651.27 36.0557 652.18 36.4907C653.089 36.9258 653.801 37.697 654.315 38.8044C654.632 39.5558 654.968 40.4062 655.324 41.3554C655.68 42.265 656.075 43.1746 656.51 44.0843C656.985 44.9544 657.539 45.7454 658.171 46.4573C658.804 47.1296 659.556 47.5844 660.426 47.8217C661.929 48.2568 663.807 48.3754 666.062 48.1777C668.316 47.9404 670.669 47.5449 673.121 46.9912C675.613 46.3979 678.045 45.7454 680.418 45.0335C682.791 44.3216 684.848 43.669 686.588 43.0758L687.656 43.7877ZM708.17 59.0934C707.498 58.777 707.043 58.3617 706.806 57.8476C706.529 57.3334 706.371 56.7995 706.331 56.2458C706.292 55.7317 706.312 55.2571 706.391 54.822C706.47 54.387 706.529 54.0904 706.569 53.9322C706.885 52.4293 707.478 50.6693 708.348 48.6523C709.218 46.6352 710.247 44.5193 711.433 42.3045C712.62 40.0502 713.925 37.7761 715.349 35.4822C716.772 33.1883 718.196 31.0131 719.62 28.9565C721.044 26.8999 722.428 25.0411 723.773 23.38C725.157 21.6794 726.383 20.3149 727.451 19.2866C727.925 19.6821 728.281 20.0183 728.519 20.2951C728.756 20.572 728.914 20.8093 728.993 21.007C729.072 21.1652 729.072 21.3037 728.993 21.4223C728.954 21.5014 728.914 21.5805 728.875 21.6596C727.846 22.6879 726.601 24.1512 725.137 26.0496C723.674 27.948 722.131 30.0837 720.51 32.4567C718.928 34.7901 717.346 37.262 715.764 39.8722C714.221 42.443 712.837 44.9544 711.611 47.4065C710.425 49.819 709.495 52.0535 708.823 54.1101C708.19 56.1667 707.973 57.8278 708.17 59.0934ZM746.527 50.1354C749.81 50.5704 752.934 50.5902 755.9 50.1947C758.906 49.7597 761.991 49.1269 765.155 48.2963C765.59 48.4941 765.926 48.7511 766.163 49.0675C766.44 49.3444 766.48 49.7597 766.282 50.3134C764.937 50.788 763.434 51.223 761.773 51.6185C760.152 52.014 758.471 52.3304 756.731 52.5677C755.03 52.7654 753.349 52.8643 751.688 52.8643C750.027 52.8643 748.504 52.6863 747.12 52.3304C746.448 52.1722 745.874 51.8953 745.4 51.4999C744.965 51.0648 744.549 50.5704 744.154 50.0167C744.035 48.9884 744.352 48.1381 745.103 47.4658C747.199 45.5278 749.454 43.669 751.866 41.8893C754.279 40.1095 756.632 38.2507 758.926 36.3128C761.22 34.3748 763.355 32.3183 765.333 30.143C767.31 27.9678 768.912 25.5157 770.138 22.7868C770.731 21.5212 770.949 20.5127 770.791 19.7612C770.632 19.0098 770.237 18.4759 769.604 18.1595C768.971 17.8431 768.161 17.7046 767.172 17.7442C766.223 17.7837 765.254 17.9419 764.265 18.2188C761.457 19.0493 758.985 20.3347 756.849 22.0749C754.714 23.8151 752.974 26.0101 751.629 28.6599C751.312 29.2136 751.134 29.8068 751.095 30.4396C751.055 31.0329 750.996 31.6459 750.917 32.2787C750.403 32.3578 750.007 32.2787 749.73 32.0414C749.493 31.7646 749.295 31.4086 749.137 30.9736C748.742 29.9453 748.821 28.7588 749.375 27.4141C749.928 26.0694 750.779 24.7247 751.925 23.38C753.112 22.0353 754.496 20.7895 756.078 19.6426C757.7 18.4561 759.361 17.4871 761.061 16.7357C762.802 15.9842 764.502 15.5492 766.163 15.4305C767.864 15.3119 769.367 15.6283 770.672 16.3797C771.7 17.0125 772.392 17.8233 772.748 18.812C773.144 19.8008 773.223 20.8686 772.986 22.0156C772.709 23.2811 772.214 24.5863 771.503 25.931C770.83 27.2361 769.98 28.561 768.952 29.9057C767.963 31.2109 766.855 32.4962 765.629 33.7618C764.443 35.0274 763.237 36.2534 762.011 37.4399C760.785 38.5869 759.559 39.6547 758.333 40.6435C757.146 41.6322 756.058 42.5023 755.07 43.2537C753.567 44.4007 752.084 45.5081 750.62 46.5759C749.197 47.6438 747.832 48.8302 746.527 50.1354ZM776.281 54.5254C775.569 54.2486 774.897 53.9717 774.264 53.6949C773.671 53.418 773.137 53.1016 772.662 52.7457C772.188 52.3502 771.792 51.8756 771.476 51.3219C771.199 50.7286 771.021 49.9772 770.942 49.0675C770.784 47.4856 770.902 45.6465 771.298 43.5504C771.733 41.4542 772.366 39.2988 773.196 37.084C774.027 34.8297 775.035 32.5753 776.222 30.321C777.408 28.0667 778.694 25.9903 780.078 24.0919C781.502 22.154 782.985 20.4929 784.527 19.1087C786.07 17.7244 787.632 16.7554 789.214 16.2018C790.321 15.8063 791.369 15.6876 792.358 15.8458C793.347 15.9645 794.217 16.3006 794.968 16.8543C795.759 17.3685 796.392 18.0804 796.867 18.99C797.381 19.8601 797.677 20.8686 797.756 22.0156C797.954 24.7049 797.598 27.2757 796.689 29.7277C796.214 31.0329 795.581 32.516 794.79 34.1771C794.039 35.8382 793.149 37.5388 792.121 39.279C791.092 41.0192 789.945 42.7396 788.68 44.4402C787.454 46.1409 786.168 47.7031 784.824 49.1269C783.479 50.5111 782.075 51.6976 780.612 52.6863C779.188 53.6355 777.744 54.2486 776.281 54.5254ZM774.383 52.0338C774.818 52.0338 775.272 52.0338 775.747 52.0338C776.261 51.9942 776.736 51.8756 777.171 51.6778C778.199 51.2032 779.346 50.3925 780.612 49.2455C781.877 48.0986 783.143 46.7737 784.408 45.2708C785.674 43.7679 786.9 42.1464 788.087 40.4062C789.313 38.6264 790.4 36.8862 791.349 35.1856C792.299 33.4454 793.09 31.8041 793.722 30.2617C794.355 28.7192 794.731 27.3745 794.85 26.2276C794.929 25.318 795.028 24.349 795.146 23.3207C795.304 22.2924 795.344 21.3234 795.265 20.4138C795.186 19.2669 794.77 18.555 794.019 18.2781C793.307 17.9617 792.477 17.9419 791.527 18.2188C791.013 18.377 790.558 18.5945 790.163 18.8714C789.767 19.1087 789.332 19.3064 788.858 19.4646C788.66 19.9392 788.502 20.4336 788.383 20.9477C788.265 21.4223 788.166 21.9167 788.087 22.4308H785.773C784.903 23.4591 784.033 24.4281 783.163 25.3377C782.293 26.2474 781.502 27.2757 780.79 28.4226C780.236 29.2927 779.603 30.3408 778.891 31.5668C778.219 32.7928 777.547 34.1178 776.874 35.5416C776.241 36.9653 775.648 38.4287 775.094 39.9316C774.541 41.4345 774.106 42.9176 773.789 44.3809C773.513 45.8442 773.394 47.2483 773.433 48.593C773.513 49.8981 773.829 51.045 774.383 52.0338ZM797.451 50.1354C800.734 50.5704 803.858 50.5902 806.824 50.1947C809.83 49.7597 812.915 49.1269 816.079 48.2963C816.514 48.4941 816.85 48.7511 817.087 49.0675C817.364 49.3444 817.404 49.7597 817.206 50.3134C815.861 50.788 814.359 51.223 812.697 51.6185C811.076 52.014 809.395 52.3304 807.655 52.5677C805.954 52.7654 804.273 52.8643 802.612 52.8643C800.951 52.8643 799.428 52.6863 798.044 52.3304C797.372 52.1722 796.798 51.8953 796.324 51.4999C795.889 51.0648 795.474 50.5704 795.078 50.0167C794.959 48.9884 795.276 48.1381 796.027 47.4658C798.123 45.5278 800.378 43.669 802.79 41.8893C805.203 40.1095 807.556 38.2507 809.85 36.3128C812.144 34.3748 814.279 32.3183 816.257 30.143C818.234 27.9678 819.836 25.5157 821.062 22.7868C821.655 21.5212 821.873 20.5127 821.715 19.7612C821.557 19.0098 821.161 18.4759 820.528 18.1595C819.895 17.8431 819.085 17.7046 818.096 17.7442C817.147 17.7837 816.178 17.9419 815.189 18.2188C812.381 19.0493 809.909 20.3347 807.773 22.0749C805.638 23.8151 803.898 26.0101 802.553 28.6599C802.237 29.2136 802.059 29.8068 802.019 30.4396C801.979 31.0329 801.92 31.6459 801.841 32.2787C801.327 32.3578 800.931 32.2787 800.655 32.0414C800.417 31.7646 800.219 31.4086 800.061 30.9736C799.666 29.9453 799.745 28.7588 800.299 27.4141C800.852 26.0694 801.703 24.7247 802.85 23.38C804.036 22.0353 805.42 20.7895 807.002 19.6426C808.624 18.4561 810.285 17.4871 811.986 16.7357C813.726 15.9842 815.426 15.5492 817.087 15.4305C818.788 15.3119 820.291 15.6283 821.596 16.3797C822.624 17.0125 823.317 17.8233 823.672 18.812C824.068 19.8008 824.147 20.8686 823.91 22.0156C823.633 23.2811 823.139 24.5863 822.427 25.931C821.754 27.2361 820.904 28.561 819.876 29.9057C818.887 31.2109 817.78 32.4962 816.554 33.7618C815.367 35.0274 814.161 36.2534 812.935 37.4399C811.709 38.5869 810.483 39.6547 809.257 40.6435C808.07 41.6322 806.982 42.5023 805.994 43.2537C804.491 44.4007 803.008 45.5081 801.544 46.5759C800.121 47.6438 798.756 48.8302 797.451 50.1354ZM823.29 50.1354C826.572 50.5704 829.697 50.5902 832.663 50.1947C835.669 49.7597 838.754 49.1269 841.918 48.2963C842.353 48.4941 842.689 48.7511 842.926 49.0675C843.203 49.3444 843.242 49.7597 843.045 50.3134C841.7 50.788 840.197 51.223 838.536 51.6185C836.915 52.014 835.234 52.3304 833.493 52.5677C831.793 52.7654 830.112 52.8643 828.451 52.8643C826.79 52.8643 825.267 52.6863 823.883 52.3304C823.211 52.1722 822.637 51.8953 822.162 51.4999C821.727 51.0648 821.312 50.5704 820.917 50.0167C820.798 48.9884 821.114 48.1381 821.866 47.4658C823.962 45.5278 826.216 43.669 828.629 41.8893C831.041 40.1095 833.395 38.2507 835.688 36.3128C837.982 34.3748 840.118 32.3183 842.096 30.143C844.073 27.9678 845.675 25.5157 846.901 22.7868C847.494 21.5212 847.712 20.5127 847.553 19.7612C847.395 19.0098 847 18.4759 846.367 18.1595C845.734 17.8431 844.923 17.7046 843.935 17.7442C842.985 17.7837 842.016 17.9419 841.028 18.2188C838.22 19.0493 835.748 20.3347 833.612 22.0749C831.476 23.8151 829.736 26.0101 828.392 28.6599C828.075 29.2136 827.897 29.8068 827.858 30.4396C827.818 31.0329 827.759 31.6459 827.68 32.2787C827.166 32.3578 826.77 32.2787 826.493 32.0414C826.256 31.7646 826.058 31.4086 825.9 30.9736C825.504 29.9453 825.584 28.7588 826.137 27.4141C826.691 26.0694 827.541 24.7247 828.688 23.38C829.875 22.0353 831.259 20.7895 832.841 19.6426C834.462 18.4561 836.124 17.4871 837.824 16.7357C839.564 15.9842 841.265 15.5492 842.926 15.4305C844.627 15.3119 846.13 15.6283 847.435 16.3797C848.463 17.0125 849.155 17.8233 849.511 18.812C849.907 19.8008 849.986 20.8686 849.748 22.0156C849.472 23.2811 848.977 24.5863 848.265 25.931C847.593 27.2361 846.743 28.561 845.714 29.9057C844.726 31.2109 843.618 32.4962 842.392 33.7618C841.206 35.0274 839.999 36.2534 838.773 37.4399C837.547 38.5869 836.321 39.6547 835.095 40.6435C833.909 41.6322 832.821 42.5023 831.832 43.2537C830.329 44.4007 828.846 45.5081 827.383 46.5759C825.959 47.6438 824.595 48.8302 823.29 50.1354Z" fill="black"/>
<path d="M126.712 149.659C246.546 133.63 533.614 106.381 723.212 125.616" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "Print Design / 2022": `<svg width="673" height="151" viewBox="0 0 673 151" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M26.1029 16.4984C23.4135 17.1312 20.8626 18.021 18.4501 19.168C16.0375 20.3149 13.7634 21.7783 11.6277 23.558C11.9441 23.6766 12.2605 23.736 12.5769 23.736C12.9329 23.6964 13.2493 23.7162 13.5261 23.7953C13.8425 23.8348 14.0996 23.9535 14.2973 24.1512C14.4951 24.3094 14.6137 24.6456 14.6533 25.1598C14.1787 25.4762 13.4668 25.7135 12.5176 25.8717C11.5684 25.9903 10.6785 26.0101 9.84799 25.931C9.057 25.8123 8.46375 25.5553 8.06826 25.1598C7.71231 24.7247 7.83096 24.0919 8.42421 23.2614C9.49205 21.7585 10.9554 20.394 12.8142 19.168C14.6731 17.9419 16.7692 16.8741 19.1026 15.9645C21.4361 15.0548 23.9672 14.3231 26.6962 13.7694C29.4251 13.1762 32.1936 12.7609 35.0016 12.5236C37.8096 12.2468 40.5979 12.1479 43.3664 12.227C46.1744 12.3061 48.8242 12.583 51.3158 13.0576C53.8075 13.4926 56.0816 14.1056 58.1382 14.8966C60.1947 15.6876 61.9152 16.6764 63.2994 17.8628C64.6836 19.0889 65.4746 20.5127 65.6724 22.1342C65.8701 23.7557 65.3362 25.2784 64.0706 26.7022C63.2796 27.6118 62.3502 28.4424 61.2824 29.1938C60.2541 29.9057 59.206 30.5583 58.1382 31.1515C54.3414 33.2872 50.4853 35.0472 46.5699 36.4314C42.694 37.7761 38.739 38.9033 34.705 39.8129C30.7105 40.683 26.6368 41.4147 22.4841 42.0079C18.371 42.5616 14.2182 43.0955 10.026 43.6097C8.64173 45.8245 7.27726 48.0393 5.93257 50.254C4.58789 52.4688 3.22342 54.6836 1.83918 56.8984C1.36459 56.8984 0.988863 56.7402 0.712016 56.4238C0.395618 56.1469 0.15832 55.791 0.000121327 55.3559C0.356068 54.3672 0.81089 53.3785 1.36459 52.3897C1.87873 51.3614 2.43243 50.3529 3.02567 49.3642C3.57937 48.3754 4.11329 47.4262 4.62743 46.5166C5.18113 45.5674 5.63595 44.638 5.9919 43.7283C5.7546 43.4119 5.37888 43.1746 4.86473 43.0164C4.39014 42.8187 3.91554 42.6209 3.44094 42.4232C2.96635 42.1859 2.57085 41.9288 2.25445 41.652C1.93806 41.3356 1.83918 40.9005 1.95783 40.3468C2.55108 40.2677 3.10477 40.2875 3.61892 40.4062C4.13306 40.5248 4.64721 40.6632 5.16136 40.8214C5.6755 40.9401 6.18965 41.0192 6.70379 41.0587C7.25749 41.0983 7.87051 40.9796 8.54285 40.7028C11.43 36.5501 14.3171 32.4962 17.2042 28.5413C20.1309 24.5467 23.0971 20.5324 26.1029 16.4984ZM28.5945 17.4476C27.4476 18.9505 26.1029 20.6709 24.5605 22.6088C23.0576 24.5072 21.5349 26.5044 19.9925 28.6006C18.4501 30.6572 17.0065 32.7138 15.6618 34.7703C14.3567 36.8269 13.3481 38.7253 12.6362 40.4655L13.5854 40.7028C15.6816 40.4259 18.1139 40.07 20.8824 39.6349C23.6508 39.1999 26.5577 38.666 29.6031 38.0332C32.6879 37.3608 35.8124 36.5896 38.9763 35.7195C42.1403 34.8494 45.1461 33.8805 47.9937 32.8126C50.8808 31.7448 53.5109 30.5781 55.8838 29.3125C58.2964 28.0469 60.2541 26.6626 61.757 25.1598C63.1017 23.8151 63.7147 22.6286 63.596 21.6003C63.4774 20.572 62.9632 19.6821 62.0536 18.9307C61.1439 18.1792 59.997 17.5662 58.6128 17.0916C57.2681 16.5775 56.0618 16.1622 54.994 15.8458C51.6322 14.9362 48.1321 14.4616 44.4935 14.422C40.855 14.3825 37.2955 14.5604 33.8151 14.9559C32.9055 15.035 31.976 15.1735 31.0269 15.3712C30.1172 15.5294 29.2076 15.7272 28.2979 15.9645L28.5945 17.4476ZM62.8396 36.1348C63.156 36.2534 63.5318 36.3919 63.9668 36.5501C64.4018 36.6687 64.7776 36.7676 65.094 36.8467C64.4216 37.8354 63.7295 38.8242 63.0176 39.8129C62.3453 40.8017 61.7125 41.8497 61.1192 42.9571C61.0401 43.1153 61.0006 43.1944 61.0006 43.1944C63.2154 41.2565 65.707 39.6152 68.4755 38.2705C68.871 38.1123 69.2467 37.9343 69.6026 37.7366C69.9586 37.5388 70.3541 37.3806 70.7891 37.262C71.7383 37.0247 72.5886 37.0247 73.3401 37.262C74.1311 37.4597 74.665 37.8948 74.9418 38.5671C75.1 38.9231 75.2187 39.2988 75.2978 39.6943C75.4164 40.0898 75.4955 40.4655 75.5351 40.8214C75.6142 41.1774 75.6933 41.5333 75.7724 41.8893C75.891 42.2452 76.0492 42.5814 76.247 42.8978C76.9193 43.8074 77.8685 44.4798 79.0946 44.9148C80.3601 45.3499 81.7642 45.6267 83.3066 45.7454C84.849 45.8245 86.4508 45.8047 88.1119 45.686C89.8125 45.5674 91.4538 45.3894 93.0358 45.1521C94.6574 44.8753 96.1405 44.5984 97.4852 44.3216C98.8298 44.0052 99.9175 43.7283 100.748 43.491C101.223 43.3328 101.579 43.3328 101.816 43.491C102.053 43.6097 102.172 43.8074 102.172 44.0843C102.172 44.3216 102.053 44.5984 101.816 44.9148C101.579 45.2312 101.242 45.4685 100.807 45.6267C99.5813 46.1013 98.0982 46.5561 96.358 46.9912C94.6574 47.3867 92.8578 47.7031 90.9595 47.9404C89.1006 48.1381 87.222 48.2172 85.3236 48.1777C83.4252 48.1381 81.6455 47.9206 79.9844 47.5251C78.3629 47.1296 76.9391 46.5364 75.7131 45.7454C74.5266 44.9544 73.6762 43.9063 73.1621 42.6012C72.9644 42.0079 72.7864 41.474 72.6282 40.9994C72.5095 40.4853 72.3513 40.0898 72.1536 39.8129C71.9558 39.5361 71.6592 39.4174 71.2637 39.457C70.9078 39.457 70.3936 39.6745 69.7213 40.1095C68.693 40.6237 67.7042 41.1972 66.755 41.83C65.8059 42.4232 64.8764 43.0362 63.9668 43.669C63.0572 44.4205 62.2266 45.1324 61.4752 45.8047C60.7237 46.4375 60.0118 47.0901 59.3395 47.7624C58.6671 48.3952 58.0146 49.0675 57.3818 49.7794C56.749 50.4913 56.0964 51.2626 55.4241 52.0931C55.3054 52.2908 55.167 52.4886 55.0088 52.6863C54.8506 52.8841 54.6528 53.1016 54.4155 53.3389C54.4155 53.418 54.1782 53.4971 53.7037 53.5762C53.5059 53.5367 53.2884 53.4773 53.0511 53.3982C52.7742 53.2796 52.5369 53.1609 52.3392 53.0423C52.1414 52.6072 52.2205 52.1129 52.5765 51.5592C52.8929 50.9659 53.1895 50.5309 53.4664 50.254C54.1782 49.1862 54.9099 47.9997 55.6614 46.6946C56.4128 45.3499 57.184 44.025 57.975 42.7198C58.766 41.3751 59.557 40.1293 60.348 38.9824C61.1785 37.7959 62.0091 36.8467 62.8396 36.1348ZM107.371 37.2026C107.885 37.519 108.241 37.8948 108.438 38.3298C108.676 38.7649 108.577 39.2592 108.142 39.8129C107.746 40.2875 107.45 40.6632 107.252 40.9401C107.094 41.1774 106.936 41.4147 106.777 41.652C106.619 41.8893 106.421 42.1266 106.184 42.3639C105.986 42.6012 105.67 42.9176 105.235 43.3131C103.455 44.9346 102.308 46.2397 101.794 47.2285C101.319 48.1777 101.26 48.9291 101.616 49.4828C102.012 49.997 102.723 50.3134 103.752 50.432C104.78 50.5507 105.947 50.5704 107.252 50.4913C108.597 50.4122 109.961 50.254 111.345 50.0167C112.73 49.7794 113.975 49.5619 115.083 49.3642C117.258 48.9687 119.315 48.4941 121.253 47.9404C123.19 47.3867 125.168 46.8132 127.185 46.22C129.202 45.6267 131.338 45.0533 133.592 44.4996C135.846 43.9063 138.358 43.4119 141.126 43.0164L141.779 43.9656L141.423 44.7369C141.067 44.9346 140.711 45.073 140.355 45.1521C139.999 45.2312 139.643 45.3103 139.287 45.3894C135.174 46.4177 131.179 47.5449 127.304 48.7709C123.428 49.997 119.512 50.9857 115.557 51.7372C114.845 51.8558 113.876 52.0338 112.65 52.2711C111.464 52.4688 110.159 52.627 108.735 52.7457C107.351 52.8643 105.947 52.9236 104.523 52.9236C103.099 52.8841 101.853 52.7061 100.786 52.3897C99.9946 52.1524 99.342 51.8163 98.8278 51.3812C98.2741 50.9462 97.938 50.3925 97.8193 49.7201C97.6611 49.0478 97.76 48.2568 98.1159 47.3471C98.4719 46.4375 99.1442 45.4092 100.133 44.2623C101.517 42.6407 102.783 41.2565 103.93 40.1095C105.077 38.9626 106.224 37.9936 107.371 37.2026ZM116.685 31.2702C116.685 31.3888 116.447 31.6459 115.973 32.0414C115.498 32.3974 114.964 32.7928 114.371 33.2279C113.778 33.6629 113.204 34.0782 112.65 34.4737C112.097 34.8297 111.701 35.067 111.464 35.1856C111.068 34.6715 110.91 34.1178 110.989 33.5245C111.108 32.9313 111.345 32.3776 111.701 31.8634C112.057 31.3097 112.512 30.8351 113.066 30.4396C113.619 30.0441 114.153 29.7871 114.667 29.6684C115.182 29.5498 115.636 29.6091 116.032 29.8464C116.427 30.0837 116.645 30.5583 116.685 31.2702ZM198.43 43.7877L197.659 44.8555C195.286 45.7651 192.894 46.6352 190.481 47.4658C188.068 48.2963 185.695 48.9884 183.362 49.5421C181.068 50.0563 178.873 50.3925 176.777 50.5507C174.681 50.6693 172.763 50.4913 171.023 50.0167C169.282 49.5026 167.779 48.6325 166.514 47.4065C165.248 46.1804 164.279 44.4798 163.607 42.3045C163.132 40.7621 162.361 39.7734 161.293 39.3383C160.225 38.8637 159.019 38.7451 157.675 38.9824C156.33 39.2197 154.926 39.714 153.462 40.4655C151.999 41.1774 150.635 41.9091 149.369 42.6605C148.618 43.0955 147.629 43.8074 146.403 44.7962C145.177 45.7849 143.931 46.7934 142.665 47.8217C141.439 48.85 140.292 49.7794 139.225 50.61C138.117 51.4405 137.346 51.9349 136.911 52.0931C136.555 51.8953 136.199 51.6976 135.843 51.4999C135.487 51.3021 135.131 51.1044 134.775 50.9066C134.696 50.4716 134.894 49.8981 135.368 49.1862C135.804 48.4348 136.397 47.624 137.148 46.7539C137.86 45.8838 138.671 44.9742 139.581 44.025C140.49 43.0362 141.36 42.1068 142.191 41.2367C143.021 40.3271 143.773 39.4965 144.445 38.7451C145.117 37.9936 145.592 37.3806 145.869 36.906C146.937 36.7478 147.886 37.1038 148.717 37.9739C148.637 38.2112 148.479 38.4287 148.242 38.6264C148.005 38.8242 147.767 39.0219 147.53 39.2197C147.332 39.3779 147.154 39.5756 146.996 39.8129C146.877 40.0107 146.858 40.2677 146.937 40.5841C147.57 40.2677 148.38 39.8525 149.369 39.3383C150.397 38.8242 151.505 38.31 152.691 37.7959C153.878 37.2817 155.084 36.8467 156.31 36.4907C157.576 36.0952 158.762 35.8975 159.87 35.8975C161.016 35.858 162.045 36.0557 162.954 36.4907C163.864 36.9258 164.576 37.697 165.09 38.8044C165.406 39.5558 165.743 40.4062 166.099 41.3554C166.455 42.265 166.85 43.1746 167.285 44.0843C167.76 44.9544 168.313 45.7454 168.946 46.4573C169.579 47.1296 170.33 47.5844 171.201 47.8217C172.703 48.2568 174.582 48.3754 176.836 48.1777C179.091 47.9404 181.444 47.5449 183.896 46.9912C186.388 46.3979 188.82 45.7454 191.193 45.0335C193.566 44.3216 195.622 43.669 197.363 43.0758L198.43 43.7877ZM193.469 25.9903C193.587 26.0299 193.726 26.0694 193.884 26.109C194.002 26.1485 194.121 26.1485 194.24 26.109C196.573 25.7926 198.946 25.4168 201.359 24.9818C203.811 24.5072 206.164 23.993 208.418 23.4393C209.644 23.1625 210.673 22.4902 211.503 21.4223C212.413 20.2754 213.342 19.1087 214.291 17.9222C215.241 16.7357 216.19 15.569 217.139 14.422C217.851 13.5519 218.583 12.6818 219.334 11.8117C220.125 10.9416 220.936 10.1309 221.766 9.37943C222.36 9.33988 222.854 9.45853 223.249 9.73538C223.645 10.0122 223.823 10.4868 223.783 11.1592C222.28 12.7807 220.837 14.422 219.453 16.0831C218.108 17.7442 216.803 19.4646 215.537 21.2443C216.961 21.6003 218.642 21.7585 220.58 21.7189C222.518 21.6398 224.574 21.4816 226.75 21.2443C228.964 21.007 231.238 20.7302 233.572 20.4138C235.945 20.0974 238.239 19.8601 240.454 19.7019C242.668 19.5437 244.745 19.5239 246.683 19.6426C248.66 19.7217 250.381 20.0578 251.844 20.6511V22.1935C250.341 22.0749 248.522 22.0156 246.386 22.0156C244.29 21.976 242.036 22.0156 239.623 22.1342C237.21 22.2133 234.719 22.3517 232.148 22.5495C229.617 22.7472 227.145 22.9845 224.733 23.2614C222.32 23.5382 220.066 23.8546 217.97 24.2106C215.873 24.527 214.094 24.8829 212.63 25.2784C211.444 26.5835 210.139 28.1655 208.715 30.0244C207.331 31.8437 205.907 33.8409 204.444 36.0161C202.98 38.1518 201.497 40.3864 199.994 42.7198C198.491 45.0137 197.068 47.2878 195.723 49.5421C194.339 51.7569 193.053 53.8926 191.867 55.9492C190.641 58.0058 189.573 59.8251 188.663 61.407C188.307 62.0398 188.03 62.6726 187.833 63.3054C187.635 63.9382 187.754 64.5908 188.189 65.2631C187.279 66.6474 186.369 68.0316 185.46 69.4159C184.55 70.8397 183.64 72.2634 182.731 73.6872C182.454 73.6081 182.217 73.5488 182.019 73.5093C181.782 73.4697 181.584 73.4104 181.426 73.3313C181.228 73.2522 181.07 73.1335 180.951 72.9753C180.793 72.8567 180.654 72.6392 180.536 72.3228V71.6702C182.197 67.5966 184.095 63.5823 186.231 59.6273C188.327 55.7119 190.581 51.8558 192.994 48.059C195.367 44.2623 197.819 40.5248 200.35 36.8467C202.921 33.1686 205.492 29.5498 208.062 25.9903C207.35 25.9508 206.382 26.0299 205.155 26.2276C203.929 26.3858 202.565 26.6231 201.062 26.9395C199.559 27.2559 197.997 27.6118 196.375 28.0073C194.754 28.4028 193.192 28.7983 191.689 29.1938C190.186 29.5893 188.802 29.9848 187.536 30.3803C186.27 30.7363 185.242 31.0329 184.451 31.2702C183.937 31.4284 183.324 31.6261 182.612 31.8634C181.9 32.0612 181.267 32.1601 180.714 32.1601C179.488 32.1601 178.974 31.4877 179.171 30.143C181.07 28.9961 182.988 27.9678 184.926 27.0581C186.864 26.109 188.841 25.1598 190.858 24.2106L191.926 24.3885L193.469 25.9903ZM223.353 52.2117C224.539 52.8445 225.805 53.24 227.15 53.3982C228.494 53.5564 229.859 53.596 231.243 53.5169C232.588 53.4378 233.932 53.2796 235.277 53.0423C236.622 52.805 237.927 52.627 239.192 52.5084C240.3 50.1749 241.467 47.7624 242.693 45.2708C243.958 42.7791 245.105 40.2875 246.133 37.7959C247.162 35.3043 247.992 32.8522 248.625 30.4396C249.297 28.0271 249.614 25.7332 249.574 23.558C250.088 23.3602 250.464 23.3998 250.701 23.6766C250.939 23.9139 251.097 24.2699 251.176 24.7445C251.295 25.1795 251.374 25.6541 251.413 26.1683C251.453 26.6824 251.552 27.1175 251.71 27.4734C252.105 26.6429 252.501 25.7332 252.896 24.7445C253.331 23.7557 253.767 22.767 254.202 21.7783C254.637 20.75 255.072 19.7612 255.507 18.812C255.942 17.8233 256.377 16.9334 256.812 16.1424C255.704 16.182 254.478 16.4984 253.134 17.0916C251.829 17.6453 250.484 18.377 249.1 19.2866C247.715 20.1963 246.331 21.2246 244.947 22.3715C243.602 23.5184 242.297 24.7049 241.032 25.931C239.805 27.1175 238.678 28.304 237.65 29.4905C236.622 30.6769 235.771 31.7448 235.099 32.694L233.201 31.1515C234.189 29.1345 235.613 27.157 237.472 25.2191C239.37 23.2811 241.565 21.4619 244.057 19.7612C246.549 18.0606 249.258 16.5182 252.185 15.1339C255.151 13.7497 258.196 12.6027 261.321 11.6931C262.665 11.2976 264.326 10.9812 266.304 10.7439C268.281 10.5066 270.397 10.388 272.652 10.388C274.906 10.388 277.2 10.5066 279.533 10.7439C281.906 10.9812 284.16 11.3767 286.296 11.9304C288.432 12.4841 290.35 13.2158 292.051 14.1254C293.751 15.035 295.076 16.1622 296.025 17.5069C296.975 18.8516 297.449 20.4138 297.449 22.1935C297.489 23.9337 296.876 25.9508 295.61 28.2446C294.503 30.143 292.94 32.0019 290.923 33.8211C288.906 35.6009 286.573 37.3213 283.923 38.9824C281.313 40.6039 278.446 42.1661 275.321 43.669C272.197 45.1324 268.993 46.4968 265.711 47.7624C262.428 49.028 259.126 50.1947 255.803 51.2626C252.521 52.2908 249.357 53.2005 246.311 53.9915C243.266 54.7429 240.438 55.3559 237.828 55.8305C235.257 56.3051 233.023 56.6215 231.124 56.7797C230.412 56.8588 229.602 56.8391 228.692 56.7204C227.782 56.6413 226.932 56.4436 226.141 56.1272C225.35 55.8108 224.698 55.3362 224.183 54.7034C223.63 54.0706 223.353 53.24 223.353 52.2117ZM242.515 52.0338C245.204 51.3219 248.052 50.5111 251.057 49.6015C254.063 48.6523 257.089 47.6438 260.134 46.5759C263.219 45.4685 266.264 44.282 269.27 43.0164C272.315 41.7509 275.183 40.3864 277.872 38.9231C280.601 37.4597 283.093 35.9173 285.347 34.2957C287.641 32.6742 289.579 30.9538 291.161 29.1345C292.98 27.0779 294.048 25.2191 294.364 23.558C294.681 21.8574 294.463 20.3545 293.712 19.0493C292.96 17.7442 291.754 16.6368 290.093 15.7272C288.471 14.8175 286.613 14.0858 284.516 13.5321C282.42 12.9389 280.205 12.5434 277.872 12.3457C275.539 12.1084 273.284 12.049 271.109 12.1677C268.973 12.2863 267.016 12.583 265.236 13.0576C263.456 13.5322 262.072 14.1649 261.083 14.9559C259.541 17.8431 257.998 20.8686 256.456 24.0326C254.913 27.157 253.371 30.321 251.829 33.5245C250.286 36.728 248.724 39.892 247.142 43.0164C245.6 46.1409 244.057 49.1466 242.515 52.0338ZM319.484 37.8552C319.326 38.4089 318.832 38.9626 318.001 39.5163C317.21 40.07 316.222 40.6039 315.035 41.1181C313.849 41.5927 312.563 42.0475 311.179 42.4825C309.795 42.878 308.43 43.234 307.086 43.5504C305.781 43.8668 304.574 44.1238 303.467 44.3216C302.399 44.4798 301.588 44.5589 301.035 44.5589C300.362 44.5589 299.71 44.5589 299.077 44.5589C298.444 44.5193 297.791 44.5193 297.119 44.5589C296.565 44.9939 296.17 45.5476 295.933 46.22C295.695 46.8528 295.478 47.4856 295.28 48.1184C295.557 48.3161 295.794 48.5336 295.992 48.7709C296.229 49.0082 296.506 49.1664 296.823 49.2455C298.009 49.5224 299.492 49.6608 301.272 49.6608C303.052 49.6212 304.99 49.5026 307.086 49.3048C309.182 49.0675 311.357 48.7709 313.611 48.415C315.866 48.059 318.061 47.6833 320.196 47.2878C322.332 46.8923 324.349 46.5166 326.247 46.1606C328.146 45.8047 329.767 45.5278 331.112 45.3301C332.931 45.0533 334.81 44.6578 336.748 44.1436C338.686 43.6295 340.564 43.2933 342.384 43.1351C342.819 43.0955 343.195 43.1549 343.511 43.3131C343.867 43.4317 344.084 43.7283 344.164 44.2029C343.689 44.4798 342.937 44.7764 341.909 45.0928C340.881 45.3697 339.714 45.6663 338.409 45.9827C337.104 46.2991 335.7 46.6155 334.197 46.9319C332.734 47.2087 331.31 47.4658 329.926 47.7031C328.541 47.9404 327.256 48.1777 326.07 48.415C324.923 48.6127 323.993 48.7709 323.281 48.8896C322.253 49.0873 321.007 49.3444 319.544 49.6608C318.08 49.9376 316.498 50.2343 314.798 50.5507C313.137 50.8275 311.397 51.1044 309.577 51.3812C307.798 51.6185 306.077 51.7965 304.416 51.9151C302.795 51.9942 301.272 51.9744 299.848 51.8558C298.464 51.7372 297.337 51.4603 296.467 51.0253C294.964 50.2738 293.995 49.3642 293.56 48.2963C293.085 47.1889 293.224 45.8838 293.975 44.3809C294.568 43.1549 295.577 42.0079 297 40.9401C298.424 39.8722 300.026 38.9428 301.806 38.1518C303.586 37.3213 305.444 36.6687 307.382 36.1941C309.36 35.68 311.179 35.4031 312.84 35.3636C314.541 35.2845 315.984 35.4427 317.171 35.8382C318.397 36.2337 319.168 36.906 319.484 37.8552ZM299.314 42.4232C300.422 42.4232 301.727 42.3243 303.23 42.1266C304.772 41.9288 306.314 41.6322 307.857 41.2367C309.399 40.8017 310.863 40.2875 312.247 39.6943C313.671 39.101 314.798 38.4287 315.628 37.6772C314.244 37.6772 312.82 37.7563 311.357 37.9145C309.894 38.0727 308.45 38.3496 307.026 38.7451C305.642 39.101 304.278 39.5954 302.933 40.2282C301.628 40.8214 300.422 41.5531 299.314 42.4232ZM354.774 46.3386C355.407 46.1804 356.474 45.9233 357.977 45.5674C359.52 45.1719 361.26 44.7764 363.198 44.3809C365.136 43.9854 367.153 43.6295 369.249 43.3131C371.385 42.9571 373.362 42.7396 375.181 42.6605C377.001 42.5418 378.543 42.6012 379.809 42.8385C381.114 43.0758 381.925 43.5504 382.241 44.2623C380.461 44.3809 378.425 44.5589 376.131 44.7962C373.837 44.9939 371.484 45.2708 369.071 45.6267C366.698 45.9827 364.384 46.3979 362.13 46.8725C359.876 47.3471 357.918 47.9008 356.257 48.5336C355.664 51.1044 354.695 53.3191 353.35 55.178C352.005 57.0764 350.463 58.6583 348.723 59.9239C347.022 61.2291 345.223 62.2178 343.324 62.8902C341.465 63.6021 339.725 64.0371 338.104 64.1953C336.443 64.3535 335.019 64.2546 333.832 63.8987C332.606 63.5823 331.815 63.0484 331.459 62.2969C331.103 61.5455 331.262 60.5765 331.934 59.39C332.567 58.2431 333.931 56.9182 336.027 55.4153C338.163 53.9124 340.378 52.627 342.672 51.5592C344.965 50.4913 347.299 49.4235 349.672 48.3557C350.146 48.1579 350.621 47.9602 351.096 47.7624C351.57 47.5251 352.065 47.3076 352.579 47.1098C352.697 46.6748 352.559 46.3188 352.164 46.042C351.808 45.7651 351.293 45.5476 350.621 45.3894C349.988 45.1917 349.237 45.0533 348.367 44.9742C347.536 44.8951 346.725 44.8555 345.934 44.8555C345.143 44.816 344.432 44.7962 343.799 44.7962C343.206 44.7962 342.79 44.7962 342.553 44.7962C342.157 44.7566 341.881 44.6775 341.722 44.5589C341.564 44.4007 341.426 44.2227 341.307 44.025C341.188 43.7877 341.09 43.5306 341.011 43.2537C340.892 42.9769 340.694 42.7 340.417 42.4232C340.813 41.9486 341.624 41.3554 342.85 40.6435C344.076 39.892 345.46 39.1603 347.002 38.4485C348.584 37.7366 350.206 37.1038 351.867 36.5501C353.568 35.9964 355.07 35.6602 356.376 35.5416C357.483 35.4229 358.215 35.5811 358.571 36.0161C358.927 36.4512 359.223 37.0444 359.46 37.7959C358.432 37.6377 357.246 37.697 355.901 37.9739C354.596 38.2112 353.271 38.5671 351.926 39.0417C350.582 39.5163 349.296 40.0502 348.07 40.6435C346.844 41.1972 345.855 41.7113 345.104 42.1859C345.974 42.3045 346.864 42.4627 347.774 42.6605C348.683 42.8187 349.553 43.056 350.384 43.3724C351.214 43.6492 352.005 44.025 352.757 44.4996C353.508 44.9742 354.181 45.5872 354.774 46.3386ZM352.816 49.7201C352.183 49.9574 351.274 50.3331 350.087 50.8473C348.901 51.3219 347.615 51.8953 346.231 52.5677C344.847 53.2005 343.443 53.9124 342.019 54.7034C340.556 55.4548 339.251 56.2458 338.104 57.0764C336.917 57.9069 335.968 58.7374 335.256 59.568C334.544 60.4381 334.208 61.2489 334.248 62.0003C335.157 62.3958 336.225 62.4947 337.451 62.2969C338.677 62.1387 339.943 61.7432 341.248 61.1104C342.553 60.5172 343.838 59.7657 345.104 58.8561C346.409 57.986 347.615 57.017 348.723 55.9492C349.83 54.9209 350.76 53.8926 351.511 52.8643C352.302 51.7965 352.836 50.8077 353.113 49.8981L352.816 49.7201ZM386.961 37.2026C387.475 37.519 387.831 37.8948 388.028 38.3298C388.266 38.7649 388.167 39.2592 387.732 39.8129C387.336 40.2875 387.04 40.6632 386.842 40.9401C386.684 41.1774 386.526 41.4147 386.367 41.652C386.209 41.8893 386.011 42.1266 385.774 42.3639C385.576 42.6012 385.26 42.9176 384.825 43.3131C383.045 44.9346 381.898 46.2397 381.384 47.2285C380.909 48.1777 380.85 48.9291 381.206 49.4828C381.602 49.997 382.313 50.3134 383.342 50.432C384.37 50.5507 385.537 50.5704 386.842 50.4913C388.187 50.4122 389.551 50.254 390.935 50.0167C392.32 49.7794 393.565 49.5619 394.673 49.3642C396.848 48.9687 398.905 48.4941 400.843 47.9404C402.78 47.3867 404.758 46.8132 406.775 46.22C408.792 45.6267 410.928 45.0533 413.182 44.4996C415.436 43.9063 417.948 43.4119 420.716 43.0164L421.369 43.9656L421.013 44.7369C420.657 44.9346 420.301 45.073 419.945 45.1521C419.589 45.2312 419.233 45.3103 418.877 45.3894C414.764 46.4177 410.769 47.5449 406.894 48.7709C403.018 49.997 399.102 50.9857 395.147 51.7372C394.435 51.8558 393.467 52.0338 392.24 52.2711C391.054 52.4688 389.749 52.627 388.325 52.7457C386.941 52.8643 385.537 52.9236 384.113 52.9236C382.689 52.8841 381.443 52.7061 380.376 52.3897C379.585 52.1524 378.932 51.8163 378.418 51.3812C377.864 50.9462 377.528 50.3925 377.409 49.7201C377.251 49.0478 377.35 48.2568 377.706 47.3471C378.062 46.4375 378.734 45.4092 379.723 44.2623C381.107 42.6407 382.373 41.2565 383.52 40.1095C384.667 38.9626 385.814 37.9936 386.961 37.2026ZM396.275 31.2702C396.275 31.3888 396.037 31.6459 395.563 32.0414C395.088 32.3974 394.554 32.7928 393.961 33.2279C393.368 33.6629 392.794 34.0782 392.24 34.4737C391.687 34.8297 391.291 35.067 391.054 35.1856C390.658 34.6715 390.5 34.1178 390.579 33.5245C390.698 32.9313 390.935 32.3776 391.291 31.8634C391.647 31.3097 392.102 30.8351 392.656 30.4396C393.209 30.0441 393.743 29.7871 394.257 29.6684C394.772 29.5498 395.226 29.6091 395.622 29.8464C396.017 30.0837 396.235 30.5583 396.275 31.2702ZM438.51 37.8552C439.301 37.4202 440.073 37.0247 440.824 36.6687C441.575 36.2732 442.347 35.858 443.138 35.4229C443.454 35.7393 443.77 36.0557 444.087 36.3721C444.443 36.6489 444.779 36.9456 445.095 37.262C443.672 39.714 441.971 42.4825 439.993 45.5674C438.016 48.6127 435.861 51.6383 433.527 54.6441C431.233 57.6103 428.821 60.4183 426.29 63.0681C423.798 65.718 421.346 67.8536 418.933 69.4752C416.956 70.7803 414.919 71.7888 412.823 72.5007C410.727 73.2126 408.67 73.5093 406.653 73.3906C404.636 73.3115 402.718 72.7578 400.899 71.7295C399.04 70.7012 397.379 69.1192 395.915 66.9836C395.362 66.1926 395.085 65.4807 395.085 64.8479C395.085 64.2151 395.184 63.4439 395.381 62.5342C395.975 62.4551 396.41 62.5342 396.687 62.7715C396.963 63.0484 397.141 63.4636 397.22 64.0173C397.458 65.4016 397.972 66.5881 398.763 67.5768C399.554 68.5655 400.503 69.317 401.611 69.8311C402.678 70.3848 403.885 70.7012 405.229 70.7803C406.534 70.899 407.859 70.7803 409.204 70.4244C412.289 69.5543 415.176 68.0909 417.865 66.0344C420.515 63.9778 423.007 61.6443 425.34 59.0341C427.713 56.4633 429.928 53.774 431.985 50.9659C434.041 48.1184 435.979 45.4883 437.798 43.0758C437.403 42.8385 436.671 43.0164 435.603 43.6097C434.575 44.1634 433.369 44.8951 431.985 45.8047C430.6 46.7143 429.117 47.6438 427.535 48.593C425.993 49.5421 424.49 50.2738 423.027 50.788C421.563 51.3021 420.238 51.4603 419.052 51.2626C417.865 51.0648 416.956 50.2738 416.323 48.8896C416.283 48.0195 416.58 47.0901 417.213 46.1013C417.846 45.1126 418.676 44.1238 419.704 43.1351C420.733 42.1464 421.899 41.1972 423.205 40.2875C424.51 39.3383 425.815 38.488 427.12 37.7366C428.465 36.9851 429.73 36.3523 430.917 35.8382C432.143 35.324 433.171 34.9879 434.002 34.8297C434.595 34.711 435.228 34.711 435.9 34.8297C436.572 34.9483 437.146 35.1461 437.62 35.4229C438.135 35.6998 438.491 36.0557 438.688 36.4907C438.926 36.8862 438.866 37.3411 438.51 37.8552ZM428.425 40.3468C426.645 41.5333 424.984 42.8582 423.442 44.3216C421.899 45.7849 420.733 47.2087 419.942 48.593L420.238 48.7116C421.583 48.3557 422.967 47.8415 424.391 47.1692C425.854 46.4573 427.298 45.6663 428.722 44.7962C430.146 43.9261 431.51 43.0362 432.815 42.1266C434.16 41.1774 435.366 40.2875 436.434 39.457C436.315 38.4287 435.94 37.8157 435.307 37.6179C434.714 37.4202 434.002 37.4597 433.171 37.7366C432.38 38.0134 431.55 38.4287 430.68 38.9824C429.809 39.4965 429.058 39.9513 428.425 40.3468ZM510.058 43.7877L509.287 44.8555C506.914 45.7651 504.521 46.6352 502.109 47.4658C499.696 48.2963 497.323 48.9884 494.99 49.5421C492.696 50.0563 490.501 50.3925 488.405 50.5507C486.308 50.6693 484.39 50.4913 482.65 50.0167C480.91 49.5026 479.407 48.6325 478.141 47.4065C476.876 46.1804 475.907 44.4798 475.235 42.3045C474.76 40.7621 473.989 39.7734 472.921 39.3383C471.853 38.8637 470.647 38.7451 469.302 38.9824C467.957 39.2197 466.553 39.714 465.09 40.4655C463.627 41.1774 462.262 41.9091 460.997 42.6605C460.245 43.0955 459.256 43.8074 458.03 44.7962C456.804 45.7849 455.559 46.7934 454.293 47.8217C453.067 48.85 451.92 49.7794 450.852 50.61C449.745 51.4405 448.974 51.9349 448.539 52.0931C448.183 51.8953 447.827 51.6976 447.471 51.4999C447.115 51.3021 446.759 51.1044 446.403 50.9066C446.324 50.4716 446.521 49.8981 446.996 49.1862C447.431 48.4348 448.024 47.624 448.776 46.7539C449.488 45.8838 450.298 44.9742 451.208 44.025C452.118 43.0362 452.988 42.1068 453.818 41.2367C454.649 40.3271 455.4 39.4965 456.073 38.7451C456.745 37.9936 457.22 37.3806 457.497 36.906C458.564 36.7478 459.514 37.1038 460.344 37.9739C460.265 38.2112 460.107 38.4287 459.87 38.6264C459.632 38.8242 459.395 39.0219 459.158 39.2197C458.96 39.3779 458.782 39.5756 458.624 39.8129C458.505 40.0107 458.485 40.2677 458.564 40.5841C459.197 40.2677 460.008 39.8525 460.997 39.3383C462.025 38.8242 463.132 38.31 464.319 37.7959C465.505 37.2817 466.712 36.8467 467.938 36.4907C469.203 36.0952 470.39 35.8975 471.497 35.8975C472.644 35.858 473.672 36.0557 474.582 36.4907C475.492 36.9258 476.204 37.697 476.718 38.8044C477.034 39.5558 477.37 40.4062 477.726 41.3554C478.082 42.265 478.478 43.1746 478.913 44.0843C479.387 44.9544 479.941 45.7454 480.574 46.4573C481.207 47.1296 481.958 47.5844 482.828 47.8217C484.331 48.2568 486.21 48.3754 488.464 48.1777C490.718 47.9404 493.071 47.5449 495.524 46.9912C498.015 46.3979 500.447 45.7454 502.82 45.0335C505.193 44.3216 507.25 43.669 508.99 43.0758L510.058 43.7877ZM530.573 59.0934C529.9 58.777 529.446 58.3617 529.208 57.8476C528.931 57.3334 528.773 56.7995 528.734 56.2458C528.694 55.7317 528.714 55.2571 528.793 54.822C528.872 54.387 528.931 54.0904 528.971 53.9322C529.287 52.4293 529.881 50.6693 530.751 48.6523C531.621 46.6352 532.649 44.5193 533.836 42.3045C535.022 40.0502 536.327 37.7761 537.751 35.4822C539.175 33.1883 540.599 31.0131 542.022 28.9565C543.446 26.8999 544.83 25.0411 546.175 23.38C547.559 21.6794 548.785 20.3149 549.853 19.2866C550.328 19.6821 550.684 20.0183 550.921 20.2951C551.158 20.572 551.317 20.8093 551.396 21.007C551.475 21.1652 551.475 21.3037 551.396 21.4223C551.356 21.5014 551.317 21.5805 551.277 21.6596C550.249 22.6879 549.003 24.1512 547.54 26.0496C546.076 27.948 544.534 30.0837 542.912 32.4567C541.33 34.7901 539.748 37.262 538.166 39.8722C536.624 42.443 535.24 44.9544 534.014 47.4065C532.827 49.819 531.898 52.0535 531.225 54.1101C530.593 56.1667 530.375 57.8278 530.573 59.0934ZM568.929 50.1354C572.212 50.5704 575.336 50.5902 578.303 50.1947C581.308 49.7597 584.393 49.1269 587.557 48.2963C587.992 48.4941 588.328 48.7511 588.566 49.0675C588.843 49.3444 588.882 49.7597 588.684 50.3134C587.34 50.788 585.837 51.223 584.176 51.6185C582.554 52.014 580.873 52.3304 579.133 52.5677C577.433 52.7654 575.752 52.8643 574.091 52.8643C572.429 52.8643 570.907 52.6863 569.523 52.3304C568.85 52.1722 568.277 51.8953 567.802 51.4999C567.367 51.0648 566.952 50.5704 566.556 50.0167C566.438 48.9884 566.754 48.1381 567.506 47.4658C569.602 45.5278 571.856 43.669 574.269 41.8893C576.681 40.1095 579.034 38.2507 581.328 36.3128C583.622 34.3748 585.758 32.3183 587.735 30.143C589.713 27.9678 591.314 25.5157 592.541 22.7868C593.134 21.5212 593.351 20.5127 593.193 19.7612C593.035 19.0098 592.639 18.4759 592.007 18.1595C591.374 17.8431 590.563 17.7046 589.574 17.7442C588.625 17.7837 587.656 17.9419 586.667 18.2188C583.859 19.0493 581.388 20.3347 579.252 22.0749C577.116 23.8151 575.376 26.0101 574.031 28.6599C573.715 29.2136 573.537 29.8068 573.497 30.4396C573.458 31.0329 573.398 31.6459 573.319 32.2787C572.805 32.3578 572.41 32.2787 572.133 32.0414C571.896 31.7646 571.698 31.4086 571.54 30.9736C571.144 29.9453 571.223 28.7588 571.777 27.4141C572.331 26.0694 573.181 24.7247 574.328 23.38C575.514 22.0353 576.899 20.7895 578.481 19.6426C580.102 18.4561 581.763 17.4871 583.464 16.7357C585.204 15.9842 586.905 15.5492 588.566 15.4305C590.266 15.3119 591.769 15.6283 593.074 16.3797C594.103 17.0125 594.795 17.8233 595.151 18.812C595.546 19.8008 595.625 20.8686 595.388 22.0156C595.111 23.2811 594.617 24.5863 593.905 25.931C593.233 27.2361 592.382 28.561 591.354 29.9057C590.365 31.2109 589.258 32.4962 588.032 33.7618C586.845 35.0274 585.639 36.2534 584.413 37.4399C583.187 38.5869 581.961 39.6547 580.735 40.6435C579.548 41.6322 578.461 42.5023 577.472 43.2537C575.969 44.4007 574.486 45.5081 573.023 46.5759C571.599 47.6438 570.234 48.8302 568.929 50.1354ZM598.683 54.5254C597.971 54.2486 597.299 53.9717 596.666 53.6949C596.073 53.418 595.539 53.1016 595.065 52.7457C594.59 52.3502 594.194 51.8756 593.878 51.3219C593.601 50.7286 593.423 49.9772 593.344 49.0675C593.186 47.4856 593.305 45.6465 593.7 43.5504C594.135 41.4542 594.768 39.2988 595.598 37.084C596.429 34.8297 597.438 32.5753 598.624 30.321C599.81 28.0667 601.096 25.9903 602.48 24.0919C603.904 22.154 605.387 20.4929 606.929 19.1087C608.472 17.7244 610.034 16.7554 611.616 16.2018C612.723 15.8063 613.772 15.6876 614.76 15.8458C615.749 15.9645 616.619 16.3006 617.371 16.8543C618.162 17.3685 618.794 18.0804 619.269 18.99C619.783 19.8601 620.08 20.8686 620.159 22.0156C620.357 24.7049 620.001 27.2757 619.091 29.7277C618.616 31.0329 617.984 32.516 617.193 34.1771C616.441 35.8382 615.551 37.5388 614.523 39.279C613.495 41.0192 612.348 42.7396 611.082 44.4402C609.856 46.1409 608.571 47.7031 607.226 49.1269C605.881 50.5111 604.477 51.6976 603.014 52.6863C601.59 53.6355 600.147 54.2486 598.683 54.5254ZM596.785 52.0338C597.22 52.0338 597.675 52.0338 598.149 52.0338C598.664 51.9942 599.138 51.8756 599.573 51.6778C600.601 51.2032 601.748 50.3925 603.014 49.2455C604.28 48.0986 605.545 46.7737 606.811 45.2708C608.076 43.7679 609.302 42.1464 610.489 40.4062C611.715 38.6264 612.803 36.8862 613.752 35.1856C614.701 33.4454 615.492 31.8041 616.125 30.2617C616.758 28.7192 617.133 27.3745 617.252 26.2276C617.331 25.318 617.43 24.349 617.549 23.3207C617.707 22.2924 617.746 21.3234 617.667 20.4138C617.588 19.2669 617.173 18.555 616.421 18.2781C615.709 17.9617 614.879 17.9419 613.93 18.2188C613.416 18.377 612.961 18.5945 612.565 18.8714C612.17 19.1087 611.735 19.3064 611.26 19.4646C611.062 19.9392 610.904 20.4336 610.786 20.9477C610.667 21.4223 610.568 21.9167 610.489 22.4308H608.175C607.305 23.4591 606.435 24.4281 605.565 25.3377C604.695 26.2474 603.904 27.2757 603.192 28.4226C602.638 29.2927 602.006 30.3408 601.294 31.5668C600.621 32.7928 599.949 34.1178 599.277 35.5416C598.644 36.9653 598.051 38.4287 597.497 39.9316C596.943 41.4345 596.508 42.9176 596.192 44.3809C595.915 45.8442 595.796 47.2483 595.836 48.593C595.915 49.8981 596.231 51.045 596.785 52.0338ZM619.853 50.1354C623.136 50.5704 626.26 50.5902 629.227 50.1947C632.232 49.7597 635.317 49.1269 638.481 48.2963C638.916 48.4941 639.253 48.7511 639.49 49.0675C639.767 49.3444 639.806 49.7597 639.608 50.3134C638.264 50.788 636.761 51.223 635.1 51.6185C633.478 52.014 631.797 52.3304 630.057 52.5677C628.357 52.7654 626.676 52.8643 625.015 52.8643C623.354 52.8643 621.831 52.6863 620.447 52.3304C619.774 52.1722 619.201 51.8953 618.726 51.4999C618.291 51.0648 617.876 50.5704 617.48 50.0167C617.362 48.9884 617.678 48.1381 618.43 47.4658C620.526 45.5278 622.78 43.669 625.193 41.8893C627.605 40.1095 629.958 38.2507 632.252 36.3128C634.546 34.3748 636.682 32.3183 638.659 30.143C640.637 27.9678 642.239 25.5157 643.465 22.7868C644.058 21.5212 644.275 20.5127 644.117 19.7612C643.959 19.0098 643.563 18.4759 642.931 18.1595C642.298 17.8431 641.487 17.7046 640.498 17.7442C639.549 17.7837 638.58 17.9419 637.591 18.2188C634.783 19.0493 632.312 20.3347 630.176 22.0749C628.04 23.8151 626.3 26.0101 624.955 28.6599C624.639 29.2136 624.461 29.8068 624.421 30.4396C624.382 31.0329 624.323 31.6459 624.243 32.2787C623.729 32.3578 623.334 32.2787 623.057 32.0414C622.82 31.7646 622.622 31.4086 622.464 30.9736C622.068 29.9453 622.147 28.7588 622.701 27.4141C623.255 26.0694 624.105 24.7247 625.252 23.38C626.438 22.0353 627.823 20.7895 629.405 19.6426C631.026 18.4561 632.687 17.4871 634.388 16.7357C636.128 15.9842 637.829 15.5492 639.49 15.4305C641.19 15.3119 642.693 15.6283 643.999 16.3797C645.027 17.0125 645.719 17.8233 646.075 18.812C646.47 19.8008 646.549 20.8686 646.312 22.0156C646.035 23.2811 645.541 24.5863 644.829 25.931C644.157 27.2361 643.306 28.561 642.278 29.9057C641.289 31.2109 640.182 32.4962 638.956 33.7618C637.769 35.0274 636.563 36.2534 635.337 37.4399C634.111 38.5869 632.885 39.6547 631.659 40.6435C630.473 41.6322 629.385 42.5023 628.396 43.2537C626.893 44.4007 625.41 45.5081 623.947 46.5759C622.523 47.6438 621.159 48.8302 619.853 50.1354ZM645.692 50.1354C648.975 50.5704 652.099 50.5902 655.065 50.1947C658.071 49.7597 661.156 49.1269 664.32 48.2963C664.755 48.4941 665.091 48.7511 665.328 49.0675C665.605 49.3444 665.645 49.7597 665.447 50.3134C664.102 50.788 662.6 51.223 660.938 51.6185C659.317 52.014 657.636 52.3304 655.896 52.5677C654.195 52.7654 652.514 52.8643 650.853 52.8643C649.192 52.8643 647.67 52.6863 646.285 52.3304C645.613 52.1722 645.039 51.8953 644.565 51.4999C644.13 51.0648 643.715 50.5704 643.319 50.0167C643.2 48.9884 643.517 48.1381 644.268 47.4658C646.364 45.5278 648.619 43.669 651.031 41.8893C653.444 40.1095 655.797 38.2507 658.091 36.3128C660.385 34.3748 662.52 32.3183 664.498 30.143C666.475 27.9678 668.077 25.5157 669.303 22.7868C669.896 21.5212 670.114 20.5127 669.956 19.7612C669.798 19.0098 669.402 18.4759 668.769 18.1595C668.136 17.8431 667.326 17.7046 666.337 17.7442C665.388 17.7837 664.419 17.9419 663.43 18.2188C660.622 19.0493 658.15 20.3347 656.015 22.0749C653.879 23.8151 652.139 26.0101 650.794 28.6599C650.478 29.2136 650.3 29.8068 650.26 30.4396C650.22 31.0329 650.161 31.6459 650.082 32.2787C649.568 32.3578 649.172 32.2787 648.896 32.0414C648.658 31.7646 648.461 31.4086 648.302 30.9736C647.907 29.9453 647.986 28.7588 648.54 27.4141C649.093 26.0694 649.944 24.7247 651.091 23.38C652.277 22.0353 653.661 20.7895 655.243 19.6426C656.865 18.4561 658.526 17.4871 660.227 16.7357C661.967 15.9842 663.667 15.5492 665.328 15.4305C667.029 15.3119 668.532 15.6283 669.837 16.3797C670.865 17.0125 671.558 17.8233 671.913 18.812C672.309 19.8008 672.388 20.8686 672.151 22.0156C671.874 23.2811 671.38 24.5863 670.668 25.931C669.995 27.2361 669.145 28.561 668.117 29.9057C667.128 31.2109 666.021 32.4962 664.795 33.7618C663.608 35.0274 662.402 36.2534 661.176 37.4399C659.95 38.5869 658.724 39.6547 657.498 40.6435C656.311 41.6322 655.224 42.5023 654.235 43.2537C652.732 44.4007 651.249 45.5081 649.785 46.5759C648.362 47.6438 646.997 48.8302 645.692 50.1354Z" fill="black"/>
<path d="M39.3901 149.659C159.224 133.63 446.292 106.381 635.89 125.616" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "Mobile App / 2024": `<svg width="632" height="151" viewBox="0 0 632 151" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M77.6559 60.0426C76.3903 59.6075 75.4807 58.8363 74.927 57.7289C74.4128 56.6215 74.1558 55.2966 74.1558 53.7542C74.1953 52.1722 74.4326 50.432 74.8676 48.5336C75.3422 46.6352 75.9157 44.6973 76.5881 42.7198C77.3 40.7423 78.0514 38.7649 78.8424 36.7874C79.6729 34.8099 80.4442 32.9708 81.156 31.2702C81.8679 29.5695 82.481 28.0469 82.9951 26.7022C83.5488 25.3575 83.885 24.3292 84.0036 23.6173C83.8059 23.4591 83.5884 23.38 83.3511 23.38C83.1138 23.3405 82.8765 23.3602 82.6392 23.4393C80.8594 24.1512 78.8819 25.1202 76.7067 26.3463C74.5315 27.5723 72.2771 28.917 69.9437 30.3803C67.6498 31.8437 65.3164 33.3663 62.9434 34.9483C60.5704 36.4907 58.2766 37.9343 56.0618 39.279C53.8865 40.5841 51.8497 41.7311 49.9513 42.7198C48.053 43.669 46.4116 44.282 45.0274 44.5589C43.2872 44.9148 41.8239 44.8357 40.6374 44.3216C39.4904 43.8074 38.561 43.0362 37.8491 42.0079C37.1768 40.9401 36.7022 39.7338 36.4253 38.3891C36.1485 37.0049 36.0694 35.6207 36.188 34.2364C36.3067 32.9708 36.5835 31.4284 37.0186 29.6091C37.4932 27.7898 37.9678 25.9508 38.4424 24.0919C38.917 22.2331 39.3322 20.4929 39.6882 18.8714C40.0441 17.2498 40.2023 16.004 40.1628 15.1339C39.7277 14.8966 39.3718 14.8768 39.095 15.0746C38.8577 15.2328 38.5808 15.4305 38.2644 15.6678C37.1966 16.5379 36.1287 17.3289 35.0609 18.0408C33.993 18.7527 32.945 19.5635 31.9167 20.4731C29.4251 22.8066 26.7357 25.4366 23.8485 28.3633C20.9614 31.29 18.1534 34.3551 15.4245 37.5586C12.6955 40.7621 10.1644 44.0052 7.83092 47.2878C5.45794 50.5704 3.53978 53.7344 2.07644 56.7797L0.830627 56.4831L8.37465e-05 55.8899C8.37465e-05 55.5735 0.0594081 55.2966 0.178057 55.0593C4.01438 48.415 8.46372 42.0475 13.5261 35.9568C18.628 29.8662 24.0661 24.2106 29.8403 18.99C31.3432 17.6058 32.8461 16.4193 34.349 15.4305C35.8519 14.4418 37.4536 13.4135 39.1543 12.3457C40.4199 12.5039 41.3493 12.9982 41.9425 13.8288C42.5358 14.6593 42.7731 15.6678 42.6544 16.8543C42.5753 17.4871 42.338 18.6143 41.9425 20.2358C41.547 21.8178 41.112 23.6173 40.6374 25.6344C40.1628 27.6118 39.7475 29.6684 39.3916 31.8041C39.0356 33.9398 38.8972 35.858 38.9763 37.5586C39.0554 39.2197 39.4113 40.5446 40.0441 41.5333C40.6769 42.4825 41.7448 42.7989 43.2477 42.4825C44.9483 42.1266 46.9851 41.3158 49.3581 40.0502C51.7311 38.7451 54.1832 37.3015 56.7143 35.7195C59.2455 34.098 61.6778 32.4962 64.0113 30.9142C66.3842 29.2927 68.3815 27.9876 70.003 26.9988C71.7037 26.0101 73.4241 25.0609 75.1643 24.1512C76.9045 23.2416 78.6644 22.3715 80.4441 21.541C81.0769 21.2246 81.7888 21.007 82.5798 20.8884C83.4104 20.7697 84.1618 20.7895 84.8342 20.9477C85.5461 21.1059 86.0998 21.4421 86.4953 21.9562C86.9303 22.4704 87.0885 23.202 86.9698 24.1512C86.7721 25.3377 86.4557 26.5638 86.0207 27.8294C85.5856 29.0554 85.0912 30.3012 84.5375 31.5668C84.0234 32.7928 83.4697 34.0189 82.8765 35.2449C82.3228 36.471 81.8482 37.6575 81.4527 38.8044C80.8594 40.3864 80.2266 42.0673 79.5543 43.847C78.9215 45.6267 78.4073 47.446 78.0118 49.3048C77.6559 51.1241 77.4779 52.9236 77.4779 54.7034C77.5175 56.4436 77.9327 58.0651 78.7237 59.568L77.6559 60.0426ZM105.473 47.7031C103.693 48.7709 101.933 49.819 100.193 50.8473C98.4926 51.8756 96.6337 52.7061 94.6167 53.3389C92.5997 53.9322 90.9781 54.0113 89.7521 53.5762C88.5656 53.1016 87.7548 52.3304 87.3198 51.2626C86.8452 50.1947 86.7463 48.9489 87.0231 47.5251C87.2604 46.0618 87.8339 44.6775 88.7436 43.3724C89.1786 42.7396 89.6928 42.1464 90.286 41.5927C90.8792 40.9994 91.5318 40.4853 92.2437 40.0502L94.0234 41.7706C93.4697 42.2452 92.8963 42.8187 92.303 43.491C91.7493 44.1634 91.255 44.8951 90.8199 45.686C90.3849 46.477 90.0289 47.3076 89.7521 48.1777C89.4752 49.0082 89.3764 49.8388 89.4555 50.6693C90.286 51.0648 91.255 51.1835 92.3624 51.0253C93.4697 50.8275 94.5771 50.5111 95.6845 50.0761C96.8315 49.6015 97.8993 49.0675 98.8881 48.4743C99.9163 47.8415 100.767 47.268 101.439 46.7539C99.1056 45.686 97.4643 44.5391 96.5151 43.3131C95.6054 42.0475 95.1902 40.8214 95.2693 39.6349C95.3879 38.4089 95.8823 37.2817 96.7524 36.2534C97.662 35.2252 98.7496 34.3946 100.015 33.7618C101.32 33.129 102.705 32.7731 104.168 32.694C105.671 32.5753 107.055 32.8324 108.321 33.4652C109.903 34.2957 110.931 35.2054 111.406 36.1941C111.88 37.1433 111.999 38.1518 111.761 39.2197C111.524 40.248 111.03 41.296 110.278 42.3639C109.566 43.3922 108.835 44.3809 108.083 45.3301C110.615 45.3301 113.185 45.3103 115.796 45.2708C118.406 45.1917 121.016 45.073 123.626 44.9148C126.237 44.7171 128.827 44.4402 131.398 44.0843C133.969 43.7283 136.5 43.234 138.991 42.6012L138.695 44.5589C138.26 44.9544 137.469 45.3103 136.322 45.6267C135.175 45.9036 133.83 46.1804 132.288 46.4573C130.745 46.6946 129.084 46.9121 127.305 47.1098C125.564 47.268 123.864 47.4065 122.203 47.5251C120.581 47.6438 119.078 47.7624 117.694 47.8811C116.349 47.9602 115.301 48.0195 114.55 48.059C113.086 48.1777 111.564 48.1777 109.982 48.059C108.439 47.9404 106.936 47.8217 105.473 47.7031ZM103.871 44.7962C104.504 44.3611 105.157 43.8668 105.829 43.3131C106.501 42.7594 107.095 42.1464 107.609 41.474C108.162 40.8017 108.598 40.0898 108.914 39.3383C109.27 38.5869 109.468 37.7959 109.507 36.9653C109.151 36.1743 108.578 35.6602 107.787 35.4229C107.035 35.1461 106.185 35.067 105.236 35.1856C104.326 35.3043 103.397 35.5811 102.448 36.0161C101.498 36.4512 100.648 36.9653 99.8966 37.5586C99.1451 38.1518 98.5717 38.8044 98.1762 39.5163C97.8202 40.2282 97.7411 40.9203 97.9389 41.5927C98.1366 42.265 98.6903 42.8978 99.6 43.491C100.549 44.0447 101.973 44.4798 103.871 44.7962ZM140.297 45.3301C141.167 44.5787 142.235 43.7283 143.501 42.7791C144.806 41.7904 146.21 40.8017 147.713 39.8129C149.216 38.8242 150.778 37.875 152.399 36.9653C154.06 36.0161 155.682 35.1856 157.264 34.4737C158.846 33.7618 160.369 33.2081 161.832 32.8126C163.335 32.4171 164.679 32.2589 165.866 32.338C166.38 32.3776 166.874 32.5358 167.349 32.8126C167.863 33.0895 168.259 33.4256 168.536 33.8211C168.812 34.2166 168.971 34.6715 169.01 35.1856C169.05 35.6998 168.891 36.2139 168.536 36.728C168.219 37.1631 167.824 37.6377 167.349 38.1518C166.874 38.6264 166.36 39.1208 165.807 39.6349C165.253 40.1095 164.699 40.5644 164.146 40.9994C163.592 41.4345 163.097 41.83 162.662 42.1859C163.532 42.265 164.363 42.265 165.154 42.1859C165.945 42.1068 166.756 42.0277 167.586 41.9486C169.841 41.7113 171.996 41.5333 174.053 41.4147C176.109 41.296 178.146 41.2367 180.163 41.2367C182.18 41.2367 184.217 41.296 186.274 41.4147C188.33 41.5333 190.486 41.7113 192.74 41.9486C193.294 42.0277 193.729 42.2452 194.045 42.6012C194.401 42.9571 194.737 43.3526 195.054 43.7877L194.104 44.0843C190.782 43.9261 187.559 43.7877 184.434 43.669C181.31 43.5504 178.205 43.5504 175.121 43.669C172.075 43.7481 168.99 43.9656 165.866 44.3216C162.781 44.6775 159.617 45.2312 156.374 45.9827C155.267 46.22 153.942 46.655 152.399 47.2878C150.857 47.9206 149.275 48.5336 147.653 49.1269C146.032 49.6806 144.47 50.1156 142.967 50.432C141.464 50.7484 140.218 50.7286 139.229 50.3727C138.478 50.9264 137.786 51.5394 137.153 52.2117C136.48 52.8841 135.828 53.5564 135.195 54.2288C134.523 54.9011 133.85 55.5537 133.178 56.1865C132.506 56.8588 131.794 57.4719 131.042 58.0256C130.726 57.8278 130.41 57.6103 130.093 57.373C129.777 57.1357 129.46 56.9182 129.144 56.7204C129.184 56.0481 129.579 55.0198 130.331 53.6355C131.082 52.2513 132.09 50.6298 133.356 48.7709C134.582 46.9121 136.006 44.8951 137.627 42.7198C139.249 40.505 140.93 38.2903 142.67 36.0755C144.41 33.8607 146.15 31.6855 147.891 29.5498C149.631 27.3745 151.233 25.3971 152.696 23.6173C154.199 21.8376 155.504 20.3149 156.611 19.0493C157.719 17.7442 158.529 16.8345 159.044 16.3204C159.716 15.6481 160.428 14.9955 161.179 14.3627C161.931 13.7299 162.682 13.0971 163.434 12.4643C163.948 11.9897 164.422 11.7326 164.857 11.6931C165.332 11.614 165.747 11.6733 166.103 11.8711C166.499 12.0293 166.855 12.3259 167.171 12.7609C167.487 13.1564 167.784 13.5915 168.061 14.0661C167.507 14.2638 166.954 14.4418 166.4 14.6C165.886 14.7186 165.372 14.9362 164.857 15.2526C163.829 15.8854 162.623 16.8939 161.239 18.2781C159.854 19.6228 158.391 21.185 156.849 22.9648C155.346 24.7049 153.783 26.6033 152.162 28.6599C150.54 30.6769 148.998 32.6544 147.535 34.5924C146.111 36.4907 144.786 38.2903 143.56 39.9909C142.334 41.652 141.325 43.0362 140.534 44.1436C140.337 44.2623 140.218 44.4402 140.178 44.6775C140.139 44.9148 140.178 45.1324 140.297 45.3301ZM144.509 45.5674C146.289 45.4488 148.187 45.0928 150.204 44.4996C152.261 43.9063 154.258 43.1351 156.196 42.1859C158.174 41.2367 160.013 40.1491 161.713 38.9231C163.414 37.6575 164.818 36.3128 165.925 34.889C164.304 34.9681 162.504 35.3834 160.527 36.1348C158.549 36.8862 156.572 37.7959 154.594 38.8637C152.656 39.892 150.797 41.0192 149.018 42.2452C147.238 43.4317 145.735 44.5391 144.509 45.5674ZM199.487 37.2026C200.001 37.519 200.357 37.8948 200.555 38.3298C200.792 38.7649 200.693 39.2592 200.258 39.8129C199.863 40.2875 199.566 40.6632 199.369 40.9401C199.21 41.1774 199.052 41.4147 198.894 41.652C198.736 41.8893 198.538 42.1266 198.301 42.3639C198.103 42.6012 197.787 42.9176 197.351 43.3131C195.572 44.9346 194.425 46.2397 193.911 47.2285C193.436 48.1777 193.377 48.9291 193.733 49.4828C194.128 49.997 194.84 50.3134 195.868 50.432C196.897 50.5507 198.063 50.5704 199.369 50.4913C200.713 50.4122 202.078 50.254 203.462 50.0167C204.846 49.7794 206.092 49.5619 207.199 49.3642C209.375 48.9687 211.431 48.4941 213.369 47.9404C215.307 47.3867 217.285 46.8132 219.302 46.22C221.319 45.6267 223.454 45.0533 225.709 44.4996C227.963 43.9063 230.474 43.4119 233.243 43.0164L233.895 43.9656L233.539 44.7369C233.183 44.9346 232.828 45.073 232.472 45.1521C232.116 45.2312 231.76 45.3103 231.404 45.3894C227.291 46.4177 223.296 47.5449 219.42 48.7709C215.544 49.997 211.629 50.9857 207.674 51.7372C206.962 51.8558 205.993 52.0338 204.767 52.2711C203.581 52.4688 202.275 52.627 200.852 52.7457C199.467 52.8643 198.063 52.9236 196.64 52.9236C195.216 52.8841 193.97 52.7061 192.902 52.3897C192.111 52.1524 191.459 51.8163 190.944 51.3812C190.391 50.9462 190.055 50.3925 189.936 49.7201C189.778 49.0478 189.877 48.2568 190.233 47.3471C190.588 46.4375 191.261 45.4092 192.25 44.2623C193.634 42.6407 194.899 41.2565 196.046 40.1095C197.193 38.9626 198.34 37.9936 199.487 37.2026ZM208.801 31.2702C208.801 31.3888 208.564 31.6459 208.089 32.0414C207.615 32.3974 207.081 32.7928 206.487 33.2279C205.894 33.6629 205.321 34.0782 204.767 34.4737C204.213 34.8297 203.818 35.067 203.581 35.1856C203.185 34.6715 203.027 34.1178 203.106 33.5245C203.225 32.9313 203.462 32.3776 203.818 31.8634C204.174 31.3097 204.629 30.8351 205.182 30.4396C205.736 30.0441 206.27 29.7871 206.784 29.6684C207.298 29.5498 207.753 29.6091 208.149 29.8464C208.544 30.0837 208.762 30.5583 208.801 31.2702ZM251.334 19.9985C251.136 20.4336 250.899 20.8093 250.622 21.1257C249.791 22.1144 248.802 23.2614 247.655 24.5665C246.509 25.8321 245.322 27.1966 244.096 28.6599C242.909 30.1232 241.743 31.6657 240.596 33.2872C239.449 34.8692 238.44 36.471 237.57 38.0925C236.7 39.6745 236.008 41.2565 235.494 42.8385C235.019 44.3809 234.841 45.8245 234.96 47.1692C235.632 48.0788 236.641 48.7314 237.986 49.1269C239.37 49.4828 240.991 49.6608 242.85 49.6608C244.709 49.6212 246.726 49.4433 248.901 49.1269C251.116 48.8105 253.37 48.415 255.664 47.9404C257.958 47.4658 260.232 46.9516 262.487 46.3979C264.78 45.8047 266.916 45.2708 268.894 44.7962C270.911 44.282 272.73 43.8668 274.351 43.5504C275.973 43.1944 277.258 42.9769 278.208 42.8978L279.038 44.025L278.445 44.7962C276.349 45.5872 274.253 46.2793 272.156 46.8725C270.06 47.4658 267.944 47.9997 265.809 48.4743C263.673 48.9093 261.518 49.3246 259.342 49.7201C257.207 50.1156 255.051 50.5309 252.876 50.9659C251.69 51.2032 250.266 51.4405 248.605 51.6778C246.944 51.8756 245.243 51.9744 243.503 51.9744C241.802 51.9744 240.141 51.836 238.519 51.5592C236.898 51.2428 235.553 50.6891 234.485 49.8981C233.418 49.1071 232.725 48.0393 232.409 46.6946C232.053 45.3103 232.271 43.5504 233.062 41.4147C233.774 39.5558 234.723 37.5784 235.909 35.4822C237.135 33.3861 238.48 31.3097 239.943 29.2532C241.407 27.1966 242.929 25.2586 244.511 23.4393C246.133 21.6201 247.695 20.0579 249.198 18.7527L250.384 18.3968L251.334 19.9985ZM302.279 37.8552C302.121 38.4089 301.627 38.9626 300.796 39.5163C300.005 40.07 299.017 40.6039 297.83 41.1181C296.644 41.5927 295.358 42.0475 293.974 42.4825C292.59 42.878 291.225 43.234 289.881 43.5504C288.575 43.8668 287.369 44.1238 286.262 44.3216C285.194 44.4798 284.383 44.5589 283.829 44.5589C283.157 44.5589 282.505 44.5589 281.872 44.5589C281.239 44.5193 280.586 44.5193 279.914 44.5589C279.36 44.9939 278.965 45.5476 278.728 46.22C278.49 46.8528 278.273 47.4856 278.075 48.1184C278.352 48.3161 278.589 48.5336 278.787 48.7709C279.024 49.0082 279.301 49.1664 279.617 49.2455C280.804 49.5224 282.287 49.6608 284.067 49.6608C285.847 49.6212 287.784 49.5026 289.881 49.3048C291.977 49.0675 294.152 48.7709 296.406 48.415C298.661 48.059 300.856 47.6833 302.991 47.2878C305.127 46.8923 307.144 46.5166 309.042 46.1606C310.941 45.8047 312.562 45.5278 313.907 45.3301C315.726 45.0533 317.605 44.6578 319.543 44.1436C321.481 43.6295 323.359 43.2933 325.179 43.1351C325.614 43.0955 325.989 43.1549 326.306 43.3131C326.662 43.4317 326.879 43.7283 326.958 44.2029C326.484 44.4798 325.732 44.7764 324.704 45.0928C323.676 45.3697 322.509 45.6663 321.204 45.9827C319.899 46.2991 318.495 46.6155 316.992 46.9319C315.529 47.2087 314.105 47.4658 312.721 47.7031C311.336 47.9404 310.051 48.1777 308.864 48.415C307.718 48.6127 306.788 48.7709 306.076 48.8896C305.048 49.0873 303.802 49.3444 302.339 49.6608C300.875 49.9376 299.293 50.2343 297.593 50.5507C295.932 50.8275 294.192 51.1044 292.372 51.3812C290.592 51.6185 288.872 51.7965 287.211 51.9151C285.589 51.9942 284.067 51.9744 282.643 51.8558C281.259 51.7372 280.132 51.4603 279.261 51.0253C277.759 50.2738 276.79 49.3642 276.355 48.2963C275.88 47.1889 276.018 45.8838 276.77 44.3809C277.363 43.1549 278.372 42.0079 279.795 40.9401C281.219 39.8722 282.821 38.9428 284.601 38.1518C286.38 37.3213 288.239 36.6687 290.177 36.1941C292.155 35.68 293.974 35.4031 295.635 35.3636C297.336 35.2845 298.779 35.4427 299.966 35.8382C301.192 36.2337 301.963 36.906 302.279 37.8552ZM282.109 42.4232C283.216 42.4232 284.522 42.3243 286.024 42.1266C287.567 41.9288 289.109 41.6322 290.652 41.2367C292.194 40.8017 293.658 40.2875 295.042 39.6943C296.466 39.101 297.593 38.4287 298.423 37.6772C297.039 37.6772 295.615 37.7563 294.152 37.9145C292.689 38.0727 291.245 38.3496 289.821 38.7451C288.437 39.101 287.073 39.5954 285.728 40.2282C284.423 40.8214 283.216 41.5531 282.109 42.4232ZM385.055 34.889C381.574 35.8777 378.094 36.8467 374.614 37.7959C371.133 38.7055 367.653 39.6349 364.173 40.5841C361.8 43.669 359.545 46.833 357.41 50.0761C355.313 53.2796 353.692 56.8193 352.545 60.6952C351.596 60.8929 351.022 60.4381 350.824 59.3307C350.627 57.9465 350.765 56.5029 351.24 55C351.754 53.5367 352.426 52.0931 353.257 50.6693C354.087 49.2455 354.957 47.8613 355.867 46.5166C356.816 45.1324 357.607 43.8668 358.24 42.7198C355.472 43.6295 352.703 44.5193 349.935 45.3894C347.206 46.2595 344.536 47.3471 341.926 48.6523L341.866 50.6693C341.075 50.9066 340.383 50.9066 339.79 50.6693C339.157 50.432 338.564 49.9772 338.01 49.3048C338.01 48.8698 338.248 48.415 338.722 47.9404C339.157 47.4658 339.77 46.9912 340.561 46.5166C341.313 46.042 342.203 45.5872 343.231 45.1521C344.22 44.6775 345.288 44.2227 346.434 43.7877C347.7 43.3131 348.985 42.8582 350.291 42.4232C351.596 41.9882 352.822 41.5927 353.969 41.2367C355.116 40.8808 356.124 40.5841 356.994 40.3468C357.904 40.07 358.576 39.8722 359.011 39.7536C360.514 39.2394 361.859 38.2903 363.045 36.906C365.062 34.5726 367.099 32.338 369.156 30.2023C371.252 28.0271 373.427 25.9903 375.681 24.0919C377.936 22.154 380.289 20.3545 382.741 18.6934C385.193 17.0323 387.784 15.5492 390.513 14.244C391.857 13.5322 393.38 13.0773 395.081 12.8796C395.832 12.8005 396.485 12.8796 397.038 13.1169C397.632 13.3146 398.106 13.631 398.462 14.0661C398.818 14.5011 399.055 15.035 399.174 15.6678C399.332 16.3006 399.332 16.9927 399.174 17.7442C399.016 18.4561 398.66 19.4251 398.106 20.6511C397.592 21.8376 396.999 23.0834 396.326 24.3885C395.654 25.6541 394.962 26.8604 394.25 28.0073C393.578 29.1543 393.004 30.0244 392.53 30.6176C393.044 30.6176 393.736 30.6176 394.606 30.6176C395.476 30.5781 396.366 30.5781 397.276 30.6176C398.225 30.6572 399.115 30.7363 399.945 30.8549C400.776 30.9736 401.409 31.1318 401.844 31.3295C402.16 31.4877 402.476 31.7646 402.793 32.1601C403.109 32.516 403.386 32.8126 403.623 33.0499C403.188 33.2477 402.793 33.3465 402.437 33.3465C402.081 33.307 401.725 33.2477 401.369 33.1686C401.013 33.0499 400.657 32.9708 400.301 32.9313C399.985 32.8522 399.649 32.8324 399.293 32.8719C397.79 33.1488 396.287 33.3465 394.784 33.4652C393.281 33.5443 391.758 33.7025 390.216 33.9398C386.577 38.8835 382.939 43.8074 379.3 48.7116C375.662 53.6158 372.003 58.5397 368.325 63.4834L367.02 62.2969C367.06 61.7432 367.455 60.794 368.207 59.4493C368.998 58.1047 369.986 56.582 371.173 54.8814C372.399 53.1412 373.724 51.3021 375.148 49.3642C376.611 47.4262 378.015 45.5674 379.36 43.7877C380.704 41.9684 381.911 40.3271 382.978 38.8637C384.046 37.3608 384.817 36.1941 385.292 35.3636L385.055 34.889ZM396.979 15.3712C395.872 15.0548 394.487 15.2328 392.826 15.9051C391.205 16.5379 389.445 17.4871 387.546 18.7527C385.688 19.9787 383.769 21.4025 381.792 23.0241C379.814 24.6456 377.936 26.2672 376.156 27.8887C374.376 29.5102 372.775 31.0329 371.351 32.4567C369.967 33.8805 368.918 34.9879 368.207 35.7789L367.969 36.7874C370.224 36.2337 372.438 35.5811 374.614 34.8297C376.789 34.0782 379.004 33.4652 381.258 32.9906C382.326 32.7137 383.394 32.4962 384.462 32.338C385.569 32.1403 386.657 31.9228 387.724 31.6855C388.555 30.6572 389.465 29.4904 390.453 28.1853C391.442 26.8802 392.391 25.5157 393.301 24.0919C394.25 22.6681 395.061 21.2246 395.733 19.7612C396.406 18.2583 396.821 16.795 396.979 15.3712ZM378.502 73.0347C378.107 72.7974 377.711 72.5601 377.316 72.3228C376.92 72.0855 376.564 71.8086 376.248 71.4922C376.446 69.9102 377.019 68.0909 377.968 66.0344C378.878 63.9778 380.005 61.8421 381.35 59.6273C382.694 57.4521 384.178 55.2768 385.799 53.1016C387.381 50.9264 388.924 48.9489 390.426 47.1692C391.929 45.3499 393.294 43.8074 394.52 42.5418C395.746 41.2763 396.675 40.4457 397.308 40.0502C398.02 40.0898 398.554 40.2875 398.91 40.6435C399.305 40.9994 399.444 41.5531 399.325 42.3045C398.732 42.5023 397.921 43.1153 396.893 44.1436C395.904 45.1324 394.816 46.3782 393.63 47.8811C392.443 49.3444 391.237 50.9462 390.011 52.6863C388.746 54.387 387.579 56.0481 386.511 57.6696C385.404 59.3307 384.454 60.8336 383.663 62.1783C382.833 63.523 382.259 64.5315 381.943 65.2038C382.259 65.2829 382.516 65.2236 382.714 65.0258C382.912 64.8676 383.11 64.6897 383.307 64.4919C384.613 63.0286 386.135 61.2884 387.875 59.2714C389.616 57.2543 391.474 55.178 393.452 53.0423C395.429 50.8671 397.506 48.7116 399.681 46.5759C401.896 44.4402 404.111 42.5023 406.325 40.7621C408.58 39.0219 410.795 37.5784 412.97 36.4314C415.185 35.2449 417.32 34.5528 419.377 34.3551C420.959 34.7506 422.027 35.3438 422.58 36.1348C423.134 36.9258 423.292 37.8157 423.055 38.8044C422.818 39.7931 422.264 40.8412 421.394 41.9486C420.524 43.0164 419.456 44.0447 418.19 45.0335C416.925 45.9827 415.521 46.8528 413.978 47.6438C412.475 48.3952 410.953 48.9687 409.41 49.3642C407.868 49.7201 406.385 49.8388 404.961 49.7201C403.577 49.6015 402.37 49.1466 401.342 48.3557C399.246 49.8585 397.269 51.6778 395.41 53.8135C393.551 55.9492 391.732 58.164 389.952 60.4579C388.133 62.7913 386.293 65.0654 384.435 67.2802C382.536 69.495 380.559 71.4131 378.502 73.0347ZM420.326 36.1348C418.942 36.2534 417.459 36.6687 415.877 37.3806C414.334 38.053 412.812 38.8637 411.309 39.8129C409.806 40.7621 408.382 41.7904 407.037 42.8978C405.693 44.0052 404.546 45.0533 403.596 46.042C402.924 46.7143 403.023 47.268 403.893 47.7031C404.645 47.624 405.613 47.446 406.8 47.1692C408.026 46.8528 409.311 46.4375 410.656 45.9233C412.001 45.4092 413.326 44.816 414.631 44.1436C415.976 43.4317 417.122 42.6605 418.072 41.83C419.06 40.9994 419.772 40.1095 420.207 39.1603C420.682 38.1716 420.721 37.1631 420.326 36.1348ZM413.263 73.0347C412.867 72.7974 412.472 72.5601 412.076 72.3228C411.681 72.0855 411.325 71.8086 411.008 71.4922C411.206 69.9102 411.78 68.0909 412.729 66.0344C413.638 63.9778 414.766 61.8421 416.11 59.6273C417.455 57.4521 418.938 55.2768 420.56 53.1016C422.142 50.9264 423.684 48.9489 425.187 47.1692C426.69 45.3499 428.054 43.8074 429.28 42.5418C430.506 41.2763 431.436 40.4457 432.069 40.0502C432.78 40.0898 433.314 40.2875 433.67 40.6435C434.066 40.9994 434.204 41.5531 434.086 42.3045C433.492 42.5023 432.682 43.1153 431.653 44.1436C430.665 45.1324 429.577 46.3782 428.39 47.8811C427.204 49.3444 425.998 50.9462 424.772 52.6863C423.506 54.387 422.339 56.0481 421.271 57.6696C420.164 59.3307 419.215 60.8336 418.424 62.1783C417.593 63.523 417.02 64.5315 416.703 65.2038C417.02 65.2829 417.277 65.2236 417.475 65.0258C417.672 64.8676 417.87 64.6897 418.068 64.4919C419.373 63.0286 420.896 61.2884 422.636 59.2714C424.376 57.2543 426.235 55.178 428.212 53.0423C430.19 50.8671 432.266 48.7116 434.442 46.5759C436.656 44.4402 438.871 42.5023 441.086 40.7621C443.34 39.0219 445.555 37.5784 447.73 36.4314C449.945 35.2449 452.081 34.5528 454.137 34.3551C455.719 34.7506 456.787 35.3438 457.341 36.1348C457.894 36.9258 458.053 37.8157 457.815 38.8044C457.578 39.7931 457.024 40.8412 456.154 41.9486C455.284 43.0164 454.216 44.0447 452.951 45.0335C451.685 45.9827 450.281 46.8528 448.739 47.6438C447.236 48.3952 445.713 48.9687 444.171 49.3642C442.628 49.7201 441.145 49.8388 439.721 49.7201C438.337 49.6015 437.131 49.1466 436.103 48.3557C434.006 49.8585 432.029 51.6778 430.17 53.8135C428.311 55.9492 426.492 58.164 424.712 60.4579C422.893 62.7913 421.054 65.0654 419.195 67.2802C417.297 69.495 415.319 71.4131 413.263 73.0347ZM455.086 36.1348C453.702 36.2534 452.219 36.6687 450.637 37.3806C449.095 38.053 447.572 38.8637 446.069 39.8129C444.566 40.7621 443.142 41.7904 441.798 42.8978C440.453 44.0052 439.306 45.0533 438.357 46.042C437.685 46.7143 437.783 47.268 438.654 47.7031C439.405 47.624 440.374 47.446 441.56 47.1692C442.786 46.8528 444.072 46.4375 445.417 45.9233C446.761 45.4092 448.086 44.816 449.391 44.1436C450.736 43.4317 451.883 42.6605 452.832 41.83C453.821 40.9994 454.533 40.1095 454.968 39.1603C455.442 38.1716 455.482 37.1631 455.086 36.1348ZM486.255 59.0934C485.582 58.777 485.127 58.3617 484.89 57.8476C484.613 57.3334 484.455 56.7995 484.415 56.2458C484.376 55.7317 484.396 55.2571 484.475 54.822C484.554 54.387 484.613 54.0904 484.653 53.9322C484.969 52.4293 485.562 50.6693 486.432 48.6523C487.303 46.6352 488.331 44.5193 489.517 42.3045C490.704 40.0502 492.009 37.7761 493.433 35.4822C494.857 33.1883 496.28 31.0131 497.704 28.9565C499.128 26.8999 500.512 25.0411 501.857 23.38C503.241 21.6794 504.467 20.3149 505.535 19.2866C506.01 19.6821 506.366 20.0183 506.603 20.2951C506.84 20.572 506.998 20.8093 507.077 21.007C507.157 21.1652 507.157 21.3037 507.077 21.4223C507.038 21.5014 506.998 21.5805 506.959 21.6596C505.93 22.6879 504.685 24.1512 503.221 26.0496C501.758 27.948 500.216 30.0837 498.594 32.4567C497.012 34.7901 495.43 37.262 493.848 39.8722C492.306 42.443 490.921 44.9544 489.695 47.4065C488.509 49.819 487.579 52.0535 486.907 54.1101C486.274 56.1667 486.057 57.8278 486.255 59.0934ZM524.611 50.1354C527.894 50.5704 531.018 50.5902 533.984 50.1947C536.99 49.7597 540.075 49.1269 543.239 48.2963C543.674 48.4941 544.01 48.7511 544.248 49.0675C544.524 49.3444 544.564 49.7597 544.366 50.3134C543.021 50.788 541.519 51.223 539.857 51.6185C538.236 52.014 536.555 52.3304 534.815 52.5677C533.114 52.7654 531.433 52.8643 529.772 52.8643C528.111 52.8643 526.589 52.6863 525.204 52.3304C524.532 52.1722 523.959 51.8953 523.484 51.4999C523.049 51.0648 522.634 50.5704 522.238 50.0167C522.119 48.9884 522.436 48.1381 523.187 47.4658C525.283 45.5278 527.538 43.669 529.95 41.8893C532.363 40.1095 534.716 38.2507 537.01 36.3128C539.304 34.3748 541.439 32.3183 543.417 30.143C545.394 27.9678 546.996 25.5157 548.222 22.7868C548.815 21.5212 549.033 20.5127 548.875 19.7612C548.717 19.0098 548.321 18.4759 547.688 18.1595C547.056 17.8431 546.245 17.7046 545.256 17.7442C544.307 17.7837 543.338 17.9419 542.349 18.2188C539.541 19.0493 537.069 20.3347 534.934 22.0749C532.798 23.8151 531.058 26.0101 529.713 28.6599C529.397 29.2136 529.219 29.8068 529.179 30.4396C529.14 31.0329 529.08 31.6459 529.001 32.2787C528.487 32.3578 528.091 32.2787 527.815 32.0414C527.577 31.7646 527.38 31.4086 527.221 30.9736C526.826 29.9453 526.905 28.7588 527.459 27.4141C528.012 26.0694 528.863 24.7247 530.01 23.38C531.196 22.0353 532.58 20.7895 534.162 19.6426C535.784 18.4561 537.445 17.4871 539.146 16.7357C540.886 15.9842 542.586 15.5492 544.248 15.4305C545.948 15.3119 547.451 15.6283 548.756 16.3797C549.784 17.0125 550.477 17.8233 550.833 18.812C551.228 19.8008 551.307 20.8686 551.07 22.0156C550.793 23.2811 550.299 24.5863 549.587 25.931C548.914 27.2361 548.064 28.561 547.036 29.9057C546.047 31.2109 544.94 32.4962 543.714 33.7618C542.527 35.0274 541.321 36.2534 540.095 37.4399C538.869 38.5869 537.643 39.6547 536.417 40.6435C535.23 41.6322 534.143 42.5023 533.154 43.2537C531.651 44.4007 530.168 45.5081 528.704 46.5759C527.281 47.6438 525.916 48.8302 524.611 50.1354ZM554.365 54.5254C553.653 54.2486 552.981 53.9717 552.348 53.6949C551.755 53.418 551.221 53.1016 550.746 52.7457C550.272 52.3502 549.876 51.8756 549.56 51.3219C549.283 50.7286 549.105 49.9772 549.026 49.0675C548.868 47.4856 548.986 45.6465 549.382 43.5504C549.817 41.4542 550.45 39.2988 551.28 37.084C552.111 34.8297 553.119 32.5753 554.306 30.321C555.492 28.0667 556.778 25.9903 558.162 24.0919C559.586 22.154 561.069 20.4929 562.611 19.1087C564.154 17.7244 565.716 16.7554 567.298 16.2018C568.405 15.8063 569.453 15.6876 570.442 15.8458C571.431 15.9645 572.301 16.3006 573.052 16.8543C573.843 17.3685 574.476 18.0804 574.951 18.99C575.465 19.8601 575.761 20.8686 575.841 22.0156C576.038 24.7049 575.682 27.2757 574.773 29.7277C574.298 31.0329 573.665 32.516 572.874 34.1771C572.123 35.8382 571.233 37.5388 570.205 39.279C569.176 41.0192 568.03 42.7396 566.764 44.4402C565.538 46.1409 564.253 47.7031 562.908 49.1269C561.563 50.5111 560.159 51.6976 558.696 52.6863C557.272 53.6355 555.828 54.2486 554.365 54.5254ZM552.467 52.0338C552.902 52.0338 553.357 52.0338 553.831 52.0338C554.345 51.9942 554.82 51.8756 555.255 51.6778C556.283 51.2032 557.43 50.3925 558.696 49.2455C559.961 48.0986 561.227 46.7737 562.493 45.2708C563.758 43.7679 564.984 42.1464 566.171 40.4062C567.397 38.6264 568.484 36.8862 569.434 35.1856C570.383 33.4454 571.174 31.8041 571.807 30.2617C572.439 28.7192 572.815 27.3745 572.934 26.2276C573.013 25.318 573.112 24.349 573.23 23.3207C573.388 22.2924 573.428 21.3234 573.349 20.4138C573.27 19.2669 572.855 18.555 572.103 18.2781C571.391 17.9617 570.561 17.9419 569.611 18.2188C569.097 18.377 568.643 18.5945 568.247 18.8714C567.852 19.1087 567.416 19.3064 566.942 19.4646C566.744 19.9392 566.586 20.4336 566.467 20.9477C566.349 21.4223 566.25 21.9167 566.171 22.4308H563.857C562.987 23.4591 562.117 24.4281 561.247 25.3377C560.377 26.2474 559.586 27.2757 558.874 28.4226C558.32 29.2927 557.687 30.3408 556.975 31.5668C556.303 32.7928 555.631 34.1178 554.958 35.5416C554.326 36.9653 553.732 38.4287 553.179 39.9316C552.625 41.4345 552.19 42.9176 551.873 44.3809C551.597 45.8442 551.478 47.2483 551.518 48.593C551.597 49.8981 551.913 51.045 552.467 52.0338ZM575.535 50.1354C578.818 50.5704 581.942 50.5902 584.908 50.1947C587.914 49.7597 590.999 49.1269 594.163 48.2963C594.598 48.4941 594.934 48.7511 595.172 49.0675C595.448 49.3444 595.488 49.7597 595.29 50.3134C593.946 50.788 592.443 51.223 590.782 51.6185C589.16 52.014 587.479 52.3304 585.739 52.5677C584.038 52.7654 582.358 52.8643 580.696 52.8643C579.035 52.8643 577.513 52.6863 576.128 52.3304C575.456 52.1722 574.883 51.8953 574.408 51.4999C573.973 51.0648 573.558 50.5704 573.162 50.0167C573.044 48.9884 573.36 48.1381 574.111 47.4658C576.208 45.5278 578.462 43.669 580.874 41.8893C583.287 40.1095 585.64 38.2507 587.934 36.3128C590.228 34.3748 592.364 32.3183 594.341 30.143C596.319 27.9678 597.92 25.5157 599.146 22.7868C599.74 21.5212 599.957 20.5127 599.799 19.7612C599.641 19.0098 599.245 18.4759 598.612 18.1595C597.98 17.8431 597.169 17.7046 596.18 17.7442C595.231 17.7837 594.262 17.9419 593.273 18.2188C590.465 19.0493 587.993 20.3347 585.858 22.0749C583.722 23.8151 581.982 26.0101 580.637 28.6599C580.321 29.2136 580.143 29.8068 580.103 30.4396C580.064 31.0329 580.004 31.6459 579.925 32.2787C579.411 32.3578 579.016 32.2787 578.739 32.0414C578.501 31.7646 578.304 31.4086 578.145 30.9736C577.75 29.9453 577.829 28.7588 578.383 27.4141C578.936 26.0694 579.787 24.7247 580.934 23.38C582.12 22.0353 583.504 20.7895 585.086 19.6426C586.708 18.4561 588.369 17.4871 590.07 16.7357C591.81 15.9842 593.511 15.5492 595.172 15.4305C596.872 15.3119 598.375 15.6283 599.68 16.3797C600.709 17.0125 601.401 17.8233 601.757 18.812C602.152 19.8008 602.231 20.8686 601.994 22.0156C601.717 23.2811 601.223 24.5863 600.511 25.931C599.838 27.2361 598.988 28.561 597.96 29.9057C596.971 31.2109 595.864 32.4962 594.638 33.7618C593.451 35.0274 592.245 36.2534 591.019 37.4399C589.793 38.5869 588.567 39.6547 587.341 40.6435C586.154 41.6322 585.067 42.5023 584.078 43.2537C582.575 44.4007 581.092 45.5081 579.629 46.5759C578.205 47.6438 576.84 48.8302 575.535 50.1354ZM609.62 56.7797C609.145 56.7006 608.671 56.5227 608.196 56.2458C607.722 56.0085 607.484 55.613 607.484 55.0593C607.524 53.4773 607.86 51.8558 608.493 50.1947C609.126 48.5336 609.877 46.9121 610.747 45.3301C611.617 43.7086 612.507 42.1266 613.417 40.5841C614.366 39.0417 615.157 37.5784 615.79 36.1941C615.631 35.8382 615.434 35.7195 615.196 35.8382C614.999 35.9568 614.801 36.0755 614.603 36.1941C614.01 36.5501 613.239 37.0049 612.29 37.5586C611.34 38.1123 610.352 38.6462 609.323 39.1603C608.335 39.6349 607.346 40.0502 606.357 40.4062C605.408 40.7621 604.617 40.9203 603.984 40.8808C603.193 40.8017 602.442 40.505 601.73 39.9909C601.018 39.4372 600.622 38.7451 600.543 37.9145C600.425 36.9258 600.642 35.7789 601.196 34.4737C601.75 33.1686 602.501 31.8041 603.45 30.3803C604.399 28.9565 605.467 27.513 606.654 26.0496C607.88 24.5467 609.086 23.123 610.272 21.7783C611.499 20.4336 612.626 19.2075 613.654 18.1001C614.722 16.9532 615.572 16.004 616.205 15.2526L617.273 14.7186L618.519 16.3204C618.321 16.5182 618.103 16.7357 617.866 16.973C617.668 17.1707 617.471 17.3882 617.273 17.6255C615.018 20.2358 612.725 22.9054 610.391 25.6344C608.097 28.3237 606.06 31.1515 604.281 34.1178C604.004 34.5924 603.707 35.1263 603.391 35.7195C603.114 36.2732 602.936 36.7874 602.857 37.262C602.817 37.697 602.936 38.0332 603.213 38.2705C603.529 38.5078 604.142 38.5078 605.052 38.2705C608.532 36.6094 611.894 34.711 615.137 32.5753C618.42 30.4396 621.307 27.8887 623.798 24.9225C624.827 23.736 625.776 22.5297 626.646 21.3037C627.516 20.0776 628.584 18.99 629.85 18.0408C630.087 18.1595 630.324 18.2979 630.561 18.4561C630.799 18.5747 630.997 18.7329 631.155 18.9307C631.313 19.0889 631.412 19.2866 631.451 19.5239C631.491 19.7612 631.432 20.0183 631.273 20.2951C630.838 21.0466 630.304 21.798 629.672 22.5495C629.078 23.2614 628.485 23.9337 627.892 24.5665C627.101 25.3575 626.092 26.544 624.866 28.126C623.64 29.708 622.335 31.5075 620.951 33.5245C619.606 35.5416 618.242 37.6772 616.858 39.9316C615.473 42.1464 614.227 44.3216 613.12 46.4573C612.052 48.5534 611.182 50.5111 610.51 52.3304C609.837 54.1497 609.541 55.6328 609.62 56.7797Z" fill="black"/>
<path d="M19.865 149.659C139.699 133.63 426.767 106.381 616.365 125.616" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "E-Commerce / 2026": `<svg width="681" height="139" viewBox="0 0 681 139" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M38.7389 19.2213C37.1569 19.1422 35.3771 19.1422 33.3997 19.2213C31.4222 19.2609 29.3854 19.3004 27.2892 19.34C25.2326 19.3795 23.2156 19.3598 21.2381 19.2807C19.2606 19.162 17.5007 18.9247 15.9582 18.5688C14.4949 18.2128 13.5259 17.6394 13.0513 16.8484C12.6163 16.0574 12.2999 14.9698 12.1021 13.5855C12.4976 12.5177 13.3677 11.4894 14.7124 10.5006C16.0967 9.47235 17.7973 8.50338 19.8143 7.59374C21.8709 6.6841 24.145 5.85355 26.6367 5.10211C29.1678 4.31112 31.7781 3.59922 34.4675 2.96643C37.1964 2.33363 39.9056 1.79971 42.595 1.36466C45.2843 0.929617 47.8155 0.593445 50.1885 0.356148C52.5615 0.118848 54.6774 0.0199737 56.5362 0.0595253C58.4346 0.0595253 59.9177 0.197949 60.9856 0.474795C61.5393 0.632994 61.9545 0.771419 62.2314 0.890069C62.5082 1.00872 62.706 1.18669 62.8246 1.42399C62.9433 1.62174 63.0224 1.89859 63.0619 2.25453C63.1015 2.57093 63.1608 3.00597 63.2399 3.55967C62.963 4.11337 62.3105 4.76594 61.2822 5.51738C60.2539 6.22927 59.0081 6.98072 57.5447 7.77171C56.121 8.52316 54.539 9.29438 52.7988 10.0854C51.0981 10.8764 49.4371 11.6278 47.8155 12.3397C46.2335 13.012 44.7702 13.6251 43.4255 14.1788C42.1204 14.7325 41.1118 15.1477 40.3999 15.4246L39.866 13.5855C40.8548 12.5177 42.2192 11.5883 43.9594 10.7973C45.6996 9.96672 47.5189 9.17573 49.4173 8.42428C51.3157 7.67284 53.1745 6.90162 54.9938 6.11063C56.8526 5.28008 58.4148 4.35066 59.6804 3.32237C59.6013 3.08507 59.3838 2.84778 59.0279 2.61048C58.6719 2.37318 58.0787 2.19521 57.2481 2.07656C56.4571 1.95791 55.3893 1.91836 54.0446 1.95791C52.7395 1.99746 51.0784 2.17543 49.0613 2.49183C47.7562 2.68958 46.1149 2.9862 44.1374 3.3817C42.1599 3.73765 40.0242 4.19247 37.7303 4.74616C35.476 5.26031 33.1624 5.87333 30.7894 6.58522C28.4164 7.25757 26.1621 7.98924 24.0264 8.78023C21.8907 9.57122 19.9725 10.4215 18.2719 11.3312C16.6108 12.2408 15.365 13.19 14.5345 14.1788C14.4554 14.8116 14.9497 15.3257 16.0176 15.7212C17.0854 16.0771 18.4499 16.354 20.111 16.5517C21.8116 16.7495 23.6704 16.8879 25.6875 16.967C27.744 17.0461 29.7215 17.0857 31.6199 17.0857C33.5183 17.0857 35.1992 17.0857 36.6625 17.0857C38.1654 17.0461 39.2135 17.0263 39.8067 17.0263C40.5581 17.0263 41.2503 17.145 41.8831 17.3823C42.5159 17.58 42.8916 18.1337 43.0102 19.0434L42.7729 19.8146C41.5469 20.7638 40.2022 21.4955 38.7389 22.0096C37.2755 22.4842 35.8122 22.9786 34.3488 23.4927C32.9646 23.9673 31.3035 24.5606 29.3656 25.2725C27.4277 25.9448 25.3711 26.7358 23.1958 27.6454C21.0602 28.5155 18.8849 29.4845 16.6701 30.5523C14.4554 31.6202 12.3988 32.7473 10.5004 33.9338C8.602 35.1203 6.94091 36.3859 5.51712 37.7306C4.05378 39.0357 3.02549 40.3804 2.43225 41.7647C2.74864 42.9907 3.55941 43.8213 4.86455 44.2563C6.16969 44.7309 7.811 44.9089 9.78849 44.7902C11.766 44.7111 14.0005 44.3552 16.4922 43.7224C19.0233 43.1291 21.6336 42.3975 24.323 41.5274C27.0519 40.6177 29.7809 39.5894 32.5098 38.4425C35.2783 37.2956 37.8885 36.1288 40.3406 34.9423C42.8323 33.7559 45.0866 32.5891 47.1036 31.4422C49.1207 30.2557 50.762 29.1879 52.0276 28.2387C52.6208 28.7133 52.8779 29.2274 52.7988 29.7811C52.7197 30.2953 52.4428 30.8292 51.9682 31.3829C51.4936 31.897 50.8806 32.4112 50.1292 32.9253C49.3777 33.4395 48.6065 33.9338 47.8155 34.4084C47.0641 34.8435 46.3324 35.239 45.6205 35.5949C44.9482 35.9113 44.4538 36.1486 44.1374 36.3068C39.431 38.6798 34.6652 40.7562 29.8402 42.5359C25.0151 44.3156 19.9923 45.6208 14.7718 46.4513C11.41 47.005 8.66132 47.1632 6.52564 46.9259C4.35041 46.6886 2.74864 46.1942 1.72035 45.4428C0.652511 44.6913 0.098815 43.7224 0.0592655 42.5359C0.0197158 41.3494 0.434987 40.064 1.30508 38.6798C2.17517 37.2956 3.48031 35.8718 5.2205 34.4084C6.92114 32.9451 8.9975 31.5609 11.4496 30.2557C13.3084 29.267 15.3848 28.2585 17.6787 27.2302C20.0121 26.2019 22.4048 25.2131 24.8569 24.2639C27.309 23.2752 29.7215 22.3655 32.0945 21.535C34.507 20.6649 36.7218 19.8937 38.7389 19.2213ZM79.3173 29.6031C75.9556 29.9195 72.5543 30.0975 69.1135 30.1371C65.6727 30.1371 62.2714 30.3348 58.9097 30.7303C58.5537 30.2557 58.178 29.8207 57.7825 29.4252C58.3362 29.1483 59.147 28.8912 60.2148 28.6539C61.3222 28.3771 62.5482 28.1596 63.8929 28.0014C65.2376 27.8036 66.6416 27.6454 68.105 27.5268C69.6079 27.4081 71.0514 27.3488 72.4357 27.3488C73.8199 27.3093 75.0657 27.329 76.1731 27.4081C77.2805 27.4872 78.1506 27.6059 78.7834 27.7641C79.2184 27.9223 79.4755 28.1794 79.5546 28.5353C79.6337 28.8912 79.5546 29.2472 79.3173 29.6031ZM87.7469 36.3068C88.2611 38.047 89.3289 39.3324 90.9505 40.1629C92.6116 40.9935 94.6484 41.4878 97.0609 41.646C99.4734 41.8042 102.143 41.6856 105.07 41.2901C108.036 40.855 111.081 40.242 114.206 39.451C117.33 38.66 120.435 37.7504 123.52 36.7221C126.605 35.6542 129.472 34.5864 132.122 33.5186C134.811 32.4112 137.184 31.3236 139.241 30.2557C141.297 29.1879 142.859 28.2585 143.927 27.4675L144.995 29.2472C144.679 29.9195 144.283 30.4337 143.809 30.7896C143.334 31.1456 142.761 31.462 142.088 31.7388C140.704 32.2925 138.944 33.0242 136.808 33.9338C134.712 34.8039 132.379 35.7333 129.808 36.7221C127.277 37.6713 124.587 38.6205 121.74 39.5697C118.892 40.5189 116.025 41.3494 113.138 42.0613C110.251 42.7732 107.423 43.3269 104.654 43.7224C101.926 44.1179 99.3746 44.2168 97.0016 44.019C93.8772 43.7817 91.4251 43.2676 89.6453 42.4766C87.9051 41.6856 86.6593 40.7166 85.9079 39.5697C85.196 38.4227 84.9191 37.1571 85.0773 35.7729C85.2355 34.3491 85.7101 32.8858 86.5011 31.3829C87.2921 29.8404 88.3006 28.298 89.5267 26.7556C90.7527 25.2131 92.0579 23.7696 93.4421 22.4249C94.8659 21.0406 96.2699 19.7948 97.6541 18.6874C99.0779 17.5405 100.363 16.6111 101.51 15.8992C103.567 14.6336 105.801 13.3087 108.214 11.9244C110.666 10.5402 113.177 9.23505 115.748 8.00901C118.319 6.74342 120.89 5.59648 123.46 4.56819C126.071 3.50035 128.562 2.68958 130.935 2.13588C133.308 1.54264 135.523 1.22624 137.58 1.18669C139.676 1.14714 141.495 1.50309 143.037 2.25453C144.501 2.96643 145.331 3.83652 145.529 4.86481C145.727 5.8931 145.47 7.00049 144.758 8.18698C144.085 9.37348 143.037 10.6193 141.614 11.9244C140.19 13.2296 138.588 14.5149 136.808 15.7805C135.068 17.0066 133.229 18.1733 131.291 19.2807C129.353 20.3485 127.514 21.2977 125.774 22.1282C124.034 22.9192 122.472 23.5323 121.087 23.9673C119.743 24.4024 118.754 24.5803 118.121 24.5012L117.172 22.9588L117.647 22.0096C119.782 20.9418 122.056 19.8937 124.469 18.8654C126.881 17.8371 129.235 16.7099 131.528 15.4839C133.822 14.2183 135.938 12.7945 137.876 11.2125C139.854 9.591 141.455 7.67284 142.681 5.45806C141.455 4.54841 139.695 4.13314 137.402 4.21224C135.108 4.25179 132.517 4.66706 129.63 5.45806C126.743 6.2095 123.658 7.29712 120.375 8.7209C117.093 10.1051 113.85 11.6674 110.646 13.4075C107.443 15.1477 104.397 17.0263 101.51 19.0434C98.6231 21.0604 96.1117 23.0972 93.976 25.1538C91.8403 27.1708 90.199 29.1483 89.0521 31.0863C87.9051 32.9846 87.4701 34.7248 87.7469 36.3068ZM163.518 35.2983C161.738 36.3661 159.978 37.4142 158.238 38.4425C156.537 39.4708 154.678 40.3013 152.661 40.9341C150.644 41.5274 149.023 41.6065 147.797 41.1714C146.61 40.6968 145.8 39.9256 145.365 38.8578C144.89 37.7899 144.791 36.5441 145.068 35.1203C145.305 33.657 145.879 32.2727 146.788 30.9676C147.223 30.3348 147.737 29.7416 148.331 29.1879C148.924 28.5946 149.577 28.0805 150.288 27.6454L152.068 29.3658C151.514 29.8404 150.941 30.4139 150.348 31.0863C149.794 31.7586 149.3 32.4903 148.865 33.2813C148.43 34.0723 148.074 34.9028 147.797 35.7729C147.52 36.6034 147.421 37.434 147.5 38.2645C148.331 38.66 149.3 38.7787 150.407 38.6205C151.514 38.4227 152.622 38.1063 153.729 37.6713C154.876 37.1967 155.944 36.6628 156.933 36.0695C157.961 35.4367 158.811 34.8633 159.484 34.3491C157.15 33.2813 155.509 32.1343 154.56 30.9083C153.65 29.6427 153.235 28.4167 153.314 27.2302C153.433 26.0041 153.927 24.877 154.797 23.8487C155.707 22.8204 156.794 21.9898 158.06 21.357C159.365 20.7242 160.749 20.3683 162.213 20.2892C163.716 20.1705 165.1 20.4276 166.365 21.0604C167.947 21.891 168.976 22.8006 169.45 23.7893C169.925 24.7385 170.044 25.747 169.806 26.8149C169.569 27.8432 169.075 28.8912 168.323 29.9591C167.611 30.9874 166.88 31.9761 166.128 32.9253C168.659 32.9253 171.23 32.9055 173.84 32.866C176.451 32.7869 179.061 32.6682 181.671 32.51C184.281 32.3123 186.872 32.0354 189.443 31.6795C192.013 31.3236 194.545 30.8292 197.036 30.1964L196.74 32.1541C196.305 32.5496 195.514 32.9055 194.367 33.2219C193.22 33.4988 191.875 33.7756 190.333 34.0525C188.79 34.2898 187.129 34.5073 185.349 34.7051C183.609 34.8633 181.908 35.0017 180.247 35.1203C178.626 35.239 177.123 35.3576 175.739 35.4763C174.394 35.5554 173.346 35.6147 172.594 35.6542C171.131 35.7729 169.608 35.7729 168.026 35.6542C166.484 35.5356 164.981 35.4169 163.518 35.2983ZM161.916 32.3914C162.549 31.9563 163.201 31.462 163.874 30.9083C164.546 30.3546 165.139 29.7416 165.654 29.0692C166.207 28.3969 166.642 27.685 166.959 26.9335C167.315 26.1821 167.512 25.3911 167.552 24.5606C167.196 23.7696 166.622 23.2554 165.831 23.0181C165.08 22.7413 164.23 22.6622 163.281 22.7808C162.371 22.8995 161.441 23.1763 160.492 23.6114C159.543 24.0464 158.693 24.5606 157.941 25.1538C157.19 25.747 156.616 26.3996 156.221 27.1115C155.865 27.8234 155.786 28.5155 155.984 29.1879C156.181 29.8602 156.735 30.493 157.645 31.0863C158.594 31.64 160.018 32.075 161.916 32.3914ZM265.675 31.8575C264.845 32.4112 263.638 32.9649 262.056 33.5186C260.474 34.0723 258.695 34.5864 256.717 35.061C254.74 35.5356 252.663 35.9706 250.488 36.3661C248.313 36.7616 246.197 37.0978 244.14 37.3747C242.123 37.6515 240.264 37.869 238.564 38.0272C236.863 38.1459 235.518 38.1854 234.53 38.1459C232.948 38.0668 231.662 37.8097 230.674 37.3747C229.685 36.9396 228.854 36.3266 228.182 35.5356C227.272 34.4678 226.6 33.5186 226.165 32.688C225.769 31.8179 225.315 31.1851 224.801 30.7896C224.326 30.3546 223.614 30.2162 222.665 30.3744C221.755 30.493 220.331 31.0072 218.393 31.9168C217.365 32.3914 216.317 32.9253 215.249 33.5186C214.221 34.0723 213.232 34.626 212.283 35.1796C211.373 35.7333 210.543 36.2475 209.791 36.7221C209.08 37.1571 208.526 37.5131 208.13 37.7899C207.102 37.3153 206.43 36.9001 206.113 36.5441C205.797 36.1486 205.678 35.7531 205.757 35.3576C205.876 34.9226 206.074 34.448 206.351 33.9338C206.667 33.3801 206.944 32.688 207.181 31.8575C207.3 31.462 207.339 31.0665 207.3 30.671C207.26 30.2359 207.28 29.8009 207.359 29.3658C205.738 29.88 204.294 30.5326 203.028 31.3236C201.802 32.1145 200.616 32.9846 199.469 33.9338C198.362 34.883 197.274 35.8915 196.206 36.9594C195.099 38.0272 193.932 39.0753 192.706 40.1036C192.39 39.9454 192.073 39.7674 191.757 39.5697C191.44 39.3719 191.104 39.1939 190.748 39.0357C190.827 38.7589 191.124 38.2052 191.638 37.3747C192.113 36.5046 192.726 35.5158 193.477 34.4084C194.189 33.2615 194.98 32.0552 195.85 30.7896C196.681 29.524 197.491 28.3376 198.282 27.2302C199.073 26.0832 199.766 25.1143 200.359 24.3233C200.992 23.5323 201.446 23.0181 201.723 22.7808C202.04 22.9786 202.356 23.2159 202.672 23.4927C202.989 23.73 203.305 23.9475 203.622 24.1453C203.424 24.5408 203.187 24.9363 202.91 25.3318C202.633 25.6877 202.356 26.0634 202.079 26.4589C201.802 26.8149 201.545 27.1906 201.308 27.5861C201.071 27.9816 200.932 28.3969 200.893 28.8319C202.475 28.1991 203.938 27.7245 205.283 27.4081C206.667 27.0522 207.814 26.9731 208.724 27.1708C209.673 27.329 210.325 27.8234 210.681 28.6539C211.037 29.4845 211.037 30.7501 210.681 32.4507C211.71 32.2134 212.738 31.8575 213.766 31.3829C214.834 30.9083 215.862 30.4139 216.851 29.8998C217.879 29.3856 218.888 28.8912 219.877 28.4167C220.865 27.9421 221.815 27.6257 222.724 27.4675C223.634 27.2697 224.484 27.2895 225.275 27.5268C226.066 27.7245 226.798 28.2189 227.47 29.0099C228.538 30.3546 229.309 31.4818 229.784 32.3914C230.298 33.2615 230.871 33.9338 231.504 34.4084C232.177 34.883 233.086 35.1994 234.233 35.3576C235.38 35.4763 237.14 35.4367 239.513 35.239C241.846 35.0412 244.219 34.7446 246.632 34.3491C249.044 33.9536 251.378 33.5383 253.632 33.1033C255.887 32.6682 257.983 32.2332 259.921 31.7981C261.898 31.3631 263.599 30.9874 265.023 30.671L265.675 31.8575ZM334.153 31.8575C333.323 32.4112 332.116 32.9649 330.534 33.5186C328.952 34.0723 327.173 34.5864 325.195 35.061C323.218 35.5356 321.141 35.9706 318.966 36.3661C316.791 36.7616 314.675 37.0978 312.618 37.3747C310.601 37.6515 308.743 37.869 307.042 38.0272C305.341 38.1459 303.997 38.1854 303.008 38.1459C301.426 38.0668 300.14 37.8097 299.152 37.3747C298.163 36.9396 297.332 36.3266 296.66 35.5356C295.75 34.4678 295.078 33.5186 294.643 32.688C294.248 31.8179 293.793 31.1851 293.279 30.7896C292.804 30.3546 292.092 30.2162 291.143 30.3744C290.233 30.493 288.81 31.0072 286.872 31.9168C285.843 32.3914 284.795 32.9253 283.727 33.5186C282.699 34.0723 281.71 34.626 280.761 35.1796C279.852 35.7333 279.021 36.2475 278.27 36.7221C277.558 37.1571 277.004 37.5131 276.608 37.7899C275.58 37.3153 274.908 36.9001 274.591 36.5441C274.275 36.1486 274.156 35.7531 274.235 35.3576C274.354 34.9226 274.552 34.448 274.829 33.9338C275.145 33.3801 275.422 32.688 275.659 31.8575C275.778 31.462 275.817 31.0665 275.778 30.671C275.738 30.2359 275.758 29.8009 275.837 29.3658C274.216 29.88 272.772 30.5326 271.507 31.3236C270.28 32.1145 269.094 32.9846 267.947 33.9338C266.84 34.883 265.752 35.8915 264.684 36.9594C263.577 38.0272 262.41 39.0753 261.184 40.1036C260.868 39.9454 260.551 39.7674 260.235 39.5697C259.918 39.3719 259.582 39.1939 259.226 39.0357C259.305 38.7589 259.602 38.2052 260.116 37.3747C260.591 36.5046 261.204 35.5158 261.955 34.4084C262.667 33.2615 263.458 32.0552 264.328 30.7896C265.159 29.524 265.97 28.3376 266.761 27.2302C267.552 26.0832 268.244 25.1143 268.837 24.3233C269.47 23.5323 269.925 23.0181 270.201 22.7808C270.518 22.9786 270.834 23.2159 271.151 23.4927C271.467 23.73 271.783 23.9475 272.1 24.1453C271.902 24.5408 271.665 24.9363 271.388 25.3318C271.111 25.6877 270.834 26.0634 270.557 26.4589C270.28 26.8149 270.023 27.1906 269.786 27.5861C269.549 27.9816 269.41 28.3969 269.371 28.8319C270.953 28.1991 272.416 27.7245 273.761 27.4081C275.145 27.0522 276.292 26.9731 277.202 27.1708C278.151 27.329 278.803 27.8234 279.159 28.6539C279.515 29.4845 279.515 30.7501 279.159 32.4507C280.188 32.2134 281.216 31.8575 282.244 31.3829C283.312 30.9083 284.34 30.4139 285.329 29.8998C286.357 29.3856 287.366 28.8912 288.355 28.4167C289.343 27.9421 290.293 27.6257 291.202 27.4675C292.112 27.2697 292.962 27.2895 293.753 27.5268C294.544 27.7245 295.276 28.2189 295.948 29.0099C297.016 30.3546 297.787 31.4818 298.262 32.3914C298.776 33.2615 299.35 33.9338 299.982 34.4084C300.655 34.883 301.564 35.1994 302.711 35.3576C303.858 35.4763 305.618 35.4367 307.991 35.239C310.325 35.0412 312.698 34.7446 315.11 34.3491C317.523 33.9536 319.856 33.5383 322.11 33.1033C324.365 32.6682 326.461 32.2332 328.399 31.7981C330.376 31.3631 332.077 30.9874 333.501 30.671L334.153 31.8575ZM357.485 25.4504C357.327 26.0041 356.833 26.5578 356.002 27.1115C355.211 27.6652 354.223 28.1991 353.036 28.7133C351.85 29.1879 350.564 29.6427 349.18 30.0777C347.796 30.4732 346.431 30.8292 345.087 31.1456C343.781 31.462 342.575 31.7191 341.468 31.9168C340.4 32.075 339.589 32.1541 339.035 32.1541C338.363 32.1541 337.711 32.1541 337.078 32.1541C336.445 32.1145 335.792 32.1145 335.12 32.1541C334.566 32.5891 334.171 33.1428 333.934 33.8152C333.696 34.448 333.479 35.0808 333.281 35.7136C333.558 35.9113 333.795 36.1288 333.993 36.3661C334.23 36.6034 334.507 36.7616 334.823 36.8407C336.01 37.1176 337.493 37.256 339.273 37.256C341.052 37.2165 342.99 37.0978 345.087 36.9001C347.183 36.6628 349.358 36.3661 351.612 36.0102C353.867 35.6542 356.062 35.2785 358.197 34.883C360.333 34.4875 362.35 34.1118 364.248 33.7559C366.147 33.3999 367.768 33.1231 369.113 32.9253C370.932 32.6485 372.811 32.253 374.749 31.7388C376.687 31.2247 378.565 30.8885 380.385 30.7303C380.82 30.6908 381.195 30.7501 381.512 30.9083C381.868 31.0269 382.085 31.3236 382.164 31.7981C381.69 32.075 380.938 32.3716 379.91 32.688C378.882 32.9649 377.715 33.2615 376.41 33.5779C375.105 33.8943 373.701 34.2107 372.198 34.5271C370.735 34.8039 369.311 35.061 367.926 35.2983C366.542 35.5356 365.257 35.7729 364.07 36.0102C362.923 36.2079 361.994 36.3661 361.282 36.4848C360.254 36.6825 359.008 36.9396 357.545 37.256C356.081 37.5329 354.499 37.8295 352.799 38.1459C351.138 38.4227 349.397 38.6996 347.578 38.9764C345.798 39.2137 344.078 39.3917 342.417 39.5103C340.795 39.5894 339.273 39.5697 337.849 39.451C336.465 39.3324 335.338 39.0555 334.467 38.6205C332.965 37.869 331.996 36.9594 331.561 35.8915C331.086 34.7842 331.224 33.479 331.976 31.9761C332.569 30.7501 333.578 29.6031 335.001 28.5353C336.425 27.4675 338.027 26.538 339.807 25.747C341.586 24.9165 343.445 24.2639 345.383 23.7893C347.361 23.2752 349.18 22.9983 350.841 22.9588C352.542 22.8797 353.985 23.0379 355.172 23.4334C356.398 23.8289 357.169 24.5012 357.485 25.4504ZM337.315 30.0184C338.422 30.0184 339.728 29.9195 341.23 29.7218C342.773 29.524 344.315 29.2274 345.858 28.8319C347.4 28.3969 348.864 27.8827 350.248 27.2895C351.672 26.6962 352.799 26.0239 353.629 25.2725C352.245 25.2725 350.821 25.3515 349.358 25.5097C347.895 25.6679 346.451 25.9448 345.027 26.3403C343.643 26.6962 342.279 27.1906 340.934 27.8234C339.629 28.4167 338.422 29.1483 337.315 30.0184ZM385.181 23.73C385.498 23.8487 385.873 23.9871 386.308 24.1453C386.743 24.2639 387.119 24.3628 387.435 24.4419C386.763 25.4306 386.071 26.4194 385.359 27.4081C384.687 28.3969 384.054 29.4449 383.461 30.5523C383.382 30.7105 383.342 30.7896 383.342 30.7896C385.557 28.8517 388.048 27.2104 390.817 25.8657C391.212 25.7075 391.588 25.5295 391.944 25.3318C392.3 25.134 392.696 24.9758 393.131 24.8572C394.08 24.6199 394.93 24.6199 395.682 24.8572C396.473 25.0549 397.007 25.49 397.283 26.1623C397.442 26.5183 397.56 26.894 397.639 27.2895C397.758 27.685 397.837 28.0607 397.877 28.4167C397.956 28.7726 398.035 29.1285 398.114 29.4845C398.233 29.8404 398.391 30.1766 398.588 30.493C399.261 31.4027 400.21 32.075 401.436 32.51C402.702 32.9451 404.106 33.2219 405.648 33.3406C407.191 33.4197 408.792 33.3999 410.453 33.2813C412.154 33.1626 413.795 32.9846 415.377 32.7473C416.999 32.4705 418.482 32.1936 419.827 31.9168C421.171 31.6004 422.259 31.3236 423.09 31.0863C423.564 30.9281 423.92 30.9281 424.157 31.0863C424.395 31.2049 424.513 31.4027 424.513 31.6795C424.513 31.9168 424.395 32.1936 424.157 32.51C423.92 32.8264 423.584 33.0637 423.149 33.2219C421.923 33.6965 420.44 34.1514 418.7 34.5864C416.999 34.9819 415.199 35.2983 413.301 35.5356C411.442 35.7333 409.564 35.8124 407.665 35.7729C405.767 35.7333 403.987 35.5158 402.326 35.1203C400.704 34.7248 399.281 34.1316 398.055 33.3406C396.868 32.5496 396.018 31.5015 395.504 30.1964C395.306 29.6031 395.128 29.0692 394.97 28.5946C394.851 28.0805 394.693 27.685 394.495 27.4081C394.297 27.1313 394.001 27.0126 393.605 27.0522C393.249 27.0522 392.735 27.2697 392.063 27.7048C391.034 28.2189 390.046 28.7924 389.097 29.4252C388.147 30.0184 387.218 30.6314 386.308 31.2642C385.399 32.0157 384.568 32.7276 383.817 33.3999C383.065 34.0327 382.353 34.6853 381.681 35.3576C381.009 35.9904 380.356 36.6628 379.723 37.3747C379.09 38.0866 378.438 38.8578 377.766 39.6883C377.647 39.8861 377.509 40.0838 377.35 40.2816C377.192 40.4793 376.994 40.6968 376.757 40.9341C376.757 41.0132 376.52 41.0923 376.045 41.1714C375.847 41.1319 375.63 41.0726 375.393 40.9935C375.116 40.8748 374.878 40.7562 374.681 40.6375C374.483 40.2025 374.562 39.7081 374.918 39.1544C375.234 38.5611 375.531 38.1261 375.808 37.8493C376.52 36.7814 377.251 35.5949 378.003 34.2898C378.754 32.9451 379.526 31.6202 380.317 30.315C381.108 28.9703 381.899 27.7245 382.69 26.5776C383.52 25.3911 384.351 24.4419 385.181 23.73ZM422.771 36.0102C424.867 36.3266 427.24 36.4452 429.89 36.3661C432.54 36.2475 435.328 36.0102 438.255 35.6542C441.221 35.2983 444.266 34.8633 447.391 34.3491C450.515 33.835 453.6 33.3208 456.645 32.8067C459.691 32.2925 462.637 31.8377 465.485 31.4422C468.332 31.0072 470.982 30.7303 473.434 30.6117C473.988 30.849 474.383 31.2445 474.621 31.7981L473.968 32.5694C469.42 33.3604 464.852 34.092 460.264 34.7644C455.716 35.4367 451.168 36.1684 446.62 36.9594C443.653 37.4735 440.648 37.9877 437.602 38.5018C434.596 38.9764 431.61 39.273 428.644 39.3917C427.972 39.4312 427.26 39.4115 426.509 39.3324C425.797 39.2533 425.085 39.1148 424.373 38.9171C423.661 38.6798 422.989 38.3832 422.356 38.0272C421.723 37.6317 421.209 37.1571 420.813 36.6034C420.022 35.496 419.924 34.3491 420.517 33.1626C421.11 31.9366 422.079 30.7896 423.424 29.7218C424.808 28.6144 426.449 27.6257 428.348 26.7556C430.286 25.8855 432.184 25.2329 434.043 24.7979C435.941 24.3233 437.662 24.1453 439.204 24.2639C440.786 24.343 441.953 24.7979 442.704 25.6284C442.981 25.9448 443.218 26.3007 443.416 26.6962C443.653 27.0917 443.871 27.4477 444.069 27.7641C443.554 28.8715 442.823 29.7416 441.874 30.3744C440.924 31.0072 439.896 31.5015 438.789 31.8575C438.591 31.462 438.314 31.1258 437.958 30.849C437.602 30.5326 437.266 30.2557 436.95 30.0184C437.622 29.702 438.235 29.3263 438.789 28.8912C439.342 28.4562 439.698 27.8432 439.857 27.0522C436.693 27.2499 433.687 27.9223 430.839 29.0692C428.031 30.2162 425.559 31.9959 423.424 34.4084L422.771 36.0102ZM497.165 25.4504C497.006 26.0041 496.512 26.5578 495.681 27.1115C494.89 27.6652 493.902 28.1991 492.715 28.7133C491.529 29.1879 490.243 29.6427 488.859 30.0777C487.475 30.4732 486.11 30.8292 484.766 31.1456C483.461 31.462 482.254 31.7191 481.147 31.9168C480.079 32.075 479.268 32.1541 478.715 32.1541C478.042 32.1541 477.39 32.1541 476.757 32.1541C476.124 32.1145 475.472 32.1145 474.799 32.1541C474.245 32.5891 473.85 33.1428 473.613 33.8152C473.375 34.448 473.158 35.0808 472.96 35.7136C473.237 35.9113 473.474 36.1288 473.672 36.3661C473.909 36.6034 474.186 36.7616 474.503 36.8407C475.689 37.1176 477.172 37.256 478.952 37.256C480.732 37.2165 482.67 37.0978 484.766 36.9001C486.862 36.6628 489.037 36.3661 491.291 36.0102C493.546 35.6542 495.741 35.2785 497.876 34.883C500.012 34.4875 502.029 34.1118 503.928 33.7559C505.826 33.3999 507.447 33.1231 508.792 32.9253C510.611 32.6485 512.49 32.253 514.428 31.7388C516.366 31.2247 518.245 30.8885 520.064 30.7303C520.499 30.6908 520.875 30.7501 521.191 30.9083C521.547 31.0269 521.764 31.3236 521.844 31.7981C521.369 32.075 520.617 32.3716 519.589 32.688C518.561 32.9649 517.394 33.2615 516.089 33.5779C514.784 33.8943 513.38 34.2107 511.877 34.5271C510.414 34.8039 508.99 35.061 507.606 35.2983C506.221 35.5356 504.936 35.7729 503.75 36.0102C502.603 36.2079 501.673 36.3661 500.961 36.4848C499.933 36.6825 498.687 36.9396 497.224 37.256C495.761 37.5329 494.179 37.8295 492.478 38.1459C490.817 38.4227 489.077 38.6996 487.257 38.9764C485.478 39.2137 483.757 39.3917 482.096 39.5103C480.475 39.5894 478.952 39.5697 477.528 39.451C476.144 39.3324 475.017 39.0555 474.147 38.6205C472.644 37.869 471.675 36.9594 471.24 35.8915C470.765 34.7842 470.904 33.479 471.655 31.9761C472.248 30.7501 473.257 29.6031 474.681 28.5353C476.104 27.4675 477.706 26.538 479.486 25.747C481.266 24.9165 483.124 24.2639 485.062 23.7893C487.04 23.2752 488.859 22.9983 490.52 22.9588C492.221 22.8797 493.664 23.0379 494.851 23.4334C496.077 23.8289 496.848 24.5012 497.165 25.4504ZM476.994 30.0184C478.102 30.0184 479.407 29.9195 480.91 29.7218C482.452 29.524 483.994 29.2274 485.537 28.8319C487.079 28.3969 488.543 27.8827 489.927 27.2895C491.351 26.6962 492.478 26.0239 493.308 25.2725C491.924 25.2725 490.5 25.3515 489.037 25.5097C487.574 25.6679 486.13 25.9448 484.706 26.3403C483.322 26.6962 481.958 27.1906 480.613 27.8234C479.308 28.4167 478.102 29.1483 476.994 30.0184ZM542.387 46.6886C541.715 46.3722 541.26 45.9569 541.023 45.4428C540.746 44.9286 540.588 44.3947 540.548 43.841C540.509 43.3269 540.529 42.8523 540.608 42.4172C540.687 41.9822 540.746 41.6856 540.786 41.5274C541.102 40.0245 541.695 38.2645 542.565 36.2475C543.435 34.2305 544.464 32.1145 545.65 29.8998C546.837 27.6454 548.142 25.3713 549.566 23.0774C550.989 20.7836 552.413 18.6083 553.837 16.5517C555.261 14.4952 556.645 12.6363 557.99 10.9752C559.374 9.2746 560.6 7.91014 561.668 6.88184C562.142 7.27734 562.498 7.61352 562.736 7.89036C562.973 8.16721 563.131 8.40451 563.21 8.60226C563.289 8.76046 563.289 8.89888 563.21 9.01753C563.171 9.09663 563.131 9.17573 563.092 9.25483C562.063 10.2831 560.818 11.7465 559.354 13.6448C557.891 15.5432 556.348 17.6789 554.727 20.0519C553.145 22.3853 551.563 24.8572 549.981 27.4675C548.439 30.0382 547.054 32.5496 545.828 35.0017C544.642 37.4142 543.712 39.6488 543.04 41.7053C542.407 43.7619 542.19 45.423 542.387 46.6886ZM580.744 37.7306C584.027 38.1656 587.151 38.1854 590.117 37.7899C593.123 37.3549 596.208 36.7221 599.372 35.8915C599.807 36.0893 600.143 36.3464 600.38 36.6628C600.657 36.9396 600.697 37.3549 600.499 37.9086C599.154 38.3832 597.651 38.8182 595.99 39.2137C594.369 39.6092 592.688 39.9256 590.948 40.1629C589.247 40.3607 587.566 40.4595 585.905 40.4595C584.244 40.4595 582.721 40.2816 581.337 39.9256C580.665 39.7674 580.091 39.4906 579.617 39.0951C579.182 38.66 578.766 38.1656 578.371 37.612C578.252 36.5837 578.569 35.7333 579.32 35.061C581.416 33.1231 583.671 31.2642 586.083 29.4845C588.496 27.7048 590.849 25.8459 593.143 23.908C595.437 21.9701 597.572 19.9135 599.55 17.7382C601.527 15.563 603.129 13.1109 604.355 10.382C604.948 9.1164 605.166 8.10788 605.008 7.35644C604.85 6.605 604.454 6.07108 603.821 5.75468C603.188 5.43828 602.378 5.29986 601.389 5.33941C600.44 5.37896 599.471 5.53716 598.482 5.814C595.674 6.64455 593.202 7.92991 591.066 9.6701C588.931 11.4103 587.191 13.6053 585.846 16.2551C585.529 16.8088 585.352 17.4021 585.312 18.0349C585.272 18.6281 585.213 19.2411 585.134 19.8739C584.62 19.953 584.224 19.8739 583.948 19.6366C583.71 19.3598 583.512 19.0038 583.354 18.5688C582.959 17.5405 583.038 16.354 583.592 15.0093C584.145 13.6646 584.996 12.3199 586.143 10.9752C587.329 9.63055 588.713 8.38473 590.295 7.23779C591.917 6.0513 593.578 5.08233 595.278 4.33089C597.019 3.57945 598.719 3.1444 600.38 3.02575C602.081 2.9071 603.584 3.2235 604.889 3.97494C605.917 4.60774 606.609 5.41851 606.965 6.40725C607.361 7.39599 607.44 8.46383 607.203 9.61077C606.926 10.8764 606.432 12.1815 605.72 13.5262C605.047 14.8313 604.197 16.1562 603.169 17.5009C602.18 18.8061 601.073 20.0914 599.846 21.357C598.66 22.6226 597.454 23.8487 596.228 25.0352C595.002 26.1821 593.776 27.2499 592.55 28.2387C591.363 29.2274 590.275 30.0975 589.287 30.849C587.784 31.9959 586.301 33.1033 584.837 34.1711C583.414 35.239 582.049 36.4255 580.744 37.7306ZM610.498 42.1206C609.786 41.8438 609.114 41.5669 608.481 41.2901C607.888 41.0132 607.354 40.6968 606.879 40.3409C606.405 39.9454 606.009 39.4708 605.693 38.9171C605.416 38.3238 605.238 37.5724 605.159 36.6628C605.001 35.0808 605.119 33.2417 605.515 31.1456C605.95 29.0494 606.583 26.894 607.413 24.6792C608.244 22.4249 609.252 20.1705 610.439 17.9162C611.625 15.6619 612.911 13.5855 614.295 11.6871C615.719 9.7492 617.202 8.08811 618.744 6.70387C620.287 5.31963 621.849 4.35066 623.431 3.79697C624.538 3.40147 625.586 3.28282 626.575 3.44102C627.564 3.55967 628.434 3.89585 629.185 4.44954C629.976 4.96368 630.609 5.67558 631.084 6.58522C631.598 7.45531 631.894 8.46383 631.974 9.61077C632.171 12.3002 631.815 14.8709 630.906 17.323C630.431 18.6281 629.798 20.1112 629.007 21.7723C628.256 23.4334 627.366 25.134 626.338 26.8742C625.309 28.6144 624.162 30.3348 622.897 32.0354C621.671 33.7361 620.385 35.2983 619.041 36.7221C617.696 38.1063 616.292 39.2928 614.829 40.2816C613.405 41.2308 611.961 41.8438 610.498 42.1206ZM608.6 39.629C609.035 39.629 609.49 39.629 609.964 39.629C610.478 39.5894 610.953 39.4708 611.388 39.273C612.416 38.7984 613.563 37.9877 614.829 36.8407C616.094 35.6938 617.36 34.3689 618.625 32.866C619.891 31.3631 621.117 29.7416 622.304 28.0014C623.53 26.2216 624.617 24.4815 625.566 22.7808C626.516 21.0406 627.307 19.3993 627.939 17.8569C628.572 16.3144 628.948 14.9698 629.067 13.8228C629.146 12.9132 629.245 11.9442 629.363 10.9159C629.521 9.88762 629.561 8.91866 629.482 8.00901C629.403 6.86207 628.988 6.15018 628.236 5.87333C627.524 5.55693 626.694 5.53716 625.744 5.814C625.23 5.9722 624.775 6.18972 624.38 6.46657C623.984 6.70387 623.549 6.90162 623.075 7.05982C622.877 7.53442 622.719 8.02879 622.6 8.54293C622.482 9.01753 622.383 9.5119 622.304 10.026H619.99C619.12 11.0543 618.25 12.0233 617.38 12.9329C616.51 13.8426 615.719 14.8709 615.007 16.0178C614.453 16.8879 613.82 17.936 613.108 19.162C612.436 20.3881 611.764 21.713 611.091 23.1368C610.458 24.5606 609.865 26.0239 609.312 27.5268C608.758 29.0297 608.323 30.5128 608.006 31.9761C607.73 33.4395 607.611 34.8435 607.65 36.1882C607.73 37.4933 608.046 38.6402 608.6 39.629ZM631.668 37.7306C634.951 38.1656 638.075 38.1854 641.041 37.7899C644.047 37.3549 647.132 36.7221 650.296 35.8915C650.731 36.0893 651.067 36.3464 651.304 36.6628C651.581 36.9396 651.621 37.3549 651.423 37.9086C650.078 38.3832 648.576 38.8182 646.914 39.2137C645.293 39.6092 643.612 39.9256 641.872 40.1629C640.171 40.3607 638.49 40.4595 636.829 40.4595C635.168 40.4595 633.646 40.2816 632.261 39.9256C631.589 39.7674 631.015 39.4906 630.541 39.0951C630.106 38.66 629.691 38.1656 629.295 37.612C629.176 36.5837 629.493 35.7333 630.244 35.061C632.34 33.1231 634.595 31.2642 637.007 29.4845C639.42 27.7048 641.773 25.8459 644.067 23.908C646.361 21.9701 648.496 19.9135 650.474 17.7382C652.451 15.563 654.053 13.1109 655.279 10.382C655.872 9.1164 656.09 8.10788 655.932 7.35644C655.774 6.605 655.378 6.07108 654.745 5.75468C654.113 5.43828 653.302 5.29986 652.313 5.33941C651.364 5.37896 650.395 5.53716 649.406 5.814C646.598 6.64455 644.126 7.92991 641.991 9.6701C639.855 11.4103 638.115 13.6053 636.77 16.2551C636.454 16.8088 636.276 17.4021 636.236 18.0349C636.196 18.6281 636.137 19.2411 636.058 19.8739C635.544 19.953 635.148 19.8739 634.872 19.6366C634.634 19.3598 634.437 19.0038 634.278 18.5688C633.883 17.5405 633.962 16.354 634.516 15.0093C635.069 13.6646 635.92 12.3199 637.067 10.9752C638.253 9.63055 639.637 8.38473 641.219 7.23779C642.841 6.0513 644.502 5.08233 646.203 4.33089C647.943 3.57945 649.643 3.1444 651.304 3.02575C653.005 2.9071 654.508 3.2235 655.813 3.97494C656.841 4.60774 657.534 5.41851 657.89 6.40725C658.285 7.39599 658.364 8.46383 658.127 9.61077C657.85 10.8764 657.356 12.1815 656.644 13.5262C655.971 14.8313 655.121 16.1562 654.093 17.5009C653.104 18.8061 651.997 20.0914 650.771 21.357C649.584 22.6226 648.378 23.8487 647.152 25.0352C645.926 26.1821 644.7 27.2499 643.474 28.2387C642.287 29.2274 641.2 30.0975 640.211 30.849C638.708 31.9959 637.225 33.1033 635.761 34.1711C634.338 35.239 632.973 36.4255 631.668 37.7306ZM655.964 30.9676C656.478 29.702 657.19 28.1596 658.1 26.3403C659.049 24.521 660.117 22.6226 661.303 20.6451C662.529 18.6677 663.854 16.6902 665.278 14.7127C666.702 12.6956 668.146 10.8764 669.609 9.25483C671.112 7.59374 672.595 6.2095 674.058 5.10211C675.522 3.99472 676.926 3.32237 678.27 3.08508C679.417 3.36192 679.991 4.15292 679.991 5.45806C678.923 5.6558 677.815 6.1304 676.669 6.88184C675.522 7.59374 674.394 8.48361 673.287 9.55145C672.18 10.5797 671.092 11.7267 670.024 12.9923C668.956 14.2579 667.968 15.5432 667.058 16.8484C666.148 18.1535 665.318 19.4191 664.566 20.6451C663.854 21.8712 663.261 22.9786 662.787 23.9673C663.103 24.4024 663.4 24.5606 663.676 24.4419C663.993 24.2837 664.309 24.1255 664.626 23.9673C665.812 23.4927 667.137 23.0774 668.6 22.7215C670.103 22.3655 671.567 22.2271 672.99 22.3062C674.454 22.3458 675.798 22.7017 677.024 23.3741C678.29 24.0069 679.279 25.0549 679.991 26.5183C680.386 27.3488 680.406 28.3376 680.05 29.4845C679.734 30.6314 679.16 31.8179 678.33 33.044C677.539 34.27 676.53 35.4763 675.304 36.6628C674.118 37.8097 672.832 38.838 671.448 39.7476C670.064 40.6573 668.64 41.3692 667.177 41.8833C665.713 42.3579 664.329 42.5359 663.024 42.4172C661.758 42.2986 660.592 41.824 659.524 40.9935C658.495 40.1234 657.685 38.7787 657.091 36.9594C656.815 36.0497 656.577 35.1599 656.38 34.2898C656.182 33.3801 655.984 32.4705 655.786 31.5609L655.964 30.9676ZM678.092 26.8742C676.629 25.8064 674.731 25.3318 672.397 25.4504C670.103 25.5691 667.691 26.103 665.16 27.0522C663.894 27.5268 662.767 28.1991 661.778 29.0692C660.829 29.9393 660.117 30.9478 659.642 32.0948C659.168 33.2022 658.99 34.4084 659.108 35.7136C659.227 36.9792 659.781 38.2645 660.77 39.5697C662.352 39.6488 664.092 39.3521 665.99 38.6798C667.928 38.0075 669.747 37.0978 671.448 35.9509C673.188 34.8039 674.671 33.4592 675.897 31.9168C677.163 30.3348 677.895 28.6539 678.092 26.8742Z" fill="black"/>
<path d="M47.7036 137.254C167.538 121.225 454.606 93.9763 644.204 113.211" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "Self-Awareness / 2025": `<svg width="821" height="142" viewBox="0 0 821 142" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M10.6785 30.9079C9.80844 31.4616 8.91857 31.9955 8.00893 32.5096C7.09929 33.0238 6.22919 33.5775 5.39865 34.1707C4.68676 34.6849 4.03419 35.3177 3.44094 36.0691C2.8477 36.8206 2.43242 37.6313 2.19513 38.5014C1.95783 39.332 1.95783 40.1625 2.19513 40.993C2.39287 41.8236 2.92679 42.5553 3.79689 43.1881C5.06248 44.1372 6.80266 44.8096 9.01745 45.2051C11.2322 45.561 13.7041 45.6797 16.433 45.561C19.2015 45.4819 22.1479 45.2051 25.2724 44.7305C28.4363 44.2163 31.6003 43.544 34.7643 42.7135C37.9283 41.8829 40.9934 40.9139 43.9596 39.8066C46.9654 38.6992 49.6745 37.5127 52.0871 36.2471C54.5391 34.9815 56.6155 33.6566 58.3161 32.2723C60.0563 30.8485 61.2428 29.405 61.8756 27.9416C61.8756 27.1507 61.6779 26.597 61.2824 26.2806C60.8869 25.9246 60.3925 25.5884 59.7992 25.272C57.6636 24.046 55.2906 23.2155 52.6803 22.7804C50.1096 22.3058 47.5982 22.0487 45.1461 22.0092C39.7673 21.9301 34.4083 21.8905 29.0691 21.8905C23.7695 21.8905 18.4303 22.029 13.0515 22.3058C12.0232 22.3849 10.9949 22.3849 9.96664 22.3058C8.9779 22.2267 7.98916 22.0685 7.00041 21.8312C6.16987 21.6335 5.5964 21.3171 5.28 20.882C4.9636 20.4074 4.82518 19.8933 4.86473 19.3396C4.94383 18.7859 5.14158 18.2322 5.45798 17.6785C5.81392 17.0853 6.22919 16.5711 6.70379 16.1361C8.20668 14.7518 10.1446 13.4269 12.5176 12.1613C14.9301 10.8957 17.58 9.70924 20.4671 8.60185C23.3938 7.45491 26.4589 6.40684 29.6624 5.45765C32.8659 4.50846 35.9903 3.67791 39.0357 2.96602C42.1205 2.21457 45.0274 1.60155 47.7564 1.12696C50.5248 0.612809 52.9176 0.256862 54.9346 0.0591135C55.4488 0.0195643 56.1014 0.0195643 56.8923 0.0591135C57.7229 0.0591135 58.5337 0.138213 59.3247 0.296412C60.1552 0.454611 60.9264 0.672134 61.6383 0.948981C62.3502 1.18628 62.8841 1.50268 63.2401 1.89818C63.6751 2.37277 63.952 2.86714 64.0706 3.38129C64.1893 3.89543 64.1893 4.40958 64.0706 4.92373C63.952 5.43787 63.7344 5.93224 63.418 6.40684C63.1412 6.88144 62.805 7.31648 62.4095 7.71198C61.6976 8.38432 60.7484 9.07644 59.562 9.78834C58.3755 10.4607 57.0308 11.1133 55.5279 11.746C54.0645 12.3788 52.5023 12.9919 50.8412 13.5851C49.2197 14.1388 47.6179 14.653 46.036 15.1275C44.4935 15.5626 43.0104 15.9383 41.5866 16.2547C40.2024 16.5316 39.0357 16.7293 38.0865 16.848L37.7898 15.9581L37.8492 15.0089C38.8379 14.732 40.0244 14.3959 41.4086 14.0004C42.8324 13.6049 44.3353 13.1698 45.9173 12.6952C47.4993 12.1811 49.1011 11.6274 50.7226 11.0342C52.3441 10.4409 53.8668 9.80811 55.2906 9.13577C56.7539 8.46342 58.0591 7.7713 59.206 7.05941C60.3925 6.30797 61.3021 5.53675 61.9349 4.74575C61.6185 3.99431 61.1439 3.55926 60.5111 3.44061C59.8783 3.28242 59.2258 3.18354 58.5534 3.14399C54.994 3.02534 51.217 3.28241 47.2224 3.91521C43.2675 4.548 39.2927 5.4181 35.2982 6.52549C31.3432 7.63288 27.4872 8.93802 23.7299 10.4409C19.9727 11.9042 16.5319 13.4269 13.4075 15.0089C13.0515 15.2066 12.5967 15.4439 12.043 15.7208C11.4893 15.9976 10.9158 16.314 10.3226 16.67C9.76889 17.0259 9.23497 17.3819 8.72082 17.7378C8.24623 18.0938 7.89028 18.4102 7.65298 18.687C7.65298 19.1221 7.83096 19.3594 8.1869 19.3989C8.54285 19.3989 8.85925 19.3989 9.1361 19.3989C12.7351 19.3198 16.2748 19.2407 19.7552 19.1616C23.2751 19.0825 26.8346 18.9836 30.4336 18.865C31.6596 18.8254 33.1823 18.7859 35.0016 18.7463C36.8209 18.7068 38.7588 18.7266 40.8154 18.8057C42.872 18.8452 44.9681 18.9639 47.1038 19.1616C49.279 19.3198 51.3356 19.5769 53.2735 19.9328C55.2115 20.2888 56.9714 20.7634 58.5534 21.3566C60.1354 21.9499 61.3615 22.7013 62.2316 23.611C62.9434 24.3228 63.418 25.0941 63.6553 25.9246C63.8926 26.7552 63.952 27.6055 63.8333 28.4756C63.7147 29.3061 63.4378 30.1169 63.0028 30.9079C62.5677 31.6989 62.0338 32.4305 61.401 33.1029C59.4631 35.199 56.9714 37.0974 53.9261 38.798C50.9203 40.4987 47.697 42.0016 44.2562 43.3067C40.8549 44.5723 37.4339 45.6401 33.9931 46.5102C30.5918 47.4199 27.5267 48.0724 24.7978 48.4679C21.792 48.9425 18.8258 49.1403 15.8991 49.0612C12.9724 49.0216 10.0457 48.5668 7.11906 47.6967C4.78563 46.9848 3.04544 45.9763 1.8985 44.6712C0.751562 43.366 0.158317 41.9422 0.118767 40.3998C0.0396676 38.8574 0.514264 37.2951 1.54256 35.7132C2.5313 34.0916 4.01441 32.6283 5.9919 31.3231C6.62469 30.8881 7.23771 30.5321 7.83096 30.2553C8.4242 29.9785 9.09655 29.7807 9.84799 29.6621L10.6785 30.9079ZM94.3498 28.2976C94.1916 28.8513 93.6972 29.405 92.8666 29.9587C92.0757 30.5124 91.0869 31.0463 89.9004 31.5604C88.7139 32.035 87.4286 32.4899 86.0443 32.9249C84.6601 33.3204 83.2956 33.6764 81.9509 33.9927C80.6458 34.3091 79.4395 34.5662 78.3321 34.764C77.2643 34.9222 76.4535 35.0013 75.8998 35.0013C75.2275 35.0013 74.5749 35.0013 73.9421 35.0013C73.3093 34.9617 72.6568 34.9617 71.9844 35.0013C71.4307 35.4363 71.0352 35.99 70.7979 36.6624C70.5606 37.2951 70.3431 37.9279 70.1454 38.5607C70.4222 38.7585 70.6595 38.976 70.8572 39.2133C71.0945 39.4506 71.3714 39.6088 71.6878 39.6879C72.8743 39.9648 74.3574 40.1032 76.1371 40.1032C77.9169 40.0636 79.8548 39.945 81.9509 39.7472C84.0471 39.5099 86.2223 39.2133 88.4766 38.8574C90.731 38.5014 92.926 38.1257 95.0617 37.7302C97.1973 37.3347 99.2144 36.959 101.113 36.603C103.011 36.2471 104.633 35.9702 105.977 35.7725C107.797 35.4956 109.675 35.1001 111.613 34.586C113.551 34.0718 115.43 33.7357 117.249 33.5775C117.684 33.5379 118.06 33.5973 118.376 33.7554C118.732 33.8741 118.95 34.1707 119.029 34.6453C118.554 34.9222 117.803 35.2188 116.774 35.5352C115.746 35.812 114.579 36.1087 113.274 36.4251C111.969 36.7415 110.565 37.0578 109.062 37.3742C107.599 37.6511 106.175 37.9082 104.791 38.1455C103.407 38.3828 102.121 38.6201 100.935 38.8574C99.7878 39.0551 98.8584 39.2133 98.1465 39.332C97.1182 39.5297 95.8724 39.7868 94.4091 40.1032C92.9457 40.38 91.3638 40.6766 89.6631 40.993C88.002 41.2699 86.2619 41.5467 84.4426 41.8236C82.6628 42.0609 80.9424 42.2389 79.2813 42.3575C77.6598 42.4366 76.1371 42.4168 74.7133 42.2982C73.3291 42.1795 72.2019 41.9027 71.3318 41.4676C69.829 40.7162 68.86 39.8066 68.4249 38.7387C67.9503 37.6313 68.0888 36.3262 68.8402 34.8233C69.4335 33.5973 70.442 32.4503 71.8658 31.3825C73.2896 30.3146 74.8913 29.3852 76.6711 28.5942C78.4508 27.7637 80.3096 27.1111 82.2476 26.6365C84.225 26.1224 86.0443 25.8455 87.7054 25.806C89.4061 25.7269 90.8496 25.8851 92.0361 26.2806C93.2621 26.6761 94.0334 27.3484 94.3498 28.2976ZM74.1794 32.8656C75.2868 32.8656 76.592 32.7667 78.0948 32.569C79.6373 32.3712 81.1797 32.0746 82.7222 31.6791C84.2646 31.244 85.7279 30.7299 87.1122 30.1367C88.536 29.5434 89.6631 28.8711 90.4937 28.1196C89.1094 28.1196 87.6856 28.1987 86.2223 28.3569C84.759 28.5151 83.3154 28.792 81.8916 29.1875C80.5074 29.5434 79.1429 30.0378 77.7982 30.6706C76.4931 31.2638 75.2868 31.9955 74.1794 32.8656ZM135.809 10.4409C135.611 10.876 135.374 11.2517 135.097 11.5681C134.266 12.5568 133.278 13.7038 132.131 15.0089C130.984 16.2745 129.797 17.639 128.571 19.1023C127.385 20.5656 126.218 22.1081 125.071 23.7296C123.924 25.3116 122.916 26.9134 122.046 28.5349C121.175 30.1169 120.483 31.6989 119.969 33.2809C119.495 34.8233 119.317 36.2669 119.435 37.6115C120.108 38.5212 121.116 39.1738 122.461 39.5693C123.845 39.9252 125.467 40.1032 127.325 40.1032C129.184 40.0636 131.201 39.8857 133.376 39.5693C135.591 39.2529 137.846 38.8574 140.139 38.3828C142.433 37.9082 144.707 37.394 146.962 36.8403C149.256 36.2471 151.391 35.7132 153.369 35.2386C155.386 34.7244 157.205 34.3091 158.827 33.9927C160.448 33.6368 161.734 33.4193 162.683 33.3402L163.513 34.4673L162.92 35.2386C160.824 36.0296 158.728 36.7217 156.632 37.3149C154.536 37.9082 152.42 38.4421 150.284 38.9167C148.148 39.3517 145.993 39.767 143.818 40.1625C141.682 40.558 139.526 40.9733 137.351 41.4083C136.165 41.6456 134.741 41.8829 133.08 42.1202C131.419 42.318 129.718 42.4168 127.978 42.4168C126.277 42.4168 124.616 42.2784 122.995 42.0016C121.373 41.6852 120.028 41.1315 118.961 40.3405C117.893 39.5495 117.201 38.4816 116.884 37.1369C116.528 35.7527 116.746 33.9927 117.537 31.8571C118.249 29.9982 119.198 28.0207 120.384 25.9246C121.61 23.8285 122.955 21.7521 124.418 19.6955C125.882 17.639 127.404 15.701 128.986 13.8817C130.608 12.0624 132.17 10.5002 133.673 9.19509L134.86 8.83914L135.809 10.4409ZM188.712 26.1619C189.187 25.2918 189.76 24.5008 190.433 23.7889C191.105 23.077 191.777 22.3651 192.45 21.6532C193.162 20.9413 193.814 20.2097 194.408 19.4582C195.04 18.7068 195.535 17.8762 195.891 16.9666C195.456 16.7293 194.803 16.848 193.933 17.3226C193.102 17.7576 192.133 18.4102 191.026 19.2803C189.958 20.1108 188.831 21.0798 187.645 22.1872C186.498 23.255 185.39 24.3228 184.322 25.3907C183.294 26.419 182.365 27.3484 181.534 28.1789C180.743 29.0095 180.189 29.6027 179.873 29.9587C180.189 30.2355 180.486 30.5124 180.763 30.7892C181.04 31.0265 181.317 31.3034 181.593 31.6198C182.226 31.6198 183.255 31.5802 184.678 31.5011C186.142 31.3825 187.743 31.2836 189.484 31.2045C191.263 31.0858 193.102 31.0265 195.001 31.0265C196.899 31.0265 198.639 31.1254 200.221 31.3231C201.843 31.4813 203.188 31.778 204.255 32.213C205.323 32.6481 205.916 33.2809 206.035 34.1114L205.383 34.2894C203.88 33.8939 202.159 33.6763 200.221 33.6368C198.283 33.5577 196.286 33.5577 194.23 33.6368C192.213 33.7159 190.215 33.8345 188.238 33.9927C186.26 34.1509 184.461 34.2498 182.839 34.2894C182.048 36.1482 180.901 38.2443 179.398 40.5778C177.935 42.8717 176.314 45.1458 174.534 47.4001C172.754 49.6544 170.895 51.7506 168.957 53.6885C167.019 55.6264 165.2 57.1491 163.499 58.2565C162.985 58.5729 162.471 58.7311 161.957 58.7311C161.443 58.7311 160.988 58.5927 160.593 58.3158C160.197 58.0785 159.9 57.7226 159.703 57.248C159.465 56.8129 159.386 56.2988 159.465 55.7055C159.624 54.5586 160.138 53.0952 161.008 51.3155C161.878 49.5358 162.867 47.7165 163.974 45.8577C165.121 43.9988 166.268 42.2389 167.415 40.5778C168.562 38.8771 169.511 37.5127 170.262 36.4844C170.025 36.1284 169.551 35.99 168.839 36.0691C168.127 36.1087 167.276 36.2471 166.288 36.4844C165.339 36.7217 164.29 36.9985 163.144 37.3149C161.997 37.5918 160.889 37.8093 159.821 37.9675C158.753 38.1257 157.785 38.1652 156.914 38.0861C156.005 38.007 155.293 37.6709 154.779 37.0776C154.779 36.603 155.154 36.1087 155.906 35.5945C156.657 35.0804 157.646 34.586 158.872 34.1114C160.059 33.6368 161.364 33.2018 162.788 32.8063C164.251 32.3712 165.655 31.9955 167 31.6791C168.344 31.3231 169.551 31.0463 170.618 30.8485C171.726 30.6112 172.517 30.4531 172.991 30.374C174.059 30.2158 175.226 29.6423 176.492 28.6535C177.757 27.6648 179.023 26.5376 180.288 25.272C181.593 23.9669 182.839 22.6815 184.026 21.4159C185.212 20.1108 186.221 19.0627 187.051 18.2717C187.803 17.5994 188.594 17.0062 189.424 16.492C190.255 15.9383 191.066 15.3846 191.857 14.8309C192.924 14.0795 193.933 13.6247 194.882 13.4665C195.871 13.2687 196.701 13.328 197.374 13.6444C198.086 13.9213 198.6 14.4354 198.916 15.1869C199.233 15.9383 199.252 16.848 198.976 17.9158C198.264 18.8254 197.591 19.7153 196.958 20.5854C196.326 21.4555 195.653 22.3058 194.941 23.1364C194.269 23.9274 193.518 24.6788 192.687 25.3907C191.896 26.063 190.947 26.6761 189.84 27.2298L188.712 26.1619ZM162.61 55.8835C163.242 55.488 164.053 54.7959 165.042 53.8071C166.031 52.8579 167.098 51.7308 168.245 50.4256C169.432 49.1205 170.618 47.7165 171.805 46.2136C172.991 44.7107 174.099 43.2671 175.127 41.8829C176.155 40.4591 177.025 39.154 177.737 37.9675C178.489 36.7415 178.983 35.7725 179.22 35.0606C178.588 35.0606 177.975 35.1001 177.381 35.1792C176.788 35.2188 176.175 35.2386 175.542 35.2386C174.554 36.3855 173.387 37.8291 172.042 39.5693C170.737 41.3094 169.432 43.1485 168.127 45.0864C166.861 47.0244 165.714 48.9425 164.686 50.8409C163.658 52.7789 162.966 54.4597 162.61 55.8835ZM227.804 32.4503C224.442 32.7667 221.041 32.9447 217.6 32.9842C214.159 32.9842 210.758 33.182 207.396 33.5775C207.04 33.1029 206.664 32.6678 206.269 32.2723C206.822 31.9955 207.633 31.7384 208.701 31.5011C209.808 31.2243 211.034 31.0067 212.379 30.8485C213.724 30.6508 215.128 30.4926 216.591 30.374C218.094 30.2553 219.538 30.196 220.922 30.196C222.306 30.1564 223.552 30.1762 224.659 30.2553C225.767 30.3344 226.637 30.4531 227.27 30.6112C227.705 30.7694 227.962 31.0265 228.041 31.3825C228.12 31.7384 228.041 32.0944 227.804 32.4503ZM272.658 25.3314C269.178 26.3201 265.698 27.2891 262.217 28.2383C258.737 29.1479 255.257 30.0773 251.776 31.0265C249.403 34.1114 247.149 37.2754 245.013 40.5184C242.917 43.722 241.296 47.2617 240.149 51.1375C239.199 51.3353 238.626 50.8805 238.428 49.7731C238.23 48.3888 238.369 46.9453 238.843 45.4424C239.358 43.979 240.03 42.5355 240.86 41.1117C241.691 39.6879 242.561 38.3037 243.471 36.959C244.42 35.5747 245.211 34.3091 245.844 33.1622C243.075 34.0718 240.307 34.9617 237.538 35.8318C234.809 36.7019 232.14 37.7895 229.53 39.0947L229.47 41.1117C228.679 41.349 227.987 41.349 227.394 41.1117C226.761 40.8744 226.168 40.4196 225.614 39.7472C225.614 39.3122 225.851 38.8574 226.326 38.3828C226.761 37.9082 227.374 37.4336 228.165 36.959C228.916 36.4844 229.806 36.0296 230.835 35.5945C231.823 35.1199 232.891 34.6651 234.038 34.23C235.304 33.7554 236.589 33.3006 237.894 32.8656C239.199 32.4305 240.425 32.035 241.572 31.6791C242.719 31.3231 243.728 31.0265 244.598 30.7892C245.508 30.5124 246.18 30.3146 246.615 30.196C248.118 29.6818 249.463 28.7326 250.649 27.3484C252.666 25.015 254.703 22.7804 256.759 20.6447C258.856 18.4695 261.031 16.4327 263.285 14.5343C265.54 12.5964 267.893 10.7969 270.345 9.13577C272.797 7.47468 275.387 5.99157 278.116 4.68643C279.461 3.97453 280.984 3.51971 282.684 3.32196C283.436 3.24286 284.088 3.32196 284.642 3.55926C285.235 3.75701 285.71 4.07341 286.066 4.50845C286.422 4.9435 286.659 5.47742 286.778 6.11022C286.936 6.74301 286.936 7.43513 286.778 8.18658C286.619 8.89847 286.264 9.86744 285.71 11.0935C285.196 12.28 284.602 13.5258 283.93 14.8309C283.258 16.0965 282.566 17.3028 281.854 18.4497C281.181 19.5967 280.608 20.4668 280.133 21.06C280.647 21.06 281.34 21.06 282.21 21.06C283.08 21.0204 283.97 21.0204 284.879 21.06C285.828 21.0995 286.718 21.1786 287.549 21.2973C288.379 21.4159 289.012 21.5741 289.447 21.7719C289.764 21.9301 290.08 22.2069 290.396 22.6024C290.713 22.9584 290.99 23.255 291.227 23.4923C290.792 23.6901 290.396 23.7889 290.041 23.7889C289.685 23.7494 289.329 23.6901 288.973 23.611C288.617 23.4923 288.261 23.4132 287.905 23.3737C287.588 23.2946 287.252 23.2748 286.896 23.3143C285.393 23.5912 283.891 23.7889 282.388 23.9076C280.885 23.9867 279.362 24.1449 277.82 24.3822C274.181 29.3259 270.543 34.2498 266.904 39.154C263.265 44.0581 259.607 48.9821 255.929 53.9258L254.624 52.7393C254.663 52.1856 255.059 51.2364 255.81 49.8917C256.601 48.547 257.59 47.0244 258.777 45.3237C260.003 43.5835 261.327 41.7445 262.751 39.8066C264.215 37.8686 265.619 36.0098 266.963 34.23C268.308 32.4108 269.514 30.7694 270.582 29.3061C271.65 27.8032 272.421 26.6365 272.896 25.806L272.658 25.3314ZM284.583 5.81359C283.475 5.4972 282.091 5.67517 280.43 6.34751C278.808 6.98031 277.048 7.9295 275.15 9.19509C273.291 10.4211 271.373 11.8449 269.396 13.4665C267.418 15.088 265.54 16.7095 263.76 18.3311C261.98 19.9526 260.378 21.4753 258.954 22.8991C257.57 24.3228 256.522 25.4302 255.81 26.2212L255.573 27.2298C257.827 26.6761 260.042 26.0235 262.217 25.272C264.393 24.5206 266.607 23.9076 268.862 23.433C269.93 23.1561 270.997 22.9386 272.065 22.7804C273.173 22.5827 274.26 22.3651 275.328 22.1278C276.159 21.0995 277.068 19.9328 278.057 18.6277C279.046 17.3226 279.995 15.9581 280.905 14.5343C281.854 13.1105 282.665 11.6669 283.337 10.2036C284.009 8.70072 284.424 7.23738 284.583 5.81359ZM287.166 31.4418C285.821 32.6678 284.734 34.0125 283.903 35.4759C283.191 36.7019 282.756 37.6511 282.598 38.3234C282.44 38.9562 282.499 39.3517 282.776 39.5099C283.092 39.6681 283.626 39.6286 284.378 39.3913C285.129 39.1144 286.059 38.6794 287.166 38.0861C290.567 36.2273 293.969 34.1509 297.37 31.8571C297.924 32.0944 298.477 32.391 299.031 32.7469C299.229 33.3006 299.308 33.8939 299.268 34.5267C299.229 35.1199 299.189 35.7132 299.15 36.3064C299.15 36.8996 299.209 37.4731 299.328 38.0268C299.486 38.541 299.822 39.0353 300.336 39.5099C301.523 39.8659 302.848 39.8857 304.311 39.5693C305.774 39.2133 307.277 38.6201 308.82 37.7895C310.402 36.959 311.944 35.9702 313.447 34.8233C314.989 33.6764 316.413 32.4701 317.718 31.2045C319.063 29.9389 320.249 28.6931 321.278 27.467C322.306 26.241 323.097 25.1336 323.651 24.1449C323.967 23.6307 324.165 23.0573 324.244 22.4245C324.363 21.7917 324.521 21.1984 324.718 20.6447C326.103 20.8425 326.834 21.4753 326.913 22.5431C326.993 23.611 326.597 24.8963 325.727 26.3992C324.896 27.9021 323.67 29.5236 322.049 31.2638C320.467 33.004 318.687 34.6453 316.71 36.1878C314.772 37.6906 312.735 38.976 310.599 40.0439C308.503 41.1117 306.486 41.7445 304.548 41.9422C302.65 42.14 300.949 41.8038 299.446 40.9337C297.943 40.0241 296.836 38.3432 296.124 35.8911C295.531 36.2075 294.799 36.6624 293.929 37.2556C293.099 37.8093 292.189 38.4025 291.2 39.0353C290.211 39.6286 289.183 40.202 288.115 40.7557C287.087 41.2699 286.078 41.6852 285.09 42.0016C284.101 42.2784 283.172 42.3773 282.301 42.2982C281.471 42.2191 280.759 41.8434 280.166 41.171C279.652 40.6173 279.533 39.7472 279.81 38.5607C280.047 37.3742 280.482 36.168 281.115 34.9419C281.748 33.7159 282.46 32.6481 283.251 31.7384C284.081 30.8288 284.793 30.374 285.386 30.374C285.861 30.1762 286.197 30.2355 286.395 30.5519C286.593 30.8288 286.85 31.1254 287.166 31.4418ZM327.179 42.0609C326.902 41.7445 326.606 41.4479 326.289 41.171C325.973 40.8546 325.716 40.5382 325.518 40.2218C325.281 39.8659 325.162 39.5099 325.162 39.154C325.122 38.7585 325.261 38.3234 325.577 37.8488C326.091 37.0578 326.764 36.2866 327.594 35.5352C328.425 34.7442 329.354 33.973 330.383 33.2215C331.767 32.1932 333.21 31.2638 334.713 30.4333C336.216 29.6027 337.541 28.9106 338.688 28.3569C339.637 27.9219 340.408 27.7834 341.002 27.9416C341.595 28.0603 342.129 28.614 342.603 29.6027L342.307 30.5519C341.199 30.6706 340.151 30.9474 339.163 31.3825C338.174 31.778 337.225 32.2723 336.315 32.8656C335.405 33.4588 334.516 34.0916 333.645 34.764C332.775 35.4363 331.905 36.0889 331.035 36.7217C331.312 37.0381 331.925 37.0183 332.874 36.6624C333.863 36.2669 334.931 35.7527 336.078 35.1199C337.225 34.4871 338.332 33.8543 339.4 33.2215C340.468 32.5887 341.219 32.1735 341.654 31.9757C342.406 31.6593 342.979 31.6593 343.375 31.9757C343.81 32.2526 344.225 32.7272 344.62 33.3995C344.541 34.0718 344.344 34.6849 344.027 35.2386C343.711 35.7923 343.375 36.3657 343.019 36.959C342.702 37.5127 342.406 38.0861 342.129 38.6794C341.892 39.2331 341.793 39.8461 341.832 40.5184C342.307 40.9535 342.841 41.171 343.434 41.171C344.067 41.1315 344.68 41.0524 345.273 40.9337C350.573 39.9054 355.793 38.7189 360.935 37.3742C366.076 36.0296 371.277 34.7837 376.537 33.6368C376.735 33.9136 376.913 34.1905 377.071 34.4673C377.229 34.7046 377.407 34.9617 377.605 35.2386C376.853 35.5945 375.588 36.0493 373.808 36.603C372.068 37.1567 370.051 37.75 367.757 38.3828C365.463 39.0156 363.031 39.6484 360.46 40.2811C357.929 40.9139 355.497 41.4874 353.163 42.0016C350.83 42.4762 348.734 42.8717 346.875 43.1881C345.056 43.5044 343.731 43.6429 342.9 43.6033C341.793 43.5638 340.982 43.2869 340.468 42.7728C339.954 42.2586 339.637 41.6258 339.519 40.8744C339.4 40.0834 339.42 39.2726 339.578 38.4421C339.736 37.572 339.914 36.8008 340.112 36.1284C339.044 36.603 337.976 37.1567 336.908 37.7895C335.88 38.3828 334.852 38.976 333.823 39.5693C332.795 40.1229 331.727 40.6371 330.62 41.1117C329.513 41.5467 328.366 41.8631 327.179 42.0609ZM380.663 26.5772C380.98 26.6958 381.356 26.8343 381.791 26.9925C382.226 27.1111 382.601 27.21 382.918 27.2891C382.245 28.2778 381.553 29.2666 380.841 30.2553C380.169 31.244 379.536 32.2921 378.943 33.3995C378.864 33.5577 378.824 33.6368 378.824 33.6368C381.039 31.6989 383.531 30.0576 386.299 28.7129C386.695 28.5547 387.07 28.3767 387.426 28.1789C387.782 27.9812 388.178 27.823 388.613 27.7043C389.562 27.467 390.412 27.467 391.164 27.7043C391.955 27.9021 392.489 28.3371 392.766 29.0095C392.924 29.3654 393.042 29.7412 393.122 30.1367C393.24 30.5321 393.319 30.9079 393.359 31.2638C393.438 31.6198 393.517 31.9757 393.596 32.3317C393.715 32.6876 393.873 33.0238 394.071 33.3402C394.743 34.2498 395.692 34.9222 396.918 35.3572C398.184 35.7923 399.588 36.0691 401.13 36.1878C402.673 36.2669 404.275 36.2471 405.936 36.1284C407.636 36.0098 409.278 35.8318 410.86 35.5945C412.481 35.3177 413.964 35.0408 415.309 34.764C416.654 34.4476 417.741 34.1707 418.572 33.9334C419.046 33.7752 419.402 33.7752 419.64 33.9334C419.877 34.0521 419.996 34.2498 419.996 34.5267C419.996 34.764 419.877 35.0408 419.64 35.3572C419.402 35.6736 419.066 35.9109 418.631 36.0691C417.405 36.5437 415.922 36.9985 414.182 37.4336C412.481 37.8291 410.682 38.1455 408.783 38.3828C406.924 38.5805 405.046 38.6596 403.147 38.6201C401.249 38.5805 399.469 38.363 397.808 37.9675C396.187 37.572 394.763 36.9787 393.537 36.1878C392.35 35.3968 391.5 34.3487 390.986 33.0436C390.788 32.4503 390.61 31.9164 390.452 31.4418C390.333 30.9276 390.175 30.5321 389.977 30.2553C389.78 29.9785 389.483 29.8598 389.087 29.8994C388.732 29.8994 388.217 30.1169 387.545 30.5519C386.517 31.0661 385.528 31.6395 384.579 32.2723C383.63 32.8656 382.7 33.4786 381.791 34.1114C380.881 34.8628 380.05 35.5747 379.299 36.2471C378.547 36.8799 377.836 37.5324 377.163 38.2048C376.491 38.8376 375.838 39.5099 375.206 40.2218C374.573 40.9337 373.92 41.7049 373.248 42.5355C373.129 42.7332 372.991 42.931 372.833 43.1287C372.674 43.3265 372.477 43.544 372.239 43.7813C372.239 43.8604 372.002 43.9395 371.527 44.0186C371.33 43.979 371.112 43.9197 370.875 43.8406C370.598 43.722 370.361 43.6033 370.163 43.4847C369.965 43.0496 370.044 42.5553 370.4 42.0016C370.717 41.4083 371.013 40.9733 371.29 40.6964C372.002 39.6286 372.734 38.4421 373.485 37.1369C374.237 35.7923 375.008 34.4673 375.799 33.1622C376.59 31.8175 377.381 30.5717 378.172 29.4248C379.002 28.2383 379.833 27.2891 380.663 26.5772ZM443.229 28.2976C443.071 28.8513 442.576 29.405 441.746 29.9587C440.955 30.5124 439.966 31.0463 438.78 31.5604C437.593 32.035 436.308 32.4899 434.924 32.9249C433.539 33.3204 432.175 33.6764 430.83 33.9927C429.525 34.3091 428.319 34.5662 427.211 34.764C426.144 34.9222 425.333 35.0013 424.779 35.0013C424.107 35.0013 423.454 35.0013 422.821 35.0013C422.189 34.9617 421.536 34.9617 420.864 35.0013C420.31 35.4363 419.914 35.99 419.677 36.6624C419.44 37.2951 419.222 37.9279 419.025 38.5607C419.301 38.7585 419.539 38.976 419.736 39.2133C419.974 39.4506 420.251 39.6088 420.567 39.6879C421.753 39.9648 423.237 40.1032 425.016 40.1032C426.796 40.0636 428.734 39.945 430.83 39.7472C432.926 39.5099 435.102 39.2133 437.356 38.8574C439.61 38.5014 441.805 38.1257 443.941 37.7302C446.077 37.3347 448.094 36.959 449.992 36.603C451.89 36.2471 453.512 35.9702 454.857 35.7725C456.676 35.4956 458.554 35.1001 460.492 34.586C462.43 34.0718 464.309 33.7357 466.128 33.5775C466.563 33.5379 466.939 33.5973 467.255 33.7554C467.611 33.8741 467.829 34.1707 467.908 34.6453C467.433 34.9222 466.682 35.2188 465.654 35.5352C464.625 35.812 463.459 36.1087 462.153 36.4251C460.848 36.7415 459.444 37.0578 457.941 37.3742C456.478 37.6511 455.054 37.9082 453.67 38.1455C452.286 38.3828 451 38.6201 449.814 38.8574C448.667 39.0551 447.738 39.2133 447.026 39.332C445.997 39.5297 444.752 39.7868 443.288 40.1032C441.825 40.38 440.243 40.6766 438.542 40.993C436.881 41.2699 435.141 41.5467 433.322 41.8236C431.542 42.0609 429.822 42.2389 428.161 42.3575C426.539 42.4366 425.016 42.4168 423.593 42.2982C422.208 42.1795 421.081 41.9027 420.211 41.4676C418.708 40.7162 417.739 39.8066 417.304 38.7387C416.83 37.6313 416.968 36.3262 417.719 34.8233C418.313 33.5973 419.321 32.4503 420.745 31.3825C422.169 30.3146 423.771 29.3852 425.55 28.5942C427.33 27.7637 429.189 27.1111 431.127 26.6365C433.104 26.1224 434.924 25.8455 436.585 25.806C438.285 25.7269 439.729 25.8851 440.915 26.2806C442.141 26.6761 442.913 27.3484 443.229 28.2976ZM423.059 32.8656C424.166 32.8656 425.471 32.7667 426.974 32.569C428.516 32.3712 430.059 32.0746 431.601 31.6791C433.144 31.244 434.607 30.7299 435.991 30.1367C437.415 29.5434 438.542 28.8711 439.373 28.1196C437.989 28.1196 436.565 28.1987 435.102 28.3569C433.638 28.5151 432.195 28.792 430.771 29.1875C429.387 29.5434 428.022 30.0378 426.677 30.6706C425.372 31.2638 424.166 31.9955 423.059 32.8656ZM523.902 34.23L523.13 35.2979C520.757 36.2075 518.365 37.0776 515.952 37.9082C513.54 38.7387 511.167 39.4308 508.833 39.9845C506.539 40.4987 504.344 40.8348 502.248 40.993C500.152 41.1117 498.234 40.9337 496.494 40.4591C494.753 39.945 493.251 39.0749 491.985 37.8488C490.719 36.6228 489.75 34.9222 489.078 32.7469C488.603 31.2045 487.832 30.2158 486.764 29.7807C485.697 29.3061 484.49 29.1875 483.146 29.4248C481.801 29.6621 480.397 30.1564 478.934 30.9079C477.47 31.6198 476.106 32.3514 474.84 33.1029C474.089 33.5379 473.1 34.2498 471.874 35.2386C470.648 36.2273 469.402 37.2358 468.136 38.2641C466.91 39.2924 465.764 40.2218 464.696 41.0524C463.588 41.8829 462.817 42.3773 462.382 42.5355C462.026 42.3377 461.67 42.14 461.314 41.9422C460.958 41.7445 460.602 41.5467 460.246 41.349C460.167 40.9139 460.365 40.3405 460.84 39.6286C461.275 38.8771 461.868 38.0664 462.619 37.1963C463.331 36.3262 464.142 35.4165 465.052 34.4673C465.961 33.4786 466.831 32.5492 467.662 31.6791C468.492 30.7694 469.244 29.9389 469.916 29.1875C470.589 28.436 471.063 27.823 471.34 27.3484C472.408 27.1902 473.357 27.5461 474.188 28.4162C474.108 28.6535 473.95 28.8711 473.713 29.0688C473.476 29.2666 473.238 29.4643 473.001 29.6621C472.803 29.8203 472.625 30.018 472.467 30.2553C472.349 30.4531 472.329 30.7101 472.408 31.0265C473.041 30.7101 473.851 30.2949 474.84 29.7807C475.868 29.2666 476.976 28.7524 478.162 28.2383C479.349 27.7241 480.555 27.2891 481.781 26.9331C483.047 26.5376 484.233 26.3399 485.341 26.3399C486.488 26.3003 487.516 26.4981 488.425 26.9331C489.335 27.3682 490.047 28.1394 490.561 29.2468C490.878 29.9982 491.214 30.8485 491.57 31.7977C491.926 32.7074 492.321 33.617 492.756 34.5267C493.231 35.3968 493.784 36.1878 494.417 36.8996C495.05 37.572 495.801 38.0268 496.672 38.2641C498.174 38.6992 500.053 38.8178 502.307 38.6201C504.562 38.3828 506.915 37.9873 509.367 37.4336C511.859 36.8403 514.291 36.1878 516.664 35.4759C519.037 34.764 521.094 34.1114 522.834 33.5182L523.902 34.23ZM546.526 28.2976C546.367 28.8513 545.873 29.405 545.042 29.9587C544.251 30.5124 543.263 31.0463 542.076 31.5604C540.89 32.035 539.604 32.4899 538.22 32.9249C536.836 33.3204 535.471 33.6764 534.127 33.9927C532.822 34.3091 531.615 34.5662 530.508 34.764C529.44 34.9222 528.629 35.0013 528.076 35.0013C527.403 35.0013 526.751 35.0013 526.118 35.0013C525.485 34.9617 524.833 34.9617 524.16 35.0013C523.606 35.4363 523.211 35.99 522.974 36.6624C522.736 37.2951 522.519 37.9279 522.321 38.5607C522.598 38.7585 522.835 38.976 523.033 39.2133C523.27 39.4506 523.547 39.6088 523.864 39.6879C525.05 39.9648 526.533 40.1032 528.313 40.1032C530.093 40.0636 532.031 39.945 534.127 39.7472C536.223 39.5099 538.398 39.2133 540.652 38.8574C542.907 38.5014 545.102 38.1257 547.237 37.7302C549.373 37.3347 551.39 36.959 553.289 36.603C555.187 36.2471 556.808 35.9702 558.153 35.7725C559.972 35.4956 561.851 35.1001 563.789 34.586C565.727 34.0718 567.605 33.7357 569.425 33.5775C569.86 33.5379 570.236 33.5973 570.552 33.7554C570.908 33.8741 571.125 34.1707 571.205 34.6453C570.73 34.9222 569.978 35.2188 568.95 35.5352C567.922 35.812 566.755 36.1087 565.45 36.4251C564.145 36.7415 562.741 37.0578 561.238 37.3742C559.775 37.6511 558.351 37.9082 556.967 38.1455C555.582 38.3828 554.297 38.6201 553.111 38.8574C551.964 39.0551 551.034 39.2133 550.322 39.332C549.294 39.5297 548.048 39.7868 546.585 40.1032C545.121 40.38 543.54 40.6766 541.839 40.993C540.178 41.2699 538.438 41.5467 536.618 41.8236C534.839 42.0609 533.118 42.2389 531.457 42.3575C529.836 42.4366 528.313 42.4168 526.889 42.2982C525.505 42.1795 524.378 41.9027 523.508 41.4676C522.005 40.7162 521.036 39.8066 520.601 38.7387C520.126 37.6313 520.265 36.3262 521.016 34.8233C521.609 33.5973 522.618 32.4503 524.042 31.3825C525.465 30.3146 527.067 29.3852 528.847 28.5942C530.627 27.7637 532.485 27.1111 534.423 26.6365C536.401 26.1224 538.22 25.8455 539.881 25.806C541.582 25.7269 543.025 25.8851 544.212 26.2806C545.438 26.6761 546.209 27.3484 546.526 28.2976ZM526.355 32.8656C527.463 32.8656 528.768 32.7667 530.271 32.569C531.813 32.3712 533.355 32.0746 534.898 31.6791C536.44 31.244 537.904 30.7299 539.288 30.1367C540.712 29.5434 541.839 28.8711 542.669 28.1196C541.285 28.1196 539.861 28.1987 538.398 28.3569C536.935 28.5151 535.491 28.792 534.067 29.1875C532.683 29.5434 531.319 30.0378 529.974 30.6706C528.669 31.2638 527.463 31.9955 526.355 32.8656ZM581.815 36.781C582.448 36.6228 583.515 36.3657 585.018 36.0098C586.561 35.6143 588.301 35.2188 590.239 34.8233C592.177 34.4278 594.194 34.0718 596.29 33.7554C598.426 33.3995 600.403 33.182 602.222 33.1029C604.042 32.9842 605.584 33.0436 606.85 33.2809C608.155 33.5182 608.966 33.9927 609.282 34.7046C607.502 34.8233 605.465 35.0013 603.172 35.2386C600.878 35.4363 598.525 35.7132 596.112 36.0691C593.739 36.4251 591.425 36.8403 589.171 37.3149C586.917 37.7895 584.959 38.3432 583.298 38.976C582.705 41.5467 581.736 43.7615 580.391 45.6204C579.046 47.5187 577.504 49.1007 575.764 50.3663C574.063 51.6715 572.264 52.6602 570.365 53.3325C568.506 54.0444 566.766 54.4795 565.145 54.6377C563.484 54.7959 562.06 54.697 560.873 54.3411C559.647 54.0247 558.856 53.4907 558.5 52.7393C558.144 51.9879 558.302 51.0189 558.975 49.8324C559.608 48.6855 560.972 47.3605 563.068 45.8577C565.204 44.3548 567.419 43.0694 569.713 42.0016C572.006 40.9337 574.34 39.8659 576.713 38.798C577.187 38.6003 577.662 38.4025 578.137 38.2048C578.611 37.9675 579.106 37.75 579.62 37.5522C579.738 37.1172 579.6 36.7612 579.205 36.4844C578.849 36.2075 578.334 35.99 577.662 35.8318C577.029 35.6341 576.278 35.4956 575.408 35.4165C574.577 35.3374 573.766 35.2979 572.975 35.2979C572.184 35.2583 571.473 35.2386 570.84 35.2386C570.247 35.2386 569.831 35.2386 569.594 35.2386C569.198 35.199 568.922 35.1199 568.763 35.0013C568.605 34.8431 568.467 34.6651 568.348 34.4673C568.229 34.23 568.131 33.973 568.051 33.6961C567.933 33.4193 567.735 33.1424 567.458 32.8656C567.854 32.391 568.665 31.7977 569.891 31.0858C571.117 30.3344 572.501 29.6027 574.043 28.8908C575.625 28.1789 577.247 27.5461 578.908 26.9925C580.609 26.4388 582.111 26.1026 583.417 25.9839C584.524 25.8653 585.256 26.0235 585.612 26.4585C585.968 26.8936 586.264 27.4868 586.501 28.2383C585.473 28.0801 584.287 28.1394 582.942 28.4162C581.637 28.6535 580.312 29.0095 578.967 29.4841C577.623 29.9587 576.337 30.4926 575.111 31.0858C573.885 31.6395 572.896 32.1537 572.145 32.6283C573.015 32.7469 573.905 32.9051 574.814 33.1029C575.724 33.2611 576.594 33.4984 577.425 33.8148C578.255 34.0916 579.046 34.4673 579.798 34.9419C580.549 35.4165 581.222 36.0296 581.815 36.781ZM579.857 40.1625C579.224 40.3998 578.315 40.7755 577.128 41.2897C575.942 41.7643 574.656 42.3377 573.272 43.0101C571.888 43.6429 570.484 44.3548 569.06 45.1458C567.597 45.8972 566.292 46.6882 565.145 47.5187C563.958 48.3493 563.009 49.1798 562.297 50.0104C561.585 50.8805 561.249 51.6912 561.288 52.4427C562.198 52.8382 563.266 52.937 564.492 52.7393C565.718 52.5811 566.984 52.1856 568.289 51.5528C569.594 50.9596 570.879 50.2081 572.145 49.2985C573.45 48.4284 574.656 47.4594 575.764 46.3916C576.871 45.3633 577.8 44.335 578.552 43.3067C579.343 42.2389 579.877 41.2501 580.154 40.3405L579.857 40.1625ZM619.993 36.781C620.626 36.6228 621.694 36.3657 623.197 36.0098C624.739 35.6143 626.48 35.2188 628.417 34.8233C630.355 34.4278 632.372 34.0718 634.469 33.7554C636.604 33.3995 638.582 33.182 640.401 33.1029C642.22 32.9842 643.763 33.0436 645.028 33.2809C646.333 33.5182 647.144 33.9927 647.461 34.7046C645.681 34.8233 643.644 35.0013 641.35 35.2386C639.056 35.4363 636.703 35.7132 634.291 36.0691C631.918 36.4251 629.604 36.8403 627.35 37.3149C625.095 37.7895 623.138 38.3432 621.476 38.976C620.883 41.5467 619.914 43.7615 618.57 45.6204C617.225 47.5187 615.682 49.1007 613.942 50.3663C612.242 51.6715 610.442 52.6602 608.544 53.3325C606.685 54.0444 604.945 54.4795 603.323 54.6377C601.662 54.7959 600.238 54.697 599.052 54.3411C597.826 54.0247 597.035 53.4907 596.679 52.7393C596.323 51.9879 596.481 51.0189 597.153 49.8324C597.786 48.6855 599.151 47.3605 601.247 45.8577C603.383 44.3548 605.597 43.0694 607.891 42.0016C610.185 40.9337 612.518 39.8659 614.891 38.798C615.366 38.6003 615.841 38.4025 616.315 38.2048C616.79 37.9675 617.284 37.75 617.798 37.5522C617.917 37.1172 617.779 36.7612 617.383 36.4844C617.027 36.2075 616.513 35.99 615.841 35.8318C615.208 35.6341 614.456 35.4956 613.586 35.4165C612.756 35.3374 611.945 35.2979 611.154 35.2979C610.363 35.2583 609.651 35.2386 609.018 35.2386C608.425 35.2386 608.01 35.2386 607.773 35.2386C607.377 35.199 607.1 35.1199 606.942 35.0013C606.784 34.8431 606.645 34.6651 606.527 34.4673C606.408 34.23 606.309 33.973 606.23 33.6961C606.111 33.4193 605.914 33.1424 605.637 32.8656C606.032 32.391 606.843 31.7977 608.069 31.0858C609.295 30.3344 610.679 29.6027 612.222 28.8908C613.804 28.1789 615.425 27.5461 617.086 26.9925C618.787 26.4388 620.29 26.1026 621.595 25.9839C622.703 25.8653 623.434 26.0235 623.79 26.4585C624.146 26.8936 624.443 27.4868 624.68 28.2383C623.652 28.0801 622.465 28.1394 621.121 28.4162C619.815 28.6535 618.49 29.0095 617.146 29.4841C615.801 29.9587 614.516 30.4926 613.29 31.0858C612.064 31.6395 611.075 32.1537 610.323 32.6283C611.194 32.7469 612.083 32.9051 612.993 33.1029C613.903 33.2611 614.773 33.4984 615.603 33.8148C616.434 34.0916 617.225 34.4673 617.976 34.9419C618.728 35.4165 619.4 36.0296 619.993 36.781ZM618.036 40.1625C617.403 40.3998 616.493 40.7755 615.307 41.2897C614.12 41.7643 612.835 42.3377 611.451 43.0101C610.066 43.6429 608.662 44.3548 607.239 45.1458C605.775 45.8972 604.47 46.6882 603.323 47.5187C602.137 48.3493 601.187 49.1798 600.476 50.0104C599.764 50.8805 599.428 51.6912 599.467 52.4427C600.377 52.8382 601.445 52.937 602.671 52.7393C603.897 52.5811 605.162 52.1856 606.467 51.5528C607.773 50.9596 609.058 50.2081 610.323 49.2985C611.629 48.4284 612.835 47.4594 613.942 46.3916C615.05 45.3633 615.979 44.335 616.731 43.3067C617.522 42.2389 618.055 41.2501 618.332 40.3405L618.036 40.1625ZM668.106 49.5358C667.433 49.2194 666.978 48.8041 666.741 48.29C666.464 47.7758 666.306 47.2419 666.267 46.6882C666.227 46.1741 666.247 45.6995 666.326 45.2644C666.405 44.8294 666.464 44.5327 666.504 44.3745C666.82 42.8717 667.413 41.1117 668.284 39.0947C669.154 37.0776 670.182 34.9617 671.368 32.7469C672.555 30.4926 673.86 28.2185 675.284 25.9246C676.708 23.6307 678.131 21.4555 679.555 19.3989C680.979 17.3423 682.363 15.4835 683.708 13.8224C685.092 12.1218 686.318 10.7573 687.386 9.72901C687.861 10.1245 688.217 10.4607 688.454 10.7375C688.691 11.0144 688.849 11.2517 688.928 11.4494C689.008 11.6076 689.008 11.746 688.928 11.8647C688.889 11.9438 688.849 12.0229 688.81 12.102C687.782 13.1303 686.536 14.5936 685.072 16.492C683.609 18.3904 682.067 20.5261 680.445 22.8991C678.863 25.2325 677.281 27.7043 675.699 30.3146C674.157 32.8854 672.772 35.3968 671.546 37.8488C670.36 40.2614 669.43 42.4959 668.758 44.5525C668.125 46.6091 667.908 48.2702 668.106 49.5358ZM706.462 40.5778C709.745 41.0128 712.869 41.0326 715.835 40.6371C718.841 40.202 721.926 39.5693 725.09 38.7387C725.525 38.9365 725.861 39.1935 726.099 39.5099C726.375 39.7868 726.415 40.202 726.217 40.7557C724.873 41.2303 723.37 41.6654 721.709 42.0609C720.087 42.4564 718.406 42.7728 716.666 43.0101C714.965 43.2078 713.284 43.3067 711.623 43.3067C709.962 43.3067 708.44 43.1287 707.055 42.7728C706.383 42.6146 705.81 42.3377 705.335 41.9422C704.9 41.5072 704.485 41.0128 704.089 40.4591C703.97 39.4308 704.287 38.5805 705.038 37.9082C707.134 35.9702 709.389 34.1114 711.801 32.3317C714.214 30.5519 716.567 28.6931 718.861 26.7552C721.155 24.8172 723.291 22.7606 725.268 20.5854C727.245 18.4102 728.847 15.9581 730.073 13.2292C730.667 11.9636 730.884 10.9551 730.726 10.2036C730.568 9.45216 730.172 8.91824 729.539 8.60185C728.907 8.28545 728.096 8.14703 727.107 8.18658C726.158 8.22612 725.189 8.38432 724.2 8.66117C721.392 9.49172 718.92 10.7771 716.785 12.5173C714.649 14.2575 712.909 16.4525 711.564 19.1023C711.248 19.656 711.07 20.2492 711.03 20.882C710.991 21.4753 710.931 22.0883 710.852 22.7211C710.338 22.8002 709.942 22.7211 709.666 22.4838C709.428 22.2069 709.231 21.851 709.072 21.4159C708.677 20.3877 708.756 19.2012 709.31 17.8565C709.863 16.5118 710.714 15.1671 711.861 13.8224C713.047 12.4777 714.431 11.2319 716.013 10.085C717.635 8.89847 719.296 7.9295 720.997 7.17806C722.737 6.42661 724.437 5.99157 726.099 5.87292C727.799 5.75427 729.302 6.07067 730.607 6.82211C731.636 7.45491 732.328 8.26567 732.684 9.25442C733.079 10.2432 733.158 11.311 732.921 12.4579C732.644 13.7235 732.15 15.0287 731.438 16.3734C730.765 17.6785 729.915 19.0034 728.887 20.3481C727.898 21.6532 726.791 22.9386 725.565 24.2042C724.378 25.4698 723.172 26.6958 721.946 27.8823C720.72 29.0293 719.494 30.0971 718.268 31.0858C717.081 32.0746 715.994 32.9447 715.005 33.6961C713.502 34.8431 712.019 35.9505 710.556 37.0183C709.132 38.0861 707.767 39.2726 706.462 40.5778ZM736.216 44.9678C735.504 44.6909 734.832 44.4141 734.199 44.1372C733.606 43.8604 733.072 43.544 732.597 43.1881C732.123 42.7926 731.727 42.318 731.411 41.7643C731.134 41.171 730.956 40.4196 730.877 39.5099C730.719 37.9279 730.837 36.0889 731.233 33.9927C731.668 31.8966 732.301 29.7412 733.131 27.5264C733.962 25.272 734.97 23.0177 736.157 20.7634C737.343 18.509 738.629 16.4327 740.013 14.5343C741.437 12.5964 742.92 10.9353 744.462 9.55104C746.005 8.1668 747.567 7.19783 749.149 6.64414C750.256 6.24864 751.304 6.12999 752.293 6.28819C753.282 6.40684 754.152 6.74301 754.903 7.29671C755.694 7.81085 756.327 8.52275 756.802 9.43239C757.316 10.3025 757.613 11.311 757.692 12.4579C757.889 15.1473 757.533 17.718 756.624 20.1701C756.149 21.4753 755.516 22.9584 754.725 24.6195C753.974 26.2806 753.084 27.9812 752.056 29.7214C751.028 31.4616 749.881 33.182 748.615 34.8826C747.389 36.5833 746.104 38.1455 744.759 39.5693C743.414 40.9535 742.01 42.14 740.547 43.1287C739.123 44.0779 737.68 44.6909 736.216 44.9678ZM734.318 42.4762C734.753 42.4762 735.208 42.4762 735.682 42.4762C736.196 42.4366 736.671 42.318 737.106 42.1202C738.134 41.6456 739.281 40.8348 740.547 39.6879C741.812 38.541 743.078 37.216 744.344 35.7132C745.609 34.2103 746.835 32.5887 748.022 30.8485C749.248 29.0688 750.335 27.3286 751.285 25.628C752.234 23.8878 753.025 22.2465 753.658 20.7041C754.29 19.1616 754.666 17.8169 754.785 16.67C754.864 15.7603 754.963 14.7914 755.081 13.7631C755.24 12.7348 755.279 11.7658 755.2 10.8562C755.121 9.70924 754.706 8.99734 753.954 8.7205C753.242 8.4041 752.412 8.38432 751.463 8.66117C750.948 8.81937 750.494 9.03689 750.098 9.31374C749.703 9.55104 749.268 9.74879 748.793 9.90699C748.595 10.3816 748.437 10.876 748.318 11.3901C748.2 11.8647 748.101 12.3591 748.022 12.8732H745.708C744.838 13.9015 743.968 14.8705 743.098 15.7801C742.228 16.6898 741.437 17.7181 740.725 18.865C740.171 19.7351 739.538 20.7832 738.826 22.0092C738.154 23.2352 737.482 24.5601 736.809 25.9839C736.177 27.4077 735.583 28.8711 735.03 30.374C734.476 31.8768 734.041 33.36 733.725 34.8233C733.448 36.2866 733.329 37.6906 733.369 39.0353C733.448 40.3405 733.764 41.4874 734.318 42.4762ZM757.386 40.5778C760.669 41.0128 763.793 41.0326 766.759 40.6371C769.765 40.202 772.85 39.5693 776.014 38.7387C776.449 38.9365 776.785 39.1935 777.023 39.5099C777.299 39.7868 777.339 40.202 777.141 40.7557C775.797 41.2303 774.294 41.6654 772.633 42.0609C771.011 42.4564 769.33 42.7728 767.59 43.0101C765.889 43.2078 764.209 43.3067 762.547 43.3067C760.886 43.3067 759.364 43.1287 757.979 42.7728C757.307 42.6146 756.734 42.3377 756.259 41.9422C755.824 41.5072 755.409 41.0128 755.013 40.4591C754.895 39.4308 755.211 38.5805 755.962 37.9082C758.059 35.9702 760.313 34.1114 762.725 32.3317C765.138 30.5519 767.491 28.6931 769.785 26.7552C772.079 24.8172 774.215 22.7606 776.192 20.5854C778.17 18.4102 779.771 15.9581 780.997 13.2292C781.591 11.9636 781.808 10.9551 781.65 10.2036C781.492 9.45216 781.096 8.91824 780.463 8.60185C779.831 8.28545 779.02 8.14703 778.031 8.18658C777.082 8.22612 776.113 8.38432 775.124 8.66117C772.316 9.49172 769.844 10.7771 767.709 12.5173C765.573 14.2575 763.833 16.4525 762.488 19.1023C762.172 19.656 761.994 20.2492 761.954 20.882C761.915 21.4753 761.855 22.0883 761.776 22.7211C761.262 22.8002 760.867 22.7211 760.59 22.4838C760.352 22.2069 760.155 21.851 759.996 21.4159C759.601 20.3877 759.68 19.2012 760.234 17.8565C760.787 16.5118 761.638 15.1671 762.785 13.8224C763.971 12.4777 765.355 11.2319 766.937 10.085C768.559 8.89847 770.22 7.9295 771.921 7.17806C773.661 6.42661 775.362 5.99157 777.023 5.87292C778.723 5.75427 780.226 6.07067 781.531 6.82211C782.56 7.45491 783.252 8.26567 783.608 9.25442C784.003 10.2432 784.082 11.311 783.845 12.4579C783.568 13.7235 783.074 15.0287 782.362 16.3734C781.689 17.6785 780.839 19.0034 779.811 20.3481C778.822 21.6532 777.715 22.9386 776.489 24.2042C775.302 25.4698 774.096 26.6958 772.87 27.8823C771.644 29.0293 770.418 30.0971 769.192 31.0858C768.005 32.0746 766.918 32.9447 765.929 33.6961C764.426 34.8431 762.943 35.9505 761.48 37.0183C760.056 38.0861 758.691 39.2726 757.386 40.5778ZM796.929 11.3901C795.426 13.4071 793.883 15.4044 792.301 17.3819C790.759 19.3198 789.315 21.3566 787.971 23.4923C788.169 23.8087 788.386 23.9669 788.623 23.9669C788.861 23.9669 789.118 23.9076 789.395 23.7889C790.937 23.077 792.519 22.2465 794.141 21.2973C795.802 20.3086 797.482 19.4385 799.183 18.687C800.884 17.9356 802.604 17.4017 804.344 17.0853C806.124 16.7689 807.904 16.8875 809.684 17.4412C810.831 17.7971 811.641 18.4893 812.116 19.5176C812.63 20.5063 812.788 21.5741 812.59 22.7211C812.393 23.9076 811.641 25.3116 810.336 26.9331C809.071 28.5151 807.508 30.1564 805.649 31.8571C803.791 33.5182 801.734 35.1792 799.48 36.8403C797.265 38.4619 795.07 39.9252 792.895 41.2303C790.719 42.5355 788.683 43.5835 786.784 44.3745C784.925 45.1655 783.423 45.561 782.276 45.561C781.485 45.561 780.951 45.4028 780.674 45.0864C780.397 44.7305 780.1 44.2163 779.784 43.544C780.456 43.3462 781.148 43.1881 781.86 43.0694C782.533 42.9112 783.185 42.7135 783.818 42.4762C785.4 41.9225 787.18 41.0326 789.157 39.8066C791.135 38.5805 793.132 37.2358 795.149 35.7725C797.166 34.3091 799.104 32.826 800.963 31.3231C802.822 29.8203 804.404 28.5151 805.709 27.4077C806.777 26.4981 807.746 25.45 808.616 24.2635C809.525 23.0375 810.138 21.7323 810.455 20.3481C809.743 19.5571 808.695 19.1814 807.311 19.2209C805.966 19.2605 804.423 19.5769 802.683 20.1701C800.983 20.7238 799.203 21.4753 797.344 22.4245C795.485 23.3341 793.705 24.2833 792.005 25.272C790.304 26.2608 788.762 27.21 787.378 28.1196C785.993 29.0293 784.965 29.7214 784.293 30.196C784.016 29.8796 783.719 29.583 783.403 29.3061C783.126 29.0293 782.829 28.7722 782.513 28.5349V27.4077L789.988 15.8988C789.988 15.5033 789.928 15.1275 789.81 14.7716C789.731 14.4157 789.652 14.0597 789.573 13.7038C789.691 12.7546 790.364 11.8647 791.59 11.0342C792.816 10.1641 794.338 9.37307 796.158 8.66117C797.977 7.90973 799.974 7.23738 802.149 6.64414C804.325 6.01134 806.421 5.47742 808.438 5.04237C810.494 4.56778 812.353 4.19206 814.014 3.91521C815.675 3.63836 816.921 3.44061 817.752 3.32196C818.543 3.24286 819.195 3.34174 819.709 3.61859C820.224 3.85588 820.599 4.37003 820.837 5.16102C816.763 5.95202 812.709 6.80234 808.675 7.71198C804.681 8.58207 800.765 9.80811 796.929 11.3901Z" fill="black"/>
<path d="M111.271 140.101C231.106 124.072 518.174 96.8235 707.772 116.058" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "Healthcare App / 2025": `<svg width="771" height="142" viewBox="0 0 771 142" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M52.2057 23.611C50.9401 25.272 49.635 26.9134 48.2903 28.5349C46.9851 30.1169 45.7393 31.7582 44.5528 33.4588C43.4059 35.1595 42.3578 36.9392 41.4086 38.798C40.499 40.6569 39.7871 42.6541 39.2729 44.7898C38.4424 44.4339 37.9085 44.1175 37.6712 43.8406C37.4339 43.5638 37.3548 43.1485 37.4339 42.5948C37.7503 41.3292 38.0864 40.0834 38.4424 38.8574C38.8379 37.6313 39.4114 36.4448 40.1628 35.2979C40.9538 33.9137 41.8041 32.5887 42.7138 31.3232C43.6234 30.018 44.4935 28.7326 45.324 27.4671C45.5613 27.1507 45.7789 26.8343 45.9766 26.5179C46.1744 26.2015 46.4314 25.8455 46.7478 25.45C46.1941 25.0545 45.6404 24.8963 45.0867 24.9754C44.5726 25.015 44.098 25.1138 43.6629 25.272C40.3408 25.9048 37.0384 26.3201 33.7557 26.5179C30.5127 26.7156 27.1707 26.9134 23.7299 27.1111C22.0688 27.3089 20.3682 27.3682 18.628 27.2891C16.9274 27.1704 15.0883 27.1111 13.1108 27.1111C11.9639 28.0208 10.9554 29.1677 10.0853 30.5519C9.21517 31.8966 8.26598 33.3006 7.23768 34.764C6.32804 36.1482 5.43817 37.572 4.56808 39.0353C3.73754 40.4591 2.86744 41.962 1.9578 43.544C1.6414 43.2672 1.325 43.0299 1.00861 42.8321C0.69221 42.5948 0.356037 42.3377 9.00143e-05 42.0609C0.909733 39.2529 2.17532 36.6624 3.79686 34.2894C5.4184 31.8768 7.02016 29.4841 8.60215 27.1111C8.28575 26.6761 7.9298 26.4783 7.53431 26.5179C7.13881 26.5179 6.82241 26.4783 6.58511 26.3992C6.18962 26.3201 5.77434 26.2608 5.3393 26.2212C4.9438 26.1817 4.56808 26.1224 4.21213 26.0433C3.89573 25.8455 3.57934 25.6478 3.26294 25.45C2.94654 25.2127 2.64992 25.0545 2.37307 24.9754C2.68947 23.6703 3.36181 23.2155 4.39011 23.611C5.4975 23.8087 6.56534 23.9471 7.59363 24.0262C8.66147 24.1053 9.78864 24.1053 10.9751 24.0262C12.2407 22.4838 13.4865 20.9216 14.7126 19.3396C15.9782 17.7181 17.2635 16.1361 18.5687 14.5936C19.9134 13.0512 21.2976 11.5879 22.7214 10.2036C24.1847 8.77983 25.7469 7.47469 27.408 6.2882C27.764 6.56505 28.0408 6.78257 28.2386 6.94077C28.4363 7.09896 28.5747 7.27694 28.6538 7.47469C28.7329 7.63289 28.7527 7.85041 28.7132 8.12726C28.7132 8.4041 28.6934 8.77983 28.6538 9.25442C28.5747 9.33352 28.5154 9.4324 28.4759 9.55105C28.4759 9.6697 28.3968 9.72902 28.2386 9.72902C27.8035 10.1245 27.3487 10.4409 26.8741 10.6782C26.4391 10.9155 26.0633 11.2121 25.7469 11.5681C24.0859 13.3874 22.4643 15.2264 20.8823 17.0853C19.3399 18.9045 17.7975 20.7041 16.255 22.4838C16.1759 22.7211 16.0968 22.9386 16.0177 23.1364C15.9782 23.2946 15.8595 23.5319 15.6618 23.8483C16.0573 23.9274 16.3934 24.0065 16.6703 24.0856C16.9867 24.1647 17.2635 24.2042 17.5008 24.2042C22.5632 24.2833 27.586 24.1251 32.5693 23.7296C37.5525 23.3341 42.5358 22.6222 47.519 21.5939C49.4965 21.238 51.1181 20.3481 52.3837 18.9243C54.8753 16.2349 57.4658 13.8026 60.1552 11.6274C62.8445 9.45217 65.7515 7.41536 68.8759 5.51698C70.3392 4.48869 71.8421 3.59882 73.3845 2.84737C74.9665 2.05638 76.6276 1.44336 78.3678 1.00831C79.2774 0.810566 80.2069 0.672141 81.1561 0.593041C82.1448 0.474393 83.0742 0.415069 83.9443 0.415069C84.6562 0.454618 85.2692 0.652367 85.7834 1.00831C86.3371 1.32471 86.7721 1.73998 87.0885 2.25413C87.4049 2.76827 87.5829 3.36152 87.6224 4.03387C87.7015 4.66666 87.6027 5.29945 87.3258 5.93225C87.0094 6.60459 86.5941 7.23739 86.08 7.83064C85.6054 8.42388 85.0912 8.99735 84.5376 9.55105C83.2324 10.8166 81.7888 11.9438 80.2069 12.9325C78.6644 13.8817 77.0627 14.7716 75.4016 15.6021C72.2771 17.1841 69.0934 18.5288 65.8503 19.6362C62.6468 20.7436 59.3839 21.6928 56.0618 22.4838C55.429 22.7211 54.816 22.9188 54.2227 23.077C53.669 23.2352 52.9967 23.4132 52.2057 23.611ZM56.833 19.043C57.0307 19.043 57.1692 19.0825 57.2483 19.1616C57.3274 19.2012 57.4658 19.2209 57.6635 19.2209C60.788 18.3113 63.8728 17.3226 66.9182 16.2547C70.003 15.1473 72.9693 13.7631 75.8168 12.102C77.0824 11.4692 78.2689 10.7573 79.3763 9.96632C80.5233 9.17532 81.69 8.30523 82.8765 7.35604C83.5488 6.92099 84.1223 6.38707 84.5969 5.75428C85.111 5.08193 85.467 4.27116 85.6647 3.32197C85.111 3.08467 84.676 2.9067 84.3596 2.78805C84.0827 2.6694 83.8257 2.5903 83.5884 2.55075C83.3906 2.47165 83.2126 2.45188 83.0544 2.49143C82.8962 2.49143 82.6787 2.53098 82.4019 2.61008C81.0967 2.92647 79.8114 3.28242 78.5458 3.67792C77.2802 4.03386 76.0739 4.54801 74.927 5.22035C72.5935 6.2882 70.3985 7.53401 68.342 8.9578C66.3249 10.3816 64.3079 11.924 62.2909 13.5851C61.3812 14.4948 60.4122 15.3649 59.3839 16.1954C58.3952 17.0259 57.5449 17.9751 56.833 19.043ZM77.0038 28.5349C76.8456 29.0886 76.3512 29.6423 75.5207 30.196C74.7297 30.7497 73.7409 31.2836 72.5545 31.7977C71.368 32.2723 70.0826 32.7272 68.6984 33.1622C67.3141 33.5577 65.9497 33.9137 64.605 34.2301C63.2998 34.5465 62.0936 34.8035 60.9862 35.0013C59.9183 35.1595 59.1076 35.2386 58.5539 35.2386C57.8815 35.2386 57.229 35.2386 56.5962 35.2386C55.9634 35.199 55.3108 35.199 54.6384 35.2386C54.0848 35.6736 53.6893 36.2273 53.452 36.8997C53.2147 37.5325 52.9971 38.1652 52.7994 38.798C53.0762 38.9958 53.3135 39.2133 53.5113 39.4506C53.7486 39.6879 54.0254 39.8461 54.3418 39.9252C55.5283 40.2021 57.0114 40.3405 58.7912 40.3405C60.5709 40.3009 62.5088 40.1823 64.605 39.9845C66.7011 39.7472 68.8763 39.4506 71.1307 39.0947C73.385 38.7387 75.58 38.363 77.7157 37.9675C79.8514 37.572 81.8684 37.1963 83.7668 36.8403C85.6652 36.4844 87.2867 36.2075 88.6314 36.0098C90.4507 35.7329 92.3293 35.3374 94.2672 34.8233C96.2052 34.3092 98.0838 33.973 99.9031 33.8148C100.338 33.7752 100.714 33.8346 101.03 33.9928C101.386 34.1114 101.604 34.408 101.683 34.8826C101.208 35.1595 100.457 35.4561 99.4285 35.7725C98.4002 36.0493 97.2335 36.346 95.9283 36.6624C94.6232 36.9788 93.2192 37.2952 91.7163 37.6116C90.2529 37.8884 88.8292 38.1455 87.4449 38.3828C86.0607 38.6201 84.7753 38.8574 83.5888 39.0947C82.4419 39.2924 81.5125 39.4506 80.8006 39.5693C79.7723 39.767 78.5265 40.0241 77.0631 40.3405C75.5998 40.6173 74.0178 40.9139 72.3172 41.2303C70.6561 41.5072 68.9159 41.784 67.0966 42.0609C65.3169 42.2982 63.5965 42.4762 61.9354 42.5948C60.3138 42.6739 58.7912 42.6541 57.3674 42.5355C55.9831 42.4168 54.856 42.14 53.9859 41.7049C52.483 40.9535 51.514 40.0439 51.079 38.976C50.6044 37.8686 50.7428 36.5635 51.4942 35.0606C52.0875 33.8346 53.096 32.6876 54.5198 31.6198C55.9436 30.5519 57.5453 29.6225 59.3251 28.8315C61.1048 28.001 62.9637 27.3484 64.9016 26.8738C66.8791 26.3597 68.6984 26.0828 70.3594 26.0433C72.0601 25.9642 73.5036 26.1224 74.6901 26.5179C75.9162 26.9134 76.6874 27.5857 77.0038 28.5349ZM56.8335 33.1029C57.9408 33.1029 59.246 33.004 60.7489 32.8063C62.2913 32.6085 63.8337 32.3119 65.3762 31.9164C66.9186 31.4813 68.382 30.9672 69.7662 30.374C71.19 29.7807 72.3172 29.1084 73.1477 28.3569C71.7635 28.3569 70.3397 28.436 68.8763 28.5942C67.413 28.7524 65.9694 29.0293 64.5456 29.4248C63.1614 29.7807 61.7969 30.2751 60.4523 30.9079C59.1471 31.5011 57.9408 32.2328 56.8335 33.1029ZM96.8094 42.2982C96.5325 41.9818 96.2359 41.6852 95.9195 41.4083C95.6031 41.0919 95.346 40.7755 95.1483 40.4591C94.911 40.1032 94.7923 39.7472 94.7923 39.3913C94.7528 38.9958 94.8912 38.5607 95.2076 38.0861C95.7218 37.2952 96.3941 36.5239 97.2247 35.7725C98.0552 34.9815 98.9846 34.2103 100.013 33.4588C101.397 32.4305 102.841 31.5011 104.344 30.6706C105.846 29.84 107.171 29.1479 108.318 28.5942C109.268 28.1592 110.039 28.0208 110.632 28.1789C111.225 28.2976 111.759 28.8513 112.234 29.84L111.937 30.7892C110.83 30.9079 109.782 31.1847 108.793 31.6198C107.804 32.0153 106.855 32.5096 105.945 33.1029C105.036 33.6961 104.146 34.3289 103.276 35.0013C102.406 35.6736 101.536 36.3262 100.665 36.959C100.942 37.2754 101.555 37.2556 102.505 36.8997C103.493 36.5042 104.561 35.99 105.708 35.3572C106.855 34.7244 107.962 34.0916 109.03 33.4588C110.098 32.826 110.85 32.4108 111.285 32.213C112.036 31.8966 112.609 31.8966 113.005 32.213C113.44 32.4899 113.855 32.9645 114.251 33.6368C114.172 34.3092 113.974 34.9222 113.658 35.4759C113.341 36.0296 113.005 36.603 112.649 37.1963C112.333 37.75 112.036 38.3234 111.759 38.9167C111.522 39.4704 111.423 40.0834 111.463 40.7558C111.937 41.1908 112.471 41.4083 113.064 41.4083C113.697 41.3688 114.31 41.2897 114.903 41.171C120.203 40.1427 125.424 38.9562 130.565 37.6116C135.707 36.2669 140.907 35.021 146.167 33.8741C146.365 34.151 146.543 34.4278 146.701 34.7046C146.86 34.9419 147.037 35.199 147.235 35.4759C146.484 35.8318 145.218 36.2866 143.438 36.8403C141.698 37.394 139.681 37.9873 137.387 38.6201C135.093 39.2529 132.661 39.8857 130.09 40.5185C127.559 41.1512 125.127 41.7247 122.794 42.2389C120.46 42.7135 118.364 43.109 116.505 43.4254C114.686 43.7418 113.361 43.8802 112.53 43.8406C111.423 43.8011 110.612 43.5242 110.098 43.0101C109.584 42.4959 109.268 41.8631 109.149 41.1117C109.03 40.3207 109.05 39.5099 109.208 38.6794C109.366 37.8093 109.544 37.0381 109.742 36.3657C108.674 36.8403 107.606 37.394 106.539 38.0268C105.51 38.6201 104.482 39.2133 103.454 39.8066C102.425 40.3603 101.358 40.8744 100.25 41.349C99.1428 41.784 97.9959 42.1004 96.8094 42.2982ZM164.057 10.6782C163.859 11.1133 163.622 11.489 163.345 11.8054C162.515 12.7941 161.526 13.9411 160.379 15.2462C159.232 16.5118 158.045 17.8763 156.819 19.3396C155.633 20.8029 154.466 22.3454 153.319 23.9669C152.172 25.5489 151.164 27.1507 150.294 28.7722C149.424 30.3542 148.731 31.9362 148.217 33.5182C147.743 35.0606 147.565 36.5042 147.683 37.8488C148.356 38.7585 149.364 39.4111 150.709 39.8066C152.093 40.1625 153.715 40.3405 155.574 40.3405C157.432 40.3009 159.449 40.123 161.625 39.8066C163.839 39.4902 166.094 39.0947 168.388 38.6201C170.682 38.1455 172.956 37.6313 175.21 37.0776C177.504 36.4844 179.64 35.9505 181.617 35.4759C183.634 34.9617 185.453 34.5465 187.075 34.2301C188.696 33.8741 189.982 33.6566 190.931 33.5775L191.762 34.7046L191.168 35.4759C189.072 36.2669 186.976 36.959 184.88 37.5522C182.784 38.1455 180.668 38.6794 178.532 39.154C176.396 39.589 174.241 40.0043 172.066 40.3998C169.93 40.7953 167.775 41.2106 165.599 41.6456C164.413 41.8829 162.989 42.1202 161.328 42.3575C159.667 42.5553 157.966 42.6541 156.226 42.6541C154.526 42.6541 152.864 42.5157 151.243 42.2389C149.621 41.9225 148.277 41.3688 147.209 40.5778C146.141 39.7868 145.449 38.7189 145.132 37.3743C144.777 35.99 144.994 34.2301 145.785 32.0944C146.497 30.2355 147.446 28.258 148.633 26.1619C149.859 24.0658 151.203 21.9894 152.667 19.9328C154.13 17.8763 155.653 15.9383 157.235 14.119C158.856 12.2998 160.418 10.7375 161.921 9.4324L163.108 9.07645L164.057 10.6782ZM187.417 16.67C187.536 16.7095 187.674 16.7491 187.832 16.7886C187.951 16.8282 188.07 16.8282 188.188 16.7886C190.522 16.4722 192.895 16.0965 195.307 15.6615C197.759 15.1869 200.112 14.6727 202.367 14.119C203.593 13.8422 204.621 13.1698 205.452 12.102C206.361 10.9551 207.291 9.78834 208.24 8.60186C209.189 7.41536 210.138 6.24865 211.087 5.10171C211.799 4.23161 212.531 3.36152 213.282 2.49143C214.073 1.62133 214.884 0.810563 215.715 0.0591196C216.308 0.0195704 216.802 0.13822 217.198 0.415069C217.593 0.691916 217.771 1.16651 217.732 1.83886C216.229 3.46039 214.785 5.10171 213.401 6.76279C212.056 8.42388 210.751 10.1443 209.486 11.924C210.909 12.28 212.59 12.4382 214.528 12.3986C216.466 12.3195 218.523 12.1613 220.698 11.924C222.913 11.6867 225.187 11.4099 227.52 11.0935C229.893 10.7771 232.187 10.5398 234.402 10.3816C236.617 10.2234 238.693 10.2036 240.631 10.3223C242.609 10.4014 244.329 10.7375 245.792 11.3308V12.8732C244.289 12.7546 242.47 12.6952 240.334 12.6952C238.238 12.6557 235.984 12.6952 233.571 12.8139C231.159 12.893 228.667 13.0314 226.097 13.2292C223.565 13.4269 221.094 13.6642 218.681 13.9411C216.268 14.2179 214.014 14.5343 211.918 14.8903C209.822 15.2067 208.042 15.5626 206.579 15.9581C205.392 17.2632 204.087 18.8452 202.663 20.7041C201.279 22.5233 199.855 24.5206 198.392 26.6958C196.929 28.8315 195.446 31.0661 193.943 33.3995C192.44 35.6934 191.016 37.9675 189.671 40.2218C188.287 42.4366 187.002 44.5723 185.815 46.6289C184.589 48.6855 183.521 50.5047 182.612 52.0867C182.256 52.7195 181.979 53.3523 181.781 53.9851C181.583 54.6179 181.702 55.2705 182.137 55.9428C181.227 57.3271 180.318 58.7113 179.408 60.0955C178.498 61.5193 177.589 62.9431 176.679 64.3669C176.402 64.2878 176.165 64.2285 175.967 64.1889C175.73 64.1494 175.532 64.0901 175.374 64.011C175.176 63.9319 175.018 63.8132 174.899 63.655C174.741 63.5364 174.603 63.3188 174.484 63.0025V62.3499C176.145 58.2763 178.044 54.262 180.179 50.307C182.275 46.3916 184.53 42.5355 186.942 38.7387C189.315 34.9419 191.767 31.2045 194.299 27.5264C196.869 23.8483 199.44 20.2295 202.011 16.67C201.299 16.6304 200.33 16.7095 199.104 16.9073C197.878 17.0655 196.513 17.3028 195.01 17.6192C193.508 17.9356 191.945 18.2915 190.324 18.687C188.702 19.0825 187.14 19.478 185.637 19.8735C184.134 20.269 182.75 20.6645 181.484 21.06C180.219 21.416 179.191 21.7126 178.4 21.9499C177.885 22.1081 177.272 22.3058 176.561 22.5431C175.849 22.7409 175.216 22.8397 174.662 22.8397C173.436 22.8397 172.922 22.1674 173.12 20.8227C175.018 19.6758 176.936 18.6475 178.874 17.7378C180.812 16.7886 182.79 15.8394 184.807 14.8903L185.875 15.0682L187.417 16.67ZM272.803 35.1199C271.577 35.4363 270.074 35.812 268.294 36.2471C266.554 36.6426 264.675 37.0579 262.658 37.4929C260.641 37.9279 258.565 38.363 256.429 38.798C254.293 39.2331 252.217 39.6286 250.2 39.9845C248.222 40.3009 246.383 40.558 244.683 40.7558C243.022 40.9535 241.618 41.0524 240.471 41.0524C238.454 41.0128 236.733 40.4789 235.309 39.4506C233.886 38.4223 232.897 36.9392 232.343 35.0013C231.829 33.2611 231.256 31.9757 230.623 31.1452C229.99 30.3146 229.199 29.8598 228.25 29.7807C227.301 29.6621 226.114 29.8994 224.69 30.4926C223.267 31.0463 221.526 31.8373 219.47 32.8656C217.769 33.6961 216.069 34.6255 214.368 35.6538C212.667 36.6426 211.065 37.6511 209.563 38.6794C208.099 39.7077 206.794 40.6964 205.647 41.6456C204.461 42.5553 203.571 43.3265 202.978 43.9593C202.305 43.9593 201.791 43.7615 201.435 43.366C201.079 42.9705 200.763 42.4959 200.486 41.9422C201 41.2699 201.771 40.2416 202.8 38.8574C203.828 37.4731 205.034 35.8714 206.418 34.0521C207.803 32.2328 209.325 30.2751 210.986 28.1789C212.647 26.0828 214.328 23.9867 216.029 21.8905C217.769 19.7944 219.49 17.7774 221.19 15.8394C222.891 13.862 224.493 12.1416 225.995 10.6782C227.498 9.17532 228.843 7.96906 230.03 7.05942C231.256 6.11022 232.225 5.61585 232.936 5.5763C233.49 5.9718 233.866 6.32775 234.064 6.64414C234.301 6.92099 234.459 7.39559 234.538 8.06793C233.352 8.14703 232.323 8.58208 231.453 9.37307C230.623 10.1641 229.832 10.9748 229.08 11.8054C225.956 15.4044 222.772 19.0232 219.529 22.6618C216.326 26.3003 213.34 30.0773 210.571 33.9928C210.888 34.3092 211.164 34.3883 211.402 34.2301C211.639 34.0719 211.876 33.8939 212.114 33.6961C212.865 33.1424 213.933 32.5096 215.317 31.7977C216.701 31.0463 218.145 30.3344 219.648 29.6621C221.151 28.9897 222.614 28.4162 224.038 27.9417C225.501 27.4671 226.707 27.21 227.657 27.1704C229.239 27.0913 230.425 27.3484 231.216 27.9417C232.047 28.5349 232.66 29.2863 233.055 30.196C233.49 31.0661 233.807 32.035 234.004 33.1029C234.242 34.1707 234.558 35.1397 234.954 36.0098C235.389 36.8799 236.002 37.572 236.793 38.0861C237.623 38.6003 238.849 38.7585 240.471 38.5607C242.962 38.2839 245.553 37.8884 248.242 37.3743C250.971 36.8206 253.68 36.2866 256.37 35.7725C259.059 35.2583 261.669 34.8035 264.2 34.408C266.771 34.0125 269.124 33.8148 271.26 33.8148L272.803 35.1199ZM270.556 39.0947C272.652 39.4111 275.025 39.5297 277.675 39.4506C280.324 39.332 283.113 39.0947 286.039 38.7387C289.006 38.3828 292.051 37.9477 295.175 37.4336C298.3 36.9194 301.385 36.4053 304.43 35.8911C307.475 35.377 310.422 34.9222 313.269 34.5267C316.117 34.0916 318.767 33.8148 321.219 33.6961C321.772 33.9334 322.168 34.3289 322.405 34.8826L321.753 35.6538C317.204 36.4448 312.636 37.1765 308.049 37.8488C303.501 38.5212 298.952 39.2529 294.404 40.0439C291.438 40.558 288.432 41.0721 285.387 41.5863C282.381 42.0609 279.395 42.3575 276.429 42.4762C275.756 42.5157 275.045 42.4959 274.293 42.4168C273.581 42.3377 272.869 42.1993 272.157 42.0016C271.445 41.7643 270.773 41.4676 270.14 41.1117C269.508 40.7162 268.993 40.2416 268.598 39.6879C267.807 38.5805 267.708 37.4336 268.301 36.2471C268.895 35.021 269.864 33.8741 271.208 32.8063C272.592 31.6989 274.234 30.7101 276.132 29.84C278.07 28.9699 279.968 28.3174 281.827 27.8823C283.726 27.4077 285.446 27.2298 286.989 27.3484C288.571 27.4275 289.737 27.8823 290.489 28.7129C290.766 29.0293 291.003 29.3852 291.201 29.7807C291.438 30.1762 291.655 30.5322 291.853 30.8486C291.339 31.9559 290.607 32.826 289.658 33.4588C288.709 34.0916 287.681 34.586 286.573 34.9419C286.375 34.5464 286.099 34.2103 285.743 33.9334C285.387 33.617 285.051 33.3402 284.734 33.1029C285.407 32.7865 286.02 32.4108 286.573 31.9757C287.127 31.5407 287.483 30.9277 287.641 30.1367C284.477 30.3344 281.471 31.0068 278.624 32.1537C275.816 33.3006 273.344 35.0804 271.208 37.4929L270.556 39.0947ZM317.422 42.2982C317.146 41.9818 316.849 41.6852 316.533 41.4083C316.216 41.0919 315.959 40.7755 315.761 40.4591C315.524 40.1032 315.405 39.7472 315.405 39.3913C315.366 38.9958 315.504 38.5607 315.821 38.0861C316.335 37.2952 317.007 36.5239 317.838 35.7725C318.668 34.9815 319.598 34.2103 320.626 33.4588C322.01 32.4305 323.454 31.5011 324.957 30.6706C326.46 29.84 327.785 29.1479 328.931 28.5942C329.881 28.1592 330.652 28.0208 331.245 28.1789C331.838 28.2976 332.372 28.8513 332.847 29.84L332.55 30.7892C331.443 30.9079 330.395 31.1847 329.406 31.6198C328.417 32.0153 327.468 32.5096 326.558 33.1029C325.649 33.6961 324.759 34.3289 323.889 35.0013C323.019 35.6736 322.149 36.3262 321.279 36.959C321.555 37.2754 322.168 37.2556 323.118 36.8997C324.106 36.5042 325.174 35.99 326.321 35.3572C327.468 34.7244 328.575 34.0916 329.643 33.4588C330.711 32.826 331.463 32.4108 331.898 32.213C332.649 31.8966 333.223 31.8966 333.618 32.213C334.053 32.4899 334.468 32.9645 334.864 33.6368C334.785 34.3092 334.587 34.9222 334.271 35.4759C333.954 36.0296 333.618 36.603 333.262 37.1963C332.946 37.75 332.649 38.3234 332.372 38.9167C332.135 39.4704 332.036 40.0834 332.076 40.7558C332.55 41.1908 333.084 41.4083 333.677 41.4083C334.31 41.3688 334.923 41.2897 335.516 41.171C340.816 40.1427 346.037 38.9562 351.178 37.6116C356.32 36.2669 361.52 35.021 366.78 33.8741C366.978 34.151 367.156 34.4278 367.314 34.7046C367.473 34.9419 367.651 35.199 367.848 35.4759C367.097 35.8318 365.831 36.2866 364.052 36.8403C362.311 37.394 360.294 37.9873 358 38.6201C355.707 39.2529 353.274 39.8857 350.704 40.5185C348.172 41.1512 345.74 41.7247 343.407 42.2389C341.073 42.7135 338.977 43.109 337.118 43.4254C335.299 43.7418 333.974 43.8802 333.143 43.8406C332.036 43.8011 331.225 43.5242 330.711 43.0101C330.197 42.4959 329.881 41.8631 329.762 41.1117C329.643 40.3207 329.663 39.5099 329.821 38.6794C329.98 37.8093 330.157 37.0381 330.355 36.3657C329.287 36.8403 328.22 37.394 327.152 38.0268C326.123 38.6201 325.095 39.2133 324.067 39.8066C323.039 40.3603 321.971 40.8744 320.863 41.349C319.756 41.784 318.609 42.1004 317.422 42.2982ZM370.907 26.8145C371.223 26.9331 371.599 27.0716 372.034 27.2298C372.469 27.3484 372.845 27.4473 373.161 27.5264C372.489 28.5151 371.797 29.5039 371.085 30.4926C370.412 31.4813 369.78 32.5294 369.186 33.6368C369.107 33.795 369.068 33.8741 369.068 33.8741C371.283 31.9362 373.774 30.2949 376.543 28.9502C376.938 28.792 377.314 28.614 377.67 28.4162C378.026 28.2185 378.421 28.0603 378.856 27.9417C379.805 27.7044 380.656 27.7044 381.407 27.9417C382.198 28.1394 382.732 28.5744 383.009 29.2468C383.167 29.6027 383.286 29.9785 383.365 30.374C383.484 30.7695 383.563 31.1452 383.602 31.5011C383.681 31.8571 383.76 32.213 383.84 32.569C383.958 32.9249 384.116 33.2611 384.314 33.5775C384.986 34.4871 385.936 35.1595 387.162 35.5945C388.427 36.0296 389.831 36.3064 391.374 36.4251C392.916 36.5042 394.518 36.4844 396.179 36.3657C397.88 36.2471 399.521 36.0691 401.103 35.8318C402.725 35.555 404.208 35.2781 405.552 35.0013C406.897 34.6849 407.985 34.408 408.815 34.1707C409.29 34.0125 409.646 34.0125 409.883 34.1707C410.12 34.2894 410.239 34.4871 410.239 34.764C410.239 35.0013 410.12 35.2781 409.883 35.5945C409.646 35.9109 409.31 36.1482 408.874 36.3064C407.648 36.781 406.165 37.2358 404.425 37.6709C402.725 38.0664 400.925 38.3828 399.027 38.6201C397.168 38.8178 395.289 38.8969 393.391 38.8574C391.492 38.8178 389.713 38.6003 388.052 38.2048C386.43 37.8093 385.006 37.2161 383.78 36.4251C382.594 35.6341 381.743 34.586 381.229 33.2809C381.032 32.6876 380.854 32.1537 380.695 31.6791C380.577 31.165 380.418 30.7695 380.221 30.4926C380.023 30.2158 379.726 30.0971 379.331 30.1367C378.975 30.1367 378.461 30.3542 377.788 30.7892C376.76 31.3034 375.771 31.8768 374.822 32.5096C373.873 33.1029 372.944 33.7159 372.034 34.3487C371.124 35.1001 370.294 35.812 369.542 36.4844C368.791 37.1172 368.079 37.7697 367.407 38.4421C366.734 39.0749 366.082 39.7472 365.449 40.4591C364.816 41.171 364.164 41.9422 363.491 42.7728C363.373 42.9705 363.234 43.1683 363.076 43.366C362.918 43.5638 362.72 43.7813 362.483 44.0186C362.483 44.0977 362.245 44.1768 361.771 44.2559C361.573 44.2163 361.356 44.157 361.118 44.0779C360.841 43.9593 360.604 43.8406 360.406 43.722C360.209 43.2869 360.288 42.7926 360.644 42.2389C360.96 41.6456 361.257 41.2106 361.534 40.9337C362.245 39.8659 362.977 38.6794 363.729 37.3743C364.48 36.0296 365.251 34.7046 366.042 33.3995C366.833 32.0548 367.624 30.809 368.415 29.6621C369.246 28.4756 370.076 27.5264 370.907 26.8145ZM433.472 28.5349C433.314 29.0886 432.82 29.6423 431.989 30.196C431.198 30.7497 430.21 31.2836 429.023 31.7977C427.837 32.2723 426.551 32.7272 425.167 33.1622C423.783 33.5577 422.418 33.9137 421.074 34.2301C419.768 34.5465 418.562 34.8035 417.455 35.0013C416.387 35.1595 415.576 35.2386 415.022 35.2386C414.35 35.2386 413.698 35.2386 413.065 35.2386C412.432 35.199 411.779 35.199 411.107 35.2386C410.553 35.6736 410.158 36.2273 409.921 36.8997C409.683 37.5325 409.466 38.1652 409.268 38.798C409.545 38.9958 409.782 39.2133 409.98 39.4506C410.217 39.6879 410.494 39.8461 410.81 39.9252C411.997 40.2021 413.48 40.3405 415.26 40.3405C417.039 40.3009 418.977 40.1823 421.074 39.9845C423.17 39.7472 425.345 39.4506 427.599 39.0947C429.854 38.7387 432.049 38.363 434.184 37.9675C436.32 37.572 438.337 37.1963 440.235 36.8403C442.134 36.4844 443.755 36.2075 445.1 36.0098C446.919 35.7329 448.798 35.3374 450.736 34.8233C452.674 34.3092 454.552 33.973 456.372 33.8148C456.807 33.7752 457.182 33.8346 457.499 33.9928C457.855 34.1114 458.072 34.408 458.151 34.8826C457.677 35.1595 456.925 35.4561 455.897 35.7725C454.869 36.0493 453.702 36.346 452.397 36.6624C451.092 36.9788 449.688 37.2952 448.185 37.6116C446.722 37.8884 445.298 38.1455 443.913 38.3828C442.529 38.6201 441.244 38.8574 440.057 39.0947C438.91 39.2924 437.981 39.4506 437.269 39.5693C436.241 39.767 434.995 40.0241 433.532 40.3405C432.068 40.6173 430.486 40.9139 428.786 41.2303C427.125 41.5072 425.384 41.784 423.565 42.0609C421.785 42.2982 420.065 42.4762 418.404 42.5948C416.782 42.6739 415.26 42.6541 413.836 42.5355C412.452 42.4168 411.325 42.14 410.454 41.7049C408.952 40.9535 407.983 40.0439 407.548 38.976C407.073 37.8686 407.211 36.5635 407.963 35.0606C408.556 33.8346 409.565 32.6876 410.988 31.6198C412.412 30.5519 414.014 29.6225 415.794 28.8315C417.573 28.001 419.432 27.3484 421.37 26.8738C423.348 26.3597 425.167 26.0828 426.828 26.0433C428.529 25.9642 429.972 26.1224 431.159 26.5179C432.385 26.9134 433.156 27.5857 433.472 28.5349ZM413.302 33.1029C414.409 33.1029 415.715 33.004 417.217 32.8063C418.76 32.6085 420.302 32.3119 421.845 31.9164C423.387 31.4813 424.851 30.9672 426.235 30.374C427.659 29.7807 428.786 29.1084 429.616 28.3569C428.232 28.3569 426.808 28.436 425.345 28.5942C423.882 28.7524 422.438 29.0293 421.014 29.4248C419.63 29.7807 418.266 30.2751 416.921 30.9079C415.616 31.5011 414.409 32.2328 413.302 33.1029ZM516.248 25.5687C512.767 26.5574 509.287 27.5264 505.807 28.4756C502.326 29.3852 498.846 30.3146 495.365 31.2638C492.992 34.3487 490.738 37.5127 488.602 40.7558C486.506 43.9593 484.885 47.499 483.738 51.3748C482.789 51.5726 482.215 51.1178 482.017 50.0104C481.82 48.6261 481.958 47.1826 482.433 45.6797C482.947 44.2163 483.619 42.7728 484.45 41.349C485.28 39.9252 486.15 38.541 487.06 37.1963C488.009 35.812 488.8 34.5464 489.433 33.3995C486.665 34.3092 483.896 35.199 481.128 36.0691C478.399 36.9392 475.729 38.0268 473.119 39.332L473.059 41.349C472.268 41.5863 471.576 41.5863 470.983 41.349C470.35 41.1117 469.757 40.6569 469.203 39.9845C469.203 39.5495 469.441 39.0947 469.915 38.6201C470.35 38.1455 470.963 37.6709 471.754 37.1963C472.506 36.7217 473.396 36.2669 474.424 35.8318C475.413 35.3572 476.481 34.9024 477.627 34.4674C478.893 33.9928 480.178 33.5379 481.484 33.1029C482.789 32.6678 484.015 32.2723 485.162 31.9164C486.309 31.5604 487.317 31.2638 488.187 31.0265C489.097 30.7497 489.769 30.5519 490.204 30.4333C491.707 29.9191 493.052 28.9699 494.238 27.5857C496.255 25.2523 498.292 23.0177 500.349 20.882C502.445 18.7068 504.62 16.67 506.874 14.7716C509.129 12.8337 511.482 11.0342 513.934 9.37307C516.386 7.71198 518.977 6.22887 521.706 4.92373C523.05 4.21184 524.573 3.75702 526.274 3.55927C527.025 3.48017 527.678 3.55927 528.231 3.79657C528.825 3.99431 529.299 4.31071 529.655 4.74576C530.011 5.18081 530.248 5.71473 530.367 6.34752C530.525 6.98032 530.525 7.67244 530.367 8.42388C530.209 9.13578 529.853 10.1047 529.299 11.3308C528.785 12.5173 528.192 13.7631 527.519 15.0682C526.847 16.3338 526.155 17.5401 525.443 18.687C524.771 19.834 524.197 20.7041 523.723 21.2973C524.237 21.2973 524.929 21.2973 525.799 21.2973C526.669 21.2578 527.559 21.2578 528.469 21.2973C529.418 21.3369 530.308 21.416 531.138 21.5346C531.969 21.6533 532.602 21.8115 533.037 22.0092C533.353 22.1674 533.669 22.4442 533.986 22.8397C534.302 23.1957 534.579 23.4923 534.816 23.7296C534.381 23.9274 533.986 24.0262 533.63 24.0262C533.274 23.9867 532.918 23.9274 532.562 23.8483C532.206 23.7296 531.85 23.6505 531.494 23.611C531.178 23.5319 530.842 23.5121 530.486 23.5516C528.983 23.8285 527.48 24.0262 525.977 24.1449C524.474 24.224 522.951 24.3822 521.409 24.6195C517.77 29.5632 514.132 34.4871 510.493 39.3913C506.855 44.2954 503.196 49.2194 499.518 54.1631L498.213 52.9766C498.253 52.4229 498.648 51.4737 499.4 50.129C500.191 48.7843 501.179 47.2617 502.366 45.561C503.592 43.8209 504.917 41.9818 506.341 40.0439C507.804 38.1059 509.208 36.2471 510.553 34.4674C511.897 32.6481 513.104 31.0068 514.171 29.5434C515.239 28.0405 516.01 26.8738 516.485 26.0433L516.248 25.5687ZM528.172 6.0509C527.065 5.7345 525.68 5.91247 524.019 6.58482C522.398 7.21762 520.638 8.16681 518.739 9.4324C516.881 10.6584 514.962 12.0822 512.985 13.7038C511.007 15.3253 509.129 16.9468 507.349 18.5684C505.569 20.1899 503.968 21.7126 502.544 23.1364C501.16 24.5602 500.111 25.6675 499.4 26.4585L499.162 27.4671C501.417 26.9134 503.631 26.2608 505.807 25.5093C507.982 24.7579 510.197 24.1449 512.451 23.6703C513.519 23.3934 514.587 23.1759 515.654 23.0177C516.762 22.82 517.849 22.6024 518.917 22.3651C519.748 21.3369 520.658 20.1701 521.646 18.865C522.635 17.5599 523.584 16.1954 524.494 14.7716C525.443 13.3478 526.254 11.9043 526.926 10.4409C527.598 8.93803 528.014 7.47469 528.172 6.0509ZM509.695 63.7143C509.3 63.477 508.904 63.2397 508.509 63.0025C508.113 62.7652 507.757 62.4883 507.441 62.1719C507.639 60.5899 508.212 58.7706 509.161 56.7141C510.071 54.6575 511.198 52.5218 512.543 50.307C513.887 48.1318 515.371 45.9565 516.992 43.7813C518.574 41.6061 520.116 39.6286 521.619 37.8488C523.122 36.0296 524.487 34.4871 525.713 33.2215C526.939 31.9559 527.868 31.1254 528.501 30.7299C529.213 30.7695 529.747 30.9672 530.103 31.3232C530.498 31.6791 530.637 32.2328 530.518 32.9842C529.925 33.182 529.114 33.795 528.086 34.8233C527.097 35.812 526.009 37.0579 524.823 38.5607C523.636 40.0241 522.43 41.6258 521.204 43.366C519.939 45.0667 518.772 46.7278 517.704 48.3493C516.597 50.0104 515.647 51.5133 514.856 52.858C514.026 54.2026 513.452 55.2112 513.136 55.8835C513.452 55.9626 513.709 55.9033 513.907 55.7055C514.105 55.5473 514.303 55.3694 514.5 55.1716C515.806 53.7083 517.328 51.9681 519.068 49.9511C520.809 47.934 522.667 45.8577 524.645 43.722C526.622 41.5467 528.699 39.3913 530.874 37.2556C533.089 35.1199 535.304 33.182 537.518 31.4418C539.773 29.7016 541.987 28.258 544.163 27.1111C546.377 25.9246 548.513 25.2325 550.57 25.0347C552.152 25.4302 553.22 26.0235 553.773 26.8145C554.327 27.6055 554.485 28.4953 554.248 29.4841C554.011 30.4728 553.457 31.5209 552.587 32.6283C551.717 33.6961 550.649 34.7244 549.383 35.7132C548.118 36.6624 546.714 37.5325 545.171 38.3234C543.668 39.0749 542.146 39.6484 540.603 40.0439C539.061 40.3998 537.578 40.5185 536.154 40.3998C534.77 40.2812 533.563 39.8263 532.535 39.0353C530.439 40.5382 528.461 42.3575 526.603 44.4932C524.744 46.6289 522.925 48.8437 521.145 51.1375C519.325 53.471 517.486 55.7451 515.628 57.9599C513.729 60.1746 511.752 62.0928 509.695 63.7143ZM551.519 26.8145C550.135 26.9331 548.652 27.3484 547.07 28.0603C545.527 28.7326 544.004 29.5434 542.502 30.4926C540.999 31.4418 539.575 32.4701 538.23 33.5775C536.886 34.6849 535.739 35.7329 534.789 36.7217C534.117 37.394 534.216 37.9477 535.086 38.3828C535.837 38.3037 536.806 38.1257 537.993 37.8488C539.219 37.5325 540.504 37.1172 541.849 36.603C543.194 36.0889 544.519 35.4956 545.824 34.8233C547.168 34.1114 548.315 33.3402 549.265 32.5096C550.253 31.6791 550.965 30.7892 551.4 29.84C551.875 28.8513 551.914 27.8428 551.519 26.8145ZM544.456 63.7143C544.06 63.477 543.665 63.2397 543.269 63.0025C542.874 62.7652 542.518 62.4883 542.201 62.1719C542.399 60.5899 542.972 58.7706 543.922 56.7141C544.831 54.6575 545.958 52.5218 547.303 50.307C548.648 48.1318 550.131 45.9565 551.752 43.7813C553.334 41.6061 554.877 39.6286 556.38 37.8488C557.883 36.0296 559.247 34.4871 560.473 33.2215C561.699 31.9559 562.629 31.1254 563.261 30.7299C563.973 30.7695 564.507 30.9672 564.863 31.3232C565.259 31.6791 565.397 32.2328 565.278 32.9842C564.685 33.182 563.874 33.795 562.846 34.8233C561.857 35.812 560.77 37.0579 559.583 38.5607C558.397 40.0241 557.191 41.6258 555.965 43.366C554.699 45.0667 553.532 46.7278 552.464 48.3493C551.357 50.0104 550.408 51.5133 549.617 52.858C548.786 54.2026 548.213 55.2112 547.896 55.8835C548.213 55.9626 548.47 55.9033 548.668 55.7055C548.865 55.5473 549.063 55.3694 549.261 55.1716C550.566 53.7083 552.089 51.9681 553.829 49.9511C555.569 47.934 557.428 45.8577 559.405 43.722C561.383 41.5467 563.459 39.3913 565.634 37.2556C567.849 35.1199 570.064 33.182 572.279 31.4418C574.533 29.7016 576.748 28.258 578.923 27.1111C581.138 25.9246 583.274 25.2325 585.33 25.0347C586.912 25.4302 587.98 26.0235 588.534 26.8145C589.087 27.6055 589.246 28.4953 589.008 29.4841C588.771 30.4728 588.217 31.5209 587.347 32.6283C586.477 33.6961 585.409 34.7244 584.144 35.7132C582.878 36.6624 581.474 37.5325 579.932 38.3234C578.429 39.0749 576.906 39.6484 575.364 40.0439C573.821 40.3998 572.338 40.5185 570.914 40.3998C569.53 40.2812 568.324 39.8263 567.296 39.0353C565.199 40.5382 563.222 42.3575 561.363 44.4932C559.504 46.6289 557.685 48.8437 555.905 51.1375C554.086 53.471 552.247 55.7451 550.388 57.9599C548.49 60.1746 546.512 62.0928 544.456 63.7143ZM586.279 26.8145C584.895 26.9331 583.412 27.3484 581.83 28.0603C580.288 28.7326 578.765 29.5434 577.262 30.4926C575.759 31.4418 574.335 32.4701 572.991 33.5775C571.646 34.6849 570.499 35.7329 569.55 36.7217C568.878 37.394 568.976 37.9477 569.846 38.3828C570.598 38.3037 571.567 38.1257 572.753 37.8488C573.979 37.5325 575.265 37.1172 576.609 36.603C577.954 36.0889 579.279 35.4956 580.584 34.8233C581.929 34.1114 583.076 33.3402 584.025 32.5096C585.014 31.6791 585.726 30.7892 586.161 29.84C586.635 28.8513 586.675 27.8428 586.279 26.8145ZM617.447 49.7731C616.775 49.4567 616.32 49.0414 616.083 48.5273C615.806 48.0131 615.648 47.4792 615.608 46.9255C615.569 46.4114 615.589 45.9368 615.668 45.5017C615.747 45.0667 615.806 44.77 615.846 44.6118C616.162 43.109 616.755 41.349 617.625 39.332C618.496 37.3149 619.524 35.199 620.71 32.9842C621.897 30.7299 623.202 28.4558 624.626 26.1619C626.05 23.868 627.473 21.6928 628.897 19.6362C630.321 17.5796 631.705 15.7208 633.05 14.0597C634.434 12.3591 635.66 10.9946 636.728 9.96632C637.203 10.3618 637.558 10.698 637.796 10.9748C638.033 11.2517 638.191 11.489 638.27 11.6867C638.349 11.8449 638.349 11.9834 638.27 12.102C638.231 12.1811 638.191 12.2602 638.152 12.3393C637.123 13.3676 635.878 14.8309 634.414 16.7293C632.951 18.6277 631.409 20.7634 629.787 23.1364C628.205 25.4698 626.623 27.9417 625.041 30.5519C623.499 33.1227 622.114 35.6341 620.888 38.0861C619.702 40.4987 618.772 42.7332 618.1 44.7898C617.467 46.8464 617.25 48.5075 617.447 49.7731ZM655.804 40.8151C659.087 41.2501 662.211 41.2699 665.177 40.8744C668.183 40.4394 671.268 39.8066 674.432 38.976C674.867 39.1738 675.203 39.4308 675.44 39.7472C675.717 40.0241 675.757 40.4394 675.559 40.993C674.214 41.4676 672.712 41.9027 671.05 42.2982C669.429 42.6937 667.748 43.0101 666.008 43.2474C664.307 43.4451 662.626 43.544 660.965 43.544C659.304 43.544 657.782 43.366 656.397 43.0101C655.725 42.8519 655.151 42.575 654.677 42.1795C654.242 41.7445 653.827 41.2501 653.431 40.6964C653.312 39.6681 653.629 38.8178 654.38 38.1455C656.476 36.2075 658.731 34.3487 661.143 32.569C663.556 30.7892 665.909 28.9304 668.203 26.9925C670.497 25.0545 672.632 22.9979 674.61 20.8227C676.587 18.6475 678.189 16.1954 679.415 13.4665C680.008 12.2009 680.226 11.1924 680.068 10.4409C679.91 9.68947 679.514 9.15555 678.881 8.83915C678.248 8.52275 677.438 8.38433 676.449 8.42388C675.5 8.46343 674.531 8.62163 673.542 8.89848C670.734 9.72902 668.262 11.0144 666.127 12.7546C663.991 14.4948 662.251 16.6898 660.906 19.3396C660.59 19.8933 660.412 20.4865 660.372 21.1193C660.332 21.7126 660.273 22.3256 660.194 22.9584C659.68 23.0375 659.284 22.9584 659.008 22.7211C658.77 22.4442 658.573 22.0883 658.414 21.6533C658.019 20.625 658.098 19.4385 658.652 18.0938C659.205 16.7491 660.056 15.4044 661.203 14.0597C662.389 12.715 663.773 11.4692 665.355 10.3223C666.977 9.13577 668.638 8.16681 670.339 7.41536C672.079 6.66392 673.779 6.22887 675.44 6.11022C677.141 5.99157 678.644 6.30797 679.949 7.05942C680.977 7.69221 681.67 8.50298 682.025 9.49172C682.421 10.4805 682.5 11.5483 682.263 12.6952C681.986 13.9608 681.492 15.266 680.78 16.6107C680.107 17.9158 679.257 19.2407 678.229 20.5854C677.24 21.8905 676.133 23.1759 674.907 24.4415C673.72 25.7071 672.514 26.9331 671.288 28.1196C670.062 29.2666 668.836 30.3344 667.61 31.3232C666.423 32.3119 665.336 33.182 664.347 33.9334C662.844 35.0804 661.361 36.1878 659.897 37.2556C658.474 38.3234 657.109 39.5099 655.804 40.8151ZM685.558 45.2051C684.846 44.9282 684.174 44.6514 683.541 44.3745C682.948 44.0977 682.414 43.7813 681.939 43.4254C681.465 43.0299 681.069 42.5553 680.753 42.0016C680.476 41.4083 680.298 40.6569 680.219 39.7472C680.061 38.1652 680.179 36.3262 680.575 34.2301C681.01 32.1339 681.643 29.9785 682.473 27.7637C683.304 25.5093 684.312 23.255 685.499 21.0007C686.685 18.7463 687.971 16.67 689.355 14.7716C690.779 12.8337 692.262 11.1726 693.804 9.78834C695.347 8.4041 696.909 7.43514 698.491 6.88144C699.598 6.48594 700.646 6.3673 701.635 6.5255C702.624 6.64415 703.494 6.98032 704.245 7.53401C705.036 8.04816 705.669 8.76005 706.144 9.66969C706.658 10.5398 706.954 11.5483 707.034 12.6952C707.231 15.3846 706.875 17.9554 705.966 20.4074C705.491 21.7126 704.858 23.1957 704.067 24.8568C703.316 26.5179 702.426 28.2185 701.398 29.9587C700.369 31.6989 699.223 33.4193 697.957 35.1199C696.731 36.8206 695.446 38.3828 694.101 39.8066C692.756 41.1908 691.352 42.3773 689.889 43.366C688.465 44.3152 687.021 44.9282 685.558 45.2051ZM683.66 42.7135C684.095 42.7135 684.55 42.7135 685.024 42.7135C685.538 42.6739 686.013 42.5553 686.448 42.3575C687.476 41.8829 688.623 41.0721 689.889 39.9252C691.154 38.7783 692.42 37.4534 693.686 35.9505C694.951 34.4476 696.177 32.826 697.364 31.0859C698.59 29.3061 699.677 27.5659 700.627 25.8653C701.576 24.1251 702.367 22.4838 702.999 20.9414C703.632 19.3989 704.008 18.0542 704.127 16.9073C704.206 15.9976 704.305 15.0287 704.423 14.0004C704.581 12.9721 704.621 12.0031 704.542 11.0935C704.463 9.94654 704.048 9.23465 703.296 8.9578C702.584 8.6414 701.754 8.62163 700.804 8.89848C700.29 9.05667 699.836 9.2742 699.44 9.55105C699.045 9.78834 698.609 9.98609 698.135 10.1443C697.937 10.6189 697.779 11.1133 697.66 11.6274C697.542 12.102 697.443 12.5964 697.364 13.1105H695.05C694.18 14.1388 693.31 15.1078 692.44 16.0174C691.57 16.9271 690.779 17.9554 690.067 19.1023C689.513 19.9724 688.88 21.0205 688.168 22.2465C687.496 23.4725 686.824 24.7975 686.151 26.2212C685.519 27.645 684.925 29.1084 684.372 30.6113C683.818 32.1141 683.383 33.5973 683.066 35.0606C682.79 36.5239 682.671 37.9279 682.711 39.2726C682.79 40.5778 683.106 41.7247 683.66 42.7135ZM706.728 40.8151C710.011 41.2501 713.135 41.2699 716.101 40.8744C719.107 40.4394 722.192 39.8066 725.356 38.976C725.791 39.1738 726.127 39.4308 726.365 39.7472C726.641 40.0241 726.681 40.4394 726.483 40.993C725.138 41.4676 723.636 41.9027 721.975 42.2982C720.353 42.6937 718.672 43.0101 716.932 43.2474C715.231 43.4451 713.55 43.544 711.889 43.544C710.228 43.544 708.706 43.366 707.321 43.0101C706.649 42.8519 706.076 42.575 705.601 42.1795C705.166 41.7445 704.751 41.2501 704.355 40.6964C704.236 39.6681 704.553 38.8178 705.304 38.1455C707.4 36.2075 709.655 34.3487 712.067 32.569C714.48 30.7892 716.833 28.9304 719.127 26.9925C721.421 25.0545 723.557 22.9979 725.534 20.8227C727.511 18.6475 729.113 16.1954 730.339 13.4665C730.933 12.2009 731.15 11.1924 730.992 10.4409C730.834 9.68947 730.438 9.15555 729.805 8.83915C729.173 8.52275 728.362 8.38433 727.373 8.42388C726.424 8.46343 725.455 8.62163 724.466 8.89848C721.658 9.72902 719.186 11.0144 717.051 12.7546C714.915 14.4948 713.175 16.6898 711.83 19.3396C711.514 19.8933 711.336 20.4865 711.296 21.1193C711.257 21.7126 711.197 22.3256 711.118 22.9584C710.604 23.0375 710.208 22.9584 709.932 22.7211C709.694 22.4442 709.497 22.0883 709.338 21.6533C708.943 20.625 709.022 19.4385 709.576 18.0938C710.129 16.7491 710.98 15.4044 712.127 14.0597C713.313 12.715 714.697 11.4692 716.279 10.3223C717.901 9.13577 719.562 8.16681 721.263 7.41536C723.003 6.66392 724.703 6.22887 726.365 6.11022C728.065 5.99157 729.568 6.30797 730.873 7.05942C731.901 7.69221 732.594 8.50298 732.95 9.49172C733.345 10.4805 733.424 11.5483 733.187 12.6952C732.91 13.9608 732.416 15.266 731.704 16.6107C731.031 17.9158 730.181 19.2407 729.153 20.5854C728.164 21.8905 727.057 23.1759 725.831 24.4415C724.644 25.7071 723.438 26.9331 722.212 28.1196C720.986 29.2666 719.76 30.3344 718.534 31.3232C717.347 32.3119 716.26 33.182 715.271 33.9334C713.768 35.0804 712.285 36.1878 710.822 37.2556C709.398 38.3234 708.033 39.5099 706.728 40.8151ZM746.271 11.6274C744.768 13.6444 743.225 15.6417 741.643 17.6192C740.101 19.5571 738.657 21.5939 737.313 23.7296C737.51 24.046 737.728 24.2042 737.965 24.2042C738.203 24.2042 738.46 24.1449 738.736 24.0262C740.279 23.3143 741.861 22.4838 743.482 21.5346C745.144 20.5459 746.824 19.6758 748.525 18.9243C750.226 18.1729 751.946 17.639 753.686 17.3226C755.466 17.0062 757.246 17.1248 759.025 17.6785C760.172 18.0345 760.983 18.7266 761.458 19.7549C761.972 20.7436 762.13 21.8114 761.932 22.9584C761.735 24.1449 760.983 25.5489 759.678 27.1704C758.412 28.7524 756.85 30.3937 754.991 32.0944C753.133 33.7555 751.076 35.4165 748.822 37.0776C746.607 38.6992 744.412 40.1625 742.237 41.4676C740.061 42.7728 738.025 43.8209 736.126 44.6118C734.267 45.4028 732.764 45.7983 731.618 45.7983C730.827 45.7983 730.293 45.6401 730.016 45.3237C729.739 44.9678 729.442 44.4536 729.126 43.7813C729.798 43.5836 730.49 43.4254 731.202 43.3067C731.875 43.1485 732.527 42.9508 733.16 42.7135C734.742 42.1598 736.522 41.2699 738.499 40.0439C740.477 38.8178 742.474 37.4731 744.491 36.0098C746.508 34.5465 748.446 33.0633 750.305 31.5604C752.164 30.0576 753.746 28.7524 755.051 27.645C756.119 26.7354 757.088 25.6873 757.958 24.5008C758.867 23.2748 759.48 21.9696 759.797 20.5854C759.085 19.7944 758.037 19.4187 756.652 19.4582C755.308 19.4978 753.765 19.8142 752.025 20.4074C750.325 20.9611 748.545 21.7126 746.686 22.6618C744.827 23.5714 743.047 24.5206 741.347 25.5093C739.646 26.4981 738.104 27.4473 736.719 28.3569C735.335 29.2666 734.307 29.9587 733.635 30.4333C733.358 30.1169 733.061 29.8203 732.745 29.5434C732.468 29.2666 732.171 29.0095 731.855 28.7722V27.645L739.33 16.1361C739.33 15.7406 739.27 15.3649 739.152 15.0089C739.073 14.653 738.994 14.297 738.914 13.9411C739.033 12.9919 739.705 12.102 740.931 11.2715C742.158 10.4014 743.68 9.61037 745.499 8.89848C747.319 8.14703 749.316 7.47469 751.491 6.88144C753.666 6.24865 755.763 5.71473 757.78 5.27968C759.836 4.80508 761.695 4.42936 763.356 4.15251C765.017 3.87567 766.263 3.67792 767.094 3.55927C767.885 3.48017 768.537 3.57904 769.051 3.85589C769.565 4.09319 769.941 4.60733 770.178 5.39833C766.105 6.18932 762.051 7.03964 758.017 7.94928C754.022 8.81938 750.107 10.0454 746.271 11.6274Z" fill="black"/>
<path d="M85.2629 140.338C205.097 124.31 492.165 97.0608 681.763 116.295" stroke="black" stroke-width="2.28983"/>
</svg>`,
    "Mobile App / 2023": `<svg width="629" height="151" viewBox="0 0 629 151" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M77.6559 60.0426C76.3903 59.6075 75.4807 58.8363 74.927 57.7289C74.4128 56.6215 74.1558 55.2966 74.1558 53.7542C74.1953 52.1722 74.4326 50.432 74.8676 48.5336C75.3422 46.6352 75.9157 44.6973 76.5881 42.7198C77.3 40.7423 78.0514 38.7649 78.8424 36.7874C79.6729 34.8099 80.4442 32.9708 81.156 31.2702C81.8679 29.5695 82.481 28.0469 82.9951 26.7022C83.5488 25.3575 83.885 24.3292 84.0036 23.6173C83.8059 23.4591 83.5884 23.38 83.3511 23.38C83.1138 23.3405 82.8765 23.3602 82.6392 23.4393C80.8594 24.1512 78.8819 25.1202 76.7067 26.3463C74.5315 27.5723 72.2771 28.917 69.9437 30.3803C67.6498 31.8437 65.3164 33.3663 62.9434 34.9483C60.5704 36.4907 58.2766 37.9343 56.0618 39.279C53.8865 40.5841 51.8497 41.7311 49.9513 42.7198C48.053 43.669 46.4116 44.282 45.0274 44.5589C43.2872 44.9148 41.8239 44.8357 40.6374 44.3216C39.4904 43.8074 38.561 43.0362 37.8491 42.0079C37.1768 40.9401 36.7022 39.7338 36.4253 38.3891C36.1485 37.0049 36.0694 35.6207 36.188 34.2364C36.3067 32.9708 36.5835 31.4284 37.0186 29.6091C37.4932 27.7898 37.9678 25.9508 38.4424 24.0919C38.917 22.2331 39.3322 20.4929 39.6882 18.8714C40.0441 17.2498 40.2023 16.004 40.1628 15.1339C39.7277 14.8966 39.3718 14.8768 39.095 15.0746C38.8577 15.2328 38.5808 15.4305 38.2644 15.6678C37.1966 16.5379 36.1287 17.3289 35.0609 18.0408C33.993 18.7527 32.945 19.5635 31.9167 20.4731C29.4251 22.8066 26.7357 25.4366 23.8485 28.3633C20.9614 31.29 18.1534 34.3551 15.4245 37.5586C12.6955 40.7621 10.1644 44.0052 7.83092 47.2878C5.45794 50.5704 3.53978 53.7344 2.07644 56.7797L0.830627 56.4831L8.37465e-05 55.8899C8.37465e-05 55.5735 0.0594081 55.2966 0.178057 55.0593C4.01438 48.415 8.46372 42.0475 13.5261 35.9568C18.628 29.8662 24.0661 24.2106 29.8403 18.99C31.3432 17.6058 32.8461 16.4193 34.349 15.4305C35.8519 14.4418 37.4536 13.4135 39.1543 12.3457C40.4199 12.5039 41.3493 12.9982 41.9425 13.8288C42.5358 14.6593 42.7731 15.6678 42.6544 16.8543C42.5753 17.4871 42.338 18.6143 41.9425 20.2358C41.547 21.8178 41.112 23.6173 40.6374 25.6344C40.1628 27.6118 39.7475 29.6684 39.3916 31.8041C39.0356 33.9398 38.8972 35.858 38.9763 37.5586C39.0554 39.2197 39.4113 40.5446 40.0441 41.5333C40.6769 42.4825 41.7448 42.7989 43.2477 42.4825C44.9483 42.1266 46.9851 41.3158 49.3581 40.0502C51.7311 38.7451 54.1832 37.3015 56.7143 35.7195C59.2455 34.098 61.6778 32.4962 64.0113 30.9142C66.3842 29.2927 68.3815 27.9876 70.003 26.9988C71.7037 26.0101 73.4241 25.0609 75.1643 24.1512C76.9045 23.2416 78.6644 22.3715 80.4441 21.541C81.0769 21.2246 81.7888 21.007 82.5798 20.8884C83.4104 20.7697 84.1618 20.7895 84.8342 20.9477C85.5461 21.1059 86.0998 21.4421 86.4953 21.9562C86.9303 22.4704 87.0885 23.202 86.9698 24.1512C86.7721 25.3377 86.4557 26.5638 86.0207 27.8294C85.5856 29.0554 85.0912 30.3012 84.5375 31.5668C84.0234 32.7928 83.4697 34.0189 82.8765 35.2449C82.3228 36.471 81.8482 37.6575 81.4527 38.8044C80.8594 40.3864 80.2266 42.0673 79.5543 43.847C78.9215 45.6267 78.4073 47.446 78.0118 49.3048C77.6559 51.1241 77.4779 52.9236 77.4779 54.7034C77.5175 56.4436 77.9327 58.0651 78.7237 59.568L77.6559 60.0426ZM105.473 47.7031C103.693 48.7709 101.933 49.819 100.193 50.8473C98.4926 51.8756 96.6337 52.7061 94.6167 53.3389C92.5997 53.9322 90.9781 54.0113 89.7521 53.5762C88.5656 53.1016 87.7548 52.3304 87.3198 51.2626C86.8452 50.1947 86.7463 48.9489 87.0231 47.5251C87.2604 46.0618 87.8339 44.6775 88.7436 43.3724C89.1786 42.7396 89.6928 42.1464 90.286 41.5927C90.8792 40.9994 91.5318 40.4853 92.2437 40.0502L94.0234 41.7706C93.4697 42.2452 92.8963 42.8187 92.303 43.491C91.7493 44.1634 91.255 44.8951 90.8199 45.686C90.3849 46.477 90.0289 47.3076 89.7521 48.1777C89.4752 49.0082 89.3764 49.8388 89.4555 50.6693C90.286 51.0648 91.255 51.1835 92.3624 51.0253C93.4697 50.8275 94.5771 50.5111 95.6845 50.0761C96.8315 49.6015 97.8993 49.0675 98.8881 48.4743C99.9163 47.8415 100.767 47.268 101.439 46.7539C99.1056 45.686 97.4643 44.5391 96.5151 43.3131C95.6054 42.0475 95.1902 40.8214 95.2693 39.6349C95.3879 38.4089 95.8823 37.2817 96.7524 36.2534C97.662 35.2252 98.7496 34.3946 100.015 33.7618C101.32 33.129 102.705 32.7731 104.168 32.694C105.671 32.5753 107.055 32.8324 108.321 33.4652C109.903 34.2957 110.931 35.2054 111.406 36.1941C111.88 37.1433 111.999 38.1518 111.761 39.2197C111.524 40.248 111.03 41.296 110.278 42.3639C109.566 43.3922 108.835 44.3809 108.083 45.3301C110.615 45.3301 113.185 45.3103 115.796 45.2708C118.406 45.1917 121.016 45.073 123.626 44.9148C126.237 44.7171 128.827 44.4402 131.398 44.0843C133.969 43.7283 136.5 43.234 138.991 42.6012L138.695 44.5589C138.26 44.9544 137.469 45.3103 136.322 45.6267C135.175 45.9036 133.83 46.1804 132.288 46.4573C130.745 46.6946 129.084 46.9121 127.305 47.1098C125.564 47.268 123.864 47.4065 122.203 47.5251C120.581 47.6438 119.078 47.7624 117.694 47.8811C116.349 47.9602 115.301 48.0195 114.55 48.059C113.086 48.1777 111.564 48.1777 109.982 48.059C108.439 47.9404 106.936 47.8217 105.473 47.7031ZM103.871 44.7962C104.504 44.3611 105.157 43.8668 105.829 43.3131C106.501 42.7594 107.095 42.1464 107.609 41.474C108.162 40.8017 108.598 40.0898 108.914 39.3383C109.27 38.5869 109.468 37.7959 109.507 36.9653C109.151 36.1743 108.578 35.6602 107.787 35.4229C107.035 35.1461 106.185 35.067 105.236 35.1856C104.326 35.3043 103.397 35.5811 102.448 36.0161C101.498 36.4512 100.648 36.9653 99.8966 37.5586C99.1451 38.1518 98.5717 38.8044 98.1762 39.5163C97.8202 40.2282 97.7411 40.9203 97.9389 41.5927C98.1366 42.265 98.6903 42.8978 99.6 43.491C100.549 44.0447 101.973 44.4798 103.871 44.7962ZM140.297 45.3301C141.167 44.5787 142.235 43.7283 143.501 42.7791C144.806 41.7904 146.21 40.8017 147.713 39.8129C149.216 38.8242 150.778 37.875 152.399 36.9653C154.06 36.0161 155.682 35.1856 157.264 34.4737C158.846 33.7618 160.369 33.2081 161.832 32.8126C163.335 32.4171 164.679 32.2589 165.866 32.338C166.38 32.3776 166.874 32.5358 167.349 32.8126C167.863 33.0895 168.259 33.4256 168.536 33.8211C168.812 34.2166 168.971 34.6715 169.01 35.1856C169.05 35.6998 168.891 36.2139 168.536 36.728C168.219 37.1631 167.824 37.6377 167.349 38.1518C166.874 38.6264 166.36 39.1208 165.807 39.6349C165.253 40.1095 164.699 40.5644 164.146 40.9994C163.592 41.4345 163.097 41.83 162.662 42.1859C163.532 42.265 164.363 42.265 165.154 42.1859C165.945 42.1068 166.756 42.0277 167.586 41.9486C169.841 41.7113 171.996 41.5333 174.053 41.4147C176.109 41.296 178.146 41.2367 180.163 41.2367C182.18 41.2367 184.217 41.296 186.274 41.4147C188.33 41.5333 190.486 41.7113 192.74 41.9486C193.294 42.0277 193.729 42.2452 194.045 42.6012C194.401 42.9571 194.737 43.3526 195.054 43.7877L194.104 44.0843C190.782 43.9261 187.559 43.7877 184.434 43.669C181.31 43.5504 178.205 43.5504 175.121 43.669C172.075 43.7481 168.99 43.9656 165.866 44.3216C162.781 44.6775 159.617 45.2312 156.374 45.9827C155.267 46.22 153.942 46.655 152.399 47.2878C150.857 47.9206 149.275 48.5336 147.653 49.1269C146.032 49.6806 144.47 50.1156 142.967 50.432C141.464 50.7484 140.218 50.7286 139.229 50.3727C138.478 50.9264 137.786 51.5394 137.153 52.2117C136.48 52.8841 135.828 53.5564 135.195 54.2288C134.523 54.9011 133.85 55.5537 133.178 56.1865C132.506 56.8588 131.794 57.4719 131.042 58.0256C130.726 57.8278 130.41 57.6103 130.093 57.373C129.777 57.1357 129.46 56.9182 129.144 56.7204C129.184 56.0481 129.579 55.0198 130.331 53.6355C131.082 52.2513 132.09 50.6298 133.356 48.7709C134.582 46.9121 136.006 44.8951 137.627 42.7198C139.249 40.505 140.93 38.2903 142.67 36.0755C144.41 33.8607 146.15 31.6855 147.891 29.5498C149.631 27.3745 151.233 25.3971 152.696 23.6173C154.199 21.8376 155.504 20.3149 156.611 19.0493C157.719 17.7442 158.529 16.8345 159.044 16.3204C159.716 15.6481 160.428 14.9955 161.179 14.3627C161.931 13.7299 162.682 13.0971 163.434 12.4643C163.948 11.9897 164.422 11.7326 164.857 11.6931C165.332 11.614 165.747 11.6733 166.103 11.8711C166.499 12.0293 166.855 12.3259 167.171 12.7609C167.487 13.1564 167.784 13.5915 168.061 14.0661C167.507 14.2638 166.954 14.4418 166.4 14.6C165.886 14.7186 165.372 14.9362 164.857 15.2526C163.829 15.8854 162.623 16.8939 161.239 18.2781C159.854 19.6228 158.391 21.185 156.849 22.9648C155.346 24.7049 153.783 26.6033 152.162 28.6599C150.54 30.6769 148.998 32.6544 147.535 34.5924C146.111 36.4907 144.786 38.2903 143.56 39.9909C142.334 41.652 141.325 43.0362 140.534 44.1436C140.337 44.2623 140.218 44.4402 140.178 44.6775C140.139 44.9148 140.178 45.1324 140.297 45.3301ZM144.509 45.5674C146.289 45.4488 148.187 45.0928 150.204 44.4996C152.261 43.9063 154.258 43.1351 156.196 42.1859C158.174 41.2367 160.013 40.1491 161.713 38.9231C163.414 37.6575 164.818 36.3128 165.925 34.889C164.304 34.9681 162.504 35.3834 160.527 36.1348C158.549 36.8862 156.572 37.7959 154.594 38.8637C152.656 39.892 150.797 41.0192 149.018 42.2452C147.238 43.4317 145.735 44.5391 144.509 45.5674ZM199.487 37.2026C200.001 37.519 200.357 37.8948 200.555 38.3298C200.792 38.7649 200.693 39.2592 200.258 39.8129C199.863 40.2875 199.566 40.6632 199.369 40.9401C199.21 41.1774 199.052 41.4147 198.894 41.652C198.736 41.8893 198.538 42.1266 198.301 42.3639C198.103 42.6012 197.787 42.9176 197.351 43.3131C195.572 44.9346 194.425 46.2397 193.911 47.2285C193.436 48.1777 193.377 48.9291 193.733 49.4828C194.128 49.997 194.84 50.3134 195.868 50.432C196.897 50.5507 198.063 50.5704 199.369 50.4913C200.713 50.4122 202.078 50.254 203.462 50.0167C204.846 49.7794 206.092 49.5619 207.199 49.3642C209.375 48.9687 211.431 48.4941 213.369 47.9404C215.307 47.3867 217.285 46.8132 219.302 46.22C221.319 45.6267 223.454 45.0533 225.709 44.4996C227.963 43.9063 230.474 43.4119 233.243 43.0164L233.895 43.9656L233.539 44.7369C233.183 44.9346 232.828 45.073 232.472 45.1521C232.116 45.2312 231.76 45.3103 231.404 45.3894C227.291 46.4177 223.296 47.5449 219.42 48.7709C215.544 49.997 211.629 50.9857 207.674 51.7372C206.962 51.8558 205.993 52.0338 204.767 52.2711C203.581 52.4688 202.275 52.627 200.852 52.7457C199.467 52.8643 198.063 52.9236 196.64 52.9236C195.216 52.8841 193.97 52.7061 192.902 52.3897C192.111 52.1524 191.459 51.8163 190.944 51.3812C190.391 50.9462 190.055 50.3925 189.936 49.7201C189.778 49.0478 189.877 48.2568 190.233 47.3471C190.588 46.4375 191.261 45.4092 192.25 44.2623C193.634 42.6407 194.899 41.2565 196.046 40.1095C197.193 38.9626 198.34 37.9936 199.487 37.2026ZM208.801 31.2702C208.801 31.3888 208.564 31.6459 208.089 32.0414C207.615 32.3974 207.081 32.7928 206.487 33.2279C205.894 33.6629 205.321 34.0782 204.767 34.4737C204.213 34.8297 203.818 35.067 203.581 35.1856C203.185 34.6715 203.027 34.1178 203.106 33.5245C203.225 32.9313 203.462 32.3776 203.818 31.8634C204.174 31.3097 204.629 30.8351 205.182 30.4396C205.736 30.0441 206.27 29.7871 206.784 29.6684C207.298 29.5498 207.753 29.6091 208.149 29.8464C208.544 30.0837 208.762 30.5583 208.801 31.2702ZM251.334 19.9985C251.136 20.4336 250.899 20.8093 250.622 21.1257C249.791 22.1144 248.802 23.2614 247.655 24.5665C246.509 25.8321 245.322 27.1966 244.096 28.6599C242.909 30.1232 241.743 31.6657 240.596 33.2872C239.449 34.8692 238.44 36.471 237.57 38.0925C236.7 39.6745 236.008 41.2565 235.494 42.8385C235.019 44.3809 234.841 45.8245 234.96 47.1692C235.632 48.0788 236.641 48.7314 237.986 49.1269C239.37 49.4828 240.991 49.6608 242.85 49.6608C244.709 49.6212 246.726 49.4433 248.901 49.1269C251.116 48.8105 253.37 48.415 255.664 47.9404C257.958 47.4658 260.232 46.9516 262.487 46.3979C264.78 45.8047 266.916 45.2708 268.894 44.7962C270.911 44.282 272.73 43.8668 274.351 43.5504C275.973 43.1944 277.258 42.9769 278.208 42.8978L279.038 44.025L278.445 44.7962C276.349 45.5872 274.253 46.2793 272.156 46.8725C270.06 47.4658 267.944 47.9997 265.809 48.4743C263.673 48.9093 261.518 49.3246 259.342 49.7201C257.207 50.1156 255.051 50.5309 252.876 50.9659C251.69 51.2032 250.266 51.4405 248.605 51.6778C246.944 51.8756 245.243 51.9744 243.503 51.9744C241.802 51.9744 240.141 51.836 238.519 51.5592C236.898 51.2428 235.553 50.6891 234.485 49.8981C233.418 49.1071 232.725 48.0393 232.409 46.6946C232.053 45.3103 232.271 43.5504 233.062 41.4147C233.774 39.5558 234.723 37.5784 235.909 35.4822C237.135 33.3861 238.48 31.3097 239.943 29.2532C241.407 27.1966 242.929 25.2586 244.511 23.4393C246.133 21.6201 247.695 20.0579 249.198 18.7527L250.384 18.3968L251.334 19.9985ZM302.279 37.8552C302.121 38.4089 301.627 38.9626 300.796 39.5163C300.005 40.07 299.017 40.6039 297.83 41.1181C296.644 41.5927 295.358 42.0475 293.974 42.4825C292.59 42.878 291.225 43.234 289.881 43.5504C288.575 43.8668 287.369 44.1238 286.262 44.3216C285.194 44.4798 284.383 44.5589 283.829 44.5589C283.157 44.5589 282.505 44.5589 281.872 44.5589C281.239 44.5193 280.586 44.5193 279.914 44.5589C279.36 44.9939 278.965 45.5476 278.728 46.22C278.49 46.8528 278.273 47.4856 278.075 48.1184C278.352 48.3161 278.589 48.5336 278.787 48.7709C279.024 49.0082 279.301 49.1664 279.617 49.2455C280.804 49.5224 282.287 49.6608 284.067 49.6608C285.847 49.6212 287.784 49.5026 289.881 49.3048C291.977 49.0675 294.152 48.7709 296.406 48.415C298.661 48.059 300.856 47.6833 302.991 47.2878C305.127 46.8923 307.144 46.5166 309.042 46.1606C310.941 45.8047 312.562 45.5278 313.907 45.3301C315.726 45.0533 317.605 44.6578 319.543 44.1436C321.481 43.6295 323.359 43.2933 325.179 43.1351C325.614 43.0955 325.989 43.1549 326.306 43.3131C326.662 43.4317 326.879 43.7283 326.958 44.2029C326.484 44.4798 325.732 44.7764 324.704 45.0928C323.676 45.3697 322.509 45.6663 321.204 45.9827C319.899 46.2991 318.495 46.6155 316.992 46.9319C315.529 47.2087 314.105 47.4658 312.721 47.7031C311.336 47.9404 310.051 48.1777 308.864 48.415C307.718 48.6127 306.788 48.7709 306.076 48.8896C305.048 49.0873 303.802 49.3444 302.339 49.6608C300.875 49.9376 299.293 50.2343 297.593 50.5507C295.932 50.8275 294.192 51.1044 292.372 51.3812C290.592 51.6185 288.872 51.7965 287.211 51.9151C285.589 51.9942 284.067 51.9744 282.643 51.8558C281.259 51.7372 280.132 51.4603 279.261 51.0253C277.759 50.2738 276.79 49.3642 276.355 48.2963C275.88 47.1889 276.018 45.8838 276.77 44.3809C277.363 43.1549 278.372 42.0079 279.795 40.9401C281.219 39.8722 282.821 38.9428 284.601 38.1518C286.38 37.3213 288.239 36.6687 290.177 36.1941C292.155 35.68 293.974 35.4031 295.635 35.3636C297.336 35.2845 298.779 35.4427 299.966 35.8382C301.192 36.2337 301.963 36.906 302.279 37.8552ZM282.109 42.4232C283.216 42.4232 284.522 42.3243 286.024 42.1266C287.567 41.9288 289.109 41.6322 290.652 41.2367C292.194 40.8017 293.658 40.2875 295.042 39.6943C296.466 39.101 297.593 38.4287 298.423 37.6772C297.039 37.6772 295.615 37.7563 294.152 37.9145C292.689 38.0727 291.245 38.3496 289.821 38.7451C288.437 39.101 287.073 39.5954 285.728 40.2282C284.423 40.8214 283.216 41.5531 282.109 42.4232ZM385.055 34.889C381.574 35.8777 378.094 36.8467 374.614 37.7959C371.133 38.7055 367.653 39.6349 364.173 40.5841C361.8 43.669 359.545 46.833 357.41 50.0761C355.313 53.2796 353.692 56.8193 352.545 60.6952C351.596 60.8929 351.022 60.4381 350.824 59.3307C350.627 57.9465 350.765 56.5029 351.24 55C351.754 53.5367 352.426 52.0931 353.257 50.6693C354.087 49.2455 354.957 47.8613 355.867 46.5166C356.816 45.1324 357.607 43.8668 358.24 42.7198C355.472 43.6295 352.703 44.5193 349.935 45.3894C347.206 46.2595 344.536 47.3471 341.926 48.6523L341.866 50.6693C341.075 50.9066 340.383 50.9066 339.79 50.6693C339.157 50.432 338.564 49.9772 338.01 49.3048C338.01 48.8698 338.248 48.415 338.722 47.9404C339.157 47.4658 339.77 46.9912 340.561 46.5166C341.313 46.042 342.203 45.5872 343.231 45.1521C344.22 44.6775 345.288 44.2227 346.434 43.7877C347.7 43.3131 348.985 42.8582 350.291 42.4232C351.596 41.9882 352.822 41.5927 353.969 41.2367C355.116 40.8808 356.124 40.5841 356.994 40.3468C357.904 40.07 358.576 39.8722 359.011 39.7536C360.514 39.2394 361.859 38.2903 363.045 36.906C365.062 34.5726 367.099 32.338 369.156 30.2023C371.252 28.0271 373.427 25.9903 375.681 24.0919C377.936 22.154 380.289 20.3545 382.741 18.6934C385.193 17.0323 387.784 15.5492 390.513 14.244C391.857 13.5322 393.38 13.0773 395.081 12.8796C395.832 12.8005 396.485 12.8796 397.038 13.1169C397.632 13.3146 398.106 13.631 398.462 14.0661C398.818 14.5011 399.055 15.035 399.174 15.6678C399.332 16.3006 399.332 16.9927 399.174 17.7442C399.016 18.4561 398.66 19.4251 398.106 20.6511C397.592 21.8376 396.999 23.0834 396.326 24.3885C395.654 25.6541 394.962 26.8604 394.25 28.0073C393.578 29.1543 393.004 30.0244 392.53 30.6176C393.044 30.6176 393.736 30.6176 394.606 30.6176C395.476 30.5781 396.366 30.5781 397.276 30.6176C398.225 30.6572 399.115 30.7363 399.945 30.8549C400.776 30.9736 401.409 31.1318 401.844 31.3295C402.16 31.4877 402.476 31.7646 402.793 32.1601C403.109 32.516 403.386 32.8126 403.623 33.0499C403.188 33.2477 402.793 33.3465 402.437 33.3465C402.081 33.307 401.725 33.2477 401.369 33.1686C401.013 33.0499 400.657 32.9708 400.301 32.9313C399.985 32.8522 399.649 32.8324 399.293 32.8719C397.79 33.1488 396.287 33.3465 394.784 33.4652C393.281 33.5443 391.758 33.7025 390.216 33.9398C386.577 38.8835 382.939 43.8074 379.3 48.7116C375.662 53.6158 372.003 58.5397 368.325 63.4834L367.02 62.2969C367.06 61.7432 367.455 60.794 368.207 59.4493C368.998 58.1047 369.986 56.582 371.173 54.8814C372.399 53.1412 373.724 51.3021 375.148 49.3642C376.611 47.4262 378.015 45.5674 379.36 43.7877C380.704 41.9684 381.911 40.3271 382.978 38.8637C384.046 37.3608 384.817 36.1941 385.292 35.3636L385.055 34.889ZM396.979 15.3712C395.872 15.0548 394.487 15.2328 392.826 15.9051C391.205 16.5379 389.445 17.4871 387.546 18.7527C385.688 19.9787 383.769 21.4025 381.792 23.0241C379.814 24.6456 377.936 26.2672 376.156 27.8887C374.376 29.5102 372.775 31.0329 371.351 32.4567C369.967 33.8805 368.918 34.9879 368.207 35.7789L367.969 36.7874C370.224 36.2337 372.438 35.5811 374.614 34.8297C376.789 34.0782 379.004 33.4652 381.258 32.9906C382.326 32.7137 383.394 32.4962 384.462 32.338C385.569 32.1403 386.657 31.9228 387.724 31.6855C388.555 30.6572 389.465 29.4904 390.453 28.1853C391.442 26.8802 392.391 25.5157 393.301 24.0919C394.25 22.6681 395.061 21.2246 395.733 19.7612C396.406 18.2583 396.821 16.795 396.979 15.3712ZM378.502 73.0347C378.107 72.7974 377.711 72.5601 377.316 72.3228C376.92 72.0855 376.564 71.8086 376.248 71.4922C376.446 69.9102 377.019 68.0909 377.968 66.0344C378.878 63.9778 380.005 61.8421 381.35 59.6273C382.694 57.4521 384.178 55.2768 385.799 53.1016C387.381 50.9264 388.924 48.9489 390.426 47.1692C391.929 45.3499 393.294 43.8074 394.52 42.5418C395.746 41.2763 396.675 40.4457 397.308 40.0502C398.02 40.0898 398.554 40.2875 398.91 40.6435C399.305 40.9994 399.444 41.5531 399.325 42.3045C398.732 42.5023 397.921 43.1153 396.893 44.1436C395.904 45.1324 394.816 46.3782 393.63 47.8811C392.443 49.3444 391.237 50.9462 390.011 52.6863C388.746 54.387 387.579 56.0481 386.511 57.6696C385.404 59.3307 384.454 60.8336 383.663 62.1783C382.833 63.523 382.259 64.5315 381.943 65.2038C382.259 65.2829 382.516 65.2236 382.714 65.0258C382.912 64.8676 383.11 64.6897 383.307 64.4919C384.613 63.0286 386.135 61.2884 387.875 59.2714C389.616 57.2543 391.474 55.178 393.452 53.0423C395.429 50.8671 397.506 48.7116 399.681 46.5759C401.896 44.4402 404.111 42.5023 406.325 40.7621C408.58 39.0219 410.795 37.5784 412.97 36.4314C415.185 35.2449 417.32 34.5528 419.377 34.3551C420.959 34.7506 422.027 35.3438 422.58 36.1348C423.134 36.9258 423.292 37.8157 423.055 38.8044C422.818 39.7931 422.264 40.8412 421.394 41.9486C420.524 43.0164 419.456 44.0447 418.19 45.0335C416.925 45.9827 415.521 46.8528 413.978 47.6438C412.475 48.3952 410.953 48.9687 409.41 49.3642C407.868 49.7201 406.385 49.8388 404.961 49.7201C403.577 49.6015 402.37 49.1466 401.342 48.3557C399.246 49.8585 397.269 51.6778 395.41 53.8135C393.551 55.9492 391.732 58.164 389.952 60.4579C388.133 62.7913 386.293 65.0654 384.435 67.2802C382.536 69.495 380.559 71.4131 378.502 73.0347ZM420.326 36.1348C418.942 36.2534 417.459 36.6687 415.877 37.3806C414.334 38.053 412.812 38.8637 411.309 39.8129C409.806 40.7621 408.382 41.7904 407.037 42.8978C405.693 44.0052 404.546 45.0533 403.596 46.042C402.924 46.7143 403.023 47.268 403.893 47.7031C404.645 47.624 405.613 47.446 406.8 47.1692C408.026 46.8528 409.311 46.4375 410.656 45.9233C412.001 45.4092 413.326 44.816 414.631 44.1436C415.976 43.4317 417.122 42.6605 418.072 41.83C419.06 40.9994 419.772 40.1095 420.207 39.1603C420.682 38.1716 420.721 37.1631 420.326 36.1348ZM413.263 73.0347C412.867 72.7974 412.472 72.5601 412.076 72.3228C411.681 72.0855 411.325 71.8086 411.008 71.4922C411.206 69.9102 411.78 68.0909 412.729 66.0344C413.638 63.9778 414.766 61.8421 416.11 59.6273C417.455 57.4521 418.938 55.2768 420.56 53.1016C422.142 50.9264 423.684 48.9489 425.187 47.1692C426.69 45.3499 428.054 43.8074 429.28 42.5418C430.506 41.2763 431.436 40.4457 432.069 40.0502C432.78 40.0898 433.314 40.2875 433.67 40.6435C434.066 40.9994 434.204 41.5531 434.086 42.3045C433.492 42.5023 432.682 43.1153 431.653 44.1436C430.665 45.1324 429.577 46.3782 428.39 47.8811C427.204 49.3444 425.998 50.9462 424.772 52.6863C423.506 54.387 422.339 56.0481 421.271 57.6696C420.164 59.3307 419.215 60.8336 418.424 62.1783C417.593 63.523 417.02 64.5315 416.703 65.2038C417.02 65.2829 417.277 65.2236 417.475 65.0258C417.672 64.8676 417.87 64.6897 418.068 64.4919C419.373 63.0286 420.896 61.2884 422.636 59.2714C424.376 57.2543 426.235 55.178 428.212 53.0423C430.19 50.8671 432.266 48.7116 434.442 46.5759C436.656 44.4402 438.871 42.5023 441.086 40.7621C443.34 39.0219 445.555 37.5784 447.73 36.4314C449.945 35.2449 452.081 34.5528 454.137 34.3551C455.719 34.7506 456.787 35.3438 457.341 36.1348C457.894 36.9258 458.053 37.8157 457.815 38.8044C457.578 39.7931 457.024 40.8412 456.154 41.9486C455.284 43.0164 454.216 44.0447 452.951 45.0335C451.685 45.9827 450.281 46.8528 448.739 47.6438C447.236 48.3952 445.713 48.9687 444.171 49.3642C442.628 49.7201 441.145 49.8388 439.721 49.7201C438.337 49.6015 437.131 49.1466 436.103 48.3557C434.006 49.8585 432.029 51.6778 430.17 53.8135C428.311 55.9492 426.492 58.164 424.712 60.4579C422.893 62.7913 421.054 65.0654 419.195 67.2802C417.297 69.495 415.319 71.4131 413.263 73.0347ZM455.086 36.1348C453.702 36.2534 452.219 36.6687 450.637 37.3806C449.095 38.053 447.572 38.8637 446.069 39.8129C444.566 40.7621 443.142 41.7904 441.798 42.8978C440.453 44.0052 439.306 45.0533 438.357 46.042C437.685 46.7143 437.783 47.268 438.654 47.7031C439.405 47.624 440.374 47.446 441.56 47.1692C442.786 46.8528 444.072 46.4375 445.417 45.9233C446.761 45.4092 448.086 44.816 449.391 44.1436C450.736 43.4317 451.883 42.6605 452.832 41.83C453.821 40.9994 454.533 40.1095 454.968 39.1603C455.442 38.1716 455.482 37.1631 455.086 36.1348ZM486.255 59.0934C485.582 58.777 485.127 58.3617 484.89 57.8476C484.613 57.3334 484.455 56.7995 484.415 56.2458C484.376 55.7317 484.396 55.2571 484.475 54.822C484.554 54.387 484.613 54.0904 484.653 53.9322C484.969 52.4293 485.562 50.6693 486.432 48.6523C487.303 46.6352 488.331 44.5193 489.517 42.3045C490.704 40.0502 492.009 37.7761 493.433 35.4822C494.857 33.1883 496.28 31.0131 497.704 28.9565C499.128 26.8999 500.512 25.0411 501.857 23.38C503.241 21.6794 504.467 20.3149 505.535 19.2866C506.01 19.6821 506.366 20.0183 506.603 20.2951C506.84 20.572 506.998 20.8093 507.077 21.007C507.157 21.1652 507.157 21.3037 507.077 21.4223C507.038 21.5014 506.998 21.5805 506.959 21.6596C505.93 22.6879 504.685 24.1512 503.221 26.0496C501.758 27.948 500.216 30.0837 498.594 32.4567C497.012 34.7901 495.43 37.262 493.848 39.8722C492.306 42.443 490.921 44.9544 489.695 47.4065C488.509 49.819 487.579 52.0535 486.907 54.1101C486.274 56.1667 486.057 57.8278 486.255 59.0934ZM524.611 50.1354C527.894 50.5704 531.018 50.5902 533.984 50.1947C536.99 49.7597 540.075 49.1269 543.239 48.2963C543.674 48.4941 544.01 48.7511 544.248 49.0675C544.524 49.3444 544.564 49.7597 544.366 50.3134C543.021 50.788 541.519 51.223 539.857 51.6185C538.236 52.014 536.555 52.3304 534.815 52.5677C533.114 52.7654 531.433 52.8643 529.772 52.8643C528.111 52.8643 526.589 52.6863 525.204 52.3304C524.532 52.1722 523.959 51.8953 523.484 51.4999C523.049 51.0648 522.634 50.5704 522.238 50.0167C522.119 48.9884 522.436 48.1381 523.187 47.4658C525.283 45.5278 527.538 43.669 529.95 41.8893C532.363 40.1095 534.716 38.2507 537.01 36.3128C539.304 34.3748 541.439 32.3183 543.417 30.143C545.394 27.9678 546.996 25.5157 548.222 22.7868C548.815 21.5212 549.033 20.5127 548.875 19.7612C548.717 19.0098 548.321 18.4759 547.688 18.1595C547.056 17.8431 546.245 17.7046 545.256 17.7442C544.307 17.7837 543.338 17.9419 542.349 18.2188C539.541 19.0493 537.069 20.3347 534.934 22.0749C532.798 23.8151 531.058 26.0101 529.713 28.6599C529.397 29.2136 529.219 29.8068 529.179 30.4396C529.14 31.0329 529.08 31.6459 529.001 32.2787C528.487 32.3578 528.091 32.2787 527.815 32.0414C527.577 31.7646 527.38 31.4086 527.221 30.9736C526.826 29.9453 526.905 28.7588 527.459 27.4141C528.012 26.0694 528.863 24.7247 530.01 23.38C531.196 22.0353 532.58 20.7895 534.162 19.6426C535.784 18.4561 537.445 17.4871 539.146 16.7357C540.886 15.9842 542.586 15.5492 544.248 15.4305C545.948 15.3119 547.451 15.6283 548.756 16.3797C549.784 17.0125 550.477 17.8233 550.833 18.812C551.228 19.8008 551.307 20.8686 551.07 22.0156C550.793 23.2811 550.299 24.5863 549.587 25.931C548.914 27.2361 548.064 28.561 547.036 29.9057C546.047 31.2109 544.94 32.4962 543.714 33.7618C542.527 35.0274 541.321 36.2534 540.095 37.4399C538.869 38.5869 537.643 39.6547 536.417 40.6435C535.23 41.6322 534.143 42.5023 533.154 43.2537C531.651 44.4007 530.168 45.5081 528.704 46.5759C527.281 47.6438 525.916 48.8302 524.611 50.1354ZM554.365 54.5254C553.653 54.2486 552.981 53.9717 552.348 53.6949C551.755 53.418 551.221 53.1016 550.746 52.7457C550.272 52.3502 549.876 51.8756 549.56 51.3219C549.283 50.7286 549.105 49.9772 549.026 49.0675C548.868 47.4856 548.986 45.6465 549.382 43.5504C549.817 41.4542 550.45 39.2988 551.28 37.084C552.111 34.8297 553.119 32.5753 554.306 30.321C555.492 28.0667 556.778 25.9903 558.162 24.0919C559.586 22.154 561.069 20.4929 562.611 19.1087C564.154 17.7244 565.716 16.7554 567.298 16.2018C568.405 15.8063 569.453 15.6876 570.442 15.8458C571.431 15.9645 572.301 16.3006 573.052 16.8543C573.843 17.3685 574.476 18.0804 574.951 18.99C575.465 19.8601 575.761 20.8686 575.841 22.0156C576.038 24.7049 575.682 27.2757 574.773 29.7277C574.298 31.0329 573.665 32.516 572.874 34.1771C572.123 35.8382 571.233 37.5388 570.205 39.279C569.176 41.0192 568.03 42.7396 566.764 44.4402C565.538 46.1409 564.253 47.7031 562.908 49.1269C561.563 50.5111 560.159 51.6976 558.696 52.6863C557.272 53.6355 555.828 54.2486 554.365 54.5254ZM552.467 52.0338C552.902 52.0338 553.357 52.0338 553.831 52.0338C554.345 51.9942 554.82 51.8756 555.255 51.6778C556.283 51.2032 557.43 50.3925 558.696 49.2455C559.961 48.0986 561.227 46.7737 562.493 45.2708C563.758 43.7679 564.984 42.1464 566.171 40.4062C567.397 38.6264 568.484 36.8862 569.434 35.1856C570.383 33.4454 571.174 31.8041 571.807 30.2617C572.439 28.7192 572.815 27.3745 572.934 26.2276C573.013 25.318 573.112 24.349 573.23 23.3207C573.388 22.2924 573.428 21.3234 573.349 20.4138C573.27 19.2669 572.855 18.555 572.103 18.2781C571.391 17.9617 570.561 17.9419 569.611 18.2188C569.097 18.377 568.643 18.5945 568.247 18.8714C567.852 19.1087 567.416 19.3064 566.942 19.4646C566.744 19.9392 566.586 20.4336 566.467 20.9477C566.349 21.4223 566.25 21.9167 566.171 22.4308H563.857C562.987 23.4591 562.117 24.4281 561.247 25.3377C560.377 26.2474 559.586 27.2757 558.874 28.4226C558.32 29.2927 557.687 30.3408 556.975 31.5668C556.303 32.7928 555.631 34.1178 554.958 35.5416C554.326 36.9653 553.732 38.4287 553.179 39.9316C552.625 41.4345 552.19 42.9176 551.873 44.3809C551.597 45.8442 551.478 47.2483 551.518 48.593C551.597 49.8981 551.913 51.045 552.467 52.0338ZM575.535 50.1354C578.818 50.5704 581.942 50.5902 584.908 50.1947C587.914 49.7597 590.999 49.1269 594.163 48.2963C594.598 48.4941 594.934 48.7511 595.172 49.0675C595.448 49.3444 595.488 49.7597 595.29 50.3134C593.946 50.788 592.443 51.223 590.782 51.6185C589.16 52.014 587.479 52.3304 585.739 52.5677C584.038 52.7654 582.358 52.8643 580.696 52.8643C579.035 52.8643 577.513 52.6863 576.128 52.3304C575.456 52.1722 574.883 51.8953 574.408 51.4999C573.973 51.0648 573.558 50.5704 573.162 50.0167C573.044 48.9884 573.36 48.1381 574.111 47.4658C576.208 45.5278 578.462 43.669 580.874 41.8893C583.287 40.1095 585.64 38.2507 587.934 36.3128C590.228 34.3748 592.364 32.3183 594.341 30.143C596.319 27.9678 597.92 25.5157 599.146 22.7868C599.74 21.5212 599.957 20.5127 599.799 19.7612C599.641 19.0098 599.245 18.4759 598.612 18.1595C597.98 17.8431 597.169 17.7046 596.18 17.7442C595.231 17.7837 594.262 17.9419 593.273 18.2188C590.465 19.0493 587.993 20.3347 585.858 22.0749C583.722 23.8151 581.982 26.0101 580.637 28.6599C580.321 29.2136 580.143 29.8068 580.103 30.4396C580.064 31.0329 580.004 31.6459 579.925 32.2787C579.411 32.3578 579.016 32.2787 578.739 32.0414C578.501 31.7646 578.304 31.4086 578.145 30.9736C577.75 29.9453 577.829 28.7588 578.383 27.4141C578.936 26.0694 579.787 24.7247 580.934 23.38C582.12 22.0353 583.504 20.7895 585.086 19.6426C586.708 18.4561 588.369 17.4871 590.07 16.7357C591.81 15.9842 593.511 15.5492 595.172 15.4305C596.872 15.3119 598.375 15.6283 599.68 16.3797C600.709 17.0125 601.401 17.8233 601.757 18.812C602.152 19.8008 602.231 20.8686 601.994 22.0156C601.717 23.2811 601.223 24.5863 600.511 25.931C599.838 27.2361 598.988 28.561 597.96 29.9057C596.971 31.2109 595.864 32.4962 594.638 33.7618C593.451 35.0274 592.245 36.2534 591.019 37.4399C589.793 38.5869 588.567 39.6547 587.341 40.6435C586.154 41.6322 585.067 42.5023 584.078 43.2537C582.575 44.4007 581.092 45.5081 579.629 46.5759C578.205 47.6438 576.84 48.8302 575.535 50.1354ZM609.205 30.2023C609.402 29.6882 609.897 29.1147 610.688 28.4819C611.518 27.8491 612.467 27.157 613.535 26.4056C614.603 25.6541 615.75 24.8631 616.976 24.0326C618.202 23.202 619.349 22.332 620.417 21.4223C621.485 20.5127 622.414 19.603 623.205 18.6934C623.996 17.7442 624.491 16.795 624.688 15.8458C623.621 15.2921 622.513 15.1339 621.366 15.3712C620.259 15.6085 619.151 15.8656 618.044 16.1424C615.671 16.7357 613.417 17.6651 611.281 18.9307C609.145 20.1963 607.326 21.798 605.823 23.736C605.309 23.3405 604.914 22.9648 604.637 22.6088C604.399 22.2133 604.419 21.6596 604.696 20.9477C604.933 20.3545 605.408 19.7612 606.12 19.168C606.832 18.5747 607.682 18.0013 608.671 17.4476C609.659 16.8939 610.727 16.3797 611.874 15.9051C613.061 15.391 614.208 14.9559 615.315 14.6C616.422 14.2045 617.451 13.8881 618.4 13.6508C619.389 13.374 620.199 13.196 620.832 13.1169C622.216 12.9587 623.541 13.196 624.807 13.8288C625.717 14.2638 626.33 14.8373 626.646 15.5492C627.002 16.2611 626.943 17.0916 626.468 18.0408C626.191 18.5945 625.895 19.1482 625.578 19.7019C625.301 20.216 624.945 20.6906 624.51 21.1257C623.561 22.0749 622.572 22.945 621.544 23.736C620.555 24.527 619.547 25.3575 618.519 26.2276C617.767 26.8604 617.016 27.4734 616.264 28.0667C615.552 28.6204 614.821 29.1938 614.069 29.7871C615.889 30.2617 617.589 30.8945 619.171 31.6855C620.753 32.4765 621.959 33.4454 622.79 34.5924C623.621 35.6998 623.937 37.0049 623.739 38.5078C623.581 40.0107 622.612 41.7113 620.832 43.6097C619.606 44.9148 618.36 46.0815 617.095 47.1098C615.869 48.1381 614.583 49.0675 613.239 49.8981C611.934 50.6891 610.53 51.4208 609.027 52.0931C607.563 52.7259 605.981 53.3191 604.281 53.8728C603.727 54.0706 603.114 54.1695 602.442 54.1695C601.769 54.1695 601.137 54.0706 600.543 53.8728C599.95 53.6751 599.475 53.3389 599.119 52.8643C598.724 52.3897 598.546 51.7569 598.586 50.9659C598.902 50.7682 599.159 50.7089 599.357 50.788C599.515 50.8671 599.732 50.9857 600.009 51.1439L601.077 51.7965C601.473 51.7174 601.868 51.6581 602.264 51.6185C602.699 51.579 603.114 51.4999 603.509 51.3812C604.736 51.0253 606.021 50.5111 607.366 49.8388C608.75 49.1664 610.095 48.415 611.4 47.5844C612.744 46.7539 614.01 45.8838 615.196 44.9742C616.383 44.025 617.431 43.0955 618.341 42.1859C618.815 41.7113 619.329 41.1181 619.883 40.4062C620.437 39.6943 620.872 38.9824 621.188 38.2705C621.505 37.519 621.623 36.7874 621.544 36.0755C621.465 35.3636 621.01 34.7308 620.18 34.1771C618.914 33.307 617.569 32.7928 616.146 32.6347C614.722 32.4369 613.258 32.2589 611.756 32.1007C611.321 32.0612 610.984 32.0216 610.747 31.9821C610.549 31.903 610.371 31.8041 610.213 31.6855C610.055 31.5273 609.897 31.3493 609.739 31.1515C609.62 30.9142 609.442 30.5978 609.205 30.2023Z" fill="black"/>
<path d="M21.865 149.659C141.699 133.63 428.767 106.381 618.365 125.616" stroke="black" stroke-width="2.28983"/>
</svg>`,
  };
  function sigKey(s) { return (s || "").toLowerCase().replace(/\s+/g, ""); }
  function getSignatureSVG(item) {
    if (!item) return "";
    const type = getText(item, ".hidden-signature");
    const key = sigKey(type);
    for (const k in SIGNATURES) if (sigKey(k) === key) return SIGNATURES[k];
    if (type) console.warn("[SIG] keine Signatur fuer Project Type:", JSON.stringify(type), "| vorhandene Keys:", Object.keys(SIGNATURES));
    return "";
  }
  function updateSignature() {
    if (!signatureEl) return;
    if (signatureTl) { signatureTl.kill(); signatureTl = null; }
    const svgString = getSignatureSVG(cmsItems[currentIndex]);
    if (!svgString) { signatureEl.innerHTML = ""; return; }
    signatureEl.innerHTML = svgString.trim();
    const svg = signatureEl.querySelector("svg");
    if (!svg) return;
    svg.style.display = "block";
    svg.style.width = "100%";
    svg.style.height = "auto";
    svg.style.overflow = "visible";
    let vbW = 597, vbH = 128;
    const vb = (svg.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    if (vb.length === 4) { vbW = vb[2]; vbH = vb[3]; }
    const NS = "http://www.w3.org/2000/svg";
    const allPaths = [...svg.querySelectorAll("path")];
    const strokePaths = allPaths.filter((p) => { const s = p.getAttribute("stroke"); return s && s !== "none"; });
    const fillPaths = allPaths.filter((p) => !strokePaths.includes(p));
    let defs = svg.querySelector("defs");
    if (!defs) { defs = document.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
    const clipId = "sigWipe_" + currentIndex;
    const clip = document.createElementNS(NS, "clipPath");
    clip.setAttribute("id", clipId);
    clip.setAttribute("clipPathUnits", "userSpaceOnUse");
    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("x", "0"); rect.setAttribute("y", "0");
    rect.setAttribute("width", "0"); rect.setAttribute("height", String(vbH));
    clip.appendChild(rect); defs.appendChild(clip);
    fillPaths.forEach((p) => p.setAttribute("clip-path", "url(#" + clipId + ")"));
    strokePaths.forEach((p) => { const len = p.getTotalLength(); p.style.strokeDasharray = len; p.style.strokeDashoffset = len; });
    const TEXT_DUR = 1.1, UL_DUR = 0.55;
    signatureTl = gsap.timeline();
    signatureTl.to(rect, { attr: { width: vbW }, duration: TEXT_DUR, ease: "power2.inOut" }, 0);
    strokePaths.forEach((p) => signatureTl.to(p, { strokeDashoffset: 0, duration: UL_DUR, ease: "power2.out" }, TEXT_DUR * 0.7));
  }
  
  // ── Projekt-Daten ──────────────────────────────────────────
  function getRealIndex(relativeIndex) {
    return ((currentIndex + relativeIndex) % cmsItems.length + cmsItems.length) % cmsItems.length;
  }
  function getText(item, ...selectors) {
    for (const selector of selectors) {
      const value = item.querySelector(selector)?.textContent?.trim();
      if (value) return value;
    }
    return "";
  }
  function getProject(index) {
    const item = cmsItems[index];
    if (!item) return { img: "", alt: "", title: "", client: "", tag1: "", tag2: "", url: "" };
    const image =
      item.querySelector("img.widget-cms-image") ||
      item.querySelector(".widget-cms-image img") ||
      item.querySelector(".hidden-hero-i img") ||
      item.querySelector(".project-image") ||
      item.querySelector(".card-hero-image") ||
      item.querySelector("img");
    const link =
      item.querySelector("a.widget-cms-link") ||
      item.querySelector(".widget-cms-link") ||
      item.querySelector("a.hidden-url") ||
      item.querySelector(".hidden-url");
    const title = getText(item, ".hidden-title", ".widget-cms-title");
    const client = getText(item, ".hidden-client", ".widget-cms-type");
    const tag1 = getText(item, ".hidden-tag-1", ".widget-cms-tag-1", ".widget-cms-title");
    const tag2 = getText(item, ".hidden-tag-2", ".widget-cms-tag-2", ".widget-cms-type");
    const url = link?.getAttribute?.("href") || link?.href || link?.textContent?.trim() || "";
    return {
      img: image?.currentSrc || image?.src || "",
      alt: image?.alt || title,
      title, client, tag1, tag2, url
    };
  }
  // ── Karten-Rendering ───────────────────────────────────────
  function preloadProjectImages() {
    const loads = [];
    cmsItems.forEach((_, index) => {
      const project = getProject(index);
      if (!project.img) return;
      loads.push(new Promise((resolve) => {
        const image = new Image();
        image.decoding = "async";
        image.onload = resolve;
        image.onerror = resolve;
        image.src = project.img;
        if (image.complete) resolve();
      }));
    });
    return Promise.race([
      Promise.all(loads),
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
  }
  // ── Slides ─────────────────────────────────────────────────
  function setSlideDetailState(element, relativeIndex) {
    const absoluteIndex = Math.abs(relativeIndex);
    if (relativeIndex === 0) {
      gsap.set(element, { x: 0, y: -40, scale: 0.95, zIndex: 100, opacity: 0, visibility: "visible", filter: "blur(5px)" });
      return;
    }
    gsap.set(element, {
      x: relativeIndex * layout.slideWidth * (absoluteIndex === 1 ? 2.15 : 2.6),
      y: absoluteIndex === 1 ? 20 : 45,
      scale: absoluteIndex === 1 ? 0.42 : 0.28,
      zIndex: 1, opacity: 0, visibility: "visible",
      filter: absoluteIndex === 1 ? "blur(10px)" : "blur(16px)"
    });
  }
  function addSlideItem(relativeIndex, detailHidden = false) {
    const project = getProject(getRealIndex(relativeIndex));
    const item = document.createElement("li");
    const image = document.createElement("img");
    item.className = "project-slide-item";
    item.dataset.relativeIndex = String(relativeIndex);
    image.src = project.img;
    image.alt = project.alt;
    item.appendChild(image);
    if (detailHidden) {
      setSlideDetailState(item, relativeIndex);
    } else {
      damsoSize(item);
      const t = damsoRest(relativeIndex);
      gsap.set(item, { x: t.x, y: t.y, scale: t.scale, zIndex: t.zIndex, opacity: t.opacity, visibility: "visible", filter: "blur(0px)" });
    }
    list.appendChild(item);
    slideItems.push({ element: item, relativeIndex });
  }
  function removeSlideItem(relativeIndex) {
    const index = slideItems.findIndex((item) => item.relativeIndex === relativeIndex);
    if (index === -1) return;
    gsap.killTweensOf(slideItems[index].element);
    slideItems[index].element.remove();
    slideItems.splice(index, 1);
  }
  function rebuildSlides(detailHidden) {
    slideItems.forEach((item) => { gsap.killTweensOf(item.element); item.element.remove(); });
    slideItems = [];
    for (let index = -BUFFER_SIZE; index <= BUFFER_SIZE; index += 1) {
      addSlideItem(index, detailHidden);
    }
  }
  // opts (optional): { duration, ease } -- ohne opts exakt wie bisher (Pfeil-Klick).
  function updateSliderPosition(opts) {
    const duration = opts && opts.duration != null ? opts.duration : (layout.isMobile ? 0.62 : 0.75);
    const ease = (opts && opts.ease) || EASE.out;
    slideItems.forEach((item) => {
      damsoSize(item.element);
      const t = damsoRest(item.relativeIndex);
      gsap.killTweensOf(item.element);
      gsap.to(item.element, {
        x: t.x, y: t.y, scale: t.scale, zIndex: t.zIndex, opacity: t.opacity,
        visibility: "visible", filter: "blur(0px)",
        duration: duration, ease: ease, overwrite: true
      });
    });
  }
  function playDamsoIntro() {
    const n = cmsItems.length;
    const r = window.innerWidth / DAMSO.N_REF;
    const off = damsoOffset();
    slideItems.forEach((it) => gsap.killTweensOf(it.element));
    gsap.set(list, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
    const lo = -Math.floor(n / 2);
    const items = new Array(n);
    slideItems.forEach(({ element, relativeIndex }) => {
      if (relativeIndex < lo || relativeIndex >= lo + n) {
        gsap.set(element, { opacity: 0, visibility: "hidden" });
        return;
      }
      const k = ((relativeIndex % n) + n) % n;
      items[k] = element;
      damsoSize(element);
    });
    if (items.some((el) => !el)) { settleAfterIntro(); return; }
    const posId = items.map((_el, i) => i);
    const sweepStart = DAMSO.SWEEP_START +
      ((((currentIndex + DAMSO.J_VIS - DAMSO.SWEEP_START) % n) + n) % n);
    const S = {
      p: DAMSO.FOCUS, spread: 0, build: 0, sweep: sweepStart,
      zoom: DAMSO.ZOOM_START, pop: DAMSO.POP_START, shift: 0
    };
    function render() {
      const nsp = DAMSO.W * r * S.spread;
      const lsp = DAMSO.B * r * S.spread;
      const slot = new Array(n);
      for (let k = 0; k < n; k++) {
        let i = posId[k] - S.p + S.sweep;
        while (i > n / 2) { posId[k] -= n; i -= n; }
        while (i < -n / 2) { posId[k] += n; i += n; }
        slot[k] = i;
      }
      for (let k = 0; k < n; k++) {
        const i = slot[k];
        const a = i === 0 ? 0 : i < 0 ? -1 : 1;
        const o = Math.abs(i) > 1 ? i * nsp + (lsp - nsp) * a : i * lsp;
        const sc = Math.abs(i) < 1
          ? ((DAMSO.X + (1 - Math.abs(i)) * DAMSO.G * S.build) / 100) * S.zoom
          : S.zoom;
        if (Math.abs(i) < DAMSO.J_VIS) {
          gsap.set(items[k], {
            x: off.x + o + S.shift, y: off.y, scale: sc * S.pop,
            visibility: "visible", opacity: 1, filter: "blur(0px)",
            zIndex: Math.floor(7 + i), force3D: true
          });
        } else {
          gsap.set(items[k], { visibility: "hidden", opacity: 0 });
        }
      }
    }
    render();
    isIntroPlaying = true;
    wheelShown = false;
    introTl = gsap.timeline({ defaults: { ease: DAMSO.EASE }, onUpdate: render, onComplete: settleAfterIntro })
      .fromTo(S, { build: 0 }, { build: 1, duration: DAMSO.BUILD_DUR, ease: DAMSO.BUILD_EASE }, DAMSO.BUILD_POS)
      .fromTo(S, { sweep: sweepStart }, { sweep: 0, duration: DAMSO.SWEEP_DUR, delay: DAMSO.SWEEP_DELAY, ease: DAMSO.SWEEP_EASE }, 0)
      .fromTo(S, { spread: 0 }, { spread: 1, duration: DAMSO.SPREAD_DUR, delay: DAMSO.SPREAD_DELAY }, 0)
      .fromTo(S, { zoom: DAMSO.ZOOM_START }, { zoom: 1, duration: DAMSO.ZOOM_DUR }, 0)
      .fromTo(S, { pop: DAMSO.POP_START }, { pop: 1, duration: DAMSO.POP_DUR, ease: DAMSO.POP_EASE }, 0)
      .fromTo(S, { shift: 0 }, { shift: window.innerWidth * DAMSO.SHIFT_VW / 100, duration: DAMSO.SHIFT_OUT_DUR, ease: DAMSO.SHIFT_OUT_EASE }, 0.1)
      .to(S, { shift: 0, duration: DAMSO.SHIFT_BACK_DUR, ease: DAMSO.SHIFT_BACK_EASE }, 0.1 + DAMSO.SHIFT_OUT_DUR)
      .fromTo(list,
        { y: (DAMSO.RISE_PCT / 100) * (window.innerWidth * DAMSO.X / DAMSO.N_REF) * DAMSO.ASPECT_H },
        { y: 0, duration: DAMSO.RISE_DUR }, DAMSO.RISE_POS)
      .add(revealWheelUp, "-=0.8");
  }
  function settleAfterIntro() {
    isIntroPlaying = false;
    introTl = null;
    gsap.set(list, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
    slideItems.forEach((item) => {
      damsoSize(item.element);
      const t = damsoRest(item.relativeIndex);
      gsap.set(item.element, {
        x: t.x, y: t.y, scale: t.scale, zIndex: t.zIndex, opacity: t.opacity,
        visibility: t.opacity > 0 ? "visible" : "hidden", filter: "blur(0px)"
      });
    });
    revealWheelUp();
     updateSignature();
  }
  function stopIntro() {
    if (introTl) { introTl.kill(); introTl = null; }
    isIntroPlaying = false;
    gsap.set(list, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
  }
  function finishIntroNow() {
    if (!isIntroPlaying && !introTl) return;
    stopIntro();
    settleAfterIntro();
  }
  function revealWheelUp() {
    // Der Controller darf NUR beim allerersten Seitenladen von unten reinfahren.
    // controllerIntroRevealed ist modulweit und ueberlebt jeden initProjectSlider()-
    // Neuaufbau -- ist es einmal true, passiert hier fuer den Rest der Sitzung nichts
    // mehr. Damit bleibt der Controller bei JEDER Intro-Wiederholung (Menü-Navigation
    // zurueck zu Home) einfach an seiner Position stehen, statt erneut reinzufaden.
    if (controllerIntroRevealed || wheelShown) return;
    controllerIntroRevealed = true;
    wheelShown = true;
    const cRect = controller.getBoundingClientRect();
    gsap.fromTo(
      controller,
      { autoAlpha: 0, y: window.innerHeight - cRect.top + 20 },
      { autoAlpha: 1, y: 0, duration: 0.8, ease: EASE.out }
    );
  }
  function shiftClosedSlider(direction, opts) {
    if (direction > 0) {
      currentIndex = (currentIndex + 1) % cmsItems.length;
      removeSlideItem(-BUFFER_SIZE);
      slideItems.forEach((item) => {
        item.relativeIndex -= 1;
        item.element.dataset.relativeIndex = String(item.relativeIndex);
      });
      addSlideItem(BUFFER_SIZE);
    } else {
      currentIndex = (currentIndex - 1 + cmsItems.length) % cmsItems.length;
      removeSlideItem(BUFFER_SIZE);
      slideItems.forEach((item) => {
        item.relativeIndex += 1;
        item.element.dataset.relativeIndex = String(item.relativeIndex);
      });
      addSlideItem(-BUFFER_SIZE);
    }
    updateSliderPosition(opts);
    updateHomeTitle();
     updateSignature();
  }
  // ── Navigation ─────────────────────────────────────────────
  function moveNext(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (isTransit) return;
    if (isIntroPlaying) { finishIntroNow(); return; }
    if (isMorphing) return;
    shiftClosedSlider(1);
  }
  function movePrev(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (isTransit) return;
    if (isIntroPlaying) { finishIntroNow(); return; }
    if (isMorphing) return;
    shiftClosedSlider(-1);
  }
  // ── Controller ─────────────────────────────────────────────
  function setupControllerGeometry() {
    gsap.set(controller, {
      position: "fixed", left: "50%", right: "auto", top: "auto",
      bottom: layout.closedBottom, x: 0, y: 0, xPercent: -50, yPercent: 0,
      width: layout.closedOuterWidth, height: layout.closedOuterHeight,
      margin: 0, padding: 0, borderRadius: "50%", boxSizing: "border-box",
      overflow: "visible", zIndex: 1000, pointerEvents: "auto",
      transformOrigin: "50% 50%", willChange: "width, height, bottom, border-radius"
    });
    gsap.set(controllerInner, {
      position: "absolute", left: "50%", top: "50%", right: "auto", bottom: "auto",
      x: 0, y: 0, xPercent: -50, yPercent: -50,
      width: layout.closedInnerWidth, height: layout.closedInnerHeight,
      margin: 0, padding: 0, borderRadius: "50%", boxSizing: "border-box",
      overflow: "hidden", zIndex: 3, pointerEvents: "auto",
      transformOrigin: "50% 50%", willChange: "width, height, border-radius"
    });
    gsap.set(arrowLayer, {
      position: "absolute", inset: 0, display: "flex",
      alignItems: "center", justifyContent: "space-between",
      paddingLeft: layout.closedArrowSideOffset, paddingRight: layout.closedArrowSideOffset,
      boxSizing: "border-box", opacity: 1, visibility: "visible", zIndex: 30, pointerEvents: "none"
    });
    gsap.set([prevBtn, nextBtn], {
      position: "relative", inset: "auto", x: 0, y: 0, xPercent: 0, yPercent: 0,
      opacity: 1, visibility: "visible", scale: 1, margin: 0, zIndex: 1,
      pointerEvents: "auto", transformOrigin: "50% 50%"
    });
    if (prevArrowTrack) gsap.set(prevArrowTrack, { xPercent: 0, opacity: 1, visibility: "visible" });
    if (nextArrowTrack) gsap.set(nextArrowTrack, { xPercent: 0, opacity: 1, visibility: "visible" });
  }
  function createControllerTimeline() {
    gsap.set(controllerIcon, {
      position: "absolute", left: "50%", top: "50%", x: 0, y: -28,
      xPercent: -50, yPercent: -50, opacity: 0, visibility: "visible",
      scale: 1, rotate: -45, zIndex: 40, pointerEvents: "none", transformOrigin: "50% 50%"
    });
    const timeline = gsap.timeline({ paused: true });
    timeline.to(controller, { width: layout.openOuterWidth, height: layout.openOuterHeight, bottom: layout.openBottom, borderRadius: "9999px", duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    timeline.to(arrowLayer, { paddingLeft: layout.openArrowSideOffset, paddingRight: layout.openArrowSideOffset, duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    timeline.to(controllerMenuLabel, { opacity: 0, y: 8, duration: 0.3, ease: EASE.out, overwrite: false }, 0);
    if (prevArrowTrack) timeline.to(prevArrowTrack, { xPercent: -200, duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    if (nextArrowTrack) timeline.to(nextArrowTrack, { xPercent: 200, duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    timeline.to(controllerInner, { width: layout.openInnerWidth, height: layout.openInnerHeight, borderRadius: "9999px", duration: 0.68, ease: EASE.morph, overwrite: true }, 0.12);
    timeline.to(controllerIcon, { y: 0, opacity: 1, visibility: "visible", scale: 1, rotate: 0, duration: 0.62, ease: EASE.morph, overwrite: true }, 0.18);
    return timeline;
  }
  function createMenuIconTimeline() {
    const timeline = gsap.timeline({ paused: true });
    timeline.to(controllerMenuLabel, { opacity: 0, y: -10, duration: 0.32, ease: EASE.out, overwrite: false }, 0);
    timeline.to(controllerMenuIcon, { opacity: 1, y: 0, rotate: 45, duration: 0.55, ease: EASE.out, overwrite: true }, 0.05);
    return timeline;
  }
  // ── Nachbarkarten wegfaden (Projekt-Morph nutzt das für alles ausser der Mitte) ──
  function animateSlidesToDetail(duration) {
    const dur = duration != null ? duration : 0.95;
    const timeline = gsap.timeline();
    slideItems.forEach((item) => {
      const relativeIndex = item.relativeIndex;
      if (relativeIndex === 0) return; // die Mitte übernimmt startProjectMorph()
      const absoluteIndex = Math.abs(relativeIndex);
      gsap.killTweensOf(item.element);
      timeline.to(item.element, {
        x: relativeIndex * layout.slideWidth * (absoluteIndex === 1 ? 2.15 : 2.6),
        y: absoluteIndex === 1 ? 20 : 45,
        scale: absoluteIndex === 1 ? 0.42 : 0.28,
        opacity: 0,
        filter: absoluteIndex === 1 ? "blur(10px)" : "blur(16px)",
        duration: dur, ease: EASE.morph, overwrite: true
      }, absoluteIndex === 1 ? 0 : 0.08);
    });
    return timeline;
  }
  // ── NEU: Projekt-Morph statt Produkt-Detail-Karte ───────────
  // opts (optional, nur fuer die Weiter/Zurueck-Kette):
  //   tempo    -> Tempo-Profil (PROJECT_NAV.step); ohne -> PROJECT_NAV.open (Original)
  //   restRect -> Ruhe-Rechteck des Mittel-Slots als Ursprung fuer den spaeteren Rueckweg
  // Gibt true zurueck, wenn der Morph wirklich gestartet ist.
  function startProjectMorph(event, opts) {
    event?.preventDefault();
    event?.stopPropagation();
    if (event && isTransit) return false;
    if (isIntroPlaying) { finishIntroNow(); return false; }
    if (isMorphing) return false;
    if (window.__siteMenuIsOpen) { window.__closeSiteMenu?.(); return false; }
    const centerSlide = slideItems.find((s) => s.relativeIndex === 0);
    if (!centerSlide) return false;
    const project = getProject(currentIndex);
    if (!project.url) return false;
    const T = (opts && opts.tempo) || PROJECT_NAV.open;
    isMorphing = true;
    const sourceImg = centerSlide.element.querySelector("img");
    const sourceRect = sourceImg.getBoundingClientRect();
    // Bei Weiter/Zurueck startet dieser Morph schon, waehrend die Karte die letzten
    // Pixel in die Mitte gleitet. Fuer den spaeteren Rueckweg zaehlt aber der RUHE-
    // Slot, nicht die Momentaufnahme -- sonst landet der naechste X-Klick daneben.
    const rest = opts && opts.restRect;
    window.__projectMorphOrigin = rest
      ? { top: rest.top, left: rest.left, width: rest.width, height: rest.height }
      : { top: sourceRect.top, left: sourceRect.left, width: sourceRect.width, height: sourceRect.height };
    const isMobileTarget = window.innerWidth <= 479;
    const targetHeight = window.innerHeight * (isMobileTarget ? 0.7 : 0.5);
    const targetWidth = window.innerWidth;
    const morphImg = document.createElement("img");
    morphImg.src = sourceImg.currentSrc || sourceImg.src;
    morphImg.className = "project-morph-image";
    morphImg.style.position = "fixed";
    morphImg.style.top = sourceRect.top + "px";
    morphImg.style.left = sourceRect.left + "px";
    morphImg.style.width = sourceRect.width + "px";
    morphImg.style.height = sourceRect.height + "px";
    morphImg.style.objectFit = "cover";
    morphImg.style.zIndex = "2000";
    morphImg.style.pointerEvents = "none";
    morphImg.style.margin = "0";
    document.body.appendChild(morphImg);
    window.__projectMorphImage = morphImg; // Stage 3 braucht das (Rückweg / echtes Cleanup)
    gsap.set(centerSlide.element, { autoAlpha: 0 });
    const master = gsap.timeline({
      onComplete: () => {
         skipControllerReset = true;
        window.__transitionPayload = { mode: "text", value: project.title || "", style: "silent" };
        barba.go(project.url);
      },
    });
    master.add(animateSlidesToDetail(T.slidesOutDur), 0);
    master.to(morphImg, {
      width: sourceRect.width * 1.12,
      height: sourceRect.height * 1.12,
      top: sourceRect.top - sourceRect.height * 0.06,
      left: sourceRect.left - sourceRect.width * 0.06,
      duration: T.popDur, ease: T.popEase
    }, 0);
    master.add(() => {
      controller.classList.add("is-open");
      document.documentElement.classList.add("project-detail-open");
    }, 0.05);
    // Bei Weiter/Zurueck ist die Pille schon offen -> dieser Scrub laeuft dann
    // von "offen" nach "offen" und bewegt sichtbar nichts (gewollt).
    master.to(controllerTimeline, { time: controllerTimeline.duration(), duration: T.pillDur, ease: EASE.linear, overwrite: true }, 0.05);
    master.to(morphImg, {
      top: 0, left: 0, width: targetWidth, height: targetHeight,
      duration: T.expandDur, ease: T.expandEase
    }, T.popDur);
    master.add(() => { fetch(project.url).catch(() => {}); }, T.popDur);
    return true;
  }
  // ── MENU (globales Controller-Menü) ─────────────────────────
  function openControllerForMenu() {
    if (isMorphing || isOpenForMenu) return;
    isOpenForMenu = true;
    gsap.to(menuIconTimeline, { time: menuIconTimeline.duration(), duration: 0.8, ease: EASE.linear, overwrite: true });
  }
  function closeControllerForMenu() {
    if (!isOpenForMenu) return;
    isOpenForMenu = false;
    gsap.to(menuIconTimeline, { time: 0, duration: 0.8, ease: EASE.linear, overwrite: true });
  }
  // ── Responsive Refresh ─────────────────────────────────────
  function refreshResponsiveLayout() {
    if (isMorphing) return;
    if (isTransit) { resizeDeferred = true; return; }
    if (isIntroPlaying) { stopIntro(); gsap.set(controller, { autoAlpha: 1, y: 0 }); wheelShown = true; }
    layout = getLayoutConfig();
    DAMSO = getDamsoConfig();
    controllerTimeline.kill();
    menuIconTimeline.kill();
    setupControllerGeometry();
    controllerTimeline = createControllerTimeline();
    menuIconTimeline = createMenuIconTimeline();
    controllerTimeline.progress(0);
    controller.classList.remove("is-open");
    document.documentElement.classList.remove("project-detail-open");
    menuIconTimeline.progress(isOpenForMenu ? 1 : 0);
    rebuildSlides(false);
    updateSliderPosition();
    updateHomeTitle();
  }
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refreshResponsiveLayout, 180);
  };
  // ── Initialisierung ────────────────────────────────────────
  cmsItems.forEach((item) => { item.style.display = "none"; });
  setupControllerGeometry();
  controller.classList.remove("is-open");
  // Nur verstecken, wenn gleich WIRKLICH eine Karten-Choreografie (Intro oder
  // Menü-Replay) folgt, die es sichtbar wieder reinbringt. Bei der Rueckkehr per
  // X-Klick (unten im else-Zweig) bleibt die Liste die ganze Zeit sichtbar --
  // sonst blinkt sie kurz weg und faded dann sichtbar wieder rein.
  const willPlaySliderIntro = DAMSO.INTRO_ON && (!damsoIntroPlayed || forceReplayIntro);
  if (willPlaySliderIntro) {
    gsap.set(list, { autoAlpha: 0 });
  }
  if (!damsoIntroPlayed) {
    // Nur beim allerersten Laden ist der Controller Teil der Intro-Animation
    // (steigt von unten ein). Bei jeder Rueckkehr zu Home bleibt er sichtbar,
    // er ist jetzt persistent und soll nicht kurz verschwinden.
    gsap.set(controller, { autoAlpha: 0 });
  }
  let controllerTimeline = createControllerTimeline();
  // Hinweis: bei der Rueckkehr per X-Klick (window.__reverseMorphPending) wird der
  // Controller NICHT hier geoeffnet. Das erledigt runReverseMorphShrink() ganz am
  // Ende desselben setTimeout-Blocks: dessen Standalone-Timeline setzt die Pille im
  // selben synchronen Frame auf "offen" (progress(1)) und scrubbt sie dann zu. So
  // gibt es keinen sichtbaren Sprung UND diese controllerTimeline bleibt sauber bei
  // progress 0 -- damit der NAECHSTE Hinweg-Morph die Pille wieder korrekt aufzieht.
  let menuIconTimeline = createMenuIconTimeline();
  // Der Icon-/MENU-Zustand (auch bei menuSyncClose) wird jetzt zentral vom GSAP-Menue in
  // initSiteMenu gesteuert -- die alte Chrome-Icon-Timeline bleibt hier unberuehrt.
  document.querySelectorAll(".only-web-mobile-banner").forEach(function (el) {
    el.style.display = "none";
  });
 const projectImagesReady = preloadProjectImages();
  // Rueckkehr von einer Projektseite (X oder Weiter/Zurueck): die Nachbarkarten
  // starten im "weggeflogenen" Detail-Zustand -- exakt dort, wohin der Hinweg-Morph
  // sie geschickt hat -- und kommen in runReverseMorphShrink() gespiegelt zurueck,
  // statt beim Seitentausch einfach hart aufzutauchen.
  const reverseArrival = window.__reverseMorphPending || null;
  rebuildSlides(!!reverseArrival);
  if (!reverseArrival) updateSliderPosition();
  updateHomeTitle();
  prevBtn.addEventListener("click", movePrev);
  nextBtn.addEventListener("click", moveNext);
  centerBtn.addEventListener("click", startProjectMorph);
  window.addEventListener("resize", onResize);
  window.__controllerOpenForMenu = openControllerForMenu;
  window.__controllerCloseForMenu = closeControllerForMenu;
  if (DAMSO.INTRO_ON && !damsoIntroPlayed) {
    // Allererstes Laden der Seite: volle Intro, Controller steigt am Ende
    // (revealWheelUp, s.o.) mit ein -- unveraendert wie bisher.
    damsoIntroPlayed = true;
    startIntroAfterPreloader();
  } else if (DAMSO.INTRO_ON && forceReplayIntro) {
    // Rueckkehr ueber Menü-Navigation (z.B. Background -> Home): die Karten-
    // Choreografie darf nochmal laufen. Der Controller wurde oben NICHT versteckt
    // und wheelShown startet bereits "true" (controllerAlreadyRevealed) -- die
    // revealWheelUp()-Aufrufe innerhalb der Intro-Timeline greifen deshalb nicht
    // mehr, der Controller bleibt exakt an seiner Position/Sichtbarkeit stehen.
    startIntroAfterPreloader();
  } else {
    // Rueckkehr per Projekt-Ruecksprung (X-Klick) oder falls die Karten-Intro aus
    // anderem Grund nicht erwuenscht ist: keine Karten-Intro. Liste wurde oben gar
    // nicht erst versteckt (willPlaySliderIntro=false), hier nur noch ein
    // instant-Sicherheitsnetz -- KEIN gsap.to()/animiertes Fade, damit weder Liste
    // noch Controller sichtbar "reinfaden".
   gsap.set(list, { autoAlpha: 1 });
    gsap.set(controller, { autoAlpha: 1 });
    // Bei Weiter/Zurueck gleich zum naechsten Projekt weiterziehen -- dessen
    // Signatur zeichnet shiftClosedSlider(); die alte hier nicht erst anfangen.
    if (!(reverseArrival && reverseArrival.mode === "step")) updateSignature();
  }
  function startIntroAfterPreloader() {
    function go() {
      projectImagesReady.then(function () {
        gsap.set(list, { autoAlpha: 1 });
        playDamsoIntro();
      });
    }
    if (!document.querySelector(".preloader")) { go(); return; }
    let started = false;
    function fire() {
      if (started) return;
      started = true;
      observer.disconnect();
      clearTimeout(failsafe);
      go();
    }
    const observer = new MutationObserver(function () {
      if (!document.querySelector(".preloader")) fire();
    });
    observer.observe(document.body, { childList: true });
    const failsafe = setTimeout(fire, 3500);
  }
  // ── Cleanup für Barba ──────────────────────────────────────
  function destroy() {
    // Aktuell zentriertes Projekt merken, BEVOR wir Home verlassen -- damit die
    // naechste initProjectSlider()-Instanz genau hier wieder aufsetzt (Bugfix:
    // sonst sprang der Slider bei jeder Rueckkehr auf das erste Projekt zurueck).
    lastCenterProjectIndex = currentIndex;
    prevBtn.removeEventListener("click", movePrev);
    nextBtn.removeEventListener("click", moveNext);
    centerBtn.removeEventListener("click", startProjectMorph);
    window.removeEventListener("resize", onResize);
    stopIntro();
    gsap.killTweensOf([controller, controllerInner, controllerIcon, controllerMenuLabel, controllerMenuIcon, arrowLayer, list]);
    if (prevArrowTrack) gsap.killTweensOf(prevArrowTrack);
    if (nextArrowTrack) gsap.killTweensOf(nextArrowTrack);
    slideItems.forEach((item) => gsap.killTweensOf(item.element));
    controllerTimeline.kill();
    menuIconTimeline.kill();
    slideItems.forEach((item) => item.element.remove());
    slideItems = [];
   controller.classList.remove("is-open");
    document.documentElement.classList.remove("project-detail-open");
   if (homeTitleEl) homeTitleEl.textContent = "";
    if (signatureTl) { signatureTl.kill(); signatureTl = null; }
    if (signatureEl) signatureEl.innerHTML = "";
    if (list) delete list.dataset.projectSliderInit;
    clearTimeout(resizeTimer);
    destroyed = true;
    isTransit = false;
    if (stepCall) { stepCall.kill(); stepCall = null; }
  }
  // ── Projekt-Navigation: Landung nach dem Rueckweg + Weiter/Zurueck ──────
  // Werden von runReverseMorphShrink() (global) aufgerufen, nachdem diese
  // Instanz fertig aufgebaut ist.
  // Mittelkarte in ihre Ruhe-Position setzen, aber unsichtbar lassen -- das
  // schrumpfende Vollflaechen-Bild landet gleich genau darauf (Gegenstueck zu
  // gsap.set(centerSlide.element, { autoAlpha: 0 }) im Hinweg).
  function prepareReverseArrival() {
    isTransit = true;
    const center = slideItems.find((s) => s.relativeIndex === 0);
    if (!center) return null;
    damsoSize(center.element);
    const t = damsoRest(0);
    gsap.killTweensOf(center.element);
    gsap.set(center.element, {
      x: t.x, y: t.y, scale: t.scale, zIndex: t.zIndex,
      filter: "blur(0px)", autoAlpha: 0
    });
    return center.element;
  }
  // Nachbarkarten aus dem Detail-Zustand zurueck in Ruhe: exakt gespiegelt zu
  // animateSlidesToDetail() -- aeusserer Ring landet zuerst, innerer zuletzt.
  function revealFromDetail(T) {
    const tl = gsap.timeline();
    slideItems.forEach((item) => {
      if (item.relativeIndex === 0) return;
      const el = item.element;
      const a = Math.abs(item.relativeIndex);
      damsoSize(el);
      const t = damsoRest(item.relativeIndex);
      gsap.killTweensOf(el);
      tl.to(el, {
        x: t.x, y: t.y, scale: t.scale, zIndex: t.zIndex, opacity: t.opacity,
        visibility: "visible", filter: "blur(0px)",
        duration: T.revealDur, ease: T.revealEase, overwrite: true
      }, a === 1 ? 0.06 : 0);
    });
    return tl;
  }
  // Landung abgeschlossen (X-Weg): Slider wieder freigeben, Resize nachholen.
  function finishArrival() {
    if (destroyed) return;
    isTransit = false;
    if (resizeDeferred) { resizeDeferred = false; refreshResponsiveLayout(); }
  }
  // Zielseite des naechsten/vorigen Projekts schon vorladen, waehrend Phase C laeuft.
  function prefetchStep(dir) {
    const n = cmsItems.length;
    const idx = (((currentIndex + (dir > 0 ? 1 : -1)) % n) + n) % n;
    const url = getProject(idx).url;
    if (!url) return;
    try {
      if (window.barba && typeof barba.prefetch === "function") barba.prefetch(url);
      else fetch(url).catch(() => {});
    } catch (e) {}
  }
  // Phase D + E: Slider gleitet ein Projekt weiter, kurz bevor er steht startet
  // der Oeffnen-Morph ins neue Projekt (Pille bleibt dabei offen).
  function autoStep(dir, T, restRect) {
    if (destroyed) return;
    isTransit = true;
    shiftClosedSlider(dir > 0 ? 1 : -1, { duration: T.shiftDur, ease: T.shiftEase });
    stepCall = gsap.delayedCall(T.shiftDur * T.openAt, () => {
      stepCall = null;
      if (destroyed) return;
      isTransit = false;
      const started = startProjectMorph(null, { tempo: T, restRect: restRect });
      if (!started) {
        // Kein Ziel (z.B. Projekt ohne URL): Pille sauber schliessen, Home bleibt stehen.
        playControllerUnmorph(0.8);
        finishArrival();
      }
    });
  }
  return { destroy, prepareReverseArrival, revealFromDetail, finishArrival, prefetchStep, autoStep };
}
function getControllerLayoutConfig(isMobile) {
  if (isMobile) {
    return {
      isMobile: true,
      closedOuterWidth: 178, closedOuterHeight: 178,
      closedInnerWidth: 68, closedInnerHeight: 68,
      openOuterWidth: Math.min(253, window.innerWidth - 50),
      openOuterHeight: 78,
      openInnerWidth: Math.min(246, window.innerWidth - 57),
      openInnerHeight: 71,
      closedBottom: "calc(1.75rem + env(safe-area-inset-bottom))",
      openBottom: "calc(0.65rem + env(safe-area-inset-bottom))",
      closedArrowSideOffset: 12,
      openArrowSideOffset: 24
    };
  }
  return {
    isMobile: false,
    closedOuterWidth: 200, closedOuterHeight: 200,
    closedInnerWidth: 78, closedInnerHeight: 78,
    openOuterWidth: 244, openOuterHeight: 78,
    openInnerWidth: 235, openInnerHeight: 69,
    closedBottom: 32, openBottom: 32,
    closedArrowSideOffset: 10,
    openArrowSideOffset: 22
  };
}
function createControllerChrome(options) {
  options = options || {};
  const onCenterToggle = options.onCenterToggle || function () {};
  const onPrev = options.onPrev || function () {};
  const onNext = options.onNext || function () {};
  const centerEnabled = options.centerEnabled !== false;
  if (document.querySelector(".cms-projects-list")) return null; // Startseite hat ihre eigene Chrome-Instanz
  const controller = document.querySelector(".controller");
  const controllerInner = document.querySelector(".controller-inner");
  const prevBtn = document.querySelector(".controller-prev");
  const nextBtn = document.querySelector(".controller-next");
  if (!controller || !controllerInner || !prevBtn || !nextBtn) return null;
  let arrowLayer = controller.querySelector(".controller-arrows");
  if (!arrowLayer) {
    arrowLayer = document.createElement("div");
    arrowLayer.className = "controller-arrows";
    controller.appendChild(arrowLayer);
  }
  if (prevBtn.parentElement !== arrowLayer) arrowLayer.appendChild(prevBtn);
  if (nextBtn.parentElement !== arrowLayer) arrowLayer.appendChild(nextBtn);
  function ensureArrowTrack(button, selector, direction) {
    let track = button.querySelector(".controller-arrow-track");
    if (track) return track;
    const original = button.querySelector(selector);
    if (!original) return null;
    track = document.createElement("div");
    track.className = `controller-arrow-track controller-arrow-track--${direction}`;
    button.insertBefore(track, original);
    track.appendChild(original);
    const clone = original.cloneNode(true);
    clone.classList.add("controller-arrow-clone");
    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    if (clone.tagName === "IMG") clone.alt = "";
    track.appendChild(clone);
    return track;
  }
  const prevArrowTrack = ensureArrowTrack(prevBtn, ".controller-img-left", "prev");
  const nextArrowTrack = ensureArrowTrack(nextBtn, ".controller-img-right", "next");
  let controllerIcon = controllerInner.querySelector(".controller-state-icon");
  if (!controllerIcon) {
    controllerIcon = document.createElement("div");
    controllerIcon.className = "controller-state-icon";
   controllerIcon.innerHTML = X_ICON_SVG;
    controllerInner.appendChild(controllerIcon);
  }
 let controllerMenuLabel = controller.querySelector(".controller-menu-label");
  if (!controllerMenuLabel) {
    controllerMenuLabel = document.createElement("div");
    controllerMenuLabel.className = "controller-menu-label";
    controllerMenuLabel.textContent = "MENU";
    controller.appendChild(controllerMenuLabel);
  }
  let menuIcon = controller.querySelector(".controller-menu-icon");
  if (!menuIcon) {
    menuIcon = document.createElement("div");
    menuIcon.className = "controller-menu-icon";
    menuIcon.innerHTML = MENU_PLUS_SVG;
    controller.appendChild(menuIcon);
  }
  let layout = getControllerLayoutConfig(window.matchMedia("(max-width: 767px)").matches);
  function setupBaseGeometry() {
    gsap.set(controller, {
      autoAlpha: 1,
      position: "fixed", left: "50%", right: "auto", top: "auto",
      bottom: layout.closedBottom, x: 0, y: 0, xPercent: -50, yPercent: 0,
      width: layout.closedOuterWidth, height: layout.closedOuterHeight,
      margin: 0, padding: 0, borderRadius: "50%", boxSizing: "border-box",
      overflow: "visible", zIndex: 1000, pointerEvents: "auto",
      transformOrigin: "50% 50%"
    });
    gsap.set(controllerInner, {
      position: "absolute", left: "50%", top: "50%", right: "auto", bottom: "auto",
      x: 0, y: 0, xPercent: -50, yPercent: -50,
      width: layout.closedInnerWidth, height: layout.closedInnerHeight,
      margin: 0, padding: 0, borderRadius: "50%", boxSizing: "border-box",
      overflow: "hidden", zIndex: 3, pointerEvents: "auto",
      transformOrigin: "50% 50%"
    });
    gsap.set(arrowLayer, {
      position: "absolute", inset: 0, display: "flex",
      alignItems: "center", justifyContent: "space-between",
      paddingLeft: layout.closedArrowSideOffset, paddingRight: layout.closedArrowSideOffset,
      boxSizing: "border-box", opacity: 1, visibility: "visible", zIndex: 30, pointerEvents: "none"
    });
    gsap.set([prevBtn, nextBtn], {
      position: "relative", inset: "auto", x: 0, y: 0, xPercent: 0, yPercent: 0,
      opacity: 1, visibility: "visible", scale: 1, margin: 0, zIndex: 1,
      pointerEvents: "auto", transformOrigin: "50% 50%"
    });
    if (prevArrowTrack) gsap.set(prevArrowTrack, { xPercent: 0, opacity: 1, visibility: "visible" });
    if (nextArrowTrack) gsap.set(nextArrowTrack, { xPercent: 0, opacity: 1, visibility: "visible" });
   gsap.set(controllerIcon, {
      position: "absolute", left: "50%", top: "50%", x: 0, y: -28,
      xPercent: -50, yPercent: -50, opacity: 0, visibility: "visible",
      scale: 1, rotate: -45, zIndex: 40, pointerEvents: "none", transformOrigin: "50% 50%"
    });
  }
 function buildMorphTimeline() {
    const tl = gsap.timeline({ paused: true });
    tl.to(controller, { width: layout.openOuterWidth, height: layout.openOuterHeight, bottom: layout.openBottom, borderRadius: "9999px", duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    tl.to(arrowLayer, { paddingLeft: layout.openArrowSideOffset, paddingRight: layout.openArrowSideOffset, duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
tl.to(controllerMenuLabel, { opacity: 0, y: 8, duration: 0.3, ease: EASE.out, overwrite: false }, 0);
   if (prevArrowTrack) tl.to(prevArrowTrack, { xPercent: -200, duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    if (nextArrowTrack) tl.to(nextArrowTrack, { xPercent: 200, duration: 0.8, ease: EASE.morph, overwrite: true }, 0);
    tl.to(controllerInner, { width: layout.openInnerWidth, height: layout.openInnerHeight, borderRadius: "9999px", duration: 0.68, ease: EASE.morph, overwrite: true }, 0.12);
    tl.to(controllerIcon, { y: 0, opacity: 1, visibility: "visible", scale: 1, rotate: 0, duration: 0.62, ease: EASE.morph, overwrite: true }, 0.18);
    return tl;
  }
  // MENU-Variante: NUR das X + das Ausblenden von "MENU", exakt dieselben
  // Werte wie oben — der Kreis selbst bleibt unverändert (kein Größen-Morph).
 function buildIconOnlyTimeline() {
    const tl = gsap.timeline({ paused: true });
    tl.to(controllerMenuLabel, { opacity: 0, y: -10, duration: 0.32, ease: EASE.out, overwrite: false }, 0);
    tl.to(menuIcon, { opacity: 1, y: 0, rotate: 45, duration: 0.55, ease: EASE.out, overwrite: true }, 0.05);
    return tl;
  }
  setupBaseGeometry();
  let morphTl = buildMorphTimeline();
  let iconTl = buildIconOnlyTimeline();
  let isOpen = false;
  let isMorphing = false;
  let openReason = null; // "center" | "menu" — warum der Kreis/das X gerade offen ist
  // Der ×-/MENU-Zustand (auch bei menuSyncClose) wird jetzt zentral vom GSAP-Menue in
  // initSiteMenu gesteuert -- die Chrome-Icon-Timeline (iconTl) bleibt hier unberuehrt.
  function playMorph(next) {
    if (isMorphing) return;
    isMorphing = true;
    isOpen = next;
    if (next) controller.classList.add("is-open");
    else controller.classList.remove("is-open");
    gsap.to(morphTl, {
      time: next ? morphTl.duration() : 0,
      duration: 0.8,
      ease: EASE.linear,
      overwrite: true,
      onComplete: () => { isMorphing = false; }
    });
  }
  function playIconOnly(next, onDone) {
    if (isMorphing) return;
    isMorphing = true;
    isOpen = next;
    gsap.to(iconTl, {
      time: next ? iconTl.duration() : 0,
      duration: 0.8,
      ease: EASE.linear,
      overwrite: true,
      onComplete: () => { isMorphing = false; onDone && onDone(); }
    });
  }
  function toggle() {
    if (isMorphing) return;
    if (window.__siteMenuIsOpen) {
      window.__closeSiteMenu?.();
      return;
    }
    if (!centerEnabled) return;
    const next = !isOpen;
    openReason = next ? "center" : null;
    playMorph(next);
    onCenterToggle(next);
  }
  function onPrevClick(e) { e.preventDefault(); onPrev(); }
  function onNextClick(e) { e.preventDefault(); onNext(); }
  function onCenterClick(e) { e.preventDefault(); toggle(); }
  prevBtn.addEventListener("click", onPrevClick);
  nextBtn.addEventListener("click", onNextClick);
  controllerInner.addEventListener("click", onCenterClick);
  function refreshLayout() {
    layout = getControllerLayoutConfig(window.matchMedia("(max-width: 767px)").matches);
    morphTl.kill();
    iconTl.kill();
    setupBaseGeometry();
    morphTl = buildMorphTimeline();
    iconTl = buildIconOnlyTimeline();
    if (openReason === "menu") iconTl.progress(isOpen ? 1 : 0);
    else morphTl.progress(isOpen ? 1 : 0);
  }
  const onResize = () => refreshLayout();
  window.addEventListener("resize", onResize);
  function openForMenu(onDone) {
    if (isOpen) return;
    openReason = "menu";
    playIconOnly(true, onDone);
  }
  function closeForMenu() {
    if (!isOpen || openReason !== "menu") return;
    openReason = null;
    playIconOnly(false);
  }
  window.__controllerOpenForMenu = openForMenu;
  window.__controllerCloseForMenu = closeForMenu;
  return {
    open() { if (!isOpen) toggle(); },
    close() { if (isOpen && openReason !== "menu") toggle(); },
    isOpen: () => isOpen,
    openForMenu,
    closeForMenu,
    destroy() {
      prevBtn.removeEventListener("click", onPrevClick);
      nextBtn.removeEventListener("click", onNextClick);
      controllerInner.removeEventListener("click", onCenterClick);
      window.removeEventListener("resize", onResize);
      morphTl.kill();
      iconTl.kill();
      if (window.__controllerOpenForMenu === openForMenu) window.__controllerOpenForMenu = null;
      if (window.__controllerCloseForMenu === closeForMenu) window.__controllerCloseForMenu = null;
    }
  };
}
function initFreieArbeitenGallery() {
  const wrap = document.querySelector(".freie-gallery-wrap");
  if (!wrap) return null;
  const len = FREIE_ARBEITEN_IMAGES.length;
  if (!len) return null;
  let track = wrap.querySelector(".freie-gallery-track");
  if (!track) {
    track = document.createElement("div");
    track.className = "freie-gallery-track";
    wrap.appendChild(track);
  }
  track.innerHTML = "";
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
 const SIDE_COUNT = Math.min(isMobile ? 5 : 9, Math.max(1, len - 1));
  const CENTER_W = isMobile ? 150 : 260;
  const CENTER_H = isMobile ? 200 : 350;
  const THUMB = isMobile ? 56 : 84;
  const GAP = isMobile ? 6 : 10;
  let currentIndex = 0;
  let slotItems = []; // { element, relativeIndex }
  let isSliding = false;
  let isFullscreen = false;
  let overlay = null;
  function realIndex(relativeIndex) {
    return ((currentIndex + relativeIndex) % len + len) % len;
  }
  function slotOffset(relativeIndex) {
    if (relativeIndex === 0) return 0;
    const dir = relativeIndex > 0 ? 1 : -1;
    const steps = Math.abs(relativeIndex);
    let offset = CENTER_W / 2 + GAP + THUMB / 2;
    for (let i = 1; i < steps; i++) offset += THUMB + GAP;
    return dir * offset;
  }
  function slotRest(relativeIndex) {
    const isCenter = relativeIndex === 0;
    return {
      x: slotOffset(relativeIndex),
      width: isCenter ? CENTER_W : THUMB,
      height: isCenter ? CENTER_H : THUMB,
      opacity: Math.abs(relativeIndex) > SIDE_COUNT ? 0 : 1,
      zIndex: isCenter ? 3 : 2,
    };
  }
  function createSlotItem(relativeIndex) {
    const item = document.createElement("div");
    item.className = "freie-gallery-item" + (relativeIndex === 0 ? " is-center" : " is-thumb");
    const img = document.createElement("img");
    img.className = "freie-gallery-img";
    img.src = FREIE_ARBEITEN_IMAGES[realIndex(relativeIndex)];
    img.draggable = false;
    item.appendChild(img);
    track.appendChild(item);
    const t = slotRest(relativeIndex);
    gsap.set(item, { xPercent: -50, yPercent: -50, x: t.x, width: t.width, height: t.height, opacity: t.opacity, zIndex: t.zIndex });
    slotItems.push({ element: item, relativeIndex });
    return item;
  }
  function rebuildSlots() {
    slotItems.forEach((s) => { gsap.killTweensOf(s.element); s.element.remove(); });
    slotItems = [];
    for (let i = -SIDE_COUNT; i <= SIDE_COUNT; i++) createSlotItem(i);
  }
  function shift(direction) {
    if (isSliding || isFullscreen) return;
    isSliding = true;
    currentIndex = (currentIndex + direction + len) % len;
    const edgeOut = direction > 0 ? -SIDE_COUNT : SIDE_COUNT;
    const edgeIn = direction > 0 ? SIDE_COUNT : -SIDE_COUNT;
    const outIdx = slotItems.findIndex((s) => s.relativeIndex === edgeOut);
    if (outIdx !== -1) {
      gsap.killTweensOf(slotItems[outIdx].element);
      slotItems[outIdx].element.remove();
      slotItems.splice(outIdx, 1);
    }
    slotItems.forEach((s) => { s.relativeIndex -= direction; });
    createSlotItem(edgeIn);
    slotItems.forEach((s) => {
      if (s.relativeIndex === edgeIn) return;
      const t = slotRest(s.relativeIndex);
      const isCenterNow = s.relativeIndex === 0;
      s.element.classList.toggle("is-center", isCenterNow);
      s.element.classList.toggle("is-thumb", !isCenterNow);
      gsap.to(s.element, { x: t.x, width: t.width, height: t.height, opacity: t.opacity, zIndex: t.zIndex, duration: 0.45, ease: EASE.out, overwrite: true });
    });
    window.setTimeout(() => { isSliding = false; }, 450);
  }
  function moveNext() { shift(1); }
  function movePrev() { shift(-1); }
  function ensureOverlayEl() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "freie-fullscreen-overlay";
    const img = document.createElement("img");
    img.className = "freie-fullscreen-img";
    overlay.appendChild(img);
    document.body.appendChild(overlay);
    overlay.addEventListener("click", () => setFullscreen(false));
    gsap.set(overlay, { autoAlpha: 0 });
    return overlay;
  }
  function setFullscreen(next) {
    if (next === isFullscreen) return;
    isFullscreen = next;
    const ov = ensureOverlayEl();
    const img = ov.querySelector(".freie-fullscreen-img");
    const centerSlot = slotItems.find((s) => s.relativeIndex === 0);
    const sourceImg = centerSlot ? centerSlot.element.querySelector("img") : null;
    const rect = sourceImg
      ? sourceImg.getBoundingClientRect()
      : { top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 };
    if (next) {
      img.src = FREIE_ARBEITEN_IMAGES[currentIndex];
      gsap.set(img, { position: "fixed", top: rect.top, left: rect.left, width: rect.width, height: rect.height });
      gsap.to(ov, { autoAlpha: 1, duration: 0.35, ease: EASE.out });
      gsap.to(img, { top: 0, left: 0, width: "100vw", height: "100vh", duration: 0.6, ease: EASE.morph, overwrite: true });
      chrome?.open?.();
    } else {
      gsap.to(img, { top: rect.top, left: rect.left, width: rect.width, height: rect.height, duration: 0.5, ease: EASE.morph, overwrite: true });
      gsap.to(ov, { autoAlpha: 0, duration: 0.4, ease: EASE.in });
      chrome?.close?.();
    }
  }
  const chrome = createControllerChrome({
    onPrev: movePrev,
    onNext: moveNext,
    onCenterToggle: (open) => setFullscreen(open),
  });
  if (!chrome) return null;
  // ── Intro-Animation "OTHER WORKS" ──────────────────────────
  // Mittleres Bild: startet opacity 0 + leicht groesser (Scale 1.08) und geht auf
  // opacity 1 + Ruhezustand (Scale 1). Gleichzeitig fahren die seitlichen Streifen
  // (Thumbnails) von AUSSEN nach INNEN rein: jeder startet ein Stueck weiter aussen
  // + opacity 0 und rueckt auf seine Ruheposition + opacity 1. Gestaffelt, aussen
  // zuerst -- so wandert die Bewegung von den Raendern zur Mitte.
  function playFreieIntro() {
    if (typeof gsap === "undefined" || !slotItems.length) return;
    const center = slotItems.find((s) => s.relativeIndex === 0);
    const sides = slotItems
      .filter((s) => s.relativeIndex !== 0)
      .sort((a, b) => Math.abs(b.relativeIndex) - Math.abs(a.relativeIndex)); // aussen -> innen
    // Mittelbild UND Streifen laufen im selben Zeitfenster (gleiche Dauer, gleicher
    // Start) -- so bewegt sich alles gleichzeitig auf seine Position und kommt
    // zusammen an, statt nacheinander. Nur ein sanfter Stagger zwischen den
    // Streifen (aussen zuerst), damit es nicht komplett gleichzeitig "ploppt".
    const DUR = 0.8;
    if (center) {
      gsap.fromTo(
        center.element,
        { opacity: 0, scale: 1.3 },
        { opacity: 1, scale: 1, duration: DUR, ease: EASE.out }
      );
    }
    const SLIDE = isMobile ? 40 : 70; // px Startversatz nach aussen
    sides.forEach((s, i) => {
      const rest = slotRest(s.relativeIndex);
      const dir = s.relativeIndex > 0 ? 1 : -1;
      gsap.fromTo(
        s.element,
        { opacity: 0, x: rest.x + dir * SLIDE },
        {
          opacity: rest.opacity, x: rest.x,
          duration: DUR, ease: EASE.out,
          delay: i * 0.045, // startet mit dem Mittelbild, nur sanfter Stagger aussen->innen
        }
      );
    });
  }
  rebuildSlots();
  playFreieIntro();
  return {
    destroy() {
      chrome.destroy();
      if (overlay) { overlay.remove(); overlay = null; }
      slotItems.forEach((s) => gsap.killTweensOf(s.element));
      track.innerHTML = "";
      slotItems = [];
    },
  };
}
function initGenericControllerChrome() {
  if (document.querySelector(".freie-gallery-wrap")) return null; // Freie Arbeiten hat ihre eigene Chrome-Instanz
  if (document.querySelector(".timeline_container-large")) return null; // background hat ihre eigene Instanz
  return createControllerChrome({});
}
function getEffectiveBackgroundColor(el) {
  while (el) {
    const bg = getComputedStyle(el).backgroundColor;
    if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
    el = el.parentElement;
  }
  return "#ffffff";
}
function initBackgroundTimeline() {
  const container = document.querySelector(".timeline_container-large");
  if (!container) { console.log("[bg] initBackgroundTimeline: kein .timeline_container-large -> nicht die Background-Seite"); return null; }
  const items = [...container.querySelectorAll(".timeline_content")];
  if (!items.length) { console.log("[bg] initBackgroundTimeline: keine .timeline_content gefunden -> return null"); return null; }
  console.log("[bg] initBackgroundTimeline START -- container ok,", items.length, "items");
  const chooser = container.querySelector(".chooser");
  if (chooser && chooser.parentElement !== container) {
    container.appendChild(chooser); // "top" gilt dann garantiert relativ zu timeline_container-large
  }
  if (getComputedStyle(container).position === "static") {
    container.style.position = "relative"; // Sicherheitsnetz, falls in Webflow nicht gesetzt
  }
  // ---- Verlauf oben/unten: als Geschwister-Element AUSSERHALB des ----
  // ---- scrollenden Bereichs, damit er beim Scrollen fix stehen bleibt ----
  const wrap = container.parentElement;
  if (getComputedStyle(wrap).position === "static") {
    wrap.style.position = "relative";
  }
  let gradient = document.querySelector(".gradient-dont-touch");
  if (!gradient) {
    gradient = document.createElement("div");
    gradient.className = "gradient-dont-touch";
  }
  if (gradient.parentElement !== wrap) {
    wrap.insertBefore(gradient, container.nextSibling);
  }
  gradient.style.position = "absolute";
  gradient.style.pointerEvents = "none";
  gradient.style.zIndex = "5";
  const bg = getEffectiveBackgroundColor(container);
  gradient.style.background = `linear-gradient(to bottom, ${bg} 0%, transparent 12%, transparent 88%, ${bg} 100%)`;
function positionGradient() {
    const wrapRect = wrap.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    gradient.style.top = (containerRect.top - wrapRect.top) + "px";
    gradient.style.left = (containerRect.left - wrapRect.left) + "px";
    gradient.style.width = containerRect.width + "px";
    gradient.style.height = containerRect.height + "px";
  }
  positionGradient();
  let activeIndex = 0;
  function setActive(index, animate) {
    index = Math.max(0, Math.min(items.length - 1, index));
    activeIndex = index;
    const item = items[index];
    const itemTop = item.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    const itemHeight = item.offsetHeight;
    if (chooser) {
      if (animate && typeof gsap !== "undefined") {
        gsap.to(chooser, { top: itemTop, height: itemHeight, duration: 0.5, ease: EASE.out, overwrite: true });
      } else {
        chooser.style.top = itemTop + "px";
        chooser.style.height = itemHeight + "px";
      }
    }
const BOTTOM_OFFSET = 60; // px: beim Klick weiter nach oben (groesser = hoeher, 0 = unten buendig)
    const targetScroll = itemTop - (container.clientHeight - itemHeight) + BOTTOM_OFFSET;
    const maxScroll = container.scrollHeight - container.clientHeight;
    const clampedScroll = Math.max(0, Math.min(maxScroll, targetScroll));
    if (animate && typeof gsap !== "undefined") {
      gsap.to(container, { scrollTop: clampedScroll, duration: 0.5, ease: EASE.out, overwrite: true });
    } else {
      container.scrollTop = clampedScroll;
    }
  }
  setActive(0, false);
  const chrome = createControllerChrome({
    onPrev: () => setActive(activeIndex - 1, true),
    onNext: () => setActive(activeIndex + 1, true),
    centerEnabled: false
  });
  if (!chrome) { console.log("[bg] initBackgroundTimeline: createControllerChrome = null -> return null (Intro laeuft NICHT!)"); return null; }
  const onResize = () => {
    setActive(activeIndex, false);
    positionGradient();
  };
  window.addEventListener("resize", onResize);
  // ── Intro-Animation "BACKGROUND" ──────────────────────────
  // 1) Das graue Panel (.background-container-large) faehrt smooth von unten nach
  //    oben in Position.
  // 2) Sobald es steht, startet skewUp (die Ueberschriften).
  // 3) Und ERST NACHDEM skewUp durch ist, wird der .chooser eingeblendet.
  function playBackgroundIntro() {
    if (typeof gsap === "undefined") { console.log("[bg] playBackgroundIntro: kein gsap"); initSkewUp(); return; }
    // Echte Klasse ist .background-container_large (Unterstrich vor "large"), nicht
    // -large. Fallback ueber Substring, falls die Schreibweise doch abweicht.
    const panel = document.querySelector(".background-container_large")
      || document.querySelector('[class*="background-container"]');
    console.log("[bg] playBackgroundIntro -- graues Panel gefunden:", !!panel, panel ? "(" + panel.className + ")" : "", "| .chooser:", !!chooser);
    // skewUp bis zum Ende der Panel-Fahrt zurueckhalten (falls es nicht schon per
    // Flag verhindert wurde, z.B. bei direktem Seiten-Load): laufende skewUp-Tweens
    // killen, HTML zuruecksetzen und alle .skew-up (inkl. der Inhalte title_company
    // etc.) verstecken. So taucht NICHTS auf, bevor das Panel steht.
    bgIntroDeferSkew = true;
    resetSkewUp();
    document.querySelectorAll(".skew-up").forEach((el) => {
      gsap.killTweensOf(el);
      gsap.set(el, { opacity: 0 });
    });
    if (chooser) gsap.set(chooser, { autoAlpha: 0 });
    const PANEL_DUR = 0.9;  // Dauer Panel-Fahrt von unten
    const SKEW_DUR = 1.8;   // ~Dauer skewUp -> erst danach der chooser
    const master = gsap.timeline();
    if (panel) {
      master.fromTo(
        panel,
        { opacity: 0, y: 90 },
        { opacity: 1, y: 0, duration: PANEL_DUR, ease: EASE.out },
        0
      );
    }
    const skewAt = panel ? PANEL_DUR : 0;
    // Panel steht -> JETZT erst skewUp starten. Flag freigeben, damit initSkewUp
    // diesmal wirklich laeuft (vorher hat es auf der Background-Seite zurueckgehalten).
    master.add(() => { bgIntroDeferSkew = false; initSkewUp(); }, skewAt);
    // erst NACH skewUp -> chooser sanft einblenden
    if (chooser) {
      master.to(chooser, { autoAlpha: 1, duration: 0.5, ease: EASE.out }, skewAt + SKEW_DUR);
    }
    return master;
  }
  playBackgroundIntro();
  return {
    destroy() {
      window.removeEventListener("resize", onResize);
      chrome.destroy();
    },
  };
}
// ════════════════════════════════════════════════════════════════════════════
// initSiteMenu() — DAMSO VERBATIM (Live-Code): Leiste #ededed (bg-grey) ohne
// Schatten, faehrt als 35x9px-Schlitz 51px hinter dem Rad hervor (y/width/height,
// expo.inOut, 0.8s), Rad dippt 38px nach unten (0.915s). Menü klappt beim
// Link-Klick SOFORT zu, waehrend die Seite wechselt.
// ════════════════════════════════════════════════════════════════════════════
function initSiteMenu() {
  const controller = document.querySelector(".controller");
  if (!controller) return null;
  if (controller.dataset.siteMenuInit === "true") return null;
  controller.dataset.siteMenuInit = "true";

  // ── ROLL-MASKE (abgenommene Demo, Damso-Struktur): ein ~39px hohes Fenster
  // mit overflow:hidden am Rad-Oberrand. MENU und × stecken uebereinander darin.
  // Oeffnen: beide schieben hoch -> MENU rollt oben raus, × rollt von unten rein
  // und dreht sich von -90° auf 0°. KEIN Fade -- reines Clipping. EIN Klickziel
  // (die Maske) toggelt auf/zu, wie Damsos .ipod-menu-btn.
  // Strichfarbe/-staerke INLINE (stroke-Attribute) -- funktioniert auch, wenn
  // die injizierte CSS aus irgendeinem Grund (Cache, Reihenfolge) nicht greift.
  const MENU_X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:100%;height:100%;display:block;overflow:visible"><line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></line><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"></line></svg>';
  let menuSwap = controller.querySelector(".menu-swap");
  if (!menuSwap) {
    menuSwap = document.createElement("div");
    menuSwap.className = "menu-swap";
    controller.appendChild(menuSwap);
  }
  let menuLabel = controller.querySelector(".controller-menu-label");
  if (!menuLabel) {
    menuLabel = document.createElement("div");
    menuLabel.className = "controller-menu-label";
    menuLabel.textContent = "MENU";
  }
  if (menuLabel.parentElement !== menuSwap) menuSwap.appendChild(menuLabel);
  let menuIcon = controller.querySelector(".controller-menu-icon");
  if (!menuIcon) {
    menuIcon = document.createElement("div");
    menuIcon.className = "controller-menu-icon";
  }
  menuIcon.innerHTML = X_ICON_SVG; // echtes × (zwei Diagonalen), dreht -90° -> 0°
  if (menuIcon.parentElement !== menuSwap) menuSwap.appendChild(menuIcon);
  menuSwap.style.pointerEvents = "auto";
  menuSwap.style.cursor = "pointer";

  // Leiste = Kind von .controller (Demo-Struktur). Dein .controller ist transparent,
  // die sichtbare Rad-Scheibe ist .controller-outer (z-index 1). Die Leiste bekommt
  // z-index 0 (per CSS) und liegt damit HINTER dem Rad -- sie faehrt dahinter hervor.
  // Persistent: wird NICHT im destroy entfernt -> menuSyncClose bleibt heil.
  let navBar = controller.querySelector(".main-nav-bar");
  let navInner = null;
  if (!navBar) {
    navBar = document.createElement("div");
    navBar.className = "main-nav-bar";
    navInner = document.createElement("div");
    navInner.className = "main-nav-inner";
   const LINKEDIN_ICON_SVG = '<svg viewBox="0 0 448 512" width="14" height="16" fill="currentColor" aria-hidden="true"><path d="M100.28 448H7.4V148.9h92.88zM53.79 108.1C24.09 108.1 0 83.5 0 53.8a53.79 53.79 0 0 1 107.58 0c0 29.7-24.1 54.3-53.79 54.3zM447.9 448h-92.68V302.4c0-34.7-.7-79.2-48.29-79.2-48.29 0-55.69 37.7-55.69 76.7V448h-92.78V148.9h89.08v40.8h1.3c12.4-23.5 42.69-48.3 87.88-48.3 94 0 111.28 61.9 111.28 142.3V448z"/></svg>';
    const APPLE_MUSIC_ICON_SVG = '<svg viewBox="0 0 512 512" width="14" height="16" fill="currentColor" aria-hidden="true"><path d="M470.38 1.51L150.41 96A32 32 0 0 0 128 126.51v261.41A139 139 0 0 0 96 384c-53 0-96 28.66-96 64s43 64 96 64 96-28.66 96-64V214.32l256-75v184.61a138.4 138.4 0 0 0-32-3.93c-53 0-96 28.66-96 64s43 64 96 64 96-28.65 96-64V32a32 32 0 0 0-41.62-30.49z"/></svg>';
    const links = [
      { label: "HOME", href: "/", namespace: "home", navClass: true },
      { label: "OTHER WORKS", href: "/freie-arbeiten-visuelle-skizzen-akinduak", namespace: "freie-arbeiten", navClass: true },
      { label: "BACKGROUND", href: "/background", namespace: "background", navClass: true },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/akin-durak-752866341?utm_source=share_via&utm_content=profile&utm_medium=member_ios", namespace: null, navClass: false, external: true, icon: true, iconSvg: LINKEDIN_ICON_SVG },
      { label: "Apple Music", href: "https://music.apple.com/profile/akindurak", namespace: null, navClass: false, external: true, icon: true, iconSvg: APPLE_MUSIC_ICON_SVG },
    ];
    links.forEach((linkData) => {
      const a = document.createElement("a");
      a.className = "main-nav-link" + (linkData.icon ? " main-nav-link--icon" : "");
      a.href = linkData.href;
      a.dataset.namespace = linkData.namespace || "";
      if (linkData.icon) {
        a.setAttribute("aria-label", linkData.label);
        a.innerHTML = linkData.iconSvg || LINKEDIN_ICON_SVG;
      } else {
        a.textContent = linkData.label;
      }
      if (linkData.external) {
        a.target = "_blank";
        a.rel = "noopener";
      }
      navInner.appendChild(a);
    });
    navBar.appendChild(navInner);
    controller.appendChild(navBar);
  } else {
    navInner = navBar.querySelector(".main-nav-inner");
  }

  const navLinks = [...navBar.querySelectorAll(".main-nav-link")];
  function updateActiveLink() {
    const currentNamespace = document.querySelector('[data-barba="container"]')?.getAttribute("data-barba-namespace");
    navLinks.forEach((link) => {
      link.classList.toggle("is-active", !!link.dataset.namespace && link.dataset.namespace === currentNamespace);
    });
  }
  updateActiveLink();

  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  // ── DAMSO VERBATIM (Live-Code, Root-Schrift dort 18.7px; auf Radgroesse
  // skaliert: Damso-Rad 210px, dein Rad 200px Desktop / 178px Mobile) ───────
  // Leiste (defaults {duration:1, delay:-.2, ease:"expo.inOut"} -> effektiv 0.8s):
  //   .to(".ipod-menu", { y: offen?0:"4.4rem", width: offen?"auto":"3rem",
  //                       height: offen?"auto":".8rem" })
  // MENU/× (gleiche defaults, Roll-Maske, KEIN Fade):
  //   .to(".ipod-menu-label", { y: offen ? "-2rem" : 0 })
  //   .to(".ipod-menu-close", { y: offen ? "-2rem" : 0, rotation: offen?0:"-90deg" })
  // RAD: bewegt sich beim Menü NICHT (der 3.3rem-Dip gehoert zum Warenkorb).
  const MENU_SCALE = (isMobile ? 178 : 200) / 200;      // Radverhaeltnis
  const MENU_START_WIDTH = Math.round(53 * MENU_SCALE); // Damso: 3rem (56px @210er-Rad)
  const MENU_START_HEIGHT = Math.round(14 * MENU_SCALE);// Damso: .8rem (15px)
  const MENU_BAR_DROP = Math.round(78 * MENU_SCALE);    // Damso: 4.4rem (82px)
  const MENU_SWAP_SHIFT = Math.round(36 * MENU_SCALE);  // Damso: 2rem (37px) MENU/×-Roll
  const MENU_DURATION = 0.8;                            // Damso: duration 1 + delay -.2
  const MENU_EASE = "expo.inOut";                       // Damso: expo.inOut (alles)
  // ── HIER die Breite der grauen Flaeche auf MOBILE einstellen ─────────────
  // Mindestbreite der OFFENEN Leiste (nur Mobile, <768px). Beispiele:
  //   window.innerWidth - 28   -> fast volle Bildschirmbreite (14px Rand je Seite)
  //   window.innerWidth * 0.9  -> 90% der Bildschirmbreite
  //   320                      -> feste 320px
  // Ist der Inhalt breiter als der Wert, waechst die Leiste automatisch weiter
  // (Clip-Garantie). Die Eintraege verteilen sich mittig in der Flaeche
  // (CSS: justify-content im Mobile-Block von injectMenuFixCSS).
  const MENU_MOBILE_BAR_MIN = () => window.innerWidth - 40;

  // Position macht komplett das CSS (.main-nav-bar: absolute; bottom:100%; left:50%;
  // margin-bottom; z-index:0). Kein JS-Positionieren noetig -- die Leiste haengt am
  // Controller und geht automatisch mit ihm mit.

  // autoAlpha:1 hebt das visibility:hidden aus dem CSS auf -- versteckt wird die
  // Leiste ab jetzt NUR geometrisch (78px tief hinterm Rad, 53x14px), wie bei Damso.
  // Label/Icon: zentriert das CSS (.menu-swap); alte Inline-Werte aus frueheren
  // Builds (xPercent, opacity, visibility) werden hier hart neutralisiert --
  // sichtbar/unsichtbar macht ab jetzt NUR die Roll-Maske.
  gsap.set(navBar, { xPercent: -50, overflow: "hidden", autoAlpha: 1 });
  gsap.set(menuLabel, { autoAlpha: 1, xPercent: 0, x: 0, y: 0 });
  gsap.set(menuIcon, { autoAlpha: 1, xPercent: 0, x: 0, y: 0, rotation: -90, transformOrigin: "50% 50%" });

  // MOBILE-BREITE (#32): Gemessen wird die ECHT GERENDERTE Leiste -- width/height
  // kurz auf "auto", dann offsetWidth/offsetHeight ablesen (enthaelt Padding,
  // aktuelle Fonts, aktive Media-Queries; keine Rechen-Arithmetik). Passt die
  // Breite nicht in den Viewport, schaltet der Kompakt-Modus zu und es wird neu
  // abgelesen; Extremfall wird auf den Viewport gedeckelt. Die Timeline tweent
  // dann auf diese FESTEN Pixel (der Mechanik der abgenommenen Demo).
  function fitNavBar() {
    const avail = Math.max(200, window.innerWidth - 20);
    navBar.classList.remove("main-nav-bar--compact");
    gsap.set(navBar, { width: "auto", height: "auto", maxWidth: "none", minWidth: 0 });
    let w = navBar.offsetWidth;
    if (w > avail) {
      navBar.classList.add("main-nav-bar--compact");
      w = navBar.offsetWidth;
      if (w > avail) w = avail;
    }
    // MOBILE: graue Flaeche mindestens so breit wie der Regler oben -- die
    // Eintraege verteilen sich darin mittig (space-evenly aus dem Mobile-CSS).
    if (isMobile) w = Math.max(w, Math.min(Math.round(MENU_MOBILE_BAR_MIN()), avail));
    const h = navBar.offsetHeight;
    // zurueck in den ZU-Zustand -- die Timeline rendert gleich ihre from-Werte
    gsap.set(navBar, { width: MENU_START_WIDTH, height: MENU_START_HEIGHT });
    return { w: w, h: h };
  }

  const D = MENU_DURATION;
  // ABGENOMMENE DEMO 1:1: Leiste y+width+height gleichzeitig ab 0, expo.inOut,
  // KEIN Fade -- Ziel sind FESTE Pixel aus fitNavBar() (echt gerenderte Groesse).
  // MENU rollt in der Maske hoch raus, das × rollt von unten rein und dreht sich
  // von -90° auf 0°. Das RAD wird NICHT angefasst.
  function buildMenuTimeline(fullW, fullH) {
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(navBar, { y: MENU_BAR_DROP },         { y: 0,          duration: D, ease: MENU_EASE }, 0);
    tl.fromTo(navBar, { width: MENU_START_WIDTH },  { width: fullW,  duration: D, ease: MENU_EASE }, 0);
    tl.fromTo(navBar, { height: MENU_START_HEIGHT },{ height: fullH, duration: D, ease: MENU_EASE }, 0);
    tl.fromTo(menuLabel, { y: 0 },                  { y: -MENU_SWAP_SHIFT, duration: D, ease: MENU_EASE }, 0);
    tl.fromTo(menuIcon, { y: 0, rotation: -90 },    { y: -MENU_SWAP_SHIFT, rotation: 0, duration: D, ease: MENU_EASE }, 0);
    return tl;
  }

  // Links immer voll sichtbar -- das Breiten-Clipping enthuellt sie center-out.
  navLinks.forEach((l) => gsap.set(l, { autoAlpha: 1, y: 0 }));

  // DAMSO: Das Menü ist auf einer frisch aufgebauten Seite IMMER zu -- die
  // Zuklapp-Animation ist bereits beim Klick auf den Menü-Link gelaufen
  // (waehrend die Seite drueberfuhr), nicht erst hier.
  let isOpen = false;
  window.__siteMenuIsOpen = isOpen;
  let menuFit = fitNavBar();
  let menuTl = buildMenuTimeline(menuFit.w, menuFit.h);
  menuTl.progress(0).pause();

  // Schutz-Guard: Wenn der Controller gerade gemorpht ist (Projekt-Detailseite bzw. .is-open),
  // darf WEDER "MENU" NOCH das × sichtbar sein -- unabhaengig davon, was die Timeline oben gesetzt hat.
  (function hideMenuChromeIfMorphed() {
    var ns = document.querySelector('[data-barba="container"]');
    ns = ns ? ns.getAttribute("data-barba-namespace") : null;
    var morphed =
      controller.classList.contains("is-open") ||
      document.documentElement.classList.contains("project-detail-open") ||
      ns === "project";
    if (morphed && !isOpen) {
      gsap.set(menuSwap, { autoAlpha: 0 }); // ganzes Roll-Fenster verstecken
    } else {
      gsap.set(menuSwap, { autoAlpha: 1 });
    }
  })();

  function menuGo(target) {
    gsap.killTweensOf(menuTl);
    gsap.to(menuTl, {
      progress: target, duration: D, ease: "none", overwrite: true,
      onComplete: () => {
        // CLIP-GARANTIE: Sobald die Leiste OFFEN steht, wird die Breite/Hoehe auf
        // "auto" entkoppelt. Ab da haelt der BROWSER sie exakt auf Inhaltsgroesse
        // (white-space:nowrap -> min-content = alle 4 Eintraege). Selbst eine
        // daneben liegende Messung kann den offenen Zustand nicht mehr abschneiden.
        // Auf Mobile haelt minWidth zusaetzlich die eingestellte Flaechen-Breite.
        if (target === 1 && isOpen) gsap.set(navBar, { width: "auto", height: "auto", minWidth: isMobile ? Math.min(Math.round(MENU_MOBILE_BAR_MIN()), Math.max(200, window.innerWidth - 20)) : 0 });
      },
    });
  }
  function openSiteMenu() {
    if (isOpen) return;
    isOpen = true; window.__siteMenuIsOpen = true;
    updateActiveLink();
    menuTl.kill();
    menuFit = fitNavBar();                        // ECHTE gerenderte Groesse JETZT ablesen
    menuTl = buildMenuTimeline(menuFit.w, menuFit.h);
    menuTl.pause(0);
    menuGo(1);
    // Webfont noch nicht fertig? Dann NACH dem Font-Load einmal nachjustieren --
    // sonst ist die Leiste mit der Ersatzschrift gemessen und schneidet rechts ab
    // (genau der Handy-Bug: erster Klick direkt nach dem Laden).
    if (document.fonts && document.fonts.status !== "loaded") {
      document.fonts.ready.then(() => {
        if (!isOpen) return;
        const p = menuTl.progress();
        menuTl.kill();
        menuFit = fitNavBar();
        menuTl = buildMenuTimeline(menuFit.w, menuFit.h);
        menuTl.progress(p >= 0.99 ? 1 : p);
        if (p < 0.99) menuGo(1);                  // Animation lief noch -> weiterlaufen lassen
        else gsap.set(navBar, { width: "auto", height: "auto", minWidth: isMobile ? Math.min(Math.round(MENU_MOBILE_BAR_MIN()), Math.max(200, window.innerWidth - 20)) : 0 }); // schon offen -> Clip-Garantie + Flaechen-Breite
      });
    }
  }
  function closeSiteMenu() {
    if (!isOpen) return;
    isOpen = false; window.__siteMenuIsOpen = false;
    // Rueckweg IMMER von der ECHT gerenderten aktuellen Groesse starten (die
    // Leiste steht offen ggf. auf width:auto + minWidth) -- Timeline frisch
    // darauf bauen und den minWidth-Boden loesen, damit sie schrumpfen kann.
    menuTl.kill();
    menuFit = { w: navBar.offsetWidth, h: navBar.offsetHeight };
    gsap.set(navBar, { minWidth: 0 });
    menuTl = buildMenuTimeline(menuFit.w, menuFit.h);
    menuTl.progress(1);
    menuGo(0);
  }
  function toggleSiteMenu() {
    if (isOpen) closeSiteMenu(); else openSiteMenu();
  }
  function forceCloseSiteMenu() {
    if (!isOpen) return;
    isOpen = false; window.__siteMenuIsOpen = false;
    gsap.killTweensOf(menuTl);
    gsap.set(navBar, { minWidth: 0 }); // minWidth-Boden loesen, sonst klemmt der ZU-Zustand
    menuTl.progress(0).pause();
  }
  // EIN Klickziel wie bei Damso: die Roll-Maske toggelt (MENU sichtbar -> oeffnet,
  // × sichtbar -> schliesst). Label/Icon selbst sind pointer-events:none.
  function onSwapClick(e) {
    e.preventDefault();
    e.stopPropagation();
    toggleSiteMenu();
  }
  menuSwap.addEventListener("click", onSwapClick);
  function onNavLinkClick(e) {
    // DAMSO: Das Menü klappt SOFORT beim Klick zurueck -- also WAEHREND die neue
    // Seite von unten drueberfaehrt (bei Damso schliesst der Panel-Store im selben
    // Moment, in dem der TransitionRouter die Fahrt startet). Kein Warten auf die
    // Zielseite mehr.
    const link = e.currentTarget;
    const targetNs = link && link.dataset ? link.dataset.namespace : "";
    const currentNs = document.querySelector('[data-barba="container"]')?.getAttribute("data-barba-namespace");
    if (!targetNs || targetNs === currentNs) {
      // Extern (LinkedIn) oder gleiche Seite: kein Seitenwechsel -> nur zuklappen.
      closeSiteMenu();
      return;
    }
    // menuSyncClose bleibt als Flag bestehen, aber mit NEUER Bedeutung: "die
    // Zuklapp-Animation laeuft bereits" -> destroy() darf die Timeline nicht killen,
    // forceControllerClosed() darf Label/Icon nicht hart umsetzen.
    menuSyncClose = true;
    closeSiteMenu();
  }
  navLinks.forEach((link) => link.addEventListener("click", onNavLinkClick));

  // Rotation/Resize (Handy drehen, Fenster ziehen): Leiste sauber nachziehen --
  // offen -> neu fitten und offen halten; zu -> nur Start-Geometrie sichern.
  function onMenuResize() {
    if (isOpen) {
      menuTl.kill();
      menuFit = fitNavBar();
      menuTl = buildMenuTimeline(menuFit.w, menuFit.h);
      menuTl.progress(1);
      // offen -> sofort wieder auf Browser-Automatik entkoppeln (Clip-Garantie)
      gsap.set(navBar, { width: "auto", height: "auto", minWidth: isMobile ? Math.min(Math.round(MENU_MOBILE_BAR_MIN()), Math.max(200, window.innerWidth - 20)) : 0 });
    } else {
      gsap.set(navBar, { width: MENU_START_WIDTH, height: MENU_START_HEIGHT, maxWidth: "none" });
      navBar.classList.remove("main-nav-bar--compact");
    }
  }
  let menuResizeTimer = null;
  function onMenuResizeDebounced() {
    clearTimeout(menuResizeTimer);
    menuResizeTimer = setTimeout(onMenuResize, 150);
  }
  window.addEventListener("resize", onMenuResizeDebounced);
  window.addEventListener("orientationchange", onMenuResizeDebounced);

  window.__toggleMainMenu = toggleSiteMenu;
  window.__forceCloseMenu = forceCloseSiteMenu;
  window.__closeSiteMenu = closeSiteMenu;
  return {
    destroy() {
      menuSwap.removeEventListener("click", onSwapClick);
      navLinks.forEach((link) => link.removeEventListener("click", onNavLinkClick));
      window.removeEventListener("resize", onMenuResizeDebounced);
      window.removeEventListener("orientationchange", onMenuResizeDebounced);
      clearTimeout(menuResizeTimer);
      // Beim Menü-Link-Klick laeuft die Zuklapp-Animation JETZT GERADE (waehrend
      // die Seite wechselt). Die Timeline darf dann NICHT gekillt werden, sonst
      // friert das Menü halb offen ein. Sie laeuft aus (0.8s) und die neue
      // Seite baut ihr Menü im after-Hook frisch bei progress(0) auf.
      if (!menuSyncClose) {
        gsap.killTweensOf(menuTl);
        if (menuTl) menuTl.kill();
      }
      delete controller.dataset.siteMenuInit;
      // navBar wird bewusst NICHT entfernt (persistent, damit menuSyncClose
      // ueber den Seitenwechsel getragen wird -- wie vorher der Controller-Child).
      if (window.__closeSiteMenu === closeSiteMenu) window.__closeSiteMenu = null;
    },
  };
}
function resetSkewUp() {
  document.querySelectorAll(".skew-up").forEach((el) => {
    if (!el.dataset.originalHtml) {
      el.dataset.originalHtml = el.innerHTML;
    }
    el.innerHTML = el.dataset.originalHtml;
  });
}
function initSkewUp() {
  if (typeof gsap === "undefined" || typeof SplitType === "undefined") return;
  // Background-Intro laeuft noch? Dann skewUp HIER zurueckhalten -- playBackgroundIntro
  // startet es selbst, sobald das Panel steht. Greift nur auf der Background-Seite
  // (Panel vorhanden); auf allen anderen Seiten laeuft skewUp normal.
  if (bgIntroDeferSkew && document.querySelector('[class*="background-container"]')) return;
  resetSkewUp();
  document.querySelectorAll(".skew-up").forEach((el) => {
    const split = new SplitType(el, {
      types: "lines, words",
      lineClass: "word-line",
    });
    const words = el.querySelectorAll(".word");
    if (!words.length) return;
    gsap.set(el, { opacity: 0 });
    gsap.set(words, { y: "100%", skewX: -6, opacity: 0 });
    const delay = el.id === "delay-skew" ? 0.5 : 0;
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          gsap.to(el, { opacity: 1, duration: 0.3 });
          gsap.to(words, {
            y: "0%",
            skewX: 0,
            opacity: 1,
            duration: 1.6,
            stagger: 0.03,
            ease: EASE.text,
            delay,
          });
          obs.disconnect();
        });
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
  });
}
document.addEventListener("DOMContentLoaded", () => {
  initSkewUp();
});
if (window.barba) {
  barba.hooks.after(() => {
    initSkewUp();
  });
}
const LOGO_SRC =
  "https://cdn.prod.website-files.com/65aaadc263ad4e7a6d30a425/6a5b3e361bc958a52306020c_ad_logo%201.svg";
let lenis = null;
let lenisTick = null;
function ensureOverlay() {
  let overlay = document.querySelector(".transition-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "transition-overlay";
    overlay.innerHTML =
      `<div class="transition-center">
        <div class="transition-layer logo-layer">
          <img class="transition-logo" alt="Logo" />
        </div>
        <div class="transition-layer text-layer">
          <span class="transition-text"></span>
        </div>
      </div>`;
    document.body.appendChild(overlay);
  }
  const logoEl = overlay.querySelector(".transition-logo");
  if (logoEl && LOGO_SRC) {
    logoEl.src = LOGO_SRC;
    logoEl.onerror = () => {
      const textLayer = overlay.querySelector(".transition-text");
      textLayer.textContent = "Akin Durak";
      textLayer.style.display = "inline-block";
      logoEl.style.display = "none";
    };
  }
  return overlay;
}
function setupTransitionClicks() {
  document.addEventListener(
    "click",
    (e) => {
      const el = e.target.closest(
        "a, button, .button-primary, .button-secondary, .button-link, .nav-link, .brand-logo"
      );
      if (!el) return;
      if (el.classList.contains("brand-logo")) {
        window.__transitionPayload = {
          mode: "text",
          value: "HOME",
          style: "overlay",
        };
        return;
      }
      if (el.classList.contains("nav-link")) {
        window.__transitionPayload = {
          mode: "text",
          value: (el.textContent || "").trim(),
          style: "crossfade",
        };
        return;
      }
      if (
        el.matches(
          ".button-primary, .button-secondary, .button-link, button"
        )
      ) {
        window.__transitionPayload = {
          mode: "logo",
          value: "",
          style: "crossfade",
        };
        return;
      }
      if (el.tagName && el.tagName.toLowerCase() === "a") {
        window.__transitionPayload = {
          mode: "text",
          value: (el.textContent || "").trim(),
          style: "crossfade",
        };
      }
    },
    true
  );
}
window.addEventListener("popstate", () => {
  window.__transitionPayload = {
    mode: "logo",
    value: "",
    style: "overlay",
  };
});
// Back/forward CACHE restore (e.g. returning from an external link such as
// LinkedIn via the browser back button). The page is served frozen from the
// bfcache — no full load, no DOMContentLoaded, and Barba's transition pipeline
// never runs — so the home intro would otherwise stay stuck on its settled end
// state. event.persisted is true only for these restores; a normal reload
// already replays the intro through DOMContentLoaded, so we skip it there.
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  const sliderList = document.querySelector(".cms-projects-list");
  if (!sliderList) return; // only the home page carries the coverflow
  // Tear the live slider down first: the restored DOM still holds the previous
  // instance's listeners, clones and cards, so we destroy before re-init to
  // avoid duplicates, then clear the intro latch so the replay runs clean.
  if (sliderInstance && sliderInstance.destroy) sliderInstance.destroy();
  delete sliderList.dataset.projectSliderInit;
  damsoIntroPlayed = false;
  sliderInstance = initProjectSlider();
});
function injectBaseStyles() {
  const styleEl = document.createElement("style");
  styleEl.innerHTML = `/* === Transition Overlay === */
.transition-overlay {
  position: fixed;
  inset: 0;
  background: #fff;
  z-index: 9999;
  pointer-events: none;
  opacity: 0;
  transform: scaleY(0);
  transform-origin: top;
  will-change: transform, opacity;
}
.transition-overlay::after {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle at center,
    rgba(255,255,255,0.9) 0%,
    rgba(255,255,255,1) 70%
  );
  opacity: 0.3;
}
.transition-center {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 100%;
  height: 100%;
}
.transition-layer {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}
.transition-text {
  font-family: "Urbanist", system-ui, -apple-system, sans-serif;
  font-weight: 500;
  font-size: 35px;
  letter-spacing: .02em;
  color: #000;
  opacity: 0;
  transform: translateY(20px);
  line-height: 1.1;
  text-align: center;
}
.transition-logo {
  width: 150px !important;
  height: auto !important;
  opacity: 0;
  display: block;
  transition: transform 0.8s ease, opacity 0.8s ease;
}
@media (max-width: 767px) {
  .transition-logo { width: 120px !important; }
  .transition-text { font-size: 26px; }
}
html {
  font-size: 16px;
}
html.lenis, html.lenis body { height: auto; }
.lenis.lenis-smooth { scroll-behavior: auto !important; }

@media (min-width: 992px) {
  html { font-size: calc(8px + 8 * ((100vw - 992px) / 928)); }
}
a { -webkit-tap-highlight-color: transparent; }
.no-click { pointer-events: none; }
body {
  font-kerning: normal;
  font-variant-ligatures: common-ligatures;
  text-rendering: optimizeLegibility;
  -moz-osx-font-smoothing: grayscale;
  -webkit-font-smoothing: antialiased;
  font-style: normal;
  font-stretch: normal;
  box-sizing: border-box;
  overscroll-behavior: none;
}
::selection { background: #ffb7b7; }
::-moz-selection { background: #ffb7b7; }
.word-line { overflow: hidden; }
.skew-up { opacity: 1; }
.scroll-overlay {
  position: fixed;
  right: 0rem;
  top: 0;
  height: 100vh;
  width: 60px;
  opacity: 0;
  pointer-events: none !important;
  z-index: 9999;
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.scroll-pill {
  position: absolute;
  right: 0;
  pointer-events: auto !important;
  width: 25px;
  height: 110px;
  background: #000;
  border-radius: 999px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  padding: 4px 0 10px 0;
  color: white;
  overflow: hidden;
  transition:
    width .35s cubic-bezier(.2,.8,.2,1),
    height .35s cubic-bezier(.2,.8,.2,1),
    border-radius .1s cubic-bezier(.2,.8,.2,1);
}
.scroll-pill:hover {
  width: 150px;
  height: 200px;
  border-radius: 16px;
}
.pill-top,
.pill-content,
.pill-bottom {
  transition: opacity .2s ease, transform .25s ease;
}
.scroll-pill:hover .pill-top,
.scroll-pill:hover .pill-content,
.scroll-pill:hover .pill-bottom {
  opacity: 0;
  transform: translateY(-6px);
}
.pill-default {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  height: 100%;
}
.scroll-pill:hover .pill-default {
  display: none;
}
.pill-player {
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: 100%;
  text-align: center;
  opacity: 0;
  transform: translateY(10px) scale(.96);
  transition: opacity .25s ease, transform .3s ease;
}
.scroll-pill:hover .pill-player {
  display: flex;
  opacity: 1;
  transform: translateY(0) scale(1);
}
.player-cover {
  width: 72px;
  height: 72px;
  border-radius: 14px;
  object-fit: cover;
  opacity: 0;
  transition: opacity .3s ease;
}
.player-info { text-align: center; }
.player-title {
  font-size: 12px;
  font-weight: 600;
}
.player-artist {
  font-size: 10px;
  opacity: .65;
}
.player-controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 14px;
  width: 100%;
  font-size: 14px;
  opacity: .85;
}
.player-controls button {
  background: none;
  border: none;
  color: white;
  font-size: 14px;
  cursor: pointer;
}
.pill-top,
.pill-bottom { font-size: 14px; }
.pill-content { opacity: 1; }
.pill-clock {
  position: relative;
  width: 16px;
  height: 16px;
  background: #fff;
  border-radius: 50%;
}
.hand {
  position: absolute;
  left: 50%;
  bottom: 50%;
  background: #000;
  transform-origin: bottom center;
  transform: translateX(-50%) rotate(0deg);
}
.hand.hour {
  width: 2px;
  height: 5px;
  border-radius: 2px;
}
.hand.minute {
  width: 2px;
  height: 7px;
  border-radius: 2px;
}
#musicIcon {
  font-size: 14px;
  color: white;
  cursor: pointer;
  transition: color .2s ease;
}
#musicIcon.is-playing { color: #1ed760; }
.clock-text {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1;
}
#clockTime { font-size: 8px; }
#clockAmPm {
  font-size: 7px;
  opacity: 0.8;
}
html, body {
  scrollbar-width: none;
  -ms-overflow-style: none;
}
html::-webkit-scrollbar,
body::-webkit-scrollbar {
  display: none;
}
.brand-word,
.brand-logo {
  display: none !important;
}
body.is-home .brand-word {
  display: inline-flex !important;
}
body.is-home .brand-logo {
  display: none !important;
}
body:not(.is-home) .brand-word {
  display: none !important;
}
body:not(.is-home) .brand-logo {
  display: inline-flex !important;
}
body:not(.is-home) .project_title,
html.project-detail-open .project_title {
  display: none !important;
}
/* === Expanded project card artwork ===
   The Webflow markup carries a stray "portfolio-gallery" class on the card's
   hero <img>. That class is meant for the full-screen section, and its
   "height:100vh; min-height:100svh" inflates the image box to the viewport
   height (900px) inside a .card-image-wrap that is only 39rem (~466px) tall and
   clips with overflow:hidden. object-fit:cover then centres the artwork inside
   the OVERSIZED box, and the wrapper crops everything below its own height --
   so the true centre of the artwork lands near the bottom of the visible window
   (the IPC / AK logos "sitting low"). Pin the image to its wrapper so cover
   centres against the box the visitor actually sees. Aspect-ratio agnostic and
   shared by every project, matching the square thumbnail's framing. */
.card-image-wrap {
  position: relative;
}
.card-image-wrap > img,
.card-image-wrap > img.card-hero-image,
.card-image-wrap > img.portfolio-gallery {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  max-width: none;
  max-height: none;
  object-fit: cover;
  object-position: center center;
}
/* === Projekt-Galerie: Bilder IMMER in voller Zellenbreite (#36) ===
   Die Galerie-Bilder (.project-image-1 ... -12) haben in Webflow keine Breite,
   nur das Webflow-Standard "max-width:100%". Ihre Breite kommt dadurch aus der
   intrinsischen Bildgroesse, die der Browser aus srcset + sizes="100vw" errechnet.
   Normalerweise ist die groesser als die Zelle -> wird auf 100% gedeckelt -> passt.
   iOS-Safari verrechnet sich beim ERSTEN Besuch einer Projektseite aber manchmal
   (Bild noch nicht/teilweise geladen, Seite per Barba eingesetzt) und nimmt eine
   zu kleine Groesse an -> die Bilder sitzen schmal und linksbuendig in ihren
   Zellen. Eine feste Breite macht die Darstellung von dieser Rechnung unabhaengig;
   die Hoehe folgt weiter dem Seitenverhaeltnis des Bildes. (.project-image-5 hatte
   width:100% schon in Webflow -- deshalb war genau das immer korrekt.) */
.projects-showcase_grid img {
  width: 100%;
  height: auto;
}
img {
  -webkit-user-drag: none;
  -webkit-user-select: none;
  user-select: none;
}
/* === Roh-CMS-Quellkarten dauerhaft ausblenden ===
   initProjectSlider() liest aus diesen Collection-Items (.widget-cms-item /
   .cms-project-item) nur die Daten und baut daraus die eigenen Coverflow-Slides
   (.project-slide-item). Das JS setzt sie ohnehin sofort auf display:none -- aber
   NACH einem Barba-Wechsel zurueck auf Home vergehen ~200ms, bis initProjectSlider()
   den frisch eingesetzten Container verarbeitet. In diesem Fenster wuerden die rohen
   Collection-Items unter dem Vollflaechen-Klon kurz aufblitzen. Diese Regel verhindert
   das von vornherein (rein visuell -- die Datenauslesung funktioniert bei display:none
   unveraendert, genau wie es das JS bereits selbst macht). Die Coverflow-Slides tragen
   eine andere Klasse und sind davon nicht betroffen. */
.cms-projects-list .widget-cms-item,
.cms-projects-list .cms-project-item {
  display: none !important;
}`;
  document.head.appendChild(styleEl);
}
function initLenis() {
  if (typeof Lenis === "undefined") return;
  if (lenisTick && window.gsap) gsap.ticker.remove(lenisTick);
  lenis = new Lenis({
    duration: 1.2,
    smoothWheel: true,
    smoothTouch: false,
    autoResize: true,
    touchMultiplier: 1.5,
    easing: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  });
  lenisTick = (t) => lenis.raf(t * 1000);
  if (window.gsap) gsap.ticker.add(lenisTick);
}

function resetLenisScroll() {
  if (lenis) lenis.scrollTo(0, { immediate: true });
}
function injectMenuFixCSS() {
  const styleFix = document.createElement("style");
  styleFix.innerHTML = `
.nav-menu {
  mix-blend-mode: difference;
  z-index: 10001;
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
}
/* === ROLL-MASKE (abgenommene Demo): ~39px hohes Fenster am Rad-Oberrand,
   overflow:hidden. MENU (oben) und × (36px tiefer, ausserhalb) stecken darin.
   Oeffnen: beide schieben 36px hoch -> MENU rollt raus, × rollt rein (-90°->0°).
   Die Maske ist das EINE Klickziel (Damsos .ipod-menu-btn). === */
.menu-swap {
  position: absolute;
  top: 8px;
  left: 50%;
  width: 90px;
  height: 39px;
  margin-left: -45px;
  overflow: hidden;
  z-index: 20;
  background: none;
  border: none;
  padding: 0;
  -webkit-tap-highlight-color: transparent; /* iOS: kein graues Tap-Blitzen */
  touch-action: manipulation;               /* iOS: kein Doppeltipp-Zoom-Delay */
  -webkit-user-select: none;
  user-select: none;
}
.controller-menu-label {
  position: absolute;
  top: 8px;
  left: 0;
  right: 0;
  text-align: center;
  margin: 0;
  padding: 0;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: #858585;
  white-space: nowrap;
  pointer-events: none;
  will-change: transform;
}
.controller-menu-icon {
  position: absolute;
  top: 44px;                /* 36px unter dem Label -> von der Maske geclippt */
  left: 50%;
  width: 22px;
  height: 22px;
  margin: 0 0 0 -11px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #858585;
  pointer-events: none;
  will-change: transform;
}
.controller-menu-icon svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}
.controller-menu-icon svg line {
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
}
@media screen and (max-width: 767px) {
  /* Mobile: Rad 178px statt 200px -> Maske im Radverhaeltnis skaliert */
  .menu-swap { top: 7px; height: 35px; width: 80px; margin-left: -40px; }
  .controller-menu-label { top: 7px; font-size: 11px; }
  .controller-menu-icon { top: 39px; width: 20px; height: 20px; margin-left: -10px; }
}
/* === Menü-Leiste: DAMSO VERBATIM (Light-Theme aus Damsos CSS) ===
   Damso: .ipod-menu = h-44 (51px), px-16 (19px), gap-20 (23px), rounded-lg (9px),
   bg-grey = #ededed (Light-Theme; Dark waere grey-60 #212121). Kind von
   .controller, sitzt ueber dem Rad, z-index:0 -> HINTER der Rad-Scheibe
   .controller-outer (z-index 1), faehrt beim Oeffnen dahinter hervor.
   Kein Schatten, kein Fade -- versteckt wird rein geometrisch (wie Damso). */
.main-nav-bar {
  box-sizing: border-box !important; /* Breiten inkl. Padding -- nicht von globalen Styles abhaengig */
  position: absolute !important;    /* Kind von .controller */
  left: 50% !important;
  bottom: 100% !important;          /* sitzt ueber dem Rad */
  top: auto !important;
  margin-bottom: 12px !important;   /* Abstand ueber dem Rad */
  z-index: 0 !important;            /* HINTER .controller-outer (z-index 1) -> hinter dem Rad */
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 6px 8px !important;    /* Damso: h-44 Gesamt ~51px, px-16 ~19px */
  /* KEIN height:auto!important hier -- GSAP animiert height inline (14px -> voll),
     ein !important aus dem CSS wuerde die Hoehen-Animation ueberstimmen. */
  border-radius: 9px !important;    /* Damso: rounded-lg ~9.35px */
  background: #ededed !important;   /* Damso: bg-grey (Light-Theme) */
  box-shadow: none !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  visibility: hidden;
}
/* Inner-Wrapper: haelt die Links immer in voller Breite; die aeussere Pille clippt
   ihn beim Breiten-Wachstum. justify-content:center oben zentriert den ueberstehenden
   Inhalt, sodass beim Aufziehen von der Mitte nach aussen enthuellt wird. */
.main-nav-bar .main-nav-inner {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  gap: 10px !important;             /* Damso: gap-20 ~23.4px */
  width: max-content !important;
  flex: 0 0 auto !important;
}
/* Damso-Link (Light-Theme): bg-grey text-grey-60 -> Chip unsichtbar (= Leistenfarbe),
   Text #212121. Aktiv: bg-grey-60 text-white -> dunkler Chip, weisse Schrift.
   text-10 ~12px, font-bold, uppercase, rounded-sm ~4.7px, px-10 py-7 ~12/8px,
   transition-colors delay-100 duration-300. */
.main-nav-bar .main-nav-link {
  box-sizing: border-box !important;
  position: static !important;
  display: inline-block !important;
  padding: 10px 16px !important;
  border-radius: 5px !important;
  font-family: "Urbanist", system-ui, -apple-system, sans-serif !important;  /* ← neue Zeile */
  font-size: 12px !important;
  font-weight: 700 !important;
  letter-spacing: normal !important;
  text-transform: uppercase !important;
  line-height: 1 !important;
  background: #ededed !important;
  color: #212121 !important;
  text-decoration: none !important;
  white-space: nowrap !important;
  flex: 0 0 auto !important;
  min-width: max-content !important;
  transition: background-color 0.3s ease 0.1s, color 0.3s ease 0.1s;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.main-nav-bar .main-nav-link.is-active {
  background: #212121 !important;   /* Damso: bg-grey-60 */
  color: #fff !important;           /* Damso: text-white */
}
.main-nav-bar .main-nav-link.main-nav-link--icon {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 0.5rem !important;
  min-width: auto !important;
}
.main-nav-bar .main-nav-link.main-nav-link--icon svg {
  width: 14px !important;
  height: 16px !important;
  max-width: 14px !important;
  max-height: 16px !important;
  min-width: 0 !important;
  display: block !important;
}
@media screen and (max-width: 767px) {
  /* Die BREITE der grauen Flaeche stellst du OBEN in initSiteMenu ein
     (Regler MENU_MOBILE_BAR_MIN, Standard: fast volle Bildschirmbreite). */
  .main-nav-bar {
    padding: 6px 10px !important;
  }
  /* Eintraege VERTEILT ueber die ganze Flaeche, als Gruppe mittig.
     Alternativen: space-between (bis ganz an die Raender),
     space-around, oder center (eng zusammen in der Mitte). */
  .main-nav-bar .main-nav-inner {
    width: 100% !important;
    justify-content: center;
    gap: 4px !important;
  }
  .main-nav-bar .main-nav-link {
    font-family: "Urbanist", sans-serif !important;   /* ← nur Mobile */
    font-weight: 700;
    padding: 8px 10px !important;
    font-size: 10px !important;
  }
  .main-nav-bar .main-nav-link.main-nav-link--icon {
    padding: 5px !important;
  }
}
/* KOMPAKT-MODUS (#28): wird per JS zugeschaltet, wenn die Links sonst nicht in
   den Viewport passen. Doppelte Klassen-Spezifitaet -> gewinnt IMMER, egal ob
   die Media-Query oben greift oder nicht. Werte ~ Damsos Mobile-Sizing. */
.main-nav-bar.main-nav-bar--compact {
  padding: 7px 10px !important;
}
.main-nav-bar.main-nav-bar--compact .main-nav-inner {
  gap: 10px !important;
}
.main-nav-bar.main-nav-bar--compact .main-nav-link {
  padding: 5px 10px !important;
  font-size: 10px !important;
  letter-spacing: -0.01em !important;
}
.main-nav-bar.main-nav-bar--compact .main-nav-link.main-nav-link--icon {
  padding: 6px !important;
}
.main-nav-bar.main-nav-bar--compact .main-nav-link.main-nav-link--icon svg {
  width: 12px !important;
  height: 14px !important;
}
/* Gemorphter Controller (Projekt-Detail / Fullscreen): das MENU-Label UND das Menü-×
   gehoeren dort NICHT hin (die Pille zeigt Pfeile + das Projekt-Schliessen-× im inneren
   Kreis). Die GANZE Roll-Maske reaktiv per Klasse ausblenden -- greift ueber die
   .is-open-Pille (Fullscreen / Projekt-Morph) UND ueber html.project-detail-open,
   damit es auch dann sitzt, wenn eine der beiden Klassen mal fehlt.
   Greift NICHT beim Menue-Oeffnen. */
.controller.is-open .menu-swap,
html.project-detail-open .menu-swap {
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
}
.freie-gallery-wrap {
  position: relative;
  width: 100%;
  height: 70vh;
  overflow: hidden;
}
.freie-gallery-track {
  position: relative;
  width: 100%;
  height: 100%;
}
.freie-gallery-item {
  position: absolute;
  top: 50%;
  left: 50%;
  border-radius: 4px;
  overflow: hidden;
  will-change: transform, width, height, opacity;
}
.freie-gallery-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}
.freie-fullscreen-overlay {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  z-index: 500;
  cursor: zoom-out;
  background: #000;
}
.freie-fullscreen-img {
  width: 100vw;
  height: 100vh;
  object-fit: cover;
  display: block;
}
@media screen and (max-width: 767px) {
  html.mobile-noscroll,
  html.mobile-noscroll body {
    overflow: hidden !important;
    height: 100% !important;
    overscroll-behavior: none !important;
    touch-action: none !important;
  }
}
`;
  document.head.appendChild(styleFix);
}
function updateNavbarBrand(namespace) {
  const isHome = namespace === "home";
  document.body.classList.toggle("is-home", isHome);
  document.documentElement.classList.toggle(
    "mobile-noscroll",
    namespace === "home" || namespace === "freie-arbeiten"
  );
  console.log("Navbar Brand Switch:", {
    namespace,
    isHome,
    path: window.location.pathname
  });
}
function forceControllerClosed() {
  // Sicherheitsnetz: unabhaengig davon, ob die einzelnen Seiten-Init-Funktionen
  // ihre eigene Geometrie sauber zuruecksetzen, wird der Controller hier IMMER
  // hart auf den geschlossenen Zustand gezwungen, ausser wir kommen gerade
  // per Projekt-Morph an (skipControllerReset).
  const controller = document.querySelector(".controller");
  if (!controller || typeof gsap === "undefined") return;
  const controllerInner = controller.querySelector(".controller-inner");
  const arrowLayer = controller.querySelector(".controller-arrows");
  const menuLabel = controller.querySelector(".controller-menu-label");
  const menuIcon = controller.querySelector(".controller-menu-icon");
  const stateIcon = controllerInner ? controllerInner.querySelector(".controller-state-icon") : null;
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  const layout = getControllerLayoutConfig(isMobile);
  controller.classList.remove("is-open");
  gsap.set(controller, {
    width: layout.closedOuterWidth, height: layout.closedOuterHeight,
    bottom: layout.closedBottom, borderRadius: "50%"
  });
  if (controllerInner) {
    gsap.set(controllerInner, { width: layout.closedInnerWidth, height: layout.closedInnerHeight, borderRadius: "50%" });
  }
  if (arrowLayer) {
    gsap.set(arrowLayer, { paddingLeft: layout.closedArrowSideOffset, paddingRight: layout.closedArrowSideOffset, opacity: 1, visibility: "visible" });
  }
  // Bei laufendem Menü-Sync-Close (Klick auf Menü-Link) das Label/Icon NICHT
  // anfassen -- sonst wuerde das × hier hart weggesetzt und "MENU" hart eingeblendet,
  // waehrend die Zielseite noch aufbaut ("blitzartiges" Umspringen). Das saubere
  // Zurueck-Rotieren des × zum "+" uebernimmt closeForMenu()/syncCloseMenu() auf
  // der Zielseite.
  if (!menuSyncClose) {
    // Roll-Maske hart in den ZU-Zustand: MENU an seinem Platz, × eine Etage
    // tiefer (von der Maske geclippt) und -90° gedreht. Kein Opacity-Spiel --
    // sichtbar/unsichtbar macht das Clipping. Das RAD wird NICHT angefasst.
    if (menuLabel) gsap.set(menuLabel, { autoAlpha: 1, xPercent: 0, x: 0, y: 0 });
    if (menuIcon) gsap.set(menuIcon, { autoAlpha: 1, xPercent: 0, x: 0, y: 0, rotation: -90, transformOrigin: "50% 50%" });
  }
  if (stateIcon) gsap.set(stateIcon, { opacity: 0, y: -28, rotate: -45, visibility: "visible" });
  controller.querySelectorAll(".controller-arrow-track").forEach((track) => {
    gsap.set(track, { xPercent: 0, opacity: 1, visibility: "visible" });
  });
}
// ── NEU: exakter, closure-unabhaengiger Zwilling von createControllerTimeline()
// aus initProjectSlider(). Gleiche Werte, gleiche relative Positionen (0 / 0.12
// / 0.18) und Dauern (0.8 / 0.68 / 0.62) wie das Original -- das ist die
// EINZIGE Quelle der Wahrheit fuer "wie sieht die Pille offen/geschlossen aus",
// damit die Rueckwaerts-Animation NIE von der Vorwaerts-Animation abweicht.
function buildControllerMorphTimelineStandalone() {
  const controller = document.querySelector(".controller");
  if (!controller || typeof gsap === "undefined") return null;
  const controllerInner = controller.querySelector(".controller-inner");
  const arrowLayer = controller.querySelector(".controller-arrows");
  const menuLabel = controller.querySelector(".controller-menu-label");
  const stateIcon = controllerInner ? controllerInner.querySelector(".controller-state-icon") : null;
  const prevArrowTrack = controller.querySelector(".controller-arrow-track--prev");
  const nextArrowTrack = controller.querySelector(".controller-arrow-track--next");
  const isMobile = window.matchMedia("(max-width: 767px)").matches;
  const layout = getControllerLayoutConfig(isMobile);
  // Erst die "geschlossen"-Werte setzen, BEVOR die .to()-Tweens gebaut werden --
  // nur so kennt GSAP fuer jede Property den echten from-Wert (geschlossen),
  // unabhaengig vom aktuell sichtbaren (offenen) Zustand der echten Pille.
  gsap.set(controller, { width: layout.closedOuterWidth, height: layout.closedOuterHeight, bottom: layout.closedBottom, borderRadius: "50%" });
  if (controllerInner) gsap.set(controllerInner, { width: layout.closedInnerWidth, height: layout.closedInnerHeight, borderRadius: "50%" });
  if (arrowLayer) gsap.set(arrowLayer, { paddingLeft: layout.closedArrowSideOffset, paddingRight: layout.closedArrowSideOffset });
  if (menuLabel) gsap.set(menuLabel, { opacity: 1, y: 0 });
  if (prevArrowTrack) gsap.set(prevArrowTrack, { xPercent: 0 });
  if (nextArrowTrack) gsap.set(nextArrowTrack, { xPercent: 0 });
  if (stateIcon) gsap.set(stateIcon, { y: -28, opacity: 0, rotate: -45 });
  // WICHTIG: overwrite HIER ueberall FALSE. Diese Standalone-Timeline wird von
  // runReverseMorphShrink() gebaut -- also NACHDEM initProjectSlider() bereits seine
  // eigene controllerTimeline (mit overwrite:true) fuer die Home-Seite angelegt hat.
  // Mit overwrite:true wuerde das tl.progress(1) unten beim ersten Rendern ALLE anderen
  // Tweens derselben Controller-Elemente killen -- inklusive der frischen
  // controllerTimeline. Deren .to()-Tweens waeren dann tot, und der NAECHSTE
  // Klick auf ein Projekt (startProjectMorph -> scrubbt controllerTimeline) wuerde
  // eine leere Timeline scrubben => die Pille morpht nicht mehr. Mit overwrite:false
  // bleibt die controllerTimeline unangetastet. (Zum Zeitpunkt dieses Aufrufs laeuft
  // ohnehin kein konkurrierender Tween auf dem Controller, also ist false gefahrlos.)
  const tl = gsap.timeline({ paused: true });
  tl.to(controller, { width: layout.openOuterWidth, height: layout.openOuterHeight, bottom: layout.openBottom, borderRadius: "9999px", duration: 0.8, ease: EASE.morph, overwrite: false }, 0);
  if (arrowLayer) tl.to(arrowLayer, { paddingLeft: layout.openArrowSideOffset, paddingRight: layout.openArrowSideOffset, duration: 0.8, ease: EASE.morph, overwrite: false }, 0);
  if (menuLabel) tl.to(menuLabel, { opacity: 0, y: 8, duration: 0.3, ease: EASE.out, overwrite: false }, 0);
  if (prevArrowTrack) tl.to(prevArrowTrack, { xPercent: -200, duration: 0.8, ease: EASE.morph, overwrite: false }, 0);
  if (nextArrowTrack) tl.to(nextArrowTrack, { xPercent: 200, duration: 0.8, ease: EASE.morph, overwrite: false }, 0);
  if (controllerInner) tl.to(controllerInner, { width: layout.openInnerWidth, height: layout.openInnerHeight, borderRadius: "9999px", duration: 0.68, ease: EASE.morph, overwrite: false }, 0.12);
  if (stateIcon) tl.to(stateIcon, { y: 0, opacity: 1, visibility: "visible", scale: 1, rotate: 0, duration: 0.62, ease: EASE.morph, overwrite: false }, 0.18);
  tl.progress(1); // sofort (ohne sichtbaren Sprung) in den "offen"-Zustand --
                   // das ist ja bereits der aktuelle Zustand der echten Pille.
  return tl;
}
// ── GEÄNDERT: spielt jetzt exakt dieselbe Timeline wie der Hin-Morph rückwärts,
// statt eine eigene, angenäherte Animation zu bauen. Dadurch bleiben Pille,
// innerer Kreis und Icon immer im exakt selben Gleichschritt wie vorwärts.
function playControllerUnmorph(duration) {
  const controller = document.querySelector(".controller");
  const tl = buildControllerMorphTimelineStandalone();
  if (!tl) return null;
  const scrubDuration = typeof duration === "number" ? duration : 0.8;
  // Wenn der Scrub fertig ist, die Standalone-Timeline killen -- damit sie nicht als
  // stiller "Leichnam" auf den Controller-Elementen liegen bleibt und spaeter (z.B.
  // bei einem Resize) irritiert. Killen entfernt nur die Timeline, nicht die zuletzt
  // gesetzten (geschlossenen) Inline-Werte.
  const wrapper = gsap.timeline({ onComplete: () => tl.kill() });
  wrapper.to(tl, { time: 0, duration: scrubDuration, ease: EASE.linear, overwrite: true }, 0);
  wrapper.add(() => { if (controller) controller.classList.remove("is-open"); }, 0);
  return wrapper;
}
// ── KOMPLETT NEU AUFGEBAUT: echter fliessender Rueckwaerts-Uebergang.
//
// FRUEHER (falsch): die ganze Schrumpf-Animation lief auf der PROJEKTSEITE, und
// ERST im onComplete kam barba.go("/"). Ergebnis: man sah das Bild ueber der
// Projektseite schrumpfen, und GANZ AM ENDE wurde die Projektseite gegen die
// Home-Seite ausgetauscht -- genau der harte "Seite blendet weg / Seite blendet
// ein"-Sprung, der kein fliessender Uebergang ist.
//
// JETZT (richtig, exakt gespiegelt zum Hinweg): der Vollflaechen-Klon wird ueber
// das Hero-Bild gelegt und MASKIERT damit den Seitenwechsel. Genau wie beim
// Hinweg, wo der Klon in dem Moment, in dem er Vollflaeche erreicht hat, die
// Seite tauscht (unsichtbar, weil der Klon alles verdeckt) und danach ausfadet.
// Rueckwaerts heisst das:
//   1. Klon (Vollflaeche) ueber das Hero legen, echtes Hero verstecken.
//   2. Text/Titel mit opacity ausblenden -- ZUERST, noch auf der Projektseite.
//   3. Seite lautlos tauschen, WAEHREND der Vollflaechen-Klon alles verdeckt
//      (barba style:"silent") -- der Zuschauer sieht davon nichts.
//   4. ERST DANACH (runReverseMorphShrink, im barba.hooks.after auf der bereits
//      fertig aufgebauten Home-Seite): der Klon schrumpft von Vollflaeche zurueck
//      auf die Karte, die Pille scrubbt von X zurueck auf rund -- und dabei wird
//      die Home-Seite unter dem schrumpfenden Klon hervor sichtbar. Am Ende sitzt
//      der Klon exakt auf der echten Home-Karte und wird entfernt.
// Damit erreicht man am Ende exakt den Home-Zustand von vorher, ohne jeden
// sichtbaren Seiten-Austausch.
//
// #35 · PHASEN STATT TREPPE: frueher lief alles strikt nacheinander (Scroll
// bremst auf 0 -> Pause -> Text -> 200ms Standbild -> Schrumpfen, Nachbarkarten
// ploppten einfach auf). Jetzt steuert EINE GSAP-Timeline Phase A, die Phasen
// ueberlappen sich (Text geht schon raus, waehrend die Seite noch nach oben
// gleitet) und jede Phase hat ihre eigene Kurve aus PROJECT_NAV.
//
// opts.mode = "close" (X)  oder  "step" (Weiter/Zurueck, opts.dir = +1 / -1).
function projectNavSetScroll(v) {
  if (lenis && typeof lenis.scrollTo === "function") {
    lenis.scrollTo(v, { immediate: true, force: true });
  } else {
    window.scrollTo({ top: v, left: 0, behavior: "instant" });
  }
}
// Vollflaechen-Klon exakt ueber das Hero legen -- ab jetzt maskiert er alles,
// was in der Hero-Flaeche passiert (inkl. des folgenden Seitenwechsels).
function createProjectReturnClone() {
  const heroImg = document.querySelector(".hero_image-header");
  if (!heroImg) return null;
  const heroRect = heroImg.getBoundingClientRect();
  const clone = document.createElement("img");
  clone.src = heroImg.currentSrc || heroImg.src;
  clone.className = "project-morph-image";
  clone.style.position = "fixed";
  clone.style.top = heroRect.top + "px";
  clone.style.left = heroRect.left + "px";
  clone.style.width = heroRect.width + "px";
  clone.style.height = heroRect.height + "px";
  clone.style.objectFit = "cover";
  clone.style.zIndex = "2000";
  clone.style.pointerEvents = "none";
  clone.style.margin = "0";
  heroImg.style.visibility = "hidden";
  document.body.appendChild(clone);
  return clone;
}
// Text/Titel der Projektseite auf "seine Weise" raus (skewUp rueckwaerts).
function addProjectTextOut(tl, T, at) {
  const infoBlock = document.querySelector(".project-description_content");
  if (!infoBlock) return;
  infoBlock.style.pointerEvents = "none";
  const words = infoBlock.querySelectorAll(".skew-up .word");
  if (words.length) {
    tl.to(words, {
      y: "100%", skewX: -6, opacity: 0,
      duration: T.textDur, ease: T.textEase,
      stagger: { amount: T.textStagger, from: "end" },
      overwrite: true,
    }, at);
  } else {
    tl.to(infoBlock, { opacity: 0, duration: T.textDur * 0.7, ease: "power2.inOut" }, at);
  }
}
function reverseProjectMorph(opts) {
  const mode = opts && opts.mode === "step" ? "step" : "close";
  const dir = mode === "step" ? (opts.dir > 0 ? 1 : -1) : 0;
  const T = PROJECT_NAV[mode];
  if (typeof gsap === "undefined") { barba.go("/"); return; }
  const startY = lenis ? lenis.scroll : (window.scrollY || 0);
  const scrollDur = startY < 2
    ? 0
    : Math.min(T.scrollMax, Math.max(T.scrollMin, startY / T.scrollSpeed));
  // Waehrend der Choreografie kein User-Scroll mehr (frueher: lock:true).
  if (lenis && typeof lenis.stop === "function") lenis.stop();
  let clone = null;
  let swapped = false;
  function doSwap() {
    if (swapped) return;
    swapped = true;
    // Klon + Ziel-Rect an den after-Hook uebergeben; DORT (auf der Home-Seite)
    // laeuft Phase C. Der Klon liegt auf document.body und ueberlebt den Tausch.
    window.__projectMorphImage = null; // NICHT vom Vorwaerts-Klon-Ausfaden im after-Hook greifen lassen
    window.__reverseMorphPending = {
      shrinkImg: clone,
      origin: window.__projectMorphOrigin || null,
      mode: mode,
      dir: dir,
    };
    // Die naechste initProjectSlider()-Instanz soll die Karten-Intro NICHT spielen.
    skipSliderIntroReplay = true;
    // Wir verlassen die Detailansicht endgueltig.
    document.documentElement.classList.remove("project-detail-open");
    window.__transitionPayload = { mode: "text", value: "", style: "silent" };
    barba.go("/");
  }
  const tl = gsap.timeline({ onComplete: doSwap });
  if (scrollDur > 0) {
    // Phase A1: Seite gleitet nach oben -- von GSAP gefahren (nicht von Lenis'
    // eigener Animation), damit Text-Phase und Klon exakt auf derselben Uhr laufen.
    const proxy = { y: startY };
    tl.to(proxy, {
      y: 0, duration: scrollDur, ease: T.scrollEase,
      onUpdate: () => projectNavSetScroll(proxy.y),
    }, 0);
    // Phase A3: oben angekommen -> Klon uebernimmt das Hero.
    tl.call(() => { projectNavSetScroll(0); clone = createProjectReturnClone(); }, null, scrollDur);
  } else {
    projectNavSetScroll(0);
    clone = createProjectReturnClone();
  }
  // Phase A2: Text geht schon raus, waehrend die Seite noch gleitet (Ueberlappung).
  addProjectTextOut(tl, T, scrollDur * T.textAt);
  // Nichts zu animieren (kein Scroll, kein Text) -> direkt tauschen.
  if (tl.duration() === 0) { tl.kill(); doSwap(); }
}
// ── Schritt 4: laeuft im barba.hooks.after, NACHDEM die Home-Seite (inkl. Slider
// und offener Pille) fertig aufgebaut ist. Schrumpft den Vollflaechen-Klon exakt
// gespiegelt zum Hinweg zurueck auf die Karte und scrubbt die Pille dabei von X
// auf rund. Weil die Home-Seite schon steht und nur vom Klon verdeckt war, wird
// sie unter dem schrumpfenden Klon nahtlos sichtbar -- kein Seiten-Austausch.
//
// startProjectMorph() (Hinweg, Gesamtdauer 1.1s):
//   Bild:  [0.00 -> 0.35]  Karte -> "Pop" (110%, power2.out)
//          [0.35 -> 1.10]  "Pop" -> Vollflaeche (expo.inOut)
//   Pille: [0.05 -> 0.85]  zu -> auf
// Zeitlich gespiegelt (Rueckweg):
//   Bild:  [0.00 -> 0.75]  Vollflaeche -> "Pop" (expo.inOut)
//          [0.75 -> 1.10]  "Pop" -> Karte (power2.out)
//   Pille: [0.25 -> 1.05]  auf -> zu
function runReverseMorphShrink() {
  const pending = window.__reverseMorphPending;
  window.__reverseMorphPending = null;
  if (!pending || typeof gsap === "undefined") return;
  const isStep = pending.mode === "step" && !!pending.dir;
  const T = isStep ? PROJECT_NAV.step : PROJECT_NAV.close;
  const shrinkImg = pending.shrinkImg || null;
  const origin = pending.origin || null;
  const controller = document.querySelector(".controller");
  const slider = sliderInstance && typeof sliderInstance.prepareReverseArrival === "function"
    ? sliderInstance
    : null;
  document.documentElement.classList.remove("project-detail-open");
  // Weiter/Zurueck: die Pille bleibt OFFEN (wie ein Player, der zum naechsten
  // Track springt). initProjectSlider() hat sie eben auf "zu" zurueckgesetzt --
  // im selben Frame wieder auf "offen" stellen, also ohne sichtbaren Sprung.
  // .is-open blendet ueber CSS auch "MENU" in der Pille aus.
  if (isStep && controller) {
    const hold = buildControllerMorphTimelineStandalone();
    if (hold) hold.kill();
    controller.classList.add("is-open");
  }
  // Echte Home-Center-Karte waehrend des Schrumpfens verstecken -- exakt das
  // Gegenstueck zu gsap.set(centerSlide.element, { autoAlpha: 0 }) im Hinweg.
  // Am Ende (onComplete) wird sie im selben Frame, in dem der Klon entfernt wird,
  // wieder sichtbar -- nahtlose Uebergabe.
  let centerCard = slider ? slider.prepareReverseArrival() : null;
  if (!centerCard) {
    document.querySelectorAll(".project-slide-item").forEach((el) => {
      if (el.dataset && el.dataset.relativeIndex === "0") centerCard = el;
    });
    if (centerCard) gsap.set(centerCard, { autoAlpha: 0 });
  }
  // Ziel-Projekt schon laden, waehrend Phase C laeuft.
  if (isStep && slider) slider.prefetchStep(pending.dir);
  const canFly = !!(shrinkImg && origin);
  const shrinkTotal = canFly ? T.shrinkDur + T.settleDur : 0.4;
  const master = gsap.timeline({
    onComplete: () => {
      if (centerCard) gsap.set(centerCard, { autoAlpha: 1 });
      if (shrinkImg) shrinkImg.remove();
      if (!slider) {
        if (isStep) playControllerUnmorph(0.8); // Fallback: ohne Slider kein Weiterziehen
        return;
      }
      if (isStep) {
        // Phase D + E: kurz absetzen, dann gleitet der Slider weiter und der
        // Oeffnen-Morph startet, kurz bevor die neue Karte ganz steht.
        gsap.delayedCall(T.holdDur, () => slider.autoStep(pending.dir, T, origin));
      } else {
        slider.finishArrival();
      }
    },
  });
  if (canFly) {
    // Phase C, zeitlich gespiegelt zum Hinweg:
    //   Vollflaeche -> "Pop" (110%)  ->  exakt auf die Karte
    const popTop = origin.top - origin.height * 0.06;
    const popLeft = origin.left - origin.width * 0.06;
    const popWidth = origin.width * 1.12;
    const popHeight = origin.height * 1.12;
    master.to(shrinkImg, {
      top: popTop, left: popLeft, width: popWidth, height: popHeight,
      duration: T.shrinkDur, ease: T.shrinkEase
    }, 0);
    master.to(shrinkImg, {
      top: origin.top, left: origin.left, width: origin.width, height: origin.height,
      duration: T.settleDur, ease: T.settleEase
    }, T.shrinkDur);
  } else {
    // Kein Ursprung bekannt (z.B. Projektseite direkt geladen): weich ueberblenden.
    if (shrinkImg) master.to(shrinkImg, { opacity: 0, duration: shrinkTotal, ease: EASE.out }, 0);
    if (centerCard) master.to(centerCard, { autoAlpha: 1, duration: shrinkTotal, ease: EASE.out }, 0);
  }
  // Nachbarkarten kommen gespiegelt zum Hinweg zurueck und landen GLEICHZEITIG
  // mit dem Bild -- statt beim Seitentausch einfach aufzutauchen.
  if (slider) {
    const reveal = slider.revealFromDetail(T);
    master.add(reveal, Math.max(0, shrinkTotal - reveal.duration()));
  }
  // Nur bei X: Pille von X (offen) zurueck auf rund (zu), im Takt der Schrumpfung.
  if (!isStep) {
    const unmorph = playControllerUnmorph(T.pillDur);
    if (unmorph) master.add(unmorph, T.pillAt);
  }
}
// ── GEÄNDERT: Capture-Phase auf .controller statt Bubble-Phase auf
// .controller-inner (faengt JEDEN Klick auf der Pille ab, bevor irgendein
// anderer Listener drankommt -- z.B. initSiteMenu()'s Menü-Icon/-Label), PLUS
// hartes pointer-events:none auf Menü-Icon/-Label, weil initSiteMenu() das
// sonst bei jedem Seitenaufruf unconditionally wieder auf "auto" setzt.
function bindProjectReturnController() {
  const controller = document.querySelector(".controller");
  const controllerInner = controller ? controller.querySelector(".controller-inner") : null;
  if (!controller || !controllerInner) return null;
  // Projektseite: Pille ist hier IMMER offen -- Klassen hart sicherstellen,
  // falls irgendein Reset auf dem Weg sie entfernt hat.
  controller.classList.add("is-open");
  document.documentElement.classList.add("project-detail-open");
  const menuIcon = controller.querySelector(".controller-menu-icon");
  const menuLabel = controller.querySelector(".controller-menu-label");
  if (menuIcon) menuIcon.style.pointerEvents = "none";
  if (menuLabel) menuLabel.style.pointerEvents = "none";
  let done = false;
  function onReturnClick(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.stopPropagation();
    if (done) return;
    // Welcher Teil der Pille? Pfeile = Weiter/Zurueck (naechstes/voriges Projekt),
    // alles andere (X in der Mitte) = Schliessen wie bisher.
    const target = e.target && typeof e.target.closest === "function" ? e.target : null;
    let dir = 0;
    if (PROJECT_NAV.stepEnabled && target) {
      if (target.closest(".controller-next")) dir = 1;
      else if (target.closest(".controller-prev")) dir = -1;
    }
    done = true;
    controller.removeEventListener("click", onReturnClick, true);
    if (dir) {
      // Kleines haptisches Feedback: der getippte Pfeil nickt in Laufrichtung.
      const btn = controller.querySelector(dir > 0 ? ".controller-next" : ".controller-prev");
      if (btn) gsap.fromTo(btn, { x: 0 }, { x: dir * 5, duration: 0.14, ease: "power2.out", yoyo: true, repeat: 1 });
      reverseProjectMorph({ mode: "step", dir: dir });
    } else {
      reverseProjectMorph({ mode: "close" });
    }
  }
  controller.addEventListener("click", onReturnClick, true);
  return {
    destroy() {
      controller.removeEventListener("click", onReturnClick, true);
      if (menuIcon) menuIcon.style.pointerEvents = "auto";
      if (menuLabel) menuLabel.style.pointerEvents = "auto";
    },
  };
}
function ensurePersistentController() {
  // Der Controller darf NIE mit dem Barba-Container mitgehen -- sonst faded
  // er bei jedem Seitenwechsel weg und "vergisst" seinen offenen Zustand.
  // Deshalb wird er einmalig zu einem direkten Kind von <body> gemacht, und
  // jede frische Kopie, die eine neu geladene Barba-Seite in ihrem HTML
  // mitbringt, wird sofort entfernt, bevor sie sichtbar wird.
  const all = [...document.querySelectorAll(".controller")];
  let persistent = all.find((el) => el.parentElement === document.body);
  if (!persistent) {
    persistent = all[0];
    if (!persistent) return null;
    document.body.appendChild(persistent);
  }
  all.forEach((el) => {
    if (el !== persistent) el.remove();
  });
  return persistent;
}
function initBarbaAndTransitions() {
  if (typeof barba === "undefined") return;
  barba.init({
    transitions: [
      {
        name: "luxury-overlay-dynamic",
        async leave(data) {
  const payload = window.__transitionPayload || { mode: "text", value: "", style: "crossfade" };
  const style = payload.style || "crossfade";
  if (style === "silent") {
    // Instant-Swap: keine Blende, kein Crossfade -- die Rueckkehr-Animation
    // (reverseProjectMorph) hat den Uebergang optisch schon komplett erledigt,
    // bevor barba.go() ueberhaupt aufgerufen wurde. Falls trotzdem irgendwo eine
    // CSS-Transition auf dem Container haengt, wuerde der Browser selbst eine
    // "unsichtbare" Wertaenderung weich animieren -- das killen wir hier
    // explizit, damit wirklich NICHTS mehr nachtraeglich fadet.
    if (data.current && data.current.container) {
      data.current.container.style.setProperty("transition", "none", "important");
    }
    return;
  }
  if (style === "crossfade") {
    // DAMSO-Seitenwechsel: kein Ausblenden, keine Blende. Die alte Seite bleibt
    // bis zum Swap stehen und wird im after-Hook entfernt -- harter Schnitt,
    // exakt wie Damsos React-Commit. Das Menü klappt derweil sichtbar zu.
    if (lenis) lenis.stop?.();
    return;
  }
  if (lenis) lenis.stop?.();
  const overlay = ensureOverlay();
  const textEl = overlay.querySelector(".transition-text");
  const logoEl = overlay.querySelector(".transition-logo");
  if (gsap) {
    gsap.set(overlay, { opacity: 1, scaleY: 0, transformOrigin: "top" });
    gsap.set([textEl, logoEl], { opacity: 0 });
  }
  if (payload.mode === "logo") {
    logoEl.style.display = "block";
    textEl.style.display = "none";
  } else {
    textEl.textContent = payload.value;
    textEl.style.display = "inline-block";
    logoEl.style.display = "none";
  }
  if (gsap) {
    await gsap.to(overlay, { scaleY: 1, duration: 1.2, ease: EASE.morph });
    document.documentElement.classList.remove("project-detail-open");
    const detailBg = document.querySelector(".project-detail-bg");
    if (detailBg) detailBg.remove();
    const el = payload.mode === "logo" ? logoEl : textEl;
    await gsap.to(el, { opacity: 1, duration: 0.8, ease: EASE.out });
    await new Promise((r) => setTimeout(r, 400));
    await gsap.to(el, { opacity: 0, duration: 0.8, ease: EASE.in });
    await gsap.to(data.current.container, { opacity: 0, duration: 0.3, ease: EASE.out });
  }
},
async enter(data) {
   ensurePersistentController();
  const payload = window.__transitionPayload || { mode: "text", value: "", style: "crossfade" };
  const style = payload.style || "crossfade";
  if (style === "silent") {
    // Gleicher Instant-Swap wie in leave(): der neue Container muss OHNE jede
    // Blende sofort sichtbar sein. transition:none verhindert, dass eine
    // Webflow-eigene CSS-Transition das opacity:1/visibility:visible weich
    // einblendet statt es hart zu setzen. Danach, sobald der Frame gemalt ist,
    // geben wir die Transition wieder frei -- falls der Container sie fuer
    // irgendwas anderes (z.B. spaeter, normale Navigation) noch braucht.
    const nextContainer = data.next && data.next.container;
    if (nextContainer) {
      nextContainer.style.setProperty("transition", "none", "important");
      nextContainer.style.opacity = "1";
      nextContainer.style.visibility = "visible";
    }
    updateNavbarBrand(data.next.namespace);
    resetLenisScroll();
    lenis?.start?.();
    window.__transitionPayload = { mode: "text", value: "", style: "crossfade" };
    if (nextContainer) {
      requestAnimationFrame(() => {
        nextContainer.style.removeProperty("transition");
      });
    }
    return;
  }
  // Für alle SICHTBAREN Übergänge (crossfade / overlay): den Controller JETZT hart
  // schliessen -- noch BEVOR er sichtbar wird. Beim overlay-Wechsel (z.B. Klick aufs
  // Logo von einer Projektseite zurueck auf Home) verdeckt das Overlay den Controller
  // in diesem Moment noch komplett; bei crossfade ist er auf der Zielseite ohnehin
  // schon rund. Ohne das haengt beim Logo-Wechsel das offene "X" sichtbar nach,
  // waehrend das Overlay zurueckfaehrt, und schnappt erst spaeter im after-Hook zu.
  // (Der lautlose X-Klick-Rueckweg oben ist ausgenommen -- der schliesst die Pille
  // selbst sauber via runReverseMorphShrink().)
  forceControllerClosed();
  if (style === "crossfade") {
    // DAMSO-SEITENWECHSEL (VERBATIM verifiziert am Live-Code): Damso macht beim
    // Menü-Wechsel KEINEN Slide und KEINE Blende. Der TransitionRouter setzt nur
    // currentPage/lastPage in den Store, React tauscht den Inhalt INSTANT, und die
    // neue Seite spielt ihre EIGENE Intro (Coverflow/Shop-Grid). Das beruehmte
    // fromTo(y:"100%"->0, 1.5, expo.inOut) laeuft NUR bei intro && lastPage===undefined
    // -- also ausschliesslich beim allerersten Laden (Rad-/Header-Intro), nie beim
    // Seitenwechsel. Waehrend des Swaps klappt das Menü (Klick-Fold) sichtbar zu,
    // das Rad steht persistent am <body>.
    const nc = data.next.container;
    if (nc) {
      nc.style.setProperty("transition", "none", "important");
      nc.style.opacity = "1";
      nc.style.visibility = "visible";
      requestAnimationFrame(() => nc.style.removeProperty("transition"));
    }
    updateNavbarBrand(data.next.namespace);
    // Damsos EINZIGE Wechsel-Animation: .header-title y:-3rem -> 0, duration 1,
    // ease expo.out, delay 0.2 (Navbar-Marke driftet leicht von oben ein).
    const brand = document.querySelector(".navbar-brand, .nav-brand, .brand");
    if (gsap && brand) gsap.fromTo(brand, { y: -35 }, { y: 0, duration: 1, ease: "expo.out", delay: 0.2, overwrite: "auto" });
    resetLenisScroll();
    lenis?.start?.();
    window.__transitionPayload = { mode: "text", value: "", style: "crossfade" };
    return;
  }
  const overlay = document.querySelector(".transition-overlay");
  if (gsap) {
    await gsap.to(overlay, { scaleY: 0, duration: 1.2, ease: EASE.morph, transformOrigin: "bottom" });
    gsap.from(data.next.container, { opacity: 0, duration: 0.6, ease: EASE.out });
  }
  updateNavbarBrand(data.next.namespace);
  resetLenisScroll();
  lenis?.start?.();
  window.__transitionPayload = { mode: "text", value: "", style: "crossfade" };
},
        },
    ],
    views: [
      {
        namespace: "home",
        afterEnter() {
          updateNavbarBrand("home");
        },
      },
      {
        namespace: "background",
        beforeEnter() {
          // skewUp zurueckhalten, BEVOR der globale initSkewUp-Aufruf im after-Hook
          // laeuft -- sonst skewt der Inhalt schon durch, waehrend das Panel noch
          // versteckt reinfaehrt. playBackgroundIntro gibt es nach der Panel-Fahrt frei.
          bgIntroDeferSkew = true;
          // Panel, Ueberschriften und chooser SOFORT verstecken -- noch bevor der
          // Crossfade die Seite zeigt. Sonst blitzen sie kurz auf, bevor die Intro
          // (playBackgroundIntro im after-Hook) sie sauber reinfaehrt. Die "from"-
          // Werte sind identisch zu playBackgroundIntro, also gibt es keinen Sprung.
          if (typeof gsap === "undefined") return;
          const panel = document.querySelector(".background-container_large")
            || document.querySelector('[class*="background-container"]');
          if (panel) gsap.set(panel, { opacity: 0, y: 90 });
          document.querySelectorAll(".skew-up").forEach((el) => gsap.set(el, { opacity: 0 }));
          const ch = document.querySelector(".chooser");
          if (ch) gsap.set(ch, { autoAlpha: 0 });
        },
        afterEnter() {},
      },
      {
  namespace: "freie-arbeiten",
  afterEnter() {
    // Galerie wird NICHT mehr hier aufgebaut. Der after-Hook (setTimeout) ist die
    // EINZIGE Init-Stelle -- sonst wuerde die neue Intro-Animation hier starten und
    // 200ms spaeter beim after-Hook-Neuaufbau abrupt neu beginnen (sichtbarer Ruckler).
  },
},
     {
      namespace: "project",
      afterEnter() {
        updateNavbarBrand("project");
      },
    },
  ],
});
 barba.hooks.beforeLeave((data) => {
    // Stil dieses Wechsels merken (Logo=overlay / Menü=crossfade / Projekt=silent),
    // damit der after-Hook auf Home entscheiden kann, ob die KOMPLETTE Intro inkl.
    // Controller-Reveal (Logo) oder nur die Karten-Intro (Menü) laufen soll.
    __lastNavStyle = (window.__transitionPayload && window.__transitionPayload.style) || null;
    // Beim SYNC-Close (Klick auf Menü-Link) das Menü NICHT hart zuschnappen --
    // es soll offen bleiben und erst auf der Zielseite synchron ausblenden.
    if (!menuSyncClose) window.__forceCloseMenu?.();
    sliderInstance?.destroy?.();
    freieGalleryInstance?.destroy?.();
   controllerChromeInstance?.destroy?.();
   backgroundTimelineInstance?.destroy?.();
   siteMenuInstance?.destroy?.();
  });
  barba.hooks.after((data) => {
    const oldPage = data?.old?.container;
    if (oldPage && oldPage.remove) oldPage.remove();
    if (window.__projectMorphImage) {
      const morphImg = window.__projectMorphImage;
      window.__projectMorphImage = null;
      gsap.to(morphImg, { opacity: 0, duration: 0.4, ease: EASE.out, onComplete: () => morphImg.remove() });
    }
    if (lenis && lenis.destroy) lenis.destroy();
    initLenis();
    resetLenisScroll();
     requestAnimationFrame(() => {
      try {
        if (window.Webflow) {
          Webflow.destroy?.();
          Webflow.ready?.();
          Webflow.require("ix2")?.init();
          Webflow.require("lottie")?.init();
        }
      } catch (e) {}
    });
    requestAnimationFrame(() => {
      lenis?.resize?.();
      if (window.ScrollTrigger) ScrollTrigger.refresh(true);
    });
    setTimeout(() => {
      lenis?.resize?.();
      if (window.ScrollTrigger) ScrollTrigger.refresh(true);
    }, 200);
    initSkewUp();
    injectGlobalPlayer();
    initGlobalTrack();
    initGlobalPlayerControls();
    initPillClocks();
    initScrollPill();
 setTimeout(() => {
  // Beim Rueckweg per X-Klick (window.__reverseMorphPending) NICHT hart schliessen:
  // die Pille steht bewusst noch offen (X) und wird gleich von runReverseMorphShrink()
  // im Takt der Bild-Schrumpfung sauber zugescrubbt.
  if (!skipControllerReset && !window.__reverseMorphPending) forceControllerClosed();
  const sliderList = document.querySelector(".cms-projects-list");
  if (sliderList) {
    delete sliderList.dataset.projectSliderInit;
   
    const cameFromProjectMorphReturn = skipSliderIntroReplay;
    skipSliderIntroReplay = false;
    sliderInstance = initProjectSlider(!cameFromProjectMorphReturn);
  }
  freieGalleryInstance?.destroy?.();
  freieGalleryInstance = initFreieArbeitenGallery();
  backgroundTimelineInstance?.destroy?.();
  backgroundTimelineInstance = initBackgroundTimeline();
  siteMenuInstance?.destroy?.();
  siteMenuInstance = initSiteMenu();
  // WICHTIG: dieser Block muss NACH initSiteMenu() laufen, weil initSiteMenu()
  // pointer-events auf dem Menü-Icon/-Label unconditionally auf "auto" setzt --
  // bindProjectReturnController() muss das Letzte sein, das diese Elemente anfasst.
  if (skipControllerReset) {
    skipControllerReset = false;
    controllerChromeInstance?.destroy?.();
    controllerChromeInstance = bindProjectReturnController();
  } else {
    controllerChromeInstance?.destroy?.();
    controllerChromeInstance = initGenericControllerChrome();
  }
  // GANZ ZUM SCHLUSS -- nachdem der Home-Slider und die (offen gehaltene) Pille
  // fertig aufgebaut sind: den Vollflaechen-Klon von der Projektseite jetzt
  // sichtbar zurueck auf die Home-Karte schrumpfen und die Pille zuscrubben.
  // Selbst-abgesichert: laeuft nur, wenn window.__reverseMorphPending gesetzt ist.
  runReverseMorphShrink();
  // DAMSO: Das Menü ist hier bereits zu -- es hat beim Klick auf den Link
  // zugeklappt, waehrend die Seite drueberfuhr. Hier nur noch das Flag freigeben.
  menuSyncClose = false;
// Rueckweg von der Projektseite: hier stand bisher fest 200ms das Vollflaechen-
// Bild still ("Loch" zwischen Phase B und C). Jetzt nur noch kurz warten, bis
// Webflow (rAF oben) neu initialisiert hat -- dann sofort weiter mit Phase C.
}, window.__reverseMorphPending ? PROJECT_NAV.arrivalDelayMs : 200);
  });
}
function initGlobalTrack() {
  const track = {
    src: "https://cdn.prod.website-files.com/65aaadc263ad4e7a6d30a425/698889d62c5c028e7f07435c_kontraa-hype-drill-music-438398.mp3",
    title: "Hype Drill Music",
    artist: "Kontraa",
    cover: "https://cdn.prod.website-files.com/65aaadc263ad4e7a6d30a425/69889630907027dc4d631f0d_04-35-14-220_200x200.jpg"
  };
  const player = document.getElementById("sitePlayer");
  if (!player) return;
  document.getElementById("playerTitle").textContent = track.title;
  document.getElementById("playerArtist").textContent = track.artist;
  document.getElementById("playerCover").src = track.cover;
  if (player.src !== track.src) {
    player.src = track.src;
  }
}
function initGlobalPlayerControls() {
  const audio = document.getElementById("sitePlayer");
  const playBtn = document.getElementById("playBtn");
  const cover = document.querySelector(".player-cover");
  const musicIcon = document.getElementById("musicIcon");
  if (!audio || !playBtn || !cover || !musicIcon) return;
  playBtn.addEventListener("click", () => {
    if (audio.paused) {
      audio.play();
    } else {
      audio.pause();
    }
  });
  audio.addEventListener("play", () => {
    playBtn.textContent = "⏸";
    cover.style.opacity = "1";
    musicIcon.classList.add("is-playing");
  });
  audio.addEventListener("pause", () => {
    playBtn.textContent = "▶";
    cover.style.opacity = "0";
    musicIcon.classList.remove("is-playing");
  });
}
function initPillClocks() {
  function updateAnalogClock() {
    const now = new Date();
    const minutes = now.getMinutes();
    const hours = now.getHours() % 12;
    const minuteDeg = minutes * 6;
    const hourDeg = hours * 30 + minutes * 0.5;
    const hourHand = document.querySelector(".hand.hour");
    const minuteHand = document.querySelector(".hand.minute");
    if (!hourHand || !minuteHand) return;
    hourHand.style.transform =
      `translateX(-50%) rotate(${hourDeg}deg)`;
    minuteHand.style.transform =
      `translateX(-50%) rotate(${minuteDeg}deg)`;
  }
  function updateClockText() {
    const now = new Date();
    let hours = now.getHours();
    const minutes = now.getMinutes().toString().padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    const timeEl = document.getElementById("clockTime");
    const ampmEl = document.getElementById("clockAmPm");
    if (timeEl) timeEl.textContent = `${hours}:${minutes}`;
    if (ampmEl) ampmEl.textContent = ampm;
  }
  updateAnalogClock();
  updateClockText();
  setInterval(updateAnalogClock, 1000);
  setInterval(updateClockText, 1000);
}
function initScrollPill() {
  let overlayTimer;
  const overlay = document.querySelector(".scroll-overlay");
  const pill = document.querySelector(".scroll-pill");
  if (!overlay || !pill) return;
  let pillHeight = pill.offsetHeight;
  function showOverlay() {
    overlay.style.opacity = "1";
    clearTimeout(overlayTimer);
  }
  function hideOverlayDelayed() {
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(() => {
      overlay.style.opacity = "0";
    }, 700);
  }
  function updatePillPosition() {
    const scrollTop = window.scrollY;
    const docHeight =
      document.documentElement.scrollHeight - window.innerHeight;
    const progress =
      docHeight > 0 ? scrollTop / docHeight : 0;
    const overlayHeight = window.innerHeight;
    const y = progress * (overlayHeight - pillHeight);
    pill.style.transform = `translateY(${y}px)`;
  }
  window.addEventListener("scroll", () => {
    showOverlay();
    hideOverlayDelayed();
    updatePillPosition();
  });
  window.addEventListener("resize", () => {
    pillHeight = pill.offsetHeight;
    updatePillPosition();
  });
  pill.addEventListener("mouseenter", showOverlay);
  pill.addEventListener("mouseleave", hideOverlayDelayed);
  updatePillPosition();
}
function injectGlobalPlayer() {
  if (document.querySelector(".scroll-overlay")) return;
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
<audio id="sitePlayer"
src="https://cdn.prod.website-files.com/65aaadc263ad4e7a6d30a425/698889d62c5c028e7f07435c_kontraa-hype-drill-music-438398.mp3"
preload="metadata"></audio>
<div class="scroll-overlay">
  <div class="scroll-pill">
    <div class="pill-default">
      <div class="pill-top">
        <div class="pill-clock">
          <div class="hand hour"></div>
          <div class="hand minute"></div>
        </div>
      </div>
      <div class="pill-content">
        <div class="music-icon" id="musicIcon">♪</div>
      </div>
      <div class="pill-bottom">
        <div class="clock-text">
          <div id="clockTime">03:11</div>
          <div id="clockAmPm">PM</div>
        </div>
      </div>
    </div>
    <div class="pill-player">
      <img id="playerCover" class="player-cover"
           src="https://cdn.prod.website-files.com/65aaadc263ad4e7a6d30a425/69889630907027dc4d631f0d_04-35-14-220_200x200.jpg">
      <div class="player-info">
        <div id="playerTitle" class="player-title">Hype</div>
        <div id="playerArtist" class="player-artist">Kontraa</div>
      </div>
      <div class="player-controls">
        <button id="prevBtn">⏮</button>
        <button id="playBtn">▶</button>
        <button id="nextBtn">⏭</button>
      </div>
    </div>
  </div>
</div>
`;
  document.body.appendChild(wrapper);
}
document.addEventListener("DOMContentLoaded", () => {
  // ── DEBUG-BADGE (nur wenn URL mit #debug geoeffnet wird): zeigt Build-Nr. und
  // Menue-Status direkt auf der Seite -- fuer Handy-Tests ohne Konsole. ──
  if (location.hash === "#debug") {
    const badge = document.createElement("div");
    badge.style.cssText = "position:fixed;top:8px;right:8px;z-index:2147483647;background:#111;color:#39FF14;font:11px/1.5 monospace;padding:6px 9px;border-radius:6px;pointer-events:none;white-space:pre";
    document.body.appendChild(badge);
    setInterval(() => {
      const nb = document.querySelector(".main-nav-bar");
      const sw = document.querySelector(".menu-swap");
      badge.textContent =
        "BUILD #31\n" +
        "vw " + window.innerWidth + "px\n" +
        (nb ? "bar " + nb.offsetWidth + "px" + (nb.scrollWidth > nb.clientWidth + 1 ? " CLIP!" : " ok") + (nb.classList.contains("main-nav-bar--compact") ? " kompakt" : "") : "bar -") + "\n" +
        (sw ? "swap " + getComputedStyle(sw).visibility : "swap -") +
        (window.__siteMenuIsOpen ? "\nMENUE OFFEN" : "\nmenue zu");
    }, 300);
  }
  ensurePersistentController();

  // ── FOTO-SCHUTZ (globale Listener, überleben Barba-Wechsel) ──
document.addEventListener("contextmenu", (e) => {
  if (e.target && e.target.tagName === "IMG") e.preventDefault();
});
document.addEventListener("dragstart", (e) => {
  if (e.target && e.target.tagName === "IMG") e.preventDefault();
});
  
  injectBaseStyles();
  injectMenuFixCSS();
  ensureOverlay();
  setupTransitionClicks();
  initLenis();
  document.addEventListener("load", (e) => {
    if (e.target.tagName === "IMG") lenis?.resize();
  }, true);
  injectGlobalPlayer();
  initGlobalTrack();
  initGlobalPlayerControls();
  initPillClocks();
  initScrollPill();
  const initialNamespace = document
    .querySelector('[data-barba="container"]')
    ?.getAttribute('data-barba-namespace');
  updateNavbarBrand(initialNamespace);
  if (window.ScrollTrigger) {
    if (location.pathname === "/" || location.pathname === "/index.html") {
      setTimeout(() => ScrollTrigger.refresh(), 200);
    } else {
      ScrollTrigger.refresh();
    }
  }
  initBarbaAndTransitions();
   if (document.querySelector(".cms-projects-list")) {
    sliderInstance = initProjectSlider();
  }
  freieGalleryInstance = initFreieArbeitenGallery();
  controllerChromeInstance = initGenericControllerChrome();
  backgroundTimelineInstance = initBackgroundTimeline();
  siteMenuInstance = initSiteMenu();
  console.log("Setup abgeschlossen");
});
