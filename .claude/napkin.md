# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## User Directives (Highest Priority)
1. **[2026-12-03] Actually invoke the skills with the Skill tool**
   Do instead: before any UI or design edit, call Skill for ui-ux-pro-max and unslop (plus emil-design-eng for motion), and state in the reply which rules were applied. The user checks this. ui-ux-pro-max search.py may be blocked; then use its priority table as fallback.
2. **[2026-12-02] Use the installed skills every session**
   Do instead: read this napkin first. Code work → ponytail (smallest change). UI/design → ui-ux-pro-max + emil-design-eng + unslop/anti-ui-slop. Review → web-design-guidelines.
3. **[2026-12-02] Caveman mode stays on**
   Do instead: short Turkish replies, answer first, no fluff, keep technical facts. Switch off only on "normal mode".
4. **[2026-12-02] Never touch payroll logic**
   Do instead: leave `public/js/hesaplama.js` as is. sync.js and supa.js only when asked.
5. **[2026-12-02] Test, deploy, show**
   Do instead: test → screenshots (390x844 + 1440x900, dark too) → push after approval for big UI changes.
6. **[2026-12-02] Design taste**
   Do instead: don't repeat old theme variations. When the user sends a reference image, map each part to our screens and confirm before building. Prefer minimal and symmetric; no gratuitous pills or animations.
7. **[2026-12-02] Agents only on request**
   Do instead: work inline unless the user asks for subagents.

## Execution & Validation
1. **[2026-12-02] Never write to production Supabase in tests**
   Do instead: in puppeteer, abort non-GET/OPTIONS requests to `*.supabase.co`. Allow OPTIONS, or data won't load. Never ask for or use the service_role key.
2. **[2026-12-02] App stack**
   Do instead: Alpine.js v3 + plain CSS/JS in `artifacts/mesai-defteri/public`. Don't add frameworks or packages (esbuild is a devDependency for the build only).
3. **[2026-12-02] Build before testing dist**
   Do instead: `cd artifacts/mesai-defteri && npm ci && GITHUB_SHA=test node scripts/build.mjs`. The output must say `minify=esbuild`; local defer scripts are bundled into `dist/bundle.js`.
4. **[2026-12-02] Keep the Alpine API names**
   Do instead: don't rename public state or methods in app.js (activePerson, entries, openEntry, saveEntry, view …). sync.js and the tests depend on them.

## Shell & Command Reliability
1. **[2026-12-02] Deploy routine**
   Do instead: `git fetch origin main` → commit (author y3kcannn) → `git push origin HEAD:main` → `gh run list -R y3kcannn/mesai-defterii --limit 1`. On a "No artifacts named github-pages" failure → `gh run rerun <id>`.
2. **[2026-12-02] Headless Chrome reports no fine pointer**
   Do instead: write desktop media queries as `(not (pointer:coarse))`, not `(pointer:fine)`.
3. **[2026-12-02] Local server dies between sessions**
   Do instead: restart with `setsid python3 -m http.server <port>` before running tests.
