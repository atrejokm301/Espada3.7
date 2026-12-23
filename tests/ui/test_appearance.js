// «Apariencia» and the new dress of the panels (2026-12-23): text size, «Libro» / «Desplazamiento»
// and the four book looks, saved and restored; panels that drop down from the control they belong
// to; «Historial» with today and yesterday by name; module names in two weights with a word on
// what ✦ means; and paragraphs with air between them in the study text.

const RVR = `${LIB_DIR}/00RVR1960.bbli`;
const NAV = { nav: { book: 43, chapter: 3, verse: 16, biblePath: RVR } };
const OPTS = { allowMissingFixtures: true };
const pressed = (sel) => $$(sel).filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent.trim());
const pick = (sel, text) => clickEl($$(sel).find((b) => b.textContent.trim() === text));
const cssNoComments = () => readFile(`${UI_DIR}/styles.v7.css`).replace(/\/\*[\s\S]*?\*\//g, "");

// —— Size, view and look ——

scenario("First launch: size 17, «Desplazamiento», no look chosen", () => {
  boot({ storage: NAV });
  eq(pressed("#size-dots .size-dot"), ["17"], "size");
  eq($$("#size-dots .size-dot").map((b) => b.textContent), ["15", "17", "20", "24", "32"], "quick sizes");
  eq(pressed("#view-pills .ap-pill"), ["Desplazamiento"], "view");
  eq(pressed("#look-grid .look-card"), [], "a look shows as chosen only with the book open");
  eq($$("#look-grid .look-card").map((b) => b.textContent.replace("5", "").trim()), ["Sencillo", "Papel", "Cristal", "Imprenta"], "the iPhone's four, in its order");
  eq($id("read-size").getAttribute("aria-valuetext"), "17 puntos", "the slider says it in words");
});

scenario("Size: the quick circles and the slider save it and mark it", () => {
  boot({ storage: NAV });
  pick("#size-dots .size-dot", "24");
  eq([state.readSize, localStorage.getItem("espada37.readSize"), $id("read-size").value], [24, "24", "24"], "circle");
  $id("read-size").value = "19";
  dispatch($id("read-size"), makeEvent("input"));
  eq([state.readSize, localStorage.getItem("espada37.readSize")], [19, "19"], "slider");
  eq(pressed("#size-dots .size-dot"), [], "no circle for 19");
});

scenario("What was saved comes back; anything unreadable gives the normal settings", () => {
  boot({ storage: { ...NAV, "espada37.readSize": "20", "espada37.readView": "book", "espada37.bookLook": "imprenta" } });
  eq([state.readSize, state.readView, state.bookLook], [20, "book", "imprenta"], "restored");
  eq([$(".reader-pane").dataset.page, $(".reader-pane").dataset.look], ["book", "imprenta"], "and applied");
  eq(pressed("#look-grid .look-card").length, 1, "one look chosen");
});

for (const bad of ["", "grande", "4", "400", "NaN", "null"]) {
  scenario(`Size saved as «${bad}» → 17`, () => {
    boot({ storage: { ...NAV, "espada37.readSize": bad, "espada37.readView": "libro", "espada37.bookLook": "<b>" } });
    eq([state.readSize, state.readView, state.bookLook], [17, "scroll", "papel"], "normal settings");
  });
}

scenario("Picking a look opens the book in it; «Desplazamiento» closes it and keeps the look for next time", () => {
  boot({ storage: NAV });
  clickEl($id("look-grid").querySelector('[data-look="cristal"]').querySelector(".look-pic"));
  eq([state.readView, state.bookLook], ["book", "cristal"], "book, Cristal");
  eq([localStorage.getItem("espada37.readView"), localStorage.getItem("espada37.bookLook")], ["book", "cristal"], "saved");
  eq([pressed("#view-pills .ap-pill"), $(".reader-pane").dataset.look], [["Libro"], "cristal"], "shown");
  pick("#view-pills .ap-pill", "Desplazamiento");
  eq([state.readView, $(".reader-pane").dataset.page, state.bookLook], ["scroll", "scroll", "cristal"], "scrolling");
  eq(pressed("#look-grid .look-card"), [], "no look marked");
  pick("#view-pills .ap-pill", "Libro");
  eq($(".reader-pane").dataset.look, "cristal", "the look is still there");
  applyBookLook("neón");
  eq(state.bookLook, "cristal", "an unknown look changes nothing");
});

scenario("Every look has its paper, its small picture and its place in the page's styles", () => {
  boot({ storage: NAV });
  const css = cssNoComments();
  // Sencillo is the plain page the other three start from
  for (const { id } of BOOK_LOOKS.slice(1)) {
    includes(css, `.look-pic.${id}`, `${id}: small picture`);
    includes(css, `[data-look="${id}"]`, `${id}: paper`);
  }
  eq(readFile(`${UI_DIR}/styles.css`), readFile(`${UI_DIR}/styles.v7.css`), "styles.css is the same file");
  eq(readFile(`${UI_DIR}/app.js`), readFile(`${UI_DIR}/app.v7.js`), "app.js is the same file");
});

// —— Panels under their control ——

scenario("Historial, referencias and Apariencia drop down from their button; Ajustes stays a window", () => {
  boot({ storage: { ...NAV, history: [{ book: 48, chapter: 5, verse: 1, label: "Gálatas 5:1", ts: H.now }] } });
  const overlay = $id("overlay");
  for (const [btn, panel] of [["btn-history", "panel-history"], ["btn-crossrefs", "panel-crossrefs"], ["btn-theme", "panel-theme"]]) {
    clickEl($id(btn));
    settle();
    assert(!$id(panel).classList.contains("hidden") && $id(panel).classList.contains("anchored"), `${panel} is anchored`);
    eq($id(btn).getAttribute("aria-expanded"), "true", `${btn} says it is open`);
    assert(overlay.classList.contains("clear"), "the page behind is not dimmed");
    clickEl(overlay); // a press anywhere else closes it
    assert($id(panel).classList.contains("hidden") && overlay.classList.contains("hidden"), `${panel} closed`);
    eq($id(btn).getAttribute("aria-expanded"), null, `${btn} no longer open`);
  }
  clickEl($id("btn-settings"));
  assert(!$id("panel-settings").classList.contains("anchored") && !overlay.classList.contains("clear"), "Ajustes: a window over a dimmed page");
});

scenario("placeAnchoredPanel: under the control, over it without room below, always inside the window", () => {
  boot({ storage: NAV });
  const place = (left, top, w = 36, h = 36, width = 392) => {
    const panel = $id("panel-theme");
    panel.offsetWidth = width;
    placeAnchoredPanel(panel, { getBoundingClientRect: () => ({ left, top, right: left + w, bottom: top + h, width: w, height: h }) });
    return ["left", "top", "bottom", "maxHeight"].map((k) => parseFloat(panel.style[k]) || panel.style[k]);
  };
  // The harness window is 1400 × 900
  eq(place(20, 200), [20, 242, "auto", 648], "left side: left edges in line");
  eq(place(1340, 8), [984, 50, "auto", 840], "right side: right edges in line");
  eq(place(20, 800), [20, "auto", 106, 784], "at the foot: above the button");
  eq(place(2, 200)[0], 10, "never past the left edge");
  eq(place(600, 200, 300)[0], 600, "a wide control in the middle");
});

/** Every scrollIntoView from here on: [text of the element, its options]. */
function recordScrolls() {
  const seen = [];
  Element.prototype.scrollIntoView = function (o) {
    seen.push([this.textContent.trim().slice(0, 12), o]);
  };
  return seen;
}
const lit = () => $$('[aria-expanded="true"]').map((b) => b.id);

scenario("The control that opened a panel stays lit until it closes, whatever the panel hangs from", () => {
  boot({ storage: NAV });
  eq(lit(), [], "nothing open");
  for (const id of ["btn-verse-pick", "btn-chapter-pick", "btn-book-pick", "btn-history", "btn-location-chip", "btn-theme"]) {
    clickEl($id(id));
    settle();
    eq(lit(), [id], `${id}: open`);
    clickEl($id("overlay"));
    eq(lit(), [], `${id}: closed`);
  }
});

scenario("The verse picker opens at the verse being read", () => {
  boot({ storage: { nav: { book: 43, chapter: 3, verse: 31, biblePath: RVR } } });
  const seen = recordScrolls();
  clickEl($id("btn-verse-pick"));
  settle();
  eq(seen, [["31", { block: "center" }]], "verse 31 in view");
  eq($id("btn-verse-pick").getAttribute("aria-label"), "Versículo 31", "the button says what its number is");
});

scenario("The chapter glides to its verse, unless the Mac asks for less motion", () => {
  boot({ storage: NAV });
  for (const [less, behavior] of [[false, "smooth"], [true, "auto"]]) {
    window.matchMedia = (q) => ({ matches: less && /reduced-motion/.test(q), addEventListener() {}, removeEventListener() {} });
    const seen = recordScrolls();
    reloadChapter();
    settle();
    eq(seen.map((s) => s[1]), [{ block: "center", behavior }], `less motion: ${less}`);
  }
});

scenario("The passage bar keeps the chapter and verse apart from the name, so a long name never pushes them out", () => {
  boot({ storage: { nav: { book: 53, chapter: 2, verse: 13, biblePath: RVR } } });
  const head = $id("chapter-heading");
  eq([".ph-name", ".ph-ref"].map((s) => head.querySelector(s).textContent), [bookName(53), "2:13"], "two parts");
  eq(head.textContent, `${bookName(53)} 2:13`, "read as one");
  const css = cssNoComments().replace(/\s+/g, " ");
  includes(css, ".ph-ref { flex-shrink: 0; }", "the numbers never shrink");
  includes(css, ".ph-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }", "the name does");
}, OPTS);

scenario("Lectura | Paralela says which one is on, also to VoiceOver", () => {
  boot({ storage: NAV });
  const on = () => $$(".mode-btn").map((b) => [b.dataset.mode, b.classList.contains("active"), b.getAttribute("aria-pressed")]);
  eq(on(), [["lectura", true, "true"], ["paralela", false, "false"]], "at start");
  clickEl($('.mode-btn[data-mode="paralela"]'));
  settle();
  eq(on(), [["lectura", false, "false"], ["paralela", true, "true"]], "after the click");
}, OPTS);

scenario("The study row carries its tab's name: Comentario fits its verse stepper beside the module", () => {
  boot({ storage: NAV });
  for (const ws of ["comentario", "lexico", "diccionario"]) {
    clickEl($(`.ws-tab[data-ws="${ws}"]`));
    settle();
    eq($id("study-chrome").dataset.ws, ws, ws);
  }
}, OPTS);

for (const [key, name] of [["Enter", "Enter"], [" ", "Space"]]) {
  scenario(`A card of the side pane opens with ${name}, like a click`, () => {
    boot({ storage: { ...NAV, study: { workspace: "comentario" } } });
    const card = $id("link-panel-inline").querySelector("article.mini-entry");
    assert(card, "another commentary is listed");
    eq([card.getAttribute("role"), card.getAttribute("tabindex")], ["button", "0"], "reachable");
    assert(state.studyModule !== card.dataset.path, "not the open one yet");
    dispatch(card, makeEvent("keydown", { key }));
    settle();
    eq(state.studyModule, card.dataset.path, "opened");
  }, OPTS);
}

scenario("«Quitar selección» pressed with the keyboard leaves the focus on the open tab, not nowhere", () => {
  boot({ storage: { ...NAV, study: { workspace: "biblia" } } });
  const btn = $id("btn-clear-word");
  for (const [byKeyboard, focused] of [[true, "biblia"], [false, "none"]]) {
    interconnectWord("amor", { stay: true, render: false });
    settle();
    assert(!btn.classList.contains("hidden"), "precondition: a word is chosen");
    if (byKeyboard) btn.focus();
    else document.activeElement = document.body; // a mouse click gives a button no focus on the Mac
    clickEl(btn);
    settle();
    assert(btn.classList.contains("hidden"), "the button is gone");
    eq(document.activeElement?.dataset?.ws || "none", focused, `keyboard: ${byKeyboard}`);
  }
}, OPTS);

scenario("A Greek word is shown as it is written in the text; lookups keep the folded form", () => {
  boot({ storage: { ...NAV, study: { workspace: "comentario" } } });
  lookupWordInCommentary("πιστισ", "πίστις");
  settle();
  eq([state.selectedWord, $id("ws-ctx-word").textContent], ["πιστισ", "πίστις"], "the key, and what is read");
  setWorkspace("diccionario");
  settle();
  includes($(".study-banner").textContent, "«πίστις»", "the same in Diccionario");
  excludes($id("study-content").textContent, "πιστισ", "never the folded form there");
  eq($id("dict-query").value, "πιστισ", "which is what it searches for");
  interconnectWord("λογοσ", { stay: true, render: false });
  settle();
  eq($id("ws-ctx-word").textContent, "λογος", "with no writing of its own, at least the final sigma is right");
  interconnectWord("amor", { stay: true, render: false });
  settle();
  eq($id("ws-ctx-word").textContent, "amor", "Spanish as always");
}, OPTS);

// —— Historial ——

scenario("Times read like a person says them: hoy, ayer, this year, another year", () => {
  boot({ storage: NAV });
  const now = new Date(2026, 11, 23, 9, 30);
  const at = (...a) => historyWhen(new Date(...a).getTime(), now);
  eq(at(2026, 11, 23, 9, 5), "hoy 9:05", "today");
  eq(at(2026, 11, 22, 23, 59), "ayer 23:59", "yesterday, by the calendar and not by 24 hours");
  eq(at(2026, 11, 21, 10, 0), "21 dic 10:00", "two days ago");
  eq(at(2025, 10, 3, 8, 15), "3 nov 2025", "another year");
  eq([historyWhen(undefined, now), historyWhen("ayer", now)], ["", ""], "a broken entry shows no time");
});

// —— Module names ——

scenario("A module's short name stands out from its title, and names are never read as HTML", () => {
  boot({ storage: NAV });
  eq(moduleLabelHtml("✦ CMH — Comentario de Matthew Henry"), '<span class="mod-star">✦ </span>CMH<span class="mod-title"> — Comentario de Matthew Henry</span>', "with ✦");
  eq(moduleLabelHtml("RV 1960"), "RV 1960", "a name alone");
  excludes(moduleLabelHtml('X"<img src=x onerror=1> — <script>y</script>'), "<img", "escaped");
  excludes(moduleLabelHtml('X — <script>y</script>'), "<script", "escaped title");
});

scenario("The list says what ✦ stands for: the verse in Comentario, the word elsewhere", () => {
  boot({ storage: { nav: { book: 48, chapter: 5, verse: 1, biblePath: RVR } } });
  state.workspace = "comentario";
  eq(contentMarkLegend(), "✦ Tiene notas para Gálatas 5:1", "Comentario");
}, OPTS);

scenario("A word's card in Comentario brings a title for the list under it, and takes it away", () => {
  boot({ storage: { nav: { book: 43, chapter: 3, verse: 16, biblePath: RVR }, study: { workspace: "comentario" } } });
  const box = $id("link-panel-inline");
  const titles = () => box.querySelectorAll(".ctx-section-title").map((t) => t.textContent);
  eq(titles(), [], "alone, the pane's own title says it");
  // «No se pudo buscar» is a card too; the lookup itself is tested in test_commentary_word_tap.js
  Object.assign(state, { cmtWord: "agape", cmtWordLabel: "ἀγάπη", cmtWordError: "x" });
  updateCommentaryWordCard();
  eq([!!box.querySelector(".cmt-word-card"), titles()], [true, ["Otros sobre este versículo"]], "card and title");
  clickEl(box.querySelector(".cmt-close-word"));
  eq([!!box.querySelector(".cmt-word-card"), titles()], [false, []], "both gone");
}, OPTS);

scenario("A wider window never makes the reading pane narrower", () => {
  const css = cssNoComments().replace(/\s+/g, " ");
  const columns = css.match(/\.main-layout \{[^}]*grid-template-columns: (.*?);/)[1];
  const end = { "sidebar-w": 0, "study-w": 0 };
  for (const k of Object.keys(end)) end[k] = Number(css.match(new RegExp(`--${k}: (\\d+)px;`))[1]);
  const panes = [...columns.matchAll(/clamp\((\d+)px, calc\((\d+)px \+ \(100vw - (\d+)px\) \* ([\d.]+)\), var\(--([a-z-]+)\)\)/g)];
  eq(panes.length, 2, "the two side panes");
  const reader = (w) => w - 40 - panes.reduce((n, [, min, base, from, part, max]) => n + Math.min(Math.max(+min, +base + (w - from) * part), end[max]), 0);
  for (let w = 901; w <= 1800; w++) assert(reader(w) >= reader(w - 1) - 0.01, `${w} px: ${reader(w)} after ${reader(w - 1)}`);
  eq([Math.round(reader(900)), Math.round(reader(1728))], [416, 1108], "the smallest window, and a full screen");
  eq(css.match(/\.main-layout \{[^}]*grid-template-columns/g).length, 1, "and no window size sets them again");
});

scenario("A pressed control looks pressed under a mouse too: its rule comes after the hover rules", () => {
  const css = cssNoComments();
  const rules = [...css.matchAll(/([^{}]+)\{\s*background:\s*var\(--press\);\s*\}/g)];
  eq(rules.length, 1, "one rule for all of them");
  const pressed = rules[0][1].split(",").map((s) => s.trim());
  assert(pressed.length >= 20 && pressed.every((s) => s.includes(":active")), "every pressed control");
  for (const s of pressed) {
    const hover = css.lastIndexOf(`${s.split(":active")[0]}:hover`);
    assert(hover < rules[0].index, `${s}: after its hover rule`);
  }
});

// —— Study text ——

scenario("Every line break of a module gets air after it, without touching its tags or its text", () => {
  boot({ storage: NAV });
  const html = studyBodyHtml("Uno<br>Dos<BR/>Tres<br />Cuatro <b>cinco</b>", { book: 43, chapter: 3 });
  eq(html.match(/<span class="par"><\/span>/g).length, 3, "three breaks");
  assert(!/<br/i.test(html), "no plain break left");
  assert(html.startsWith('<div class="study-body">') && html.endsWith("</div>"), "one body");
  eq(
    studyBodyHtml("Uno<br><br/>\n<BR>Dos", { book: 43, chapter: 3 }),
    '<div class="study-body">Uno<span class="par"><br><br></span>Dos</div>',
    "breaks in a row: one gap, and three line breaks when it is copied"
  );
  includes(html, "<b>cinco</b>", "tags stay");
  includes(cssNoComments().replace(/\s+/g, " "), ".study-body .par { display: block;", "and the page's styles make it a break");
});
