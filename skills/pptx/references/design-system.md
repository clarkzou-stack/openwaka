# PPTX Visual Design System & Component Patterns

Use this reference whenever creating a new deck. The goal is **executive / design-studio polish** — layered depth, crisp typography, custom SVG+`sharp` infographics, publication-grade 300 DPI rasterized charts (`addChart()` + `embed_chart_fallbacks.py`), and flawless CJK rendering across PowerPoint, WPS, LibreOffice, macOS QuickLook, and Slack Web/iOS previews.

---

## 1. Canvas & 4-Layer Architecture (`LAYOUT_WIDE`: 13.333" × 7.5")

Always set `pres.layout = "LAYOUT_WIDE"` (13.333" × 7.5") before adding slides.

Structure every content slide on **four distinct visual layers** (never dump bare text and shapes onto flat `#FFFFFF`):

1. **Tinted Canvas (`lt2`, e.g. `#F4F6FA` or `#F7F5F0`)**: soft off-white/cool-gray slide background so cards pop cleanly without heavy borders.
2. **Elevated White Cards (`#FFFFFF`)**: crisp opaque rectangles (`pres.shapes.RECTANGLE` — never native `ROUNDED_RECTANGLE`, see Section 4), `1pt` hairline border (`#E2E8F0` / `#E5E7EB`), and subtle ambient drop shadow (`shadow: cardShadow()` — always allocate a fresh object per call!).
3. **Clear Typographic Hierarchy**:
   - **Kicker (`y = 0.38"`, `10.5pt` bold uppercase/tracked, accent color)**: section context in 2–4 words (`01 · MARKET OVERVIEW` or `01 · 总体格局`).
   - **Action Title (`y = 0.64"`, `26–30pt` bold, primary ink)**: states the *takeaway*, not a generic topic label (`美国占全球 AI 融资近八成`, not `融资对比`).
   - **1-Line Takeaway / Subtitle (`y = 1.18"`, `13pt` muted ink)**: key nuance or scope in one crisp line.
   - **Main Stage (`y = 1.62" ~ 6.72"`, height `5.10"`, `x = 0.65"`, width `12.03"`)**: cards, 300 DPI rasterized charts (`addChart()` → `embed_chart_fallbacks.py`), SVG diagrams, and KPI callouts with consistent `0.25"–0.35"` gaps.
   - **Footer (`y = 6.96"`, `9.5pt` muted ink)**: left-aligned source/methodology note; right-aligned slide number.
4. **Hero Accent Focus**: one dominant primary hue (`accent1`, plus its lighter tonal step `accent2` and soft tint `accent3`) carries 60–70% of chromatic weight; supporting elements use restrained neutrals; at most ONE contrast hue (`accent4` + soft tint `accent5`) is reserved for the single primary comparison counterpart.

---

## 2. Five Curated Studio Palettes (Single Source of Truth)

Pick **ONE** palette matched to the topic and write all 12 slots into `THEME.colors` via `applyTheme()` (all hex without `#`). Every palette contains **at most two chromatic hue families** (Primary + Single Contrast); never add a third saturated accent hue:

| Palette | Best For | Primary Ink (`dk1`) | Card (`lt1`) | Dark Surface (`dk2`) | Canvas (`lt2`) | Primary (`accent1`) | Primary Soft (`accent2`) | Primary Tint (`accent3`) | Contrast (`accent4`) | Contrast Tint (`accent5`) | Muted Ink (`accent6`) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Executive Cobalt** (default) | Finance, VC, market sizing, exec reviews | `0F172A` | `FFFFFF` | `142642` | `F4F6FA` | `1D4ED8` | `5B8DEF` | `DBEAFE` | `E11D48` | `FFE4E6` | `64748B` |
| **Warm Editorial** | Consulting, consumer, retail, brand | `1C1917` | `FFFFFF` | `292524` | `F7F5F0` | `C2410C` | `D97745` | `FFEDD5` | `0F766E` | `CCFBF1` | `78716C` |
| **Midnight Indigo** | AI, SaaS, dev tools, product roadmap | `0B1120` | `FFFFFF` | `172038` | `F3F5FB` | `4338CA` | `737BE8` | `E0E7FF` | `0369A1` | `E0F2FE` | `64748B` |
| **Botanical Slate** | Healthcare, climate, ops, ESG | `0B2923` | `FFFFFF` | `153E36` | `F4F7F5` | `0F766E` | `4B9B93` | `CCFBF1` | `B45309` | `FEF3C7` | `5C756E` |
| **Graphite Coral** | Pitch decks, growth, marketing, design | `111827` | `FFFFFF` | `1F2937` | `F8F8FA` | `BE123C` | `DF5E79` | `FFE4E6` | `4338CA` | `E0E7FF` | `6B7280` |

Set `hlink = accent1` and `folHlink = accent6`. Neutral grays/slates (`334155`, `475569`, `94A3B8`, `CBD5E1`, `E2E8F0`, `F1F5F9`, `0A1628`) are allowed for secondary ink, borders, gridlines, baseline bars, and dark cover backdrops.

### 2.1 Color Governance & Entity Color Lock (Hard Rules)

1. **One Dominant Hue + Neutrals + At Most One Contrast Hue**:
   - `accent1` (Primary) drives kickers, hero numbers, single-series highlights, structural callouts, and numbered closing badges (`01`–`04`). Never cycle rainbow badge colors across cards.
   - `accent4` (Contrast) is used **only** for the primary comparison counterpart (≤ 25% of visual weight).
   - Never introduce ad-hoc chromatic colors outside `THEME.colors` (e.g., stray deep navy `1E3A8A`, amber `D97706`, or teal `0D9488` on a Cobalt deck). `validate.py` scans all slides and charts and fails if any non-neutral color is not declared in `ppt/theme/theme1.xml`.
2. **Lock Entity Colors Upfront — Never Reassign Across Slides**:
   - Before building Slide 1, define a single `ENTITY_COLOR` map for recurring subjects (for example, in a 3-region deck: `US = accent1`, `China = accent4`, `Southeast Asia = accent2`, i.e. the lighter tonal step of Primary — NOT a new third hue).
   - Use that exact mapping on **every slide, chart, KPI card, pill, and SVG diagram**. Never switch an entity to a different color because it becomes the focus of a later slide, and never reuse an entity's color to mean an unrelated concept (e.g., do not color "Investor-side" in US's color).
   - When a slide focuses on a third/secondary entity (`accent2`), keep slide kickers, titles, and structural framing in `accent1` + neutrals so the deck never feels like it switched themes mid-deck.
3. **SVG & Raster Infographics Must Obey the Same Palette**:
   - XML validation cannot inspect pixels inside rasterized PNGs. Every `sharp`-rendered SVG (cover backdrop, bubble chart, flow diagram, warning strip) MUST reference the exact same `THEME.colors` and neutral slate hexes — never hardcode extra colors like amber `#D97706` or teal `#0D9488` inside SVG markup. Use `accent3` / `accent5` / neutral slate for callout banners and pills.

---

## 3. Atmospheric Cover & Divider Backgrounds (SVG → `sharp` PNG)

Flat solid-color covers look dated. Render a subtle, high-craft `1920×1080` atmospheric background PNG with `sharp` (preinstalled in the sandbox) for Cover, Section Divider, and Closing slides. Keep cover glows strictly inside your Primary hue family (`glow1 = accent1`, `glow2 = accent2`):

```js
const sharp = require("sharp");

async function renderDarkCoverBg({ bg = "#0A1628", glow1 = "#1D4ED8", glow2 = "#5B8DEF" } = {}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
    <defs>
      <radialGradient id="g1" cx="82%" cy="22%" r="55%">
        <stop offset="0%" stop-color="${glow1}" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="g2" cx="18%" cy="88%" r="48%">
        <stop offset="0%" stop-color="${glow2}" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="${bg}" stop-opacity="0"/>
      </radialGradient>
      <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.2" fill="#94A3B8" fill-opacity="0.14"/>
      </pattern>
    </defs>
    <rect width="1920" height="1080" fill="${bg}"/>
    <rect width="1920" height="1080" fill="url(#dots)"/>
    <rect width="1920" height="1080" fill="url(#g1)"/>
    <rect width="1920" height="1080" fill="url(#g2)"/>
    <circle cx="1580" cy="240" r="320" fill="none" stroke="#94A3B8" stroke-opacity="0.09" stroke-width="1.5"/>
    <circle cx="1580" cy="240" r="460" fill="none" stroke="#94A3B8" stroke-opacity="0.05" stroke-width="1"/>
  </svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
```

Embed full-bleed before adding foreground text/cards:
```js
slide.addImage({ data: coverBgData, x: 0, y: 0, w: 13.333, h: 7.5 });
```

---

## 4. Reusable Card & KPI Helpers (Apple QuickLook-Safe)

**Critical cross-platform rule (Apple QuickLook / iOS Slack):** Apple's `OfficeImport.framework` rasterizes native `ROUNDED_RECTANGLE`, `OVAL`/`ELLIPSE`, and semi-transparent (`transparency` / `<a:alpha>`) vector shapes via `CMDrawingContext.copyPDF`, which can cause shapes from one slide to bleed onto the next slide in multi-slide QuickLook previews.
- **Native cards, callout panels, badges, and progress bars**: ALWAYS use **opaque `pres.shapes.RECTANGLE`** (`fill: { color: "FFFFFF" }` with no `transparency`, plus a clean `1pt` `#E2E8F0` border and subtle drop shadow).
- **Rounded glass cards, translucent pills, or circular status dots** (e.g., on dark hero covers, closing grids, or custom diagrams): draw those decorative containers inside the 2× `SVG + sharp` PNG background/diagram instead of native `ROUNDED_RECTANGLE` / `OVAL` shapes, and keep all copy as native editable `slide.addText(...)` boxes on top.

Remember `pptxgenjs` mutates option objects in place — always return fresh objects:

```js
const cardShadow = () => ({
  type: "outer", blur: 10, offset: 3, angle: 90, color: "0F172A", opacity: 0.06,
});

function addCard(slide, { x, y, w, h, fill = "FFFFFF", border = "E2E8F0", name = "card" }) {
  slide.addShape(pres.shapes.RECTANGLE, {
    x, y, w, h,
    fill: { color: fill },
    line: { color: border, pt: 1 },
    shadow: cardShadow(),
    objectName: name,
  });
}

function addKpiCard(slide, { x, y, w, h, label, value, delta, accent, muted = "64748B", ink = "0F172A" }) {
  addCard(slide, { x, y, w, h, name: `kpi-${label}` });
  slide.addText(label, { x: x + 0.28, y: y + 0.22, w: w - 0.56, h: 0.3, fontSize: 12, bold: true, color: muted, isTextBox: true, margin: 0 });
  slide.addText(value, { x: x + 0.28, y: y + 0.56, w: w - 0.56, h: 0.72, fontSize: 38, bold: true, color: accent || ink, isTextBox: true, margin: 0, valign: "middle" });
  if (delta) {
    slide.addText(delta, { x: x + 0.28, y: y + h - 0.42, w: w - 0.56, h: 0.28, fontSize: 11.5, color: muted, isTextBox: true, margin: 0 });
  }
}
```

**Design rule**: Never add vertical/horizontal accent stripes along card edges or underline bars beneath slide titles. Let tinted canvas + white cards + clean shadow + typographic hierarchy do the work.

---

## 5. High-Craft Diagrams & Infographics via SVG + `sharp` (2x/3x Retina)

**Do NOT build proportional bubble comparisons, architecture diagrams, flowcharts, funnels, or hub-and-spoke visuals out of bare `pptxgenjs` `OVAL` + `LINE` shapes.** Hand-calculated primitive shapes look rough and amateurish.

Instead, draw them as crisp **SVG at 2×–3× pixel resolution** (`1800×900` for a `9"×4.5"` visual), rasterize with `sharp`, and insert via `slide.addImage({ data, x, y, w, h, altText })`:

- Always specify CJK-capable font stack inside SVG text: `font-family="Noto Sans CJK SC, Arial, sans-serif"`.
- Use smooth cubic Bezier connectors (`<path d="M ... C ..." stroke-linecap="round"/>`), subtle radial fills or rings, crisp pill badges, proportional scale baselines, and generous whitespace.
- Always pass concise, meaningful `altText` so `slide_text.py` and screen readers capture the visual's key numbers.

```js
async function svgToDataUri(svg) {
  const buf = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
```

---

## 6. CJK / Chinese Typography Rules

- For Chinese decks, always include East Asian font slots in `THEME`:
  ```js
  const THEME = {
    name: "Executive Cobalt",
    headFontFace: "Arial",
    bodyFontFace: "Arial",
    eaHeadFontFace: "Noto Sans CJK SC",
    eaBodyFontFace: "Noto Sans CJK SC",
    colors: { /* 12 hex slots */ },
  };
  ```
  `apply_theme.js` writes `<a:ea typeface="Noto Sans CJK SC"/>` into `ppt/theme/theme1.xml` and automatically adds `<a:ea typeface="+mn-ea"/>` / `+mj-ea` to every chart text run so Chinese labels render crisply across Ubuntu LibreOffice, macOS, Windows, and QuickLook fallbacks.
- **Scale & hierarchy on `LAYOUT_WIDE` (13.333" × 7.5")**:
  - Cover title: `44–52pt` bold
  - Slide Action Title: `26–30pt` bold (single line whenever possible; never exceed 2 lines)
  - Slide Subtitle / Takeaway: `13–14pt` regular muted
  - Card title / Section header: `16–18pt` bold
  - Hero KPI figures: `36–54pt` bold (pair compact Latin numerals `$435B` / `76%` with concise Chinese labels)
  - Body text: `13.5–15pt` regular, `lineSpacingMultiple: 1.3`
  - Captions / Footnotes / Chart axis labels: `10–12pt` muted
- Keep Chinese copy crisp and scannable: max 12–18 characters per card headline, max 1–2 short lines per card body. Put methodology/sources in the footer or speaker notes, not in walls of slide text.

---

## 7. Layout Rhythm Across Slides

Never repeat the exact same layout on two consecutive content slides. Alternate purposefully:

1. **Cover (Dark atmospheric SVG bg)**: bold title + subtitle + 3 compact metadata chips + date/scope line.
2. **Executive Summary / Hero Comparison**: 3–4 KPI hero cards across the top + main SVG proportional visual or comparison canvas below.
3. **Chart + Insight Split (65% / 35%)**: crisp white chart card on left + 2–3 stacked KPI delta/takeaway cards on right.
4. **Dual Side-by-Side Comparison Cards**: two equal white cards (e.g., Region A vs Region B) with matched chart styling and a shared bottom insight bar.
5. **Full-Width Ranked Horizontal Bar Chart**: full-width white card highlighting top leaders in dominant accent vs peers in muted tone + inline callout badge.
6. **Custom Architecture / Flow Diagram (SVG + `sharp`)**: clean visual flow diagram inside a light canvas card with structured side annotations.
7. **Chart + Donut / Composition Split**: ranked bar chart (left) paired with high-contrast donut + hero percentage callout (right).
8. **Closing / Caveats / Next Steps (Dark atmospheric SVG bg)**: 2×2 elevated dark cards (baked into the SVG background for clean rounded corners & badges, or opaque `RECTANGLE` cards) with numbered badges (`01`–`04`) and crisp native editable takeaway text.
