# Vexa 0.95.0 — development plan

**Status:** planned, nothing built yet. The current release is 0.91.0 (Electron 45.2.3 / Chromium 156).

## Goal of 0.95

1. **Start the move to full Chromium** so Google services (Google Accounts, Gmail, YouTube, Drive,
   the Chrome Web Store, "Sign in with Google", remembered logins) work normally. This is the main
   objective. The full phased plan lives in [CHROMIUM.md](CHROMIUM.md).
2. **Finish the polish items that were asked for but never built**: the white flash on new tabs,
   Developer Mode and update notices.

### What 0.95 is, honestly

A Chromium-based Vexa is months of work (build setup, porting every feature, testing). It can't
ship in one release. So 0.95 has two tracks:

| Track | Ships in 0.95.0? | Content |
|---|---|---|
| **A. Electron Vexa 0.95** | Yes | The polish items below, released to users as usual |
| **B. Chromium Vexa** | No, it is internal | [CHROMIUM.md](CHROMIUM.md) Phase 1 (working Chromium build) and the Phase 2 UI decision, done during the 0.95 cycle. A Chromium-based release comes later, once Phase 5 says it is ready (proposed: Vexa 1.0) |

Rules that apply to both tracks: no disguising Vexa as another browser, no cookie copying, and
Google sign-in is tested by hand only, never under automation (see
[GOOGLE-SIGNIN-TESTING.md](GOOGLE-SIGNIN-TESTING.md)).

---

## Track A — Electron Vexa 0.95.0

### A1. No white flash when opening a new tab

**Problem:** opening a new tab, especially in the dark theme, briefly shows a white frame before the
New Tab page paints.

**Cause (found in the code):** every tab view is created with a white background,
`this.view.setBackgroundColor('#ffffff')` in `src/main/tab.js` (Tab constructor). The view is visible
before `vexa://newtab` has painted, so the white background shows through. Sized popups do the same
(`backgroundColor: '#ffffff'` in `setWindowOpenHandler`, same file).

**Plan:**
- [ ] Create tabs with a background that matches the current theme and Atmosphere palette (the
      color the New Tab page paints first), not white. The window already does this with
      `colors.strip` in `src/main/window.js`.
- [ ] Keep it themed for `vexa://` pages. For web pages, switch to white when the first
      navigation commits, because sites without their own background expect white.
- [ ] Private windows use the private palette.
- [ ] Don't show a new tab's view until its first paint, with a short timeout so a slow page
      never leaves a blank tab.
- [ ] Check the same path for restored (lazy) tabs, duplicated tabs, tabs moved between windows
      and reader view.

**Done when:** opening 20 new tabs in a row in dark, light and every Atmosphere preset shows no
white frame. Confirm with a 60 fps screen recording checked frame by frame, plus an e2e check that
the view's background color is not white before the New Tab page loads.

### A2. Developer Mode (off by default)

From the README's TODO list: a setting that adds an FPS counter and shows how much memory a tab
uses when you hover over it.

- [ ] Settings → General (or Advanced): *Developer Mode*, **off by default**, synced like other
      settings
- [ ] **Tab memory on hover:** the tab tooltip adds the memory of that tab's renderer process,
      for example "Memory: 142 MB". Use `app.getAppMetrics()` matched to
      `webContents.getOSProcessId()`, refreshed while hovering only and never polled in the
      background. Note that tabs from the same site can share a process.
- [ ] **FPS counter:** a small overlay in the corner of the page area showing the current tab's
      frame rate. Pick a method and record it here:
      - Chromium's own `--show-fps-counter` switch: exact, but needs a restart and draws
        Chromium's own HUD
      - measuring frames from the browser UI: no restart, but approximate
- [ ] The tooltip also shows whole-browser memory (all processes)
- [ ] Costs nothing when off: no timers or listeners registered

**Done when:** an e2e check toggles Developer Mode and confirms the memory line appears in the tab
tooltip only when the mode is on.

### A3. Telling users about new versions

From the README roadmap ("Add Auto Updates like my other apps"). Do **option A** in 0.95. Option B
can follow when the prerequisites are met.

- [ ] **Option A (0.95):** a *Get the newest version* link in Settings → About, opening
      https://vexa.shadylabs.workers.dev/#download. Makes no background request, so the privacy
      terms stay true as written.
- [ ] **Option B (later):** auto-updates with `electron-updater` from GitHub Releases, using a
      signed manifest like the Atlas updater, plus a setting to turn update checks off. Before
      building it: update the NovaLegal Vexa Terms ("no update check") and `data/products.js`;
      note that the portable build can't self-update; and plan for update size (~174 MB, mostly
      the Vexa Search index).
- Note: once Vexa moves to Chromium, updates work differently (Chromium has no electron-updater).
  Keep option B small, so it isn't wasted work.

### A4. Smaller fixes worth picking up (optional)

From the README's *Known limitations*. Do the ones that fit; each is independent.

- [ ] Passwords: *Show* and *Copy* in Settings ask for the Windows password first
      (Windows Hello / credential prompt)
- [ ] Passwords: detect logins inside login iframes, not only on the top-level page
- [ ] Atmosphere: the Windows title-bar control area follows the background effect or wallpaper
- [ ] Tests: an automated test for dragging a tab with the mouse and for dropping a wallpaper on
      the New Tab page
- [ ] Build and test the NSIS and portable installers (`npm run dist:win`) for this release

Items in *Known limitations* that only the Chromium move fixes (extension popups, Chrome Web Store
installs, `.crx` files, Google sign-in) are **not** in Track A.

### A5. Google sign-in on Electron

- [ ] Re-run [GOOGLE-SIGNIN-TESTING.md](GOOGLE-SIGNIN-TESTING.md) by hand on 0.95 and record the result
      (expected: still refused, since 0.91 found Google blocks embedded Electron)
- [ ] Keep the refusal notice and the README limitation text accurate

---

## Track B — Chromium Vexa (internal, during 0.95)

Details and checklists: [CHROMIUM.md](CHROMIUM.md). What this cycle should finish:

- [ ] **Phase 1 — Foundation:** unmodified Chromium (current Stable) compiled on Windows; working
      `chrome.exe`; build scripts in `vexa-core`; first-build and rebuild times recorded
- [ ] **Early go/no-go:** a manual Google sign-in in plain Chromium succeeds. If it doesn't, stop
      and re-plan before going further.
- [ ] **Phase 2 decision:** pick the UI approach (Chromium Views, Web UI, or the recommended hybrid)
      and write the reason in CHROMIUM.md
- [ ] **Phase 2 start:** Vexa branding (name, icons, separate profile folder, honest `Vexa` brand in
      the user agent) and the Vexa theme
- [ ] Update CHROMIUM.md's status table and log at each step

Later releases cover Phase 3 (feature migration: VexaBot, Shields, Search, sessions, downloads
and the rest), Phase 4 (Google services, extensions, media, then Widevine) and Phase 5
(Electron vs. Chromium comparison and the switch decision).

---

## Release checklist for 0.95.0 (Track A)

- [ ] `package.json` and the README status line set to 0.95.0
- [ ] Unit and e2e tests pass (`npm test`, `npm run test:e2e`), including the new checks from A1 and A2
- [ ] Packaged build (`npm run pack`) driven by hand: new tabs (no flash), Developer Mode, Settings → About link
- [ ] `docs/RELEASE-NOTES-0.95.0.md` written, including the Google sign-in result and the Chromium
      track status
- [ ] Website download section updated (`Website/`)
- [ ] NovaLegal terms checked for any new network behavior (none expected for option A)

## Log

| Date | Entry |
|---|---|
| 2026-12-08 | Plan created. White-flash cause traced to the white tab background in `src/main/tab.js`. |
