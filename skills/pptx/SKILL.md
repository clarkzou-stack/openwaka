---
name: pptx
description: "Use this skill any time a .pptx or .potx file is involved in any way — as input, output, or both. This includes: creating slide decks, pitch decks, or presentations; reading, parsing, or extracting text from any .pptx or .potx file (even if the extracted content will be used elsewhere, like in an email or summary); editing, modifying, or updating existing presentations; combining or splitting slide files; working with templates (.potx), layouts, speaker notes, or comments. Trigger whenever the user mentions \"deck,\" \"slides,\" \"presentation,\" or references a .pptx or .potx filename, regardless of what they plan to do with the content afterward. If a .pptx or .potx file needs to be opened, created, or touched, use this skill."
allowed-tools: bash send_file
license: Complete terms in LICENSE.txt
---

# PPTX creation, editing, and analysis

**OpenWaka workspace.** Use the script and reference paths relative to this loaded skill's directory. Resolve input and output paths against the current chat workspace. Work on a copy when editing a supplied file. Use the prepared Python 3 and Node.js tools in the sandbox. For broad "make a deck" requests with data already in the conversation, commit directly to a polished executive default (do not stall with a questionnaire — briefly mention in your reply that style or structure can be adjusted). Read `references/design-system.md` before designing a new deck. Reopen and visually inspect every finished slide at full 150 DPI resolution, then use `send_file` to return the `.pptx` in the originating chat.


A `.pptx` is a ZIP archive of XML files. Choose your approach by task:

| Task | Approach |
|---|---|
| **Create** a new deck | Read `references/design-system.md`, lock one palette + entity color map, write a `pptxgenjs` script (`LAYOUT_WIDE`, 4-layer card layout, `sharp` SVG cover/diagrams in the same palette, `addChart()` charts), then run `applyTheme` → `embed_chart_fallbacks.py` (rasterizes charts to crisp 300 DPI `<p:pic>` images for Slack Web/iOS & QuickLook compatibility while preserving alt text) → `validate.py` → 150 DPI slide-by-slide Visual QA + whole-deck color overview |
| **Edit** an existing deck, or build from a template | unpack → edit `ppt/slides/slideN.xml` → zip |
| **Read** content | `python scripts/slide_text.py deck.pptx` (one block per slide under `<!-- Slide number: N -->` markers); visual grid: `python scripts/thumbnail.py deck.pptx` |

## Scripts

Paths are relative to this skill's directory. Everything else is plain Python, `node`, or shell.

| Script | What it does |
|---|---|
| `scripts/slide_text.py deck.pptx` | Every slide's title, text, tables, chart data (including charts wrapped in `<mc:AlternateContent>`), picture alt text and speaker notes, as markdown. Reads `.potx` too |
| `scripts/thumbnail.py deck.pptx [prefix]` | Labeled grid of every slide, for picking template layouts. `.pptx` only. Pass `prefix` — it defaults to `thumbnails`, which overwrites the grids of any other deck done in the same directory |
| `scripts/add_slide.py unpacked/ slide2.xml [--after slideN.xml]` | Duplicate a slide (or a `slideLayoutN.xml`) with all the package bookkeeping. Also takes a `.pptx` directly with `-o out.pptx` |
| `scripts/clean.py unpacked/` | Delete slides, media, and rels no longer referenced. Run **after** `<p:sldIdLst>` is final |
| `scripts/apply_theme.js` | Node module: `const { applyTheme } = require("<this skill's directory>/scripts/apply_theme.js")`. `await applyTheme("deck.pptx", THEME)` after `pres.writeFile()` writes `THEME`'s colors, name, and East Asian (`eaHeadFontFace` / `eaBodyFontFace`, auto-defaulted to `Noto Sans CJK SC` for CJK decks) font slots into `theme1.xml` and `chart*.xml`. Also a CLI: `node scripts/apply_theme.js deck.pptx theme.json` |
| `scripts/embed_chart_fallbacks.py deck.pptx` | **Required whenever a new deck has `addChart()` charts.** Validates chart XML and theme palette compliance, isolates each `<c:chart>`, renders a crisp 300 DPI PNG via sandbox LibreOffice (with `Noto Sans CJK SC`), verifies the PNG is non-blank, writes chart title/series/values into `<p:pic>` alt text (`slide_text.py` stays readable), replaces `<p:graphicFrame>` with standard `<p:pic>`, and cleans up unreferenced chart/embedding parts so Slack Web, Slack iOS, macOS QuickLook, WPS, and PowerPoint all render identically. Pass `--keep-native-charts` (plus `validate.py --allow-native-charts`) **only** when the user explicitly requests PowerPoint-editable native charts |
| `scripts/office/validate.py deck.pptx [--original src.pptx]` | Schema, relationship, content-type, chart, Slack/QuickLook chart-rasterization compliance (rejecting unrasterized native `<c:chart>` and `<mc:AlternateContent>` chart wrappers on new decks unless `--allow-native-charts` is passed), palette compliance (flagging off-theme non-neutral colors on new decks), and slide checks; each failure names its fix. Pass `--original` for any template-derived deck — it baselines the schema checks against the template, so the template's own XSD errors don't read as yours |
| `scripts/office/soffice.py --headless --convert-to pdf deck.pptx` | LibreOffice wrapper — bare `soffice` hangs in this sandbox |

## Creating with pptxgenjs — gotchas

`pptxgenjs` is preinstalled — do not run `npm install` first; write the script and `require('pptxgenjs')` directly. Only if that require fails: `npm install pptxgenjs`. The model knows the API; these are the footguns:

- **Set `pres.layout = "LAYOUT_WIDE"` (13.333" × 7.5") before adding slides** for all new decks unless a template requires `LAYOUT_16x9` (10" × 5.625"). Coordinates past the edge are written, not clamped — the shape just isn't on the slide.
- **Hex colors: never `#`, never 8 digits.** `color: "FF0000"`. Both `"#FF0000"` and alpha baked into the hex (`"00000020"`) **corrupt the file**. For translucency: `transparency: 0-100` on fills and images, `opacity: 0.0-1.0` on shadows — each is silently ignored on the other.
- **pptxgenjs mutates option objects in place** (converts values to EMU on first use). Never share one `shadow`/options object across two `add*` calls — build a fresh object each time.
- **Shadow `offset` must be ≥ 0** — a negative offset corrupts the file. To cast a shadow upward, use `angle: 270` with a positive offset.
- **`letterSpacing` is silently ignored** — the real option is `charSpacing`.
- **Lists:** `bullet: true` on each item, never a literal `•` (renders double bullets). Set `breakLine: true` on every array item except the last. Space bulleted paragraphs with `paraSpaceAfter`, not `lineSpacing` (huge gaps).
- **One `new pptxgen()` per output file** — never reuse an instance.
- **`rectRadius` only works on `ROUNDED_RECTANGLE`**, not `RECTANGLE`.
- **Gradient fills aren't supported** — use a gradient image as the background instead.
- **Every `addText` call without a `placeholder` needs `isTextBox: true`** — without it the shape lacks `txBox="1"`, so screen readers announce the text as a "graphic" instead of a text box. No visual change.
- **Text boxes have built-in internal padding** — set `margin: 0` whenever text must align with a shape, line, or icon at the same x.
- **Speaker notes go in `slide.addNotes("...")`** (plain text, once per slide), never in a text box on the slide.
- **Standard charts use `addChart()` + automatic 300 DPI `<p:pic>` rasterization.** Author bar, column, line, area, doughnut, and combo charts with `addChart()` (or high-DPI SVG → `sharp` PNG), then **always run `python scripts/embed_chart_fallbacks.py deck.pptx`** after `applyTheme()`. Slack Web/iOS server-side preview skips `<mc:AlternateContent>` completely and drops CJK glyphs on bare native `<c:chart>` XML, while Apple QuickLook drops bare `pptxgenjs` charts; rasterizing charts to 300 DPI `<p:pic>` guarantees identical rendering across Slack Web/iOS, QuickLook, WPS, and PowerPoint while keeping all slide text, KPI cards, and tables natively editable (and preserving chart data in `<p:pic>` alt text). Use `--keep-native-charts` (and `validate.py --allow-native-charts`) **only** when the user explicitly asks for PowerPoint-editable native chart data, and note in your reply that Slack inline preview may show blank chart regions in native mode.
- **Custom diagrams & infographics use high-DPI SVG → `sharp` PNG (not crude `OVAL` + `LINE` primitives).** For proportional bubble comparisons, flowcharts, architecture maps, funnels, Sankey/chord diagrams, or atmospheric dark cover backgrounds, compose clean SVG at 2×–3× pixel resolution (`font-family="Noto Sans CJK SC, Arial, sans-serif"`), rasterize with `sharp`, and insert with `addImage({ data: "image/png;base64," + buf.toString("base64"), ..., altText })`. See `references/design-system.md`.
- **Default charts render bare** — no title, no data labels, dated palette. Set `showTitle` + `title`, `showValue: true` + `dataLabelPosition`, `chartColors: [...]` from your palette, and quiet the frame (`catAxisLabelColor`/`valAxisLabelColor`, `valGridLine: { color, size }`, `catGridLine: { style: "none" }`, `showLegend: false` for a single series).
- **On a stacked bar or column chart, `dataLabelPosition` must be `ctr`, `inEnd`, or `inBase`.** `outEnd` **corrupts the file**.
- **A combo series using `secondaryValAxis`/`secondaryCatAxis` needs both `valAxes` and `catAxes` on the chart options, two entries each.** Without them pptxgenjs writes axis *ids* it never declares, and PowerPoint **discards that chart** and reports the file as corrupt. Supplying only `valAxes` is not enough.
- **After `writeFile()`, run the full finalize pipeline in order:** `applyTheme("deck.pptx", THEME)` → `python scripts/embed_chart_fallbacks.py deck.pptx` → `python scripts/office/validate.py deck.pptx`. `embed_chart_fallbacks.py` checks chart XML and palette compliance before rasterizing each chart to a verified non-blank 300 DPI `<p:pic>`, and `validate.py` verifies schema, relationships, content types, palette, and cross-platform chart compliance. Fix failures in your generator, not by hand-editing packed XML.
- **Never reorder the children of `<p:presentation>`.** pptxgenjs writes `<p:notesMasterIdLst>` right after `<p:sldIdLst>` and points both masters at one theme part. PowerPoint reads that happily — move the element and the same deck becomes unopenable.
- **Icons:** render `react-icons` to SVG (`ReactDOMServer.renderToStaticMarkup`), rasterize with `sharp` at ≥256px, and insert via `addImage({ data: "image/png;base64," + buf.toString("base64") })` — the `image/png;base64,` prefix is required (`react-icons`, `react`, `react-dom`, and `sharp` are preinstalled — `npm install react-icons react react-dom sharp` only if a require fails).
- **`defineSlideMaster()` creates a slide *layout*, not a master** — one `slideLayoutN.xml` per call, under a single master you cannot change. Call them layouts when talking to the user.
- **`pres.company` and a `defineSlideMaster()` `title` are written into the XML unescaped** — an `&` in either (`"Harrow & Sons"`) leaves `docProps/app.xml` or the layout unparseable, and `validate.py` fails. Write `&amp;` there, and in the matching `masterName`. `title`, `subject`, `author`, section titles, `objectName`, notes and slide text are escaped for you.

### Structured decks

A deck built on a theme, layouts, placeholders and sections can be restyled in one place and edited in PowerPoint without fighting it. Build every new deck this way unless the user asks for a quick throwaway.

1. **Theme first:** `const THEME = { name, headFontFace, bodyFontFace, eaHeadFontFace, eaBodyFontFace, colors: { dk1, lt1, dk2, lt2, accent1 … accent6, hlink, folHlink } }`, colors in hex. `pres.theme` takes `{ headFontFace, bodyFontFace }`. For Chinese/CJK decks, set `eaHeadFontFace: "Noto Sans CJK SC"` and `eaBodyFontFace: "Noto Sans CJK SC"` (also auto-applied when CJK text is present). On chart text, give `*FontFace` options `"+mn-lt"` (`"+mj-lt"` for titles); `applyTheme()` automatically pairs them with East Asian `"+mn-ea"` / `"+mj-ea"`.
2. **`const C = pres.SchemeColor` for every color** — `C.text1`/`C.text2` are `dk1`/`dk2`, `C.background1`/`C.background2` are `lt1`/`lt2`. These take hex only, read from `THEME`: `valGridLine.color`, `catGridLine.color`, `shadow.color`, and on a one-series bar chart `invertedColors` or more than one `chartColors`. A scheme color there is written as `<a:srgbClr val="bg2"/>` without complaint, and being hex, these will not follow a later change of theme.
3. **Sections:** `pres.addSection({ title })` just before that section's first slide, then `sectionTitle` on every `addSlide`. A slide without one — or, when sections are all declared up front, a table's auto-paged continuation slides — lands in a stray "Default-N" section.
4. **One layout per slide frame** (`defineSlideMaster()`): title, section divider, title only, chart + commentary, table; dark and light variants if the design alternates. Text regions are named placeholders carrying position, size, weight and `color` — chart, image and table placeholders need a `color` too, or prompt text and arrays of runs come out hard-coded `000000`. Footer text, logo and `slideNumber` go on the layout, never on a slide.
5. **Fill by name:** `addSlide({ masterName, sectionTitle })`, then `addText("…", { placeholder: "title" })` with no position, size or color — the placeholder's own options win, and anything it doesn't set (italic, `align`, `fontFace`) still applies; style one run with `[{ text, options }]`. A misspelt `placeholder` or `masterName` fails silently (a stray text box at 0,0; the blank layout). Only `title`, `body` and `chart` placeholders fill by name alone: `addImage({ placeholder })` takes the placeholder's x and y but not its size (a 1" × 1" picture) — pass `w`/`h` too. `addTable({ placeholder })` takes its x and y only — always pass `w`; when it auto-pages it ignores the placeholder and runs off the slide, so also pass `x`, `y` and `autoPageSlideStartY` (same as `y`, or continuation pages are laid out from the top margin), give the layout a `margin` whose bottom clears the footer, and fill the continuation slides' titles through `slide.newAutoPagedSlides`.
6. **A layout is the frame, not the "layout" Design Ideas means.** Cards, icons, stat callouts and images are still composed slide by slide on top of it, in scheme colors, each with an `objectName` — every Design Idea applies, and most content slides sit on the title-only layout.
7. **Write, apply theme, rasterize charts, validate:** `await pres.writeFile({ fileName: "deck.pptx" })`, then `await applyTheme("deck.pptx", THEME)`, then `python scripts/embed_chart_fallbacks.py deck.pptx`, then `python scripts/office/validate.py deck.pptx`. Until `applyTheme()` runs, scheme colors resolve to Office's stock palette and East Asian font slots stay empty; until `embed_chart_fallbacks.py` runs, native charts appear blank in Apple QuickLook and broken/tofu-boxed in Slack Web/iOS preview.

## Editing existing decks and templates

Pick layouts first: `python scripts/thumbnail.py template.pptx template-thumbs` writes a labeled grid of every slide and prints the file(s) it created — `template-thumbs.jpg`, split into `template-thumbs-N.jpg` past 12 slides. **Always pass that second argument, named after the deck.** It defaults to `thumbnails`, so two decks thumbnailed in one directory silently overwrite each other's grids — the first deck's are simply gone (template analysis only — visual QA needs the full-resolution renders from [Converting to Images](#converting-to-images); it only accepts `.pptx`, so copy a `.potx` to a `.pptx` name first). Use it with `slide_text.py` to map each content section onto a template slide, and vary the layouts — don't put every section on the same title-and-bullets slide.

```bash
python3 -c "import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall('unpacked')" deck.pptx
python scripts/add_slide.py unpacked/ slide2.xml --after slide2.xml   # duplicate a slide (or slideLayoutN.xml); prints the new slide's path
# reorder / delete slides = edit <p:sldIdLst> in ppt/presentation.xml
python scripts/clean.py unpacked/                                     # after deletions: removes orphaned slides, media, rels
# edit slide content in ppt/slides/slideN.xml
(cd unpacked && rm -f ../out.pptx && zip -XrDy ../out.pptx .)         # zip from INSIDE the dir; rm first or deleted parts survive
python scripts/office/validate.py out.pptx --original deck.pptx
```

- **Do all structural work — add, delete, reorder — before editing any slide's content.** `add_slide.py` copies a slide file verbatim, so duplicating after you edit clones the edited content; and `clean.py` deletes any slide missing from `<p:sldIdLst>`, including one you just wrote.
- **Never copy a slide file by hand** — `add_slide.py` does every registration a new slide needs and reports what it made (`Created ppt/slides/slide17.xml from slide2.xml`). It also works directly on a file: `add_slide.py deck.pptx slide2.xml -o out.pptx` — **pass `-o`, or it rewrites the input deck in place.** A duplicated slide still *references* its source's chart/SmartArt/embedded-object parts rather than cloning them, so editing one slide's chart changes the other's.
- **If you use `python-pptx`**, three things it won't do: duplicate a slide (its only entry point is `add_slide(layout)`), preserve formatting through `text_frame.text = "..."` (that collapses the paragraph to a single unstyled run — assign `run.text` instead), or read the SVG/EMF most template art uses (`add_picture` raises `UnidentifiedImageError`).
- Legacy `.ppt` must be converted first: `python scripts/office/soffice.py --headless --convert-to pptx file.ppt`. `.potx` templates unpack and pack identically — keep the `.potx` extension on the output.
- To reuse a template icon or image, duplicate a slide or layout that already contains it.

When filling in a template:

- If you script an XML transform, parse with `defusedxml.minidom` — round-tripping OOXML through `xml.etree.ElementTree` rewrites namespace prefixes and corrupts the deck.
- **Template slots ≠ source items.** If the template shows 4 team members and you have 3, delete the 4th member's entire group (image + text boxes), not just its text — then check for orphaned visuals in QA.
- One `<a:p>` per list item — never concatenate items into a single paragraph. Copy the sibling `<a:pPr>` to preserve spacing, and put `b="1"` on the `<a:rPr>` of titles, section headers, and inline labels (`Status:`, `Owner:`).
- Let bullets inherit from the layout; only add `<a:buChar>`, `<a:buAutoNum>` (numbered), or `<a:buNone>` to override — never a literal `•` in the text.
- Text with leading or trailing spaces needs `xml:space="preserve"` on its `<a:t>`.

## Deck content and flow

- **One message per slide.** A deck goes theme by theme, message by message.
- **A common structure is the pyramid:** the main message up front, an executive summary that previews the sections, the sections themselves, then a conclusion, usually with next steps that act on the findings.
- **Match the structure to the size of the deck.** A short deck might not need an introduction and a conclusion; a long deck might need dividers between topics.
- **Build toward what the deck is for:** a decision, consensus, a celebration, resolving a disagreement, or opening a discussion.
- **Build for how it will be used.** A live deck gets narration and possibly discussion; a pre-read has to carry the whole narrative itself. An executive audience in a live meeting needs few words and highly visual slides. Detailed, word-heavy slides are sometimes right for subject-matter experts or for a deck read offline. Analytical reports lean on charts and tables.
- **Size a live deck to the talk:** about 1.5 to 2 minutes per slide, with time left for questions if there will be any.

## Design Ideas

**Don't create boring, flat-white slides.** Read `references/design-system.md` for the full 4-layer layout skeleton (`LAYOUT_WIDE` 13.333" × 7.5", tinted canvas + elevated white cards + crisp Kicker/Action Title/Takeaway header + source footer), 5 curated studio palettes, `sharp` atmospheric cover background helper, and SVG+`sharp` high-craft diagram recipes.

### Before Starting

- **Pick ONE palette from `references/design-system.md` (single source of truth)**: Use one of the 5 curated palettes (default **Executive Cobalt** for finance/market/executive decks) and commit all 12 slots to `THEME.colors`. Never invent ad-hoc chromatic colors outside the chosen theme — `validate.py` enforces this across all slides and charts.
- **4-layer depth over flat white voids**: Use a subtly tinted content canvas (`#F4F6FA` / `#F7F5F0` / `#F3F5FB`) with elevated `#FFFFFF` opaque `RECTANGLE` cards (`1pt` hairline border + subtle outer shadow) so every chart, KPI, and callout sits in an intentional frame. Use dark atmospheric `sharp`-rendered gradient backgrounds for Cover, Section Divider, and Closing slides.
- **Dominance over equality & Entity Color Lock**: One primary color (`accent1` + its lighter tonal step `accent2`) dominates 60–70% of chromatic weight, paired with neutrals and at most ONE contrast hue (`accent4`) for the primary comparison counterpart. Declare an entity-to-color map before Slide 1 (e.g., Entity A = `accent1`, Entity B = `accent4`, Entity C = `accent2`) and never reassign an entity's color on later slides or inside SVG diagrams.
- **Every slide needs a visual anchor**: A publication-styled chart (`addChart()` + `embed_chart_fallbacks.py` 300 DPI `<p:pic>` rasterization), a custom 2×–3× SVG+`sharp` infographic/diagram (drawn strictly from the same `THEME.colors` + neutrals), or bold hero KPI cards — never plain text bullets or bare primitive circles floating on blank white.
- **Commit to a visual motif**: Repeat consistent card elevation, crisp opaque `RECTANGLE` containers (avoid native `ROUNDED_RECTANGLE` / `OVAL` / semi-transparent fill shapes — Apple QuickLook can bleed them across slides; put decorative rounded/translucent surfaces in 2× `SVG + sharp` backgrounds instead), kicker labels, and icon styling across every slide. **Do not use a color bar or accent stripe as your motif** (see Avoid list).

### Color Palettes

Use `references/design-system.md` (Section 2 & 2.1) as the **only** palette and color-governance specification — do not mix external or ad-hoc color lists. Every deck uses one declared `THEME.colors` palette (at most two chromatic hue families: Primary + Single Contrast, plus neutrals) applied identically across slides, charts, and `sharp`-rendered SVG graphics.

### For Each Slide

**Every slide needs a visual element** — image, chart, icon, or shape. Text-only slides are forgettable.

**Layout options:**
- Two-column (text left, illustration on right)
- Icon + text rows (icon in colored circle, bold header, description below)
- 2x2 or 2x3 grid (image on one side, grid of content blocks on other)
- Half-bleed image (full left or right side) with content overlay

**Data display:**
- Large stat callouts (big numbers 60-72pt with small labels below)
- Comparison columns (before/after, pros/cons, side-by-side options)
- Timeline or process flow (numbered steps, arrows)

**Visual polish:**
- Icons in small colored circles next to section headers
- Italic accent text for key stats or taglines

### Typography

**Font names you write into the .pptx are rendered by the user's PowerPoint, not by this environment.** Your visual QA renders via LibreOffice, which substitutes fonts it doesn't have — and for some fonts the substitute has different widths, so your QA preview can show text overflow (or fit) that the real deck won't have. To keep your QA trustworthy:

- **Safe Latin fonts** (render true-to-width in QA *and* ship with Office): **Arial, Calibri, Cambria, Times New Roman, Courier New, Bookman Old Style, Century Schoolbook**. Use these for Latin body text and anything where fit matters.
- **Chinese / CJK decks (required):** Always set `eaHeadFontFace: "Noto Sans CJK SC"` and `eaBodyFontFace: "Noto Sans CJK SC"` in `THEME` (written into `theme1.xml` and mirrored onto chart runs as `+mn-ea`/`+mj-ea` by `applyTheme()`). In custom SVG diagrams rasterized via `sharp`, use `font-family="Noto Sans CJK SC, Arial, sans-serif"`. Never leave a Chinese deck on bare `Arial` with empty East Asian font slots.
- **Headers with personality at zero QA risk**: pair a safe-list serif header (Cambria, Bookman Old Style, Century Schoolbook) with a safe-list sans body (Calibri or Arial). You get visual contrast without giving up reliable overflow checks.
- **If the user asks for a font outside the safe list** (e.g. Georgia or Trebuchet MS): use it where the user asked, but size those containers with extra slack (~10%) and don't trust QA text-fit on those elements — the preview of that font is approximate. If the user hasn't specified, prefer safe-list fonts for body text.
- **QA-unreliable fonts** (substitute has different widths — overflow checks can be wrong): Georgia, Trebuchet MS, Impact, Arial Black, Garamond, Consolas, Palatino Linotype. Calibri Light substitution varies by environment; treat as QA-unreliable. Fine for titles/accents with slack; don't trust QA text-fit on these.
- **Never default to Aptos** — Office's post-2023 default has no metric-compatible substitute here *and* is missing from older Office installs, so it's unreliable on both ends.

| Element | Size |
|---------|------|
| Slide title | 36-44pt bold |
| Section header | 20-24pt bold |
| Body text | 14-16pt |
| Captions | 10-12pt muted |

### Spacing

- 0.5" minimum margins
- 0.3-0.5" between content blocks
- Leave breathing room—don't fill every inch

### Avoid (Common Mistakes)

- **Don't repeat the same layout** — vary columns, cards, and callouts across slides
- **Don't end a slide title with a period**
- **Don't let titles drift between slides of the same type** — content slides with the title at the top put it at the same position, font, size, and alignment on every slide; a different slide type (a section divider with the title mid-slide) can place it differently
- **Don't change how chart labels look from chart to chart** — axis and data labels use the same color, font, and size on every chart in the deck; vary one only where a chart needs it (a second axis, a highlighted series, a label sitting on a dark bar)
- **Don't center body text** — left-align paragraphs and lists; center only titles
- **Don't skimp on size contrast** — titles need 36pt+ to stand out from 14-16pt body
- **Don't drift off-palette or reassign entity colors** — pick one palette from `references/design-system.md`, lock each entity's color across all slides and SVG diagrams, and never introduce ad-hoc third/fourth saturated hues
- **Don't mix spacing randomly** — choose 0.3" or 0.5" gaps and use consistently
- **Don't style one slide and leave the rest plain** — commit fully or keep it simple throughout
- **Don't create text-only slides** — add images, icons, charts, or visual elements; avoid plain title + bullets
- **Don't forget text box padding** — when aligning lines or shapes with text edges, set `margin: 0` on the text box or offset the shape to account for padding
- **Don't use low-contrast elements** — icons AND text need strong contrast against the background; avoid light text on light backgrounds or dark text on dark backgrounds
- **NEVER use accent lines under titles** — these are a hallmark of AI-generated slides; use whitespace or background color instead
- **NEVER add decorative color bars or accent stripes** — this includes: header/footer bars spanning the slide width, vertical sidebar stripes down one edge of the slide, thin accent stripes along one edge of a card or content block, and "single-side borders" on rectangles. These read as AI-generated filler. If you want to set a card apart, use a subtle background tint, a drop shadow, or an icon — not an edge stripe.
- **Don't default to cream/beige backgrounds** — when no background is specified, use white (`FFFFFF`) or the user's brand palette; avoid warm-neutral defaults like `F5F5DC`, `FAF0E6`, `FAEBD7`, `FFF8E1`
- **Don't ship text that overflows its shape** — if text doesn't fit, reduce font size, split across slides, or enlarge the container; never leave content cut off or spilling past bounds. **Don't shrink below the sizes in the Typography table** (body text 14pt, captions 10pt) in a deck you create — once you reach that floor, cut words, enlarge the container, or split the slide instead; when editing an existing deck or template, match its sizes

## QA (Required)

Your first render usually has a few real issues — overlaps, overflow, misalignment. Find and fix those, re-render only the slides you changed, and stop.

### Content QA (required)

```bash
python scripts/slide_text.py output.pptx
```

Check for missing content, typos, wrong order.

**When using templates, check for leftover placeholder text:**

```bash
python scripts/slide_text.py output.pptx | grep -iE "\bx{3,}\b|lorem|ipsum|\bTODO|\[insert|this.*(page|slide).*layout"
```

If grep returns results, fix them before declaring success.

### File QA (required)

```bash
python scripts/office/validate.py output.pptx                      # built from scratch
python scripts/office/validate.py output.pptx --original src.pptx  # built from a template
```

**If the deck came from a template, always pass `--original`.** A template may itself
contain parts the XSD rejects, so a bare run can report failures you never caused — and
a genuine regression can hide among them. `--original` baselines
the schema and slide checks against the template, suppressing errors it already had.
The structural checks — relationships, content types, charts — ignore `--original` and
report template-inherited problems either way, so read those on their own merits.

pptxgenjs emits chart XML PowerPoint refuses to open, and every other tool
accepts: python-pptx opens those decks, LibreOffice renders them, the XSD
passes them. Every failure names its fix. Fix it in the generator and rebuild.

**A pass is not proof of a valid file:** `validate.py` does not catch everything PowerPoint repairs (a chart element repeated past its limit passes); when you delete an animated shape from a template slide, delete the slide's `<p:timing>` element too (its animations go with it), or PowerPoint offers to repair the deck.

### Visual QA (required — full 150 DPI slide-by-slide + whole-deck color overview)

1. **Full-resolution slide-by-slide inspection (mandatory)**: Convert the slides to images at **150 DPI** (see [Converting to Images](#converting-to-images)) and inspect **every single slide individually** with `read_file`. **NEVER lower `pdftoppm` below `-r 150` (e.g. `-r 70` is forbidden), and NEVER replace individual 150 DPI slide checks with a thumbnail grid** — low-res collages hide clipping, ugly spacing, and missing CJK glyphs.
2. **Whole-deck color consistency sweep (mandatory after individual checks)**: Run `python scripts/thumbnail.py output.pptx qa-overview` and inspect `qa-overview*.jpg` with `read_file` specifically to verify that every slide — including rasterized SVG infographics — shares one unified color system from Slide 1 to the closing slide (no mid-deck theme shift, no stray off-palette hues, and consistent entity color mapping).

Check BOTH **defects** and **visual craft**:
- **Text overflow, clipping, or missing CJK glyphs — check this first.** It is the most common defect and always user-visible.
- Overlapping elements (text through shapes, lines through words, stacked elements, chart labels colliding)
- Source citations or footers colliding with content above
- Elements too close (< 0.25" gaps) or cards/sections nearly touching
- **Flat, empty, or amateurish slides:** large sterile white voids, bare primitive shapes floating without card framing, repetitive identical layouts on consecutive slides, weak title-to-body contrast, or wall-of-text paragraphs. If a slide looks like a rough wire-frame rather than an executive presentation, redesign and re-render it before sending.
- Insufficient margin from slide edges (< 0.5")
- Columns or similar elements not aligned consistently
- Low-contrast text or icons (e.g., light gray text on light background, dark icon on dark card)
- Titles drifting between slides of the same type, or chart label styles changing arbitrarily from chart to chart
- A word or number broken awkwardly across two lines ("26" on one line, "M" on the next)
- Leftover placeholder content

## Converting to Images

Convert presentations to individual full-resolution slide images for visual inspection (do **not** reduce `-r 150` or combine slides into a montage):

```bash
python scripts/office/soffice.py --headless --convert-to pdf output.pptx
rm -f slide-*.jpg
pdftoppm -jpeg -r 150 output.pdf slide
ls -1 "$PWD"/slide-*.jpg
```

**Pass every absolute path printed above individually to `read_file`.** The `rm` clears stale images from prior runs. `pdftoppm` zero-pads based on page count: `slide-1.jpg` for decks under 10 pages, `slide-01.jpg` for 10-99, `slide-001.jpg` for 100+.

**After fixes, rerun `node build.js` (or `embed_chart_fallbacks.py`), `validate.py`, and all four commands above** — the PDF must be regenerated from the finalized `.pptx` before `pdftoppm` can reflect your changes (when using opt-in `--keep-native-charts`, pass `--keep-native-charts --refresh` and `validate.py --allow-native-charts`).

## Dependencies

`pptxgenjs` (npm, preinstalled — install only if `require('pptxgenjs')` fails) · `python-pptx`, `Pillow`, `defusedxml`, `lxml` (pip — slide_text, thumbnail, clean, validate) · LibreOffice (`soffice`, auto-configured for sandboxed environments via `scripts/office/soffice.py`) · `pdftoppm` (Poppler)
