---
name: Mesai Defteri
colors:
  background: '#ece5d3'
  on-background: '#2a2721'
  surface: '#f5efe1'
  surface-container-low: '#f7f2e6'
  surface-container: '#efe8d7'
  surface-container-high: '#e5dcc7'
  on-surface: '#2a2721'
  on-surface-variant: '#5c574c'
  outline: '#d6ccb4'
  outline-variant: '#e0d7c2'
  primary: '#335989'
  on-primary: '#f7f2e6'
  primary-container: '#dbe6f3'
  on-primary-container: '#20436e'
  secondary: '#b58a3a'
  secondary-container: '#d9c099'
  on-secondary-container: '#744c0e'
  tertiary: '#7d5c92'
  on-tertiary-container: '#5d3d70'
  error: '#b35537'
  on-error: '#f7f2e6'
  error-container: '#e1b1a2'
  on-error-container: '#853021'
  dark-background: '#1d1b17'
  dark-surface: '#25221d'
  dark-on-surface: '#ede6d4'
  dark-primary: '#91b4e1'
  dark-secondary: '#dcb87a'
  dark-error: '#db8e76'
  dark-tertiary: '#bc9dd0'
typography:
  display-sm:
    fontFamily: Manrope
    fontSize: 21px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  title-md:
    fontFamily: Manrope
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  body-md:
    fontFamily: Manrope
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 21px
  body-sm:
    fontFamily: Manrope
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 19px
  label-md:
    fontFamily: DM Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.06em
  label-sm:
    fontFamily: DM Mono
    fontSize: 10px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.06em
rounded:
  DEFAULT: 0px
spacing:
  unit: 4px
  page-padding-desktop: 30px
  page-padding-mobile: 12px
---

# Design System: Mesai Defteri

## 1. Visual Theme & Atmosphere

Mesai Defteri feels like a well-kept paper ledger on a site-office desk: warm parchment backgrounds, ink-dark text, and hairline ruled borders. Nothing floats or glows. Every surface is a square, flat sheet separated by thin, warm lines, so the eye reads the calendar and the overtime table as a grid of facts rather than a stack of cards. Density is deliberately high (a full month and a whole crew fit on one screen) but stays calm, because the palette is narrow and color is reserved for meaning.

The mood is utilitarian and trustworthy, for a mining-survey crew that logs hours daily on phones in the field and checks payroll on a desktop. Uppercase monospaced labels give it a technical, instrument-panel accent, while a soft humanist sans keeps names and numbers friendly. The dark theme keeps the same paper metaphor at night: warm charcoal instead of black, with every accent lifted to a lighter, softer tint.

## 2. Color Palette & Roles

### Primary Foundation
- **Parchment** (#ece5d3): page background.
- **Light Vellum** (#f5efe1): main panels, dialogs, calendar surface.
- **Pale Linen** (#efe8d7) and **Weathered Sand** (#e5dcc7): nested and pressed surfaces, table header rows.
- **Ruled Line** (#d6ccb4): hairline borders and grid lines; **Faint Rule** (#e0d7c2) for secondary dividers.

### Accent & Interactive
- **Ledger Blue** (#335989): the only "action" color. Active tab, today marker, focus outline, weekday overtime hours, primary button fill. Deep variant **Ink Blue** (#20436e) for pressed/emphasis; washes **Mist Blue** (#dbe6f3, #cbd9ec) for selection and tints.
- Cell tints are built by mixing the accent at 8-26% into transparent, never solid fills.

### Typography & Text Hierarchy
- **Warm Ink** (#2a2721): primary text.
- **Graphite** (#45413a), **Pencil** (#5c574c), **Faded Pencil** (#766f62): secondary, labels, muted metadata.
- **Ghost** (#a1988a): disabled and placeholder text.

### Functional / Semantic States
These are payroll categories, not decoration:
- **Mustard** (#b58a3a, ink #744c0e, wash #d9c099): official holiday hours.
- **Terracotta** (#b35537, ink #853021, wash #e1b1a2): religious holiday (bayram) hours, destructive actions and errors.
- **Plum** (#7d5c92, ink #5d3d70): weekly rest day / weekend work.
- **Pencil hatch**: 45-degree 1px diagonal stripes for leave days; terracotta hatch for unpaid days.
- Avatar palette (muted sage #739f7c, lilac #9b80ab, ochre #bf9f6a, clay #bc7964, steel #6b90b6, teal #659e9e) is for people only.

### Dark Theme
Charcoal paper (#1d1b17 / #25221d), cream ink (#ede6d4), lines #3a362e. Accents lighten: blue #91b4e1, mustard #dcb87a, terracotta #db8e76, plum #bc9dd0. Tint strengths drop slightly (6-22%).

## 3. Typography Rules

### Hierarchy & Weights
- **Manrope** (variable 400-600): a soft, geometric-humanist sans for names, values, headings and body. Body is 14px regular; titles are semibold, never bold-black.
- **DM Mono** (400/500): uppercase labels, buttons, dates, sync status and badges, always tracked at +0.06em. This gives the instrument-panel character.
- Numbers use tabular figures so hour columns line up.
- Scale is compact: 21px page title (month name), 14px body, 13/12px secondary, 11/10px mono labels, 8-9px micro labels inside calendar cells. Desktop chart text scales fluidly (clamp 13-19px).

### Spacing Principles
Tight line-heights inside grids (cells, table rows), relaxed 1.5 in prose and dialogs. Never all-caps in Manrope; uppercase belongs only to the mono face.

## 4. Component Stylings

### Buttons
Square corners (0 radius) everywhere. Primary: solid Ledger Blue with light text, mono uppercase label. Secondary/icon buttons: transparent with a 1px Ruled Line border, ink icon, same height grid (33px desktop, 36px touch). Press feedback is a quick scale to 0.97 (90ms in, 160ms out on a strong ease-out, cubic-bezier(.23,1,.32,1)). Hover only on fine pointers.

### Panels & Ledger Containers
Flat Vellum sheets with a 1px ruled border and at most a whisper shadow (1px hairline plus a long, very soft drop). No rounded cards, no pills, no gradients except the leave hatch.

### Calendar Grid (domain component)
Seven-column month grid of square cells with hairline dividers. Day number top-left in small type; hours bottom-right in bold Ledger Blue; holiday/bayram/rest codes in their semantic colors with a matching transparent wash. Today has a blue outline and a "BUGÜN" mono tag. Outside-month days are faded.

### Overtime Chart (domain component)
Excel-like table: sticky person-name column, one narrow column per day (min 26px, flexible), sticky total column. Supports range selection by drag, shift-click, column-header click and long-press on touch; selected cells get a Mist Blue wash. A selection bar with a "Kopyala" button replaces the legend in the header so the table never resizes.

### Navigation
Desktop: left vertical rail with icon + label buttons, active item marked with a blue edge and wash. Mobile: fixed bottom tab bar with three equal tabs (Takvim, Personel, Tablo), icon above label, active tab filled with blue wash and a top indicator line.

### Inputs & Forms
Square inputs on Vellum with a 1px rule, mono uppercase field labels, blue 1px focus outline offset 2px. Large hour input for quick entry; segmented square toggles for entry type.

### Dialogs
Centered square sheet on a warm translucent backdrop, scale from 0.97 on enter, 150ms exit. Bottom sheet feel on phones.

## 5. Layout Principles

### Grid & Structure
App shell: rail + content on desktop (content max 1680px), single column with bottom nav on mobile. Page padding 30px desktop, 18-22px wide, 12-14px phone. Base spacing on a 4px grid.

### Whitespace Strategy
Compact by design: data first, generous space only around the page edge and between major blocks (calendar, monthly breakdown).

### Alignment & Visual Balance
Left-aligned labels, right-aligned numbers. Symmetric toolbars: actions left, month navigation right.

### Responsive Behavior & Touch
Breakpoints at 1500, 1050, 760, 520 and 430px, plus short-landscape (max-height 540px). Touch devices get 36px controls, no hover effects, and a "rotate your phone" prompt for the chart in portrait. Desktop chart fills the viewport height. Safe-area insets respected; reduced-motion users get fades only.

## 6. Design System Notes for Stitch Generation

### Language to Use
"Warm parchment ledger, flat square paper surfaces, hairline ruled borders, ink-dark text, uppercase monospaced labels, compact data-dense grid, color used only for meaning, no rounded corners, no pills, no glossy shadows."

### Color References
Parchment #ece5d3 background, Light Vellum #f5efe1 surfaces, Ruled Line #d6ccb4 borders, Warm Ink #2a2721 text, Ledger Blue #335989 primary, Mustard #b58a3a official holiday, Terracotta #b35537 bayram/destructive, Plum #7d5c92 rest day.

### Component Prompts
- "Monthly calendar for an overtime ledger: seven-column grid of square cells with hairline dividers, day number top-left, logged hours bottom-right in bold blue, holiday cells washed in mustard, rest days in plum, today outlined in blue with a small monospaced 'BUGÜN' tag."
- "Crew overtime table: sticky name column with small square avatars, one narrow column per day, sticky totals column, uppercase monospaced headers, selected cell range highlighted in pale blue, copy button in the table header."
- "Mobile bottom navigation with three equal square tabs (Calendar, People, Table), icon above label, active tab with a pale blue wash and a thin blue top indicator."

### Incremental Iteration
Change one thing per edit. Keep corners square and color semantic; if a screen starts to look like a generic SaaS dashboard (rounded cards, gradients, pills), push it back toward "paper ledger".
