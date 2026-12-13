# Vexa on full Chromium — tracking document

**Status:** planning only. Vexa still ships on Electron (0.91.0, Electron 45.2.3 / Chromium 156).
Nothing in this repository depends on this plan yet; the Electron app stays the product until
Phase 5 says otherwise.

Background and the reasons for this plan: [COMPATIBILITY.md → Google sign-in](COMPATIBILITY.md#1-google-sign-in)
and the manual results in [GOOGLE-SIGNIN-TESTING.md](GOOGLE-SIGNIN-TESTING.md).

---

## Objective

**Requirement:** Google services must work normally and reliably in Vexa, the way they do in
Brave, Edge, Vivaldi and Opera:

| Service | Works means |
|---|---|
| **Google Accounts** | Signing in at accounts.google.com with a password, 2-Step Verification and a passkey, for personal and Workspace accounts, with no *"This browser or app may not be secure"* page |
| **Remembered Google logins** | Still signed in after closing and reopening Vexa and after a reboot. Account switching and multiple signed-in accounts work |
| **Gmail** | Inbox, compose, attachments (upload and download), notifications, offline mode if enabled |
| **YouTube** | Signed-in playback, subscriptions, comments, live streams, 1080p and higher, picture-in-picture |
| **Google Drive / Docs** | Open, edit, upload, download, and the Docs offline extension |
| **Chrome Web Store** | Browse and **install** extensions from chromewebstore.google.com, with updates |
| **Sign in with Google on other sites** | The Google button and One Tap work on third-party sites (for example Spotify, Notion and Canva), including popup and redirect flows |

Widevine and protected video follow **after** this objective is met (see Phase 4, part C).

### Rules that carry over from the Electron work

* **No disguise.** Vexa reports its own name. Its brand list is Chromium's real one plus `Vexa`,
  the same way Brave reports `Brave`. It never claims to be Google Chrome. The Electron-only
  "Present the Chrome brand to Google" setting does **not** carry over.
* No cookie copying from other browsers. No handing sign-in off to another browser.
* Never test Google sign-in from an automated or remote-debugging session as proof of acceptance.
  Real accounts are tested by hand.
* Google-only Chrome services are **not available** to Chromium forks: Chrome Sync, Google
  Translate in the browser, Lens and Gemini. Vexa keeps its own encrypted file sync. None of these
  affect the Google *websites* listed above.

---

## Overall status

| Phase | Status | Started | Finished | Notes |
|---|---|---|---|---|
| 1 — Foundation | Not started | | | |
| 2 — Vexa identity | Not started | | | |
| 3 — Feature migration | Not started | | | |
| 4 — Compatibility | Not started | | | |
| 5 — Comparison | Not started | | | |

Update this table and the [log](#log) whenever something changes.

---

## Where the code will live

Chromium's source is about 100 GB with build output, so it does **not** go in this repository.
The plan copies Brave's layout. It must be on an **SSD**: on the current dev machine `D:` is a
12 TB SATA hard drive, so the checkout goes on the NVMe SSD (`C:`, about 170 GB free) or on a
dedicated NVMe SSD if one is added. Replace `C:` in the paths below with that drive's letter.

```
C:\vexa-chromium\              (new folder, its own git repository)
  vexa-core\                   Vexa's code and patches (the only part we version)
    patches\                   small diffs against Chromium files, one topic per file
    browser\ ui\ components\   Vexa-owned C++ and WebUI code, added through GN
    resources\                 icons, branding, vexa:// pages
    CHROMIUM_VERSION           the exact Chromium tag Vexa is built on
    scripts\                   sync, apply patches, build, package
  src\                         Chromium checkout (fetched, never committed)
```

* Keep patches **small and few**. Every Chromium update (every 4 weeks) has to re-apply them.
  Prefer adding new files over editing Chromium's.
* Vexa's web pages (`src/pages/*` here) and the shared CSS can move over almost unchanged as
  WebUI pages.

---

## Phase 1 — Foundation

**Goal:** compile **unmodified** Chromium on Windows and get a working `chrome.exe`.

### Machine requirements

Check these against Chromium's official "Checking out and building Chromium for Windows" page
before starting, because the required Visual Studio and SDK versions change.

Last checked against that page: 2026-12-13.

- [ ] 64-bit Windows 11, an x64 CPU with 8 or more cores (more is much better)
- [ ] RAM: Chromium's minimum is 8 GB and it "highly recommends" more than 16 GB. Plan for 32 GB
      or more; for fast builds "64 GB is not excessive"
- [ ] **100 GB or more** free on an **NTFS SSD**, more for debug builds. FAT32 won't work because
      some git packfiles are larger than 4 GB. The checkout path must contain no spaces.
      **Not `D:` on the current dev machine:** it is a hard drive (Seagate ST12000NM000J, SATA).
      A hard drive is too slow for the many small random reads a build does; expect roughly 2–3×
      longer builds there (an estimate, not measured). That machine has a Ryzen 9 5950X (16 cores),
      32 GB RAM and a 512 GB Intel 660p NVMe SSD as `C:`
- [ ] **Visual Studio 2026** (version 18.0 or later; Visual Studio 2022 is no longer enough) with
      *Desktop development with C++* and *MFC/ATL support*
- [ ] **Windows 11 SDK 10.0.28000.2270**, plus *SDK Debugging Tools* 10.0.26100.3323 or later
- [ ] Git for Windows
- [ ] Windows Defender exclusion for the checkout and `depot_tools` folders (builds are much
      slower without it)

### Steps

- [ ] Install `depot_tools` (for example to `C:\depot_tools`). Put it **first** on `PATH`, and
      set `DEPOT_TOOLS_WIN_TOOLCHAIN=0` so it uses the local Visual Studio.
- [ ] Configure git: `git config --global core.autocrlf false`, `core.filemode false`,
      `core.preloadindex true`, `core.fscache true`, `branch.autosetuprebase always`
- [ ] Run `gclient` once so depot_tools updates itself
- [ ] In `C:\vexa-chromium`, run `fetch --no-history chromium`. Chromium says to expect "over
      an hour on even a fast connection, and many hours on slower ones". The official page gives no
      exact download size; `--no-history` is smaller than the ~30 GB a full-history mirror takes.
- [ ] Check out the current **Stable** tag and record it in `CHROMIUM_VERSION`, then run
      `gclient sync -D`
- [ ] Release build config (`gn args out\Release`):
      ```
      is_debug = false
      is_component_build = false
      symbol_level = 0
      blink_symbol_level = 0
      enable_nacl = false
      ```
      Leave `proprietary_codecs` and `ffmpeg_branding` alone for now (see the risks below).
- [ ] Build with `autoninja -C out\Release chrome` and record the time the first build takes
- [ ] Run `out\Release\chrome.exe --user-data-dir=C:\vexa-chromium\test-profile`
- [ ] Smoke test: open sites, check DevTools, download a file, install an extension from the Web
      Store, play a YouTube video
- [ ] **Early signal for the objective:** sign in to a Google account by hand in plain Chromium.
      If plain Chromium is refused, stop and re-plan before Phase 2.
- [ ] Do an incremental rebuild after touching one file, and record how long it takes
- [ ] Write `scripts\sync`, `scripts\build` and `scripts\run` so the steps above are repeatable

**Done when:** a clean machine can follow the scripts to a running Chromium, and the build and
rebuild times are recorded in the log.

---

## Phase 2 — Vexa identity

**Goal:** recreate Vexa's interface without losing its visual identity.

### Decision to make first: how to draw the browser UI

| Option | What it is | Looks like Vexa today | Patch weight |
|---|---|---|---|
| **A. Chromium Views + Vexa theme** | Keep Chromium's C++ toolbar and tabs, restyled through theme colors, layout constants and custom views | Close but not identical. Shapes, animations and the sidebar need C++ work | Moderate, and the most common approach (Brave, Edge) |
| **B. Web UI for the browser frame** | Vexa's existing toolbar and tab strip (HTML, CSS and JS) hosted as a WebUI inside Chromium | Nearly identical, reusing `src/renderer/chrome` | Heavy: a lot of glue to Chromium's tab model (Vivaldi's approach) |
| **C. Hybrid** | Views for the tab strip and toolbar; WebUI for the sidebar, Command Center, panels and all `vexa://` pages | Most surfaces are identical, and the frame is restyled | Moderate |

Recommendation: start with **C**. Record the final choice here with the reason:

> Decision: _not made yet_

### Steps

- [ ] Branding: product name **Vexa**, icons, installer name, `chrome://version` text and the
      About page. The user-agent brand list honestly includes `Vexa`.
- [ ] Separate profile folder (`%LOCALAPPDATA%\Vexa\User Data`) so it never shares data with
      Chrome or the Electron Vexa
- [ ] Theme: Vexa's palettes, accent color, light and dark mode, and fonts
- [ ] Tab strip and toolbar match Vexa's look: shapes, spacing, the shield button, the
      Collections button and the progress sweep
- [ ] Atmosphere presets (Midnight, Cyber, Aurora, Arcade, Minimal) map to theme and effect
      settings
- [ ] `vexa://` pages are registered as WebUI, starting with the New Tab page and Settings, each
      in Vexa's styling
- [ ] Side-by-side screenshots of Electron Vexa and Chromium Vexa for each main surface, saved to
      `docs/chromium-screens/`

**Done when:** someone who uses Vexa today would recognize the Chromium build as Vexa from the
screenshots.

---

## Phase 3 — Feature migration

**Goal:** bring over Vexa's own features. Where Chromium already has a feature, **use
Chromium's** and only restyle it. That cuts both the work and the patches.

| Vexa feature (Electron source) | In Chromium already? | Plan | Status |
|---|---|---|---|
| Tabs, windows, tear-off, pinning (`tab.js`, `window.js`) | Yes | Use Chromium's | ☐ |
| Bookmarks, import and export (`bookmarks.js`) | Yes | Use Chromium's, restyle the manager page | ☐ |
| History (`history.js`) | Yes | Use Chromium's | ☐ |
| **Downloads** (`downloads.js`) | Yes | Use Chromium's; restyle the bubble and page | ☐ |
| **Sessions** / restore (`sessions.js`) | Yes | Use Chromium's session service; keep the per-Space part (see Spaces) | ☐ |
| Passwords and autofill (`passwords.js`, `autofill.js`) | Yes, with Google Password Manager UI | Use Chromium's; import data from Electron Vexa | ☐ |
| Extensions (`extensions.js`) | **Yes, full support** | Use Chromium's, which fixes popups, Web Store and `.crx` files | ☐ |
| Private windows, permissions, auth prompt, context menu, find, zoom, print, default browser | Yes | Use Chromium's | ☐ |
| Reader view (`reader.js`) | Partly (Reading mode) | Port Vexa's `vexa://reader` as WebUI, or adopt Reading mode | ☐ |
| **Shields** (`shields.js`, `shields-rules.js`) | No | New component: network blocking from Vexa's host lists, HTTPS upgrade, parameter stripping, the dangerous-site list, cross-site cookie rules, and fingerprint farbling (Blink patches, as Brave does). Panel as WebUI. Google sign-in hosts stay exempt | ☐ |
| **Vexa Search** (`Vexa Search/`, `vexa-search.js`) | No | Keep the Node search service as a separate helper process the browser starts, or port the index reader to C++. Decide in this phase | ☐ |
| **VexaBot** (`Vexa Search/VexaBot`) | No | The crawler stays a separate tool; it isn't part of the browser binary | ☐ |
| Search keywords and scopes (`@g`, `@tabs`, …) | Partly (site search) | Omnibox provider plus Chromium's keyword engines | ☐ |
| Command Center (`command-center.js`, `fuzzy.js`) | No | WebUI overlay plus a keyboard accelerator | ☐ |
| Spaces (`spaces.js`) | Partly (profiles, tab groups) | Isolated Spaces map to profiles or storage partitions; the sidebar is WebUI | ☐ |
| Collections (`collections.js`) | No | WebUI page plus storage | ☐ |
| Focus sessions (`focus.js`) | No | Port | ☐ |
| New Tab page, wallpapers, weather, widgets (`ntp-defaults.js`, `wallpapers.js`, `weather.js`) | No | WebUI New Tab page (Chromium supports custom NTPs) | ☐ |
| Atmosphere and sounds (`atmosphere.js`) | No | Theme plus WebUI; sounds play only in browser UI | ☐ |
| Vexa Sync (`sync.js`) | Chrome Sync is **not available** to forks | Port the encrypted-file sync | ☐ |
| Settings (`settings.js`, `src/pages/settings`) | Yes | Chromium settings plus Vexa sections | ☐ |
| Migration from Electron Vexa | — | One-time import of bookmarks, history, passwords, settings, Spaces and Collections | ☐ |

**Done when:** every row is ported, replaced by Chromium's version, or explicitly dropped, with
the reason written in the table.

---

## Phase 4 — Compatibility

**Goal:** prove the objective. Test by hand with real accounts in a normally started build
(never under automation), following the same ground rules as
[GOOGLE-SIGNIN-TESTING.md](GOOGLE-SIGNIN-TESTING.md).

### A. Google services (the requirement)

| Test | Personal | Workspace | 2-Step | Passkey | Result |
|---|---|---|---|---|---|
| Sign in at accounts.google.com | ☐ | ☐ | ☐ | ☐ | |
| Still signed in after restart and after reboot | ☐ | ☐ | | | |
| Add a second account and switch accounts | ☐ | | | | |
| Gmail: read, compose, attach, download | ☐ | ☐ | | | |
| YouTube: signed-in playback, 1080p+, live, picture-in-picture | ☐ | | | | |
| Drive and Docs: open, edit, upload, download | ☐ | ☐ | | | |
| Chrome Web Store: install, update, remove an extension | ☐ | | | | |
| Sign in with Google: button and One Tap on 3 or more third-party sites | ☐ | | | | |
| All of the above with **Shields on** (defaults) | ☐ | | | | |
| All of the above in an isolated Space | ☐ | | | | |

Re-run section A after every Chromium update.

### B. Extensions and the web platform

- [ ] Top Web Store extensions (an ad blocker, a password manager, Google Docs Offline) install,
      update and show their toolbar popups
- [ ] Unpacked and `.crx` extensions load
- [ ] Vexa's own end-to-end checks, ported from `test/e2e/run.js`

### C. Media and Widevine (after part A passes)

- [ ] Open codecs: VP9, AV1 and Opus on YouTube
- [ ] H.264 and AAC: decide on `proprietary_codecs` and the codec licensing, and record it here
- [ ] **Widevine:** Chromium does not include the Widevine CDM. A fork needs Google's Widevine
      agreement, then VMP signing for Netflix-class services. Steps:
  - [ ] Apply to Google for a Widevine license and record the outcome
  - [ ] Enable the component updater for the CDM (`enable_widevine`)
  - [ ] VMP-sign release builds
  - [ ] Test Spotify, Netflix, Disney+ and Prime Video
  - Fallback: the Electron castlabs route already documented in
    [COMPATIBILITY.md](COMPATIBILITY.md#the-legitimate-route-castlabs-ecs) does not apply to a
    Chromium fork. If Google declines, protected video stays unsupported and this is written down.

**Done when:** every cell in part A passes on two separate days, and parts B and C have recorded
results.

---

## Phase 5 — Comparison

**Goal:** decide with numbers whether Chromium Vexa replaces Electron Vexa.

Same machine, same build type (release, packaged), fresh profile, three runs each, record the
median.

| Measure | How | Electron Vexa | Chromium Vexa |
|---|---|---|---|
| Cold start to first paint of the New Tab page | Reboot, then start with a stopwatch or ETW trace | | |
| Warm start | Second start | | |
| Memory: 1 tab (New Tab page) | Task Manager, total of all processes | | |
| Memory: 10 typical tabs | Same set of sites each time | | |
| Memory: 30 tabs after 10 minutes | Includes tab discarding | | |
| Responsiveness | Speedometer 3 score; tab switch time; time to open the Command Center | | |
| Video | Dropped frames for 1080p60 YouTube over 5 minutes | | |
| Stability | Crashes and hangs over a week of daily use | | |
| Installer and install size | MB | | |
| Build and update cost | Full build time, incremental build, time to move to a new Chromium version | n/a | |
| Feature parity | Rows done in the Phase 3 table | 100% | |
| **Google objective** | Phase 4 part A | Fails (refused) | |

### Decision

> Switch / don't switch / not yet: _not decided_ — with the reason.

If Vexa switches: plan the migration release (data import, installer upgrade path, and the
website and NovaLegal terms updates) as its own document.

---

## Risks and open questions

* **Maintenance load.** Chromium ships a major version every 4 weeks, plus security fixes in
  between. Every patch has to be re-applied each time. Falling behind means shipping known
  security holes. Keep the patch count low and measure the hours each update takes.
  What an update costs (estimates until the log has real numbers):
  * **Download:** only the changes since the last version, not the whole source again. Expect a
    few GB and minutes to about half an hour, not the hours of the first `fetch`.
  * **Build after a major version (every 4 weeks):** close to a full rebuild, because core headers
    change and nearly everything recompiles. Plan for about the same hours as the first build.
  * **Build after a security fix within a version:** usually much smaller; often well under an
    hour on an SSD.
  * **Patches:** re-apply and fix any that no longer apply. This is people time, and it grows with
    the number of patches.
* **Hardware and time.** First builds take hours, and builds keep using a lot of disk and RAM.
  CI for a Chromium fork is expensive.
* **Google's decisions.** Full Chromium is what Brave, Edge, Vivaldi and Opera use, and Google
  accepts them, but Google can still refuse any browser. Phase 1 has an early check for this.
* **Widevine licensing** depends on Google approving the project.
* **Codec licensing** for H.264 and AAC.
* **Google API keys.** Some Chromium features (geolocation, Safe Browsing) need Vexa's own Google
  API keys with their own terms. Google *websites* and sign-in do not need them.
* **Code signing.** An unsigned browser triggers SmartScreen warnings, and a certificate is
  recommended before a public release.
* **NovaLegal terms** must be updated before release, the same as for any change to Vexa's network
  behavior.

---

## Log

Add newest entries at the top: date, phase, what happened, and numbers.

| Date | Phase | Entry |
|---|---|---|
| 2026-12-13 | 1 | Checkout moved off `D:` in the plan: on the dev machine `D:` is a SATA hard drive, too slow for Chromium builds. Default path is now `C:\vexa-chromium` (NVMe SSD, ~170 GB free) until a dedicated NVMe SSD is added. Added update-cost estimates under the risks. |
| 2026-12-13 | 1 | Machine requirements checked against Chromium's Windows build page: Visual Studio 2026 (18.0+) and Windows 11 SDK 10.0.28000.2270 now required; 100 GB NTFS minimum unchanged. Download size is not published; full history is ~30 GB. |
| 2026-12-08 | — | Document created. Decision: stay on Electron for now; this plan tracks the Chromium route. |
