// ISS-20 (5) + ISS-35: Paralela words are tappable, highlightable, and a tap resolves against
// the column's own Bible. Baseline before the fix: 0 .word spans in Paralela (raw v.html).

const RVR = `${LIB_DIR}/00RVR1960.bbli`;
const NVI = `${LIB_DIR}/01NVI.bbli`;
const RVRP = `${LIB_DIR}/00RVR1960+.bbli`;
const NAV = { book: 43, chapter: 3, verse: 16, biblePath: RVR };
const PAR = { mode: "paralela", parallel1: NVI, parallel2: RVRP };

function cell(verse, module) {
  return $id("bible-content").querySelector(`td.verse[data-verse="${verse}"][data-module="${module}"]`);
}

scenario("Paralela Juan 3: every column is tokenized (≥700 .word spans), inside span.verse-body", () => {
  boot({ storage: { nav: NAV, parallel: PAR } });
  const root = $id("bible-content");
  assert(root.querySelector(".parallel-table"), "parallel table rendered");
  const words = root.querySelectorAll(".parallel-table .word");
  assert(words.length >= 700, `expected ≥700 .word spans, got ${words.length}`);
  assert(words.every((w) => w.closest(".verse-body")), "every word sits inside .verse-body (highlight CSS applies)");
  for (const p of [RVR, NVI, RVRP]) {
    const c = cell(16, p);
    assert(c, `column cell for ${p.split("/").pop()} carries data-module`);
    assert(c.querySelectorAll(".word").length > 10, `${p.split("/").pop()} v16 has words`);
  }
  // Strong codes of the '+' column stay links, never words.
  const plus = cell(16, RVRP);
  assert(plus.querySelectorAll(".strong-ref").length > 0, "strong-ref spans kept in the RVR1960+ column");
  eq(plus.querySelectorAll(".strong-ref .word").length, 0, "no word inside a strong-ref");
  eq(words.filter((w) => /^[HG]\d+$/.test(w.textContent)).length, 0, "no Strong code is a .word");
});

scenario("Tapping a word in the NVI column resolves it with that column's Bible and verse", () => {
  boot({ storage: { nav: NAV, parallel: PAR } });
  const c = cell(17, NVI);
  const w = c.querySelectorAll(".word").find((x) => x.textContent === "mundo");
  assert(w, "NVI 3:17 has «mundo»");
  const mark = H.calls.length;
  clickEl(w);
  settle();
  const rw = callsSince(mark, "resolve_word");
  eq(rw.length, 1, "one resolve_word");
  eq(rw[0].args.word, "mundo", "word");
  eq(rw[0].args.biblePath, NVI, "biblePath is the tapped column's module, not the sidebar Bible");
  eq(rw[0].args.verse, 17, "verse of the tapped row");
  eq(rw[0].args.occurrence, 0, "first «mundo» of NVI 3:17 (counted within the cell)");
  eq(state.workspace, "diccionario", "a word tap still switches to Diccionario (user decision)");
  assert(w.classList.contains("word-selected"), "tapped word highlighted");
  eq(state.verse, 17, "tapped row becomes the current verse");
});

scenario("Same word, second column occurrence: counted per cell, not across the row", () => {
  boot({ storage: { nav: NAV, parallel: PAR } });
  const c = cell(17, RVR);
  const hits = c.querySelectorAll(".word").filter((x) => x.textContent === "mundo");
  assert(hits.length >= 2, "RVR1960 3:17 has «mundo» at least twice");
  const mark = H.calls.length;
  clickEl(hits[1]);
  settle();
  const rw = callsSince(mark, "resolve_word")[0];
  eq(rw.args.biblePath, RVR, "first column = sidebar Bible");
  eq(rw.args.occurrence, 1, "second «mundo» in its own cell");
});

const cells = (verse) => $id("bible-content").querySelectorAll(`td.verse[data-verse="${verse}"]`);
const withClass = (verse, cls) => cells(verse).filter((c) => c.classList.contains(cls)).length;

scenario("Marks: a right-click on a row's number acts on that verse, and shows in every Bible", () => {
  boot({ storage: { nav: NAV, parallel: PAR } });
  const act = (sel) => clickEl($id("ctx-menu").querySelector(sel));
  contextMenu($id("bible-content").querySelector('td.vnum[data-verse="18"]'));
  eq([state.verse, withClass(18, "selected"), withClass(16, "selected")], [18, 3, 0], "that row, not the one chosen before");
  act('[data-hl="sky"]');
  eq([withClass(18, "hl-sky"), withClass(16, "hl-sky")], [3, 0], "highlighted in the three");
  contextMenu(cells(18)[1]);
  act('[data-act="underline"]');
  eq(withClass(18, "mark-underline"), 3, "underlined in the three");
  contextMenu(cells(18)[2]);
  act('[data-act="clear"]');
  eq([withClass(18, "hl-sky"), withClass(18, "mark-underline")], [0, 0], "and cleared in the three");
});

scenario("Marks made in Lectura are there when Paralela opens; the chosen verse is lit in every Bible", () => {
  boot({ storage: { nav: NAV, parallel: PAR, highlights: { "43:3:17": { color: "gold", underline: true } } } });
  eq([withClass(17, "hl-gold"), withClass(17, "mark-underline"), withClass(18, "hl-gold")], [3, 3, 0], "verse 17, three Bibles");
  eq([withClass(16, "selected"), withClass(17, "selected")], [3, 0], "verse 16 is the chosen one");
});

scenario("Copying in Paralela gives the text of the chapter on screen, also after going to another one", () => {
  H.overrides.get_bible_chapter = (a) => ({
    ok: {
      book: a.book,
      chapter: a.chapter,
      module: a.modulePath,
      abbreviation: "X",
      title: "X",
      verses: [1, 2, 3].map((v) => ({ verse: v, html: `Capítulo ${a.chapter}, frase ${v}`, plain: `Capítulo ${a.chapter}, frase ${v}` })),
    },
  });
  boot({ storage: { nav: { ...NAV, verse: 1 }, parallel: PAR } });
  const copied = (verse) => {
    contextMenu($id("bible-content").querySelector(`td.vnum[data-verse="${verse}"]`));
    clickEl($id("ctx-menu").querySelector('[data-act="copy"]'));
    settle();
    return H.clipboard;
  };
  eq(copied(2), "2 Capítulo 3, frase 2\n— Juan 3:2", "opened in Paralela");
  goTo(43, 4, 1);
  settle();
  eq(copied(3), "3 Capítulo 4, frase 3\n— Juan 4:3", "the new chapter, not the one before");
});

scenario("Paralela: an English Bible is marked as English, for its hyphens; Spanish needs no mark", () => {
  const text = {
    [RVR]: "En el principio era la palabra de los que oyen, y el camino que siguen las gentes",
    [NVI]: "Los hombres de la ciudad que vieron el camino",
    [RVRP]: "In the beginning of the way was the word, and the men of that city heard",
  };
  H.overrides.get_bible_chapter = (a) => ({
    ok: { book: 43, chapter: 3, module: a.modulePath, abbreviation: "X", title: "X", verses: [{ verse: 1, html: text[a.modulePath], plain: text[a.modulePath] }] },
  });
  boot({ storage: { nav: { ...NAV, verse: 1 }, parallel: PAR } });
  eq([RVR, NVI, RVRP].map((p) => cell(1, p).getAttribute("lang")), [null, null, "en"], "by its commonest words");
  eq([readsEnglish([]), readsEnglish(undefined), readsEnglish([{ plain: "λόγος ἦν πρὸς τὸν θεόν" }])], [false, false, false], "nothing to go by: Spanish, like the page");
});

scenario("Paralela tells the page how many Bibles share its width, and the page's styles never let one be cut", () => {
  boot({ storage: { nav: NAV, parallel: PAR } });
  const bibles = (more) => {
    Object.assign(state, more);
    reloadChapter();
    settle();
    const t = $id("bible-content").querySelector(".parallel-table");
    return [t.getAttribute("data-bibles"), t.querySelectorAll("thead th").length - 1];
  };
  eq(bibles({}), ["3", 3], "three");
  eq(bibles({ parallel2: "" }), ["2", 2], "two");
  eq(bibles({ parallel1: RVR, parallel2: RVR }), ["1", 1], "the same one three times is one");
  const css = readFile(`${UI_DIR}/styles.v7.css`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  const rule = (sel) => (css.split(`} ${sel} {`)[1] || "").split("}")[0];
  includes(rule(".parallel-table"), "table-layout: fixed;", "the Bibles share the width");
  includes(rule(".parallel-table td"), "overflow-wrap: break-word;", "a word longer than its column goes on below");
  includes(rule(".parallel-table td.vnum"), "white-space: nowrap;", "a verse number stays on one line");
  for (const n of [1, 2]) includes(rule(`.parallel-table[data-bibles="${n}"]`), `--bibles: ${n};`, `${n} known to the styles`);
});

scenario("Keep working: the verse-number cell still selects the verse; missing cells stay inert", () => {
  boot({ storage: { nav: NAV, parallel: PAR } });
  const num = $id("bible-content").querySelector('td.vnum[data-verse="18"]');
  const mark = H.calls.length;
  clickEl(num);
  settle();
  eq(state.verse, 18, "verse selected");
  eq(callsSince(mark, "resolve_word").length, 0, "no word lookup");
  eq(frag("—"), 0, "an em dash alone yields no word");
  function frag(html) {
    const el = document.createElement("div");
    el.innerHTML = tokenizeWords(html);
    return el.querySelectorAll(".word").length;
  }
});
