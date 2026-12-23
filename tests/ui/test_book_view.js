// «Libro» (2026-12-23): the chapter in pages, as on the iPhone. The real page breaks come from
// WebKit; here a pretend column layout (pages()) hands layoutBook the boxes it measures, so the
// rules around them are tested: where titles and short verses go, what each page is called, what a
// turn does at the ends of a chapter, and that the reader's place survives a new size or width.

const RVR = `${LIB_DIR}/00RVR1960.bbli`;
const LINE = 27.2;

/** A chapter of `n` verses; `titles` = { verse: "section title" }. */
function chapter(book, ch, n, titles = {}) {
  return {
    book,
    chapter: ch,
    module: RVR,
    abbreviation: "RVR1960",
    title: "Reina-Valera 1960",
    verses: Array.from({ length: n }, (_, i) => ({
      verse: i + 1,
      html: `Texto del versículo número ${i + 1}`,
      plain: `Texto del versículo número ${i + 1}`,
      ...(titles[i + 1] ? { titles: [{ kind: "lead", html: titles[i + 1] }] } : {}),
    })),
  };
}

/**
 * Lay #bible-content out in columns of `rows` lines. Opening 4 lines, section title 2, a verse
 * `lines[verse]` or 2. Honours .next-page (break before) and .uncut (not split), like the CSS.
 */
function pages({ width = 1082, rows = 20, lines = {} } = {}) {
  const stage = $id("book-stage");
  const content = $id("bible-content");
  stage.clientWidth = width;
  stage.clientHeight = rows * LINE + 104;
  globalThis.getComputedStyle = () => ({ lineHeight: `${LINE}px` });
  const flow = () => {
    const at = new Map();
    let page = 0;
    let used = 0;
    for (const el of content.children) {
      let left = el.classList.contains("verse") ? lines[el.dataset.verse] || 2 : el.classList.contains("vtitles") ? 2 : 4;
      const over = el.classList.contains("next-page") || (el.classList.contains("uncut") && used + left > rows);
      if (over && used > 0) [page, used] = [page + 1, 0];
      const parts = [];
      while (left > 0) {
        if (used >= rows) [page, used] = [page + 1, 0];
        const k = Math.min(left, rows - used);
        parts.push({ page, lines: k });
        used += k;
        left -= k;
      }
      at.set(el, parts);
    }
    return at;
  };
  const box = (part) => ({ left: part.page * bookView.pitch, top: 0, width: 100, height: part.lines * LINE });
  Element.prototype.getClientRects = function () {
    return (flow().get(this) || []).map(box);
  };
  const plain = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    let block = this;
    while (block && block.parentNode !== content) block = block.parentNode;
    if (!block) return plain.call(this);
    const parts = flow().get(block);
    // A verse number stands on its verse's first line, its last word on the last one
    const words = block.querySelectorAll(".word");
    return box(this === words[words.length - 1] ? parts[parts.length - 1] : parts[0]);
  };
}

/** Boot on Gálatas 5 in «Libro», laid out. `chapters` = { "48:5": {…} }; others have 6 verses. */
function openBook({ nav = [48, 5, 1], chapters = {}, layout = {}, storage = {} } = {}) {
  H.overrides.get_bible_chapter = (a) => ({ ok: chapters[`${a.book}:${a.chapter}`] || chapter(a.book, a.chapter, 6) });
  H.overrides.get_verse_count = (a) => ({ ok: (chapters[`${a.book}:${a.chapter}`] || chapter(a.book, a.chapter, 6)).verses.length });
  boot({
    storage: {
      nav: { book: nav[0], chapter: nav[1], verse: nav[2], biblePath: RVR },
      study: { workspace: "biblia" },
      "espada37.readView": "book",
      ...storage,
    },
  });
  pages(layout);
  layoutBook({ show: "verse" });
}
const OPTS = { allowMissingFixtures: true };
const G5 = { "48:5": chapter(48, 5, 26) }; // 4 + 26×2 lines: pages 1–8, 9–18, 19–26
const page = () => $(".reader-pane").dataset.page;
const heads = () => $id("book-heads").querySelectorAll(".book-head").map((h) => h.textContent);
const key = (k, o = {}, on = document.body) => {
  const e = makeEvent("keydown", { key: k, ...o });
  dispatch(on, e);
  settle();
  return e;
};
const marked = (cls) => $$(`#bible-content .${cls}`).map((e) => `${e.classList.contains("vtitles") ? "título " : ""}${e.dataset.verse}`);

// —— Page maths ——

scenario("bookMeasures: two pages when each keeps readable lines, one when the text is big or the window narrow", () => {
  boot({ storage: { nav: { book: 48, chapter: 5, verse: 1, biblePath: RVR } } });
  eq([bookMeasures(1082, 17).cols, bookMeasures(1082, 24).cols, bookMeasures(1082, 32).cols, bookMeasures(560, 17).cols], [2, 1, 1, 1], "pages side by side");
  for (const width of [420, 560, 760, 1082, 1500, 2300]) {
    for (const size of [13, 17, 20, 24, 32, 40]) {
      const g = bookMeasures(width, size);
      const at = `${width}px, size ${size}`;
      assert(Object.values(g).every(Number.isInteger), `${at}: whole pixels ${JSON.stringify(g)}`);
      eq(g.cg, 2 * g.m, `${at}: the gap is the two inner margins`);
      eq(g.bw, g.pw * g.cols, `${at}: the paper is as wide as its pages`);
      assert(g.bl >= 0 && 2 * g.bl + g.bw <= width, `${at}: the paper fits, centred`);
      lte(g.cw, 36 * size, `${at}: line length`);
    }
  }
}, OPTS);

scenario("Foot and heads: same words as the iPhone", () => {
  boot({ storage: { nav: { book: 48, chapter: 5, verse: 1, biblePath: RVR } } });
  eq([-1, 0, 1, 11].map(pagesLeftLabel), ["Fin del capítulo", "Fin del capítulo", "Queda 1 pág. en el capítulo", "Quedan 11 págs. en el capítulo"], "pages left");
  eq([[1, 6, 0, 2], [5, 6, 0, 2], [6, 6, 1, 2], [1, 1, 0, 1], [3, 0, 0, 1]].map((a) => bookPercent(...a)), [8, 75, 100, 100, 0], "percent of the book");
  const spans = [{ verse: 1, from: 0, to: 0 }, { verse: 2, from: 0, to: 1 }, { verse: 3, from: 1, to: 1 }];
  eq([0, 1, 2].map((p) => runningHead("Gálatas", 5, spans, p)), ["Gálatas 5:1–2", "Gálatas 5:2–3", "Gálatas 5"], "a verse that goes over is on both pages");
  eq(runningHead("Judas", 1, [{ verse: 4, from: 2, to: 2 }], 2), "Judas 1:4", "a single verse");
}, OPTS);

scenario("neighbourChapter crosses books and stops at Génesis 1 and Apocalipsis 22", () => {
  boot({ storage: { nav: { book: 48, chapter: 5, verse: 1, biblePath: RVR } } });
  const from = (b, c, dir) => {
    [state.book, state.chapter] = [b, c];
    const n = neighbourChapter(dir);
    return n && [n.book, n.chapter];
  };
  eq([from(48, 5, 1), from(48, 6, 1), from(66, 22, 1)], [[48, 6], [49, 1], null], "forward");
  eq([from(48, 5, -1), from(48, 1, -1), from(1, 1, -1)], [[48, 4], [47, 13], null], "back");
}, OPTS);

// —— The view ——

scenario("First launch stays in the scrolling view; nothing is laid out in pages", () => {
  boot({ storage: { nav: { book: 48, chapter: 5, verse: 1, biblePath: RVR } } });
  eq(state.readView, "scroll", "until the reader picks «Libro»");
  eq(page(), "scroll", "the pane");
  assert(!$id("book-stage").classList.contains("ready"), "no pages");
}, OPTS);

scenario("«Libro»: pages counted, two on screen, heads and foot say what is read", () => {
  openBook({ chapters: G5 });
  eq(page(), "book", "the pane");
  eq([bookView.cols, bookView.pages, bookView.page], [2, 3, 0], "two of three pages");
  eq(heads(), ["", "Gálatas 5:9–18"], "no head over the chapter's opening");
  eq([$id("book-left").textContent, $id("book-percent").textContent], ["Queda 1 pág. en el capítulo", "75%"], "foot");
  assert(!$id("btn-page-prev").disabled && !$id("btn-page-next").disabled, "both edges turn");
  eq([$id("btn-page-prev").title, $id("btn-page-next").title], ["Capítulo anterior (←)", "Página siguiente (→)"], "and say where to");
  eq(["btn-page-prev", "btn-page-next"].map((id) => $id(id).getAttribute("aria-label")), ["Capítulo anterior", "Página siguiente"], "also to VoiceOver");
}, OPTS);

scenario("The page of the chosen verse opens, not always the first", () => {
  openBook({ nav: [48, 5, 22], chapters: G5 });
  eq([bookView.page, heads()], [2, ["Gálatas 5:19–26", ""]], "verse 22 is on the third page");
  eq($id("book-left").textContent, "Fin del capítulo", "foot");
}, OPTS);

scenario("A section title never stays alone at the foot of a page", () => {
  // 4 + 7×2 = 18 lines, the title takes 19–20 and verse 8 starts the next page
  openBook({ chapters: { "48:5": chapter(48, 5, 26, { 8: "Las obras de la carne" }) } });
  eq(marked("next-page"), ["título 8"], "the title goes over with its verse");
  eq(bookView.spans.find((s) => s.verse === 8).from, 1, "verse 8 is on page two");
}, OPTS);

scenario("A verse is not cut so that one line of it goes over, and its title goes with it", () => {
  // Title 15–16, verse 7 on 17–21: one line over. Moved whole, the title follows.
  openBook({ chapters: { "48:5": chapter(48, 5, 26, { 6: "Las obras de la carne" }) }, layout: { rows: 20, lines: { 6: 5 } } });
  assert(marked("uncut").includes("6"), "the verse moves whole");
  eq(marked("next-page"), ["título 6"], "with its title");
  eq(bookView.spans.find((s) => s.verse === 6), { verse: 6, from: 1, to: 1 }, "on the second page");
}, OPTS);

scenario("A verse with two or more lines over is split as in any book", () => {
  openBook({ chapters: G5, layout: { rows: 20, lines: { 8: 5 } } });
  assert(!marked("uncut").includes("8"), "not moved");
  eq(bookView.spans.find((s) => s.verse === 8), { verse: 8, from: 0, to: 1 }, "it is on both pages");
  assert(heads()[1].startsWith("Gálatas 5:8–"), "and named over the second one too");
}, OPTS);

scenario("Whatever the size and the verses, no title is left behind and no single line goes over", () => {
  const titles = { 3: "Uno", 7: "Dos", 8: "Tres", 13: "Cuatro", 16: "Cinco", 22: "Seis" };
  openBook({ chapters: { "48:5": chapter(48, 5, 26, titles) } });
  const content = $id("bible-content");
  let seed = 7;
  const next = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  for (let round = 0; round < 60; round++) {
    const rows = 9 + (round % 16);
    const lines = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [i + 1, 1 + next(6)]));
    pages({ rows, lines });
    layoutBook({ show: "verse" });
    for (const el of content.children) {
      const parts = el.getClientRects();
      const at = `round ${round}, ${rows} lines a page, ${el.className} ${el.dataset.verse}`;
      if (el.classList.contains("verse") && parts.length > 1) assert(parts[parts.length - 1].height > 1.5 * LINE, `${at}: a lone line`);
      if (el.classList.contains("vtitles")) eq(parts[0].left, el.nextElementSibling.getClientRects()[0].left, `${at}: title and verse apart`);
    }
  }
}, OPTS);

// —— Turning ——

scenario("→ and ← turn the page and leave the chosen verse alone", () => {
  openBook({ chapters: G5 });
  const mark = H.calls.length;
  const e = key("ArrowRight");
  assert(e.defaultPrevented, "the key is taken");
  eq([bookView.page, state.verse, state.chapter], [2, 1, 5], "second spread, verse 1 still chosen");
  key("ArrowLeft");
  key(" ");
  key(" ", { shiftKey: true });
  key("PageDown");
  eq(bookView.page, 2, "space and page keys too");
  eq(callsSince(mark, "get_bible_chapter").length, 0, "nothing is loaded again");
}, OPTS);

scenario("Past the last page comes the next chapter; back from there, the last page of this one", () => {
  openBook({ nav: [48, 5, 22], chapters: G5 });
  key("ArrowRight");
  eq([state.book, state.chapter, state.verse, bookView.page], [48, 6, 1, 0], "Gálatas 6:1");
  key("ArrowLeft");
  eq([state.book, state.chapter, state.verse, bookView.page], [48, 5, 26, 2], "Gálatas 5, its last page");
}, OPTS);

scenario("Going back opens the last page even when the last verse starts pages before it", () => {
  openBook({ nav: [48, 6, 1], chapters: { "48:5": chapter(48, 5, 9) }, layout: { rows: 20, lines: { 9: 45 } } });
  key("ArrowLeft");
  const v9 = bookView.spans.find((s) => s.verse === 9);
  assert(v9.to - v9.from >= 2, "precondition: verse 9 runs over several pages");
  eq([state.chapter, bookView.page], [5, spreadOf(v9.to, 2)], "the end of the chapter, not where verse 9 starts");
}, OPTS);

scenario("Two quick presses at the end of a chapter open the next one, not the one after it", () => {
  openBook({ nav: [48, 5, 22], chapters: G5 });
  for (let i = 0; i < 2; i++) dispatch(document.body, makeEvent("keydown", { key: "ArrowRight" }));
  settle();
  eq([state.book, state.chapter, bookView.page], [48, 6, 0], "Gálatas 6");
}, OPTS);

scenario("Two quick presses back open the chapter before at its end, like one", () => {
  openBook({ nav: [48, 6, 1], chapters: { "48:5": chapter(48, 5, 9) }, layout: { rows: 20, lines: { 9: 45 } } });
  for (let i = 0; i < 2; i++) dispatch(document.body, makeEvent("keydown", { key: "ArrowLeft" }));
  settle();
  const v9 = bookView.spans.find((s) => s.verse === 9);
  eq([state.chapter, bookView.page], [5, spreadOf(v9.to, 2)], "the last page of Gálatas 5");
}, OPTS);

scenario("Another chapter picked while the one before is on its way opens at its beginning", () => {
  const long = chapter(19, 119, 60);
  const start = () => {
    openBook({ nav: [48, 5, 1], chapters: { ...G5, "19:119": long, "48:4": chapter(48, 4, 40) } });
    dispatch(document.body, makeEvent("keydown", { key: "ArrowLeft" }));
  };
  start(); // the verse count of Gálatas 4 has not come yet
  goTo(19, 119, 1);
  settle();
  eq([state.book, state.chapter, state.verse, bookView.page], [19, 119, 1, 0], "the one that was picked, at its first page");
}, OPTS);

scenario("While a chapter is on its way, a page turn does not use the pages of the one before", () => {
  openBook({ nav: [48, 6, 1], chapters: G5 }); // one spread: → would open the chapter after
  eq([bookView.pages, bookView.cols], [1, 2], "precondition");
  const text = (e) => e.cmd === "get_bible_chapter";
  H.delivery = "hold";
  goTo(48, 5, 1);
  settleHolding(text);
  eq($$("#bible-content .verse").length, 0, "precondition: loading");
  const before = heads();
  dispatch(document.body, makeEvent("keydown", { key: "ArrowRight" }));
  settleHolding(text);
  eq([state.book, state.chapter, heads()], [48, 5, before], "nothing moves");
  release();
  H.delivery = "fifo";
  settle();
  eq([state.chapter, page(), $$("#bible-content .verse").length], [5, "book", 26], "and the chapter picked opens");
}, OPTS);

scenario("Another chapter picked while the text of the one before is on its way opens at its beginning", () => {
  openBook({ nav: [48, 5, 1], chapters: { ...G5, "19:119": chapter(19, 119, 60), "48:4": chapter(48, 4, 40) } });
  const late = (e) => e.cmd === "get_bible_chapter" && e.args.chapter === 4;
  H.delivery = "hold";
  dispatch(document.body, makeEvent("keydown", { key: "ArrowLeft" }));
  settleHolding(late);
  assert(H.pending.some(late), "precondition: Gálatas 4 was asked for and is not here yet");
  goTo(19, 119, 1);
  settleHolding(late);
  const open = () => [state.book, state.chapter, bookView.pages > 2, bookView.page];
  eq(open(), [19, 119, true, 0], "its first page, not its last");
  release();
  H.delivery = "fifo";
  settle();
  eq(open(), [19, 119, true, 0], "Gálatas 4 comes too late to change anything");
}, OPTS);

scenario("A page turn whose chapter cannot be read leaves nothing behind", () => {
  openBook({ nav: [48, 5, 1], chapters: { ...G5, "48:4": chapter(48, 4, 40) } });
  const reply = H.overrides.get_bible_chapter;
  H.overrides.get_bible_chapter = () => ({ err: "database disk image is malformed" });
  key("ArrowLeft");
  eq([state.chapter, page()], [4, "scroll"], "the error is shown");
  H.overrides.get_bible_chapter = reply;
  goTo(48, 4, 1);
  settle();
  eq([page(), bookView.pages > 2, bookView.page], ["book", true, 0], "picked again, it opens at its beginning");
  key("ArrowRight");
  eq(bookView.page, 2, "and pages turn");
}, OPTS);

scenario("Génesis 1 has no page before and Apocalipsis 22 none after", () => {
  openBook({ nav: [1, 1, 1] });
  assert($id("btn-page-prev").disabled && !$id("btn-page-next").disabled, "Génesis 1");
  key("ArrowLeft");
  eq([state.book, state.chapter, bookView.page], [1, 1, 0], "← does nothing");
  goTo(66, 22, 6);
  settle();
  assert($id("btn-page-next").disabled && !$id("btn-page-prev").disabled, "Apocalipsis 22");
  eq($id("book-percent").textContent, "100%", "read");
  key("ArrowRight");
  eq([state.book, state.chapter], [66, 22], "→ does nothing");
}, OPTS);

scenario("Keys are not taken while typing, with ⌘, or with a panel open", () => {
  openBook({ chapters: G5 });
  key("ArrowRight", {}, $id("notes-side"));
  eq(bookView.page, 0, "typing a note");
  assert(!key("ArrowRight", { metaKey: true }).defaultPrevented, "⌘→ is left to the system");
  assert(!key("ArrowRight", { shiftKey: true }).defaultPrevented, "⇧→ too: it stretches a selection");
  eq(bookView.page, 0, "and turns nothing");
  assert(!key(" ", {}, $id("btn-crossrefs")).defaultPrevented, "space presses the focused button");
  clickEl($id("btn-theme"));
  key("ArrowRight");
  eq(bookView.page, 0, "panel open");
  key("Escape");
  key("ArrowRight");
  eq(bookView.page, 2, "closed: it turns again");
}, OPTS);

scenario("A right-click menu does not stay over another page", () => {
  openBook({ chapters: G5 });
  contextMenu($id("bible-content").querySelector(".verse"));
  assert(!$id("ctx-menu").classList.contains("hidden"), "precondition: open");
  key("ArrowRight");
  eq([bookView.page, $id("ctx-menu").classList.contains("hidden")], [2, true], "turned, menu closed");
}, OPTS);

const wheel = (deltaX, deltaY = 0, o = {}) => {
  const e = makeEvent("wheel", { deltaX, deltaY, ...o });
  dispatch($id("book-stage"), e);
  drainMicrotasks();
  advance(12);
  return e;
};

scenario("A second swipe over the glide of the first turns again", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (const d of [14, 40, 44, 30, 20, 12, 8]) wheel(d);
  eq(bookView.page, 2, "one");
  for (const d of [30, 48, 40, 20, 9, 2]) wheel(d);
  eq(bookView.page, 4, "two");
}, OPTS);

scenario("A quick flick that is still speeding up when the page turns is one swipe", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (const d of [5, 35, 70, 96, 104, 90, 71, 55, 42, 31, 22, 15, 9, 5, 3, 2, 1, 1]) wheel(d);
  eq(bookView.page, 2, "one page");
}, OPTS);

scenario("A swipe back over the glide of the one before turns back", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (const d of [14, 40, 44, 30, 20]) wheel(d);
  eq(bookView.page, 2, "on");
  for (const d of [-2, -5, -9, -11, -10, -8, -4]) wheel(d);
  eq(bookView.page, 0, "and back, gently");
}, OPTS);

scenario("A swipe that drifts to one side is still one swipe, in its main direction", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (const [x, y] of [[0, -1], [9, -7], [22, -24], [40, -35], [36, -38], [25, -27], [14, -12], [6, -7], [2, -3]]) wheel(x, y);
  eq(bookView.page, 2, "to the right, though some of its steps went up more than right");
}, OPTS);

scenario("One odd step inside a swipe is part of it: no second page", () => {
  const glide = [36, 34, 30, 26, 21, 16, 12, 9, 6, 4, 3, 2, 1, 1];
  const swipes = {
    "a short step": [5, 15, 30, 42, 40, 10, 38, ...glide],
    "a step the other way": [5, 15, 30, 42, 40, -3, 38, ...glide],
    "three steps that arrived as one": [5, 15, 30, 42, 40, 38, 36, 30, 21, 16, 13, 33, 8, 7, 5, 4, 2, 1],
    "a slow start that hesitates": [6, 7, 8, 6, 5, 6, 3, 9, 14, 22, 30, 34, ...glide],
  };
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (const [what, steps] of Object.entries(swipes)) {
    layoutBook({ show: "verse" });
    advance(200);
    for (const d of steps) wheel(d);
    eq(bookView.page, 2, what);
  }
  // Down, then to the right: a curve is one swipe too
  layoutBook({ show: "verse" });
  advance(200);
  for (const [x, y] of [[0, 12], [1, 14], [3, 16], [20, -3], [30, -3], [38, -3], [30, -2], [20, -1], [9, 0], [3, 0]]) wheel(x, y);
  eq(bookView.page, 2, "a curve");
}, OPTS);

scenario("Resting fingers are no swipe, whether they creep back or push on a little", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (const d of [5, 15, 30, 42, 40, 20, 8, 3, ...Array(30).fill(-1), ...Array(12).fill(-2)]) wheel(d);
  eq(bookView.page, 2, "creeping back");
  layoutBook({ show: "verse" });
  advance(200);
  for (const d of [5, 15, 30, 42, 40, 30, 20, 10, 4, 2, 2, 6, 7, 7, 6, 6, 5, 5, 3, 1]) wheel(d);
  eq(bookView.page, 2, "a push of a few pixels at the end");
  layoutBook({ show: "verse" });
  advance(200);
  for (const d of [20, 16, 14, 14, 30, 34, 40, 38, 30, 22, 14, 8, 4, 2, 1]) wheel(d);
  eq(bookView.page, 2, "a swipe that slackens a little just after the page turned");
}, OPTS);

scenario("Two gentle swipes turn two pages, though the first is still gliding", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  const gentle = [1, 2, 4, 6, 8, 9, 10, 10, 9, 8];
  for (const d of [...gentle, 7, 6, 5, 4, 3, 3, 2, 2]) wheel(d);
  eq(bookView.page, 2, "one");
  for (const d of [...gentle, 7, 5, 3, 2, 1]) wheel(d);
  eq(bookView.page, 4, "two");
}, OPTS);

scenario("A pinch is left to the system", () => {
  openBook({ chapters: G5 });
  for (const d of [30, 40, 50]) assert(!wheel(0, d, { ctrlKey: true }).defaultPrevented, "not taken");
  eq(bookView.page, 0, "and turns nothing");
}, OPTS);

scenario("Mouse wheel: one notch, one page, however slowly it is moved", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  const notch = 4.000244140625; // what WebKit sends for the slowest one
  for (const [d, to] of [[notch, 2], [notch, 4], [-notch, 2]]) {
    wheel(0, d);
    advance(250);
    eq(bookView.page, to, `notch of ${d}`);
  }
  for (const d of [notch, 11.99951171875, 40, 40, 20.0006103515625]) wheel(0, d);
  eq(bookView.page, 4, "a quick spin is one swipe");
}, OPTS);

scenario("One swipe turns one page: the glide after it counts for nothing", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  eq(bookView.pages, 7, "precondition");
  assert(wheel(4).defaultPrevented, "the page does not scroll under it");
  for (const d of [14, 30, 44, 40, 33, 25, 18, 11, 6, 3, 1]) wheel(d);
  eq(bookView.page, 2, "one turn");
  advance(200);
  for (const d of [8, 25, 40, 30, 12, 4, 1]) wheel(0, d);
  eq(bookView.page, 4, "a downward swipe reads on too");
  advance(200);
  for (const d of [-8, -25, -40, -30, -12, -4, -1]) wheel(d);
  eq(bookView.page, 2, "and back");
  advance(200);
  for (const d of [1, 2, -1, 1, 2]) wheel(d);
  eq(bookView.page, 2, "resting fingers turn nothing");
  advance(200);
  for (const d of [9, 30, ...Array.from({ length: 50 }, (_, i) => 44 - Math.floor(i * 0.85))]) wheel(d);
  eq(bookView.page, 4, "a long glide (0.6 s) is one page as well");
}, OPTS);

// —— Keeping the place ——

scenario("Another size or width keeps the verse being read on screen", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  key("ArrowRight");
  const first = versesInView()[0].verse;
  assert(first > 1, "reading further on than the chosen verse");
  pages({ width: 1082, rows: 10 }); // bigger letters: half the lines
  applyReadSize(20);
  settle();
  assert(versesInView().some((s) => s.verse === first), `verse ${first} is still in view`);
  $id("book-stage").clientWidth = 560;
  relayoutBook();
  settle();
  eq(bookView.cols, 1, "one page in a narrow pane");
  assert(versesInView().some((s) => s.verse === first), "still in view");
  eq(state.verse, 1, "the chosen verse has not changed");
}, OPTS);

scenario("The place is the chosen verse while it is in view, then the page's own", () => {
  openBook({ nav: [48, 5, 15], chapters: { "48:5": chapter(48, 5, 60) } });
  eq([bookView.page, bookView.spans.find((s) => s.verse === 15).from], [0, 1], "verse 15 is on the second page");
  $id("book-stage").clientWidth = 560; // one page at a time
  relayoutBook();
  settle();
  eq(bookView.page, 1, "the page of verse 15, not the first");
  key("ArrowRight");
  key("ArrowRight");
  const first = versesInView()[0].verse;
  pages({ width: 560, rows: 12 });
  relayoutBook();
  settle();
  assert(versesInView().some((s) => s.verse === first), `after a turn, verse ${first} counts and not 15`);
}, OPTS);

scenario("From one page to two, and back to one, the verse being read stays on screen", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) }, layout: { width: 560 } });
  const lay = (width, rows) => {
    pages({ width, rows });
    relayoutBook();
    settle();
  };
  for (const rows of [15, 17, 19, 21, 24]) {
    for (let p = 1; p < 6; p++) {
      lay(560, 20);
      showPage(p);
      bookView.place = 0; // a page just turned to
      const reading = verseInView();
      lay(1082, rows);
      eq(bookView.cols, 2, "two pages");
      assert(versesInView().some((s) => s.verse === reading), `page ${p}, ${rows} lines: verse ${reading} is on the two pages`);
      lay(560, 20);
      assert(versesInView().some((s) => s.verse === reading), `page ${p}, ${rows} lines: and on the one`);
    }
  }
}, OPTS);

scenario("A verse chosen by its number is the place from then on", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  key("ArrowRight");
  pages({ rows: 18 });
  relayoutBook(); // the page's own verse is the place now
  settle();
  const chosen = versesInView().at(-1).verse;
  clickEl($id("bible-content").querySelector(`.verse[data-verse="${chosen}"] .verse-num`));
  settle();
  eq(state.verse, chosen, "precondition: chosen");
  for (const rows of [9, 14, 8, 20]) {
    pages({ rows });
    relayoutBook();
    settle();
    assert(versesInView().some((s) => s.verse === chosen), `${rows} lines a page: verse ${chosen} is in view`);
  }
}, OPTS);

scenario("A verse that runs over the end of a page does not pull the book back", () => {
  // Verse 18 ends the first two pages and goes on in the third
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 40) }, layout: { lines: { 18: 6 } } });
  const v18 = bookView.spans.find((s) => s.verse === 18);
  eq([v18.from, v18.to], [1, 2], "precondition");
  key("ArrowRight");
  eq(bookView.page, 2, "reading its end");
  state.verse = 18; // chosen there
  relayoutBook();
  settle();
  eq(bookView.page, 2, "the same page after a new layout");
}, OPTS);

const pageOfFirstNumber = () => $id("bible-content").querySelector(".verse-num").getBoundingClientRect().left / bookView.pitch;

scenario("Letters so large that verse 1 starts on the second page: the chapter still opens at its beginning", () => {
  openBook({ chapters: G5, layout: { width: 560, rows: 4 } });
  eq(pageOfFirstNumber(), 1, "precondition: its number is on the second page");
  eq(bookView.page, 0, "the opening");
  relayoutBook();
  settle();
  eq(bookView.page, 0, "also after a new layout");
}, OPTS);

const tab = (ws) => {
  clickEl($$(".ws-tab").find((t) => t.dataset.ws === ws));
  settle();
};

scenario("Back from another tab the open page stays; from another verse, its page opens", () => {
  openBook({ nav: [48, 5, 1], chapters: G5 });
  tab("comentario");
  eq(page(), "study", "a study tab is no book");
  state.verse = 22;
  tab("biblia");
  eq([page(), bookView.page], ["book", 2], "verse 22's page");
  key("ArrowLeft");
  tab("diccionario");
  tab("biblia");
  eq([state.verse, bookView.page], [22, 0], "only looked at another tab: where the reader was, though 22 is further on");
}, OPTS);

scenario("A word tapped in the end of a verse: back in Biblia, the same page", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 40) }, layout: { lines: { 18: 6 } } });
  key("ArrowRight");
  tab("diccionario");
  state.verse = 18; // the word's verse, begun on the page before
  tab("biblia");
  eq(bookView.page, 2, "not the page where verse 18 starts");
}, OPTS);

scenario("A chapter opened from another tab starts at its beginning", () => {
  openBook({ nav: [48, 5, 1], chapters: { ...G5, "45:8": chapter(45, 8, 39) } });
  key("ArrowRight");
  tab("comentario");
  goTo(45, 8, 1);
  settle();
  tab("biblia");
  eq([state.book, state.chapter, bookView.page], [45, 8, 0], "Romanos 8, first page");
}, OPTS);

/** The scrolling view with verse `first` at its top edge, 60 px a verse in a 600 px pane. */
function scrolledTo(first) {
  const content = $id("bible-content");
  const paged = Element.prototype.getBoundingClientRect;
  const rect = (top, height) => ({ left: 0, right: 600, width: 600, top, height, bottom: top + height });
  Element.prototype.getBoundingClientRect = function () {
    if (page() === "book") return paged.call(this);
    if (this === content) return rect(100, 600);
    return this.classList.contains("verse") ? rect(100 + (Number(this.dataset.verse) - first) * 60, 50) : paged.call(this);
  };
}
function scrolls() {
  const seen = [];
  Element.prototype.scrollIntoView = function (o) {
    if (this.classList.contains("verse")) seen.push([Number(this.dataset.verse), o.block]);
  };
  return seen;
}

scenario("«Libro» opens at the verse being read, and «Desplazamiento» goes back to it", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) }, storage: { "espada37.readView": "scroll" } });
  eq(page(), "scroll", "precondition");
  scrolledTo(45);
  const seen = scrolls();
  applyReadView("book");
  const at = bookView.page;
  assert(versesInView().some((s) => s.verse === 45), `verse 45 is on the open pages (${at})`);
  applyReadView("book");
  eq(bookView.page, at, "«Libro» pressed again moves nothing");
  applyReadView("scroll");
  eq(seen, [[45, "start"]], "back at the top of the pane, where it was");
  eq(state.verse, 1, "the chosen verse has not changed");
}, OPTS);

scenario("«Libro» to «Desplazamiento» and back without moving: the same page, also at a chapter's end", () => {
  openBook({ nav: [48, 5, 1], chapters: { "48:5": chapter(48, 5, 60) } });
  for (let i = 0; i < 3; i++) key("ArrowRight");
  const last = bookView.page;
  eq([last, versesInView()[0].verse > 50], [6, true], "precondition: the last page");
  scrolls();
  applyReadView("scroll");
  scrolledTo(38); // the text ends before that verse can reach the top of the pane
  applyReadView("book");
  eq(bookView.page, last, "the same page");
  applyReadView("scroll");
  state.verse = 20; // chosen meanwhile, without moving the text
  applyReadView("book");
  assert(versesInView().some((s) => s.verse === 20), "another verse chosen since: its page");
  state.verse = 1;
  applyReadView("scroll");
  $id("bible-content").scrollTop = 900;
  scrolledTo(50);
  applyReadView("book");
  assert(versesInView().some((s) => s.verse === 50), "scrolled since: the verse on screen");
}, OPTS);

/** How much the text has grown since size 17, by the size the page's styles are given. */
function growth() {
  const { style } = document.documentElement;
  style.setProperty ||= (name, value) => (style[name] = value);
  return ((parseFloat(style["--read-size"]) || 17) / 17) ** 2;
}
/**
 * The scrolling view with a layout of its own: the chapter's opening (120 px), then 60 px a verse in
 * a pane of 600; all of it grows with the letters, and with `wide()` for another font.
 */
function scrollingText(wide = () => 1) {
  growth();
  const content = $id("bible-content");
  const other = Element.prototype.getBoundingClientRect;
  const rect = (top, height) => ({ left: 0, right: 600, width: 600, top, height, bottom: top + height });
  let y = 0;
  Object.defineProperty(content, "scrollTop", { configurable: true, get: () => y, set: (v) => (y = Math.max(0, v)) });
  Element.prototype.getBoundingClientRect = function () {
    const k = growth() * wide();
    if (this === content) return rect(100, 600);
    if (this.classList.contains("verse")) return rect(100 - content.scrollTop + (120 + (Number(this.dataset.verse) - 1) * 60) * k, 50 * k);
    return other.call(this);
  };
  return content;
}
const G60 = { chapters: { "48:5": chapter(48, 5, 60) }, storage: { "espada37.readView": "scroll" } };

scenario("Another text size or font in «Desplazamiento»: what is being read stays where it is on screen", () => {
  openBook({ nav: [48, 5, 1], ...G60 });
  const root = document.documentElement;
  const content = scrollingText(() => (root.getAttribute("data-read-font") === "lexend" ? 1.3 : 1));
  const top = (v) => Math.round(content.querySelector(`.verse[data-verse="${v}"]`).getBoundingClientRect().top);
  content.scrollTop = 120 + 30 * 60 - 15; // the end of verse 30 at the top, then verse 31
  const steps = (verse, what) => {
    const y = top(verse);
    for (const size of [20, 28, 40, 13, 17]) {
      applyReadSize(size);
      eq(top(verse), y, `${what}, size ${size}`);
    }
    applyReadFont("lexend");
    eq(top(verse), y, `${what}, another font`);
    applyReadFont("system");
    eq(top(verse), y, `${what}, the font before`);
  };
  eq(verseOnScreen(), 31, "precondition: the first verse that starts there");
  steps(31, "reading on");
  state.verse = 35;
  eq(verseOnScreen(), 35, "precondition: the chosen one is on screen");
  steps(35, "a chosen verse");
}, OPTS);

scenario("At the top of a chapter another size leaves its opening in view, unless the chosen verse would go out", () => {
  openBook({ nav: [48, 5, 1], ...G60 });
  const content = scrollingText();
  for (const size of [20, 24, 28, 17]) {
    applyReadSize(size);
    eq(content.scrollTop, 0, `verse 1, size ${size}: the opening stays`);
  }
  state.verse = 8;
  applyReadSize(20);
  eq(content.scrollTop > 0, true, "verse 8 would have gone out at the bottom");
  const y = 100 + 120 + 7 * 60;
  eq(Math.round(content.querySelector('.verse[data-verse="8"]').getBoundingClientRect().top), y, "it stays where it was");
}, OPTS);

scenario("Another text size keeps the place in a long note too", () => {
  openBook({ nav: [48, 5, 1], ...G60 });
  const study = $id("study-content");
  study.innerHTML = '<div class="study-body">Una nota corta</div><div class="study-body">Una nota muy larga</div>';
  const [first, long] = study.querySelectorAll(".study-body");
  const other = Element.prototype.getBoundingClientRect;
  growth();
  Element.prototype.getBoundingClientRect = function () {
    const k = growth();
    const at = (top, height) => ({ left: 0, right: 600, width: 600, top, height, bottom: top + height });
    if (this === study) return at(80, 700);
    if (this === first) return at(120 - study.scrollTop, 200 * k); // under a line that says which module it is
    return this === long ? at(120 - study.scrollTop + 200 * k, 4000 * k) : other.call(this);
  };
  const read = () => (80 - long.getBoundingClientRect().top) / long.getBoundingClientRect().height;
  study.scrollTop = 1700;
  const before = read();
  for (const size of [24, 13, 32, 17]) {
    applyReadSize(size);
    lte(Math.abs(read() - before), 0.0005, `size ${size}: the same part of the note at the top`);
  }
  study.scrollTop = 0;
  for (const size of [24, 13]) {
    applyReadSize(size);
    eq(study.scrollTop, 0, `size ${size}: at its beginning it stays there`);
  }
}, OPTS);

scenario("Another text size in Léxico: under the word's card, the note's beginning stays where it is", () => {
  openBook({ nav: [48, 5, 1], ...G60 });
  const study = $id("study-content");
  study.innerHTML = '<div class="study-body">Una definición</div>';
  const note = study.querySelector(".study-body");
  const other = Element.prototype.getBoundingClientRect;
  growth();
  let tall = 2000;
  Element.prototype.getBoundingClientRect = function () {
    const k = growth();
    const at = (top, height) => ({ left: 0, right: 600, width: 600, top, height, bottom: top + height });
    if (this === study) return at(80, 500);
    return this === note ? at(80 - study.scrollTop + 330 * k ** 0.1, tall * k) : other.call(this); // the card above it hardly grows
  };
  const start = () => Math.round(note.getBoundingClientRect().top);
  for (tall of [2000, 0]) {
    study.scrollTop = 150;
    const y = start();
    for (const size of [14, 28, 40, 17]) {
      applyReadSize(size);
      eq(start(), y, `size ${size}, ${tall ? "a long definition" : "an empty one"}`);
    }
  }
  study.scrollTop = 0;
  applyReadSize(28);
  eq(study.scrollTop, 0, "at the very top the card stays whole");
}, OPTS);

scenario("Which verse is being read: the chosen one if it can be seen, else the first that starts there", () => {
  openBook({ nav: [48, 5, 1], ...G60 });
  const content = scrollingText();
  const at = (scroll, chosen) => {
    content.scrollTop = scroll;
    state.verse = chosen;
    return verseOnScreen();
  };
  const v30 = 120 + 29 * 60; // where verse 30 starts; it is 50 px high
  eq(at(v30, 1), 30, "verse 30 right at the top");
  eq(at(v30 + 20, 1), 31, "only its end: the next one");
  eq(at(v30 + 20, 30), 30, "its end, but it is the chosen one");
  eq(at(v30 + 45, 30), 31, "a sliver of 5 px does not count");
  eq(at(v30, 45), 30, "a chosen verse under the bottom edge does not count");
  const rects = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    const r = rects.call(this);
    const n = this.classList.contains("verse") ? Number(this.dataset.verse) : 0;
    return n === 30 ? { ...r, height: 900, bottom: r.top + 900 } : n > 30 ? { ...r, top: r.top + 850, bottom: r.bottom + 850 } : r;
  };
  eq(at(v30 + 300, 1), 30, "a long verse that fills the pane");
  eq(at(v30 + 400, 1), 30, "and with the next one starting far down");
}, OPTS);

scenario("The chosen verse on screen is the place that «Libro» and «Desplazamiento» keep", () => {
  openBook({ nav: [48, 5, 50], chapters: { "48:5": chapter(48, 5, 60) }, storage: { "espada37.readView": "scroll" } });
  scrolledTo(45);
  const seen = scrolls();
  applyBookLook("imprenta"); // a look opens the book too
  assert(versesInView().some((s) => s.verse === 50), "verse 50");
  applyReadView("scroll");
  eq(seen, [[50, "center"]], "and back to it");
}, OPTS);

scenario("Paralela, an error and an empty chapter are not laid out as a book", () => {
  openBook({ chapters: G5 });
  clickEl($$(".mode-btn").find((b) => b.dataset.mode === "paralela"));
  settle();
  eq(page(), "wide", "Paralela");
  clickEl($$(".mode-btn").find((b) => b.dataset.mode === "lectura"));
  settle();
  eq(page(), "book", "Lectura again");
  H.overrides.get_bible_chapter = () => ({ err: "database disk image is malformed" });
  goTo(48, 6, 1);
  settle();
  eq(page(), "scroll", "an error");
  H.overrides.get_bible_chapter = () => ({ ok: { ...chapter(48, 4, 0) } });
  goTo(48, 4, 1);
  settle();
  eq(page(), "scroll", "an empty chapter");
  H.overrides.get_bible_chapter = () => ({ ok: G5["48:5"] });
  goTo(48, 5, 1);
  settle();
  eq(page(), "book", "and the book comes back by itself");
}, OPTS);

scenario("No Bible chosen: the message is not left inside a book page", () => {
  openBook({ chapters: G5 });
  state.biblePath = "";
  reloadChapter();
  settle();
  includes($id("bible-content").textContent, "Seleccione una carpeta de módulos", "message");
  eq(page(), "scroll", "the pane");
}, OPTS);

// —— The chapter's page ——

scenario("The chapter opens with its book and number", () => {
  openBook({ chapters: G5 });
  const open = $id("bible-content").firstElementChild;
  eq([open.className, open.textContent, open.getAttribute("aria-label")], ["ch-open", "Gálatas5", "Gálatas 5"], "opening");
}, OPTS);

scenario("Footnote letters are raised marks, never a word to tap; other parentheses stay", () => {
  const c = chapter(48, 5, 9);
  Object.assign(c.verses[8], { html: "Una frase con su nota al final.(A)", plain: "Una frase con su nota al final.(A)" });
  openBook({ chapters: { "48:5": c } });
  const v9 = $id("bible-content").querySelector('.verse[data-verse="9"]');
  eq(v9.querySelector(".fn").textContent, "(A)", "shown");
  assert(!v9.querySelectorAll(".word").some((w) => /^\(?A\)?$/.test(w.textContent)), "not a word");
  eq(
    ["masa.(A)", "<em>matadero.</em>(B)", "Señor,(AB) que"].map(markNoteLetters),
    ['masa.<sup class="fn note">(A)</sup>', '<em>matadero.</em><sup class="fn note">(B)</sup>', 'Señor,<sup class="fn note">(AB)</sup> que'],
    "marks, also after italics (Romanos 8:36)"
  );
  eq(markNoteLetters("sirvan.(A) (B) Y"), 'sirvan.<sup class="fn note">(A)</sup> <sup class="fn note">(B)</sup> Y', "and a second one after a space (Génesis 27:29)");
  for (const s of ["(A) solo", "dijo (Amén)", "a los hijos(de Israel)", "Selah (a)", "<b>(A)</b> uno"]) eq(markNoteLetters(s), s, s);
}, OPTS);

scenario("A tap counts the footnote letters before it: the backend reads «(A)» as a word too", () => {
  // Like Génesis 31:13 in the RV1960: a note letter, and a real «a» further on
  const c = chapter(1, 31, 13);
  const text = "Primera parte del camino,(A) con su voto. Sigue por la orilla y vuelve a la casa del principio.";
  Object.assign(c.verses[12], { html: text, plain: text });
  openBook({ nav: [1, 31, 13], chapters: { "1:31": c } });
  const words = $id("bible-content").querySelector('.verse[data-verse="13"]').querySelectorAll(".word");
  eq(words.filter((w) => w.textContent.toLowerCase() === "a").length, 1, "one «a» to tap");
  eq(tapContext(words.find((w) => w.textContent === "a")).occurrence, 1, "the second «a» of the verse for the backend");
  eq(tapContext(words.find((w) => w.textContent === "voto")).occurrence, 0, "other words count as always");
}, OPTS);

scenario("Paralela: footnote letters are marks there too", () => {
  const c = chapter(48, 5, 9);
  Object.assign(c.verses[8], { html: "una nota al final.(A)", plain: "una nota al final.(A)" });
  openBook({ chapters: { "48:5": c } });
  clickEl($$(".mode-btn").find((b) => b.dataset.mode === "paralela"));
  settle();
  const cell = $id("bible-content").querySelector('td.verse[data-verse="9"]');
  eq([cell.querySelector(".fn").textContent, cell.querySelectorAll(".word").map((w) => w.textContent)], ["(A)", ["una", "nota", "al", "final"]], "marked, not a word");
}, OPTS);

scenario("The text lies over the verse number, so a short first word answers to its own tap", () => {
  const css = readFile(`${UI_DIR}/styles.v7.css`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
  includes(css, ".verse-body { position: relative; }", "WebKit takes the raised number's box over the first word");
}, OPTS);
