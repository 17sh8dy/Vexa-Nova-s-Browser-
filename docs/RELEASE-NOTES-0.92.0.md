# Vexa 0.92.0

**Released:** December 17, 2026 · Windows 10/11, 64-bit

Tab groups, virus scanning for downloads, a Theme setting that works, and fixes for the New Tab page.

## Download virus scanning

Finished downloads are scanned with Windows Security (Microsoft Defender) before you can open them.

* While a file downloads it's saved under a temporary name (`setup.exe.vexa-scan`), so it can't be
  run early, and *Open* stays greyed out.
* When the download finishes, Defender scans the whole file in the background. The downloads
  panel shows *Scanning for viruses…*. A clean file takes milliseconds to a few seconds.
* **Clean:** the file gets its real name and is marked as downloaded from the internet, so
  SmartScreen also checks it the first time you run it.
* **Threat found:** the file is deleted before it ever gets its real name, and the download shows
  *Blocked: \<threat name\>. File deleted.*
* If Windows Security is turned off or missing, the file is kept and shown as *not scanned*.
* Cancelled and failed downloads leave no temporary file behind. A scan interrupted by closing
  Vexa runs again at the next start.
* On by default: *Settings → Downloads → Scan downloads for viruses*.

Measured with the real Defender: a clean file took about 60 ms, and the EICAR test file was caught
(`Virus:DOS/EICAR_Test_File`) in about 0.5 s.

## Tab groups

Right-click a tab and choose **Add tab to new group**, **Add tab to group** or **Remove from group**.

* Groups have a name and one of nine colors. A new group opens its name box right away.
* Click a group's label to collapse or expand it. Double-click it to rename the group.
  Right-click it for New tab in group, Rename, Color, Collapse, Ungroup and Close group.
* Dragging a tab into or out of a group adds it to the group or removes it.
* Groups are restored with your session. Pinned tabs and tabs moved to another Space leave their group.

## Theme

*Light* and *Dark* now change the tab strip, toolbar and sidebar for every look. Before 0.92,
Midnight, Cyber, Aurora and Arcade were always dark. Each one now has a light version.

## Developer mode

*Settings → Developer* (off by default). When it's on:
* Hovering a tab shows its memory, CPU, process id and which other tabs share its process.
* The tab menu gets **Inspect**.

## New Tab

* **Fixed the white flash** when opening a new tab. Tabs showing Vexa's own pages now start in your
  theme's color instead of white.
* **Favorites is gone.** It was a second list that did the same job as bookmarks. Any favorites you
  had are moved into your bookmarks, so nothing is lost.
* The search box no longer shows a second outline inside it when focused.

## Fixes

* With a custom wallpaper or glass effect, the minimize, maximize and close buttons are see-through
  again. Before, they sat on a solid block that looked darker than the strip.

## Settings

* Shorter descriptions.
* **Contact details** (autofill) and the Google sign-in help are collapsed until you open them.

## Release checks

* Unit tests: 37/37. e2e: 53/53, three runs in a row.
* Download scanning tested against the real Defender on Windows 11 (clean file, EICAR, a 200 MB file).

## Under the hood

* New: `src/main/download-scan.js` (Defender scan queue, Mark of the Web).
* e2e: 53 checks. New in 0.92: tab groups, developer mode, and download scanning. The e2e scanning
  check uses a stand-in scanner (`VEXA_FAKE_SCAN`).
* Fixed a race where a new group's name box sometimes didn't open, because the request arrived
  before the group's label was drawn.
