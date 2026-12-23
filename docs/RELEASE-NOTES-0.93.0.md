# Vexa 0.93.0

**Released:** December 23, 2026 · Windows 10/11, 64-bit

Vexa Shields blocks the ads that used to slip back in and shows a number you can trust, and Vexa Search
is faster and finds more.

## Vexa Shields

* **Ads that came back are gone.** Some sites (Emojipedia, The Verge, Fandom, weather.com) use an "ad recovery"
  service: when an ad network is blocked, the service brings the same ads in through its own
  addresses, and moves to a new throwaway domain when that gets blocked too. Shields now recognises
  these services by how their addresses and script tags are built, not only by name.
* Shields also stops these services from throwing you off the page to a "please allow ads" screen.
* About 70 more ad exchanges and trackers on the list, collected from real pages.
* **The number on the shield is steady.** It used to count every retry (an ad script can ask
  hundreds of times) and every cookie on every request, so it kept climbing for as long as a page
  was open. Now each blocked thing counts once per page.
* The number no longer drops to 0 when you start a download or a page that never finishes loading.
  It starts over only when a new page is really there.

Because repeats aren't counted, the numbers are smaller than before: Emojipedia went from "99+" to
about 9, with fewer ads getting through, not more.

## Vexa Search (beta)

* **Popular sites by name.** Searching for *youtube*, *vs code* or *ny times* shows the official
  site first (175 sites, listed in the app; nothing is looked up online).
* **Typos are fixed.** *pythn tutorial* shows results for *python tutorial*, with a link to search
  for exactly what you typed. Short names work too: *ww2*, *gpu*, *gta 6*.
* **Sums and conversions** are answered on the page: `15% of 80`, `72 f in c`, `10 km to miles`.
* **More everyday topics.** VexaBot read 723 more pages about popular topics: games, science,
  history, countries, music, food and more.
* **Better order.** A page that is about exactly what you searched for comes first.
* **Faster, and out of the way.** Searches run on their own thread, so a big search can't make the
  browser stutter. The slowest test search went from 1.25 s to 0.17 s.
* **Try another engine.** Links to run the same search on DuckDuckGo, Google, Brave or Bing. They
  send your search only if you click one.

Measured on 68 test searches with known right answers: a right answer is in the top three results for 63
of them, up from 38 in 0.92. The 28 everyday searches among them were written before looking at any
results; the abbreviations (*ww2*, *gpu*, *gta 6*) were added after seeing them fail.

## Known limits

* Ads that a site serves from its own address still show, and empty ad spaces can remain.
* A site can still notice that ads are missing and ask you to allow them. Turn Shields off for that
  site from the shield button if you want to.

## Under the hood

* New: `src/main/vexa-search-worker.js` (search thread), `Vexa Search/indexer/directory.js` (site
  names), `Vexa Search/indexer/answers.js` (sums and conversions; own parser, no `eval`),
  `Vexa Search/tools/crawl-topics.js` + `VexaBot/topics.txt` (targeted crawl).
* `shields-rules.js`: `isAdRecovery()`, `isAdWall()`, `countKey()`. `shields.js`: a page's count is
  committed on `did-navigate`.
* Tests: 40 unit, 33 Vexa Search, 54 end-to-end (1 new, for ad recovery and the steady count).
