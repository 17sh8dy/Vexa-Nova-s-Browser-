'use strict';
// Vexa Shields — the pure part: block lists, matching, tracking-parameter removal and
// HTTPS-upgrade eligibility. No Electron here, so all of it is unit-tested with plain Node.
//
// The ad / tracker / fingerprinter lists are Vexa's own, hand-curated lists of well-known
// third-party hosts (facts about which hosts serve ads, not copied from any filter list).
// They are deliberately smaller than EasyList-style lists: they block the networks seen on
// real sites and avoid hosts that sites need to work (sign-in SDKs, fraud checks, video players).
// The malicious host list is a snapshot of abuse.ch URLhaus (CC0), refreshed at build time
// by scripts/update-shield-lists.js. Vexa never downloads anything at run time.

const fs = require('fs');
const path = require('path');
const { siteOf } = require('./url');

// Entry forms: "example.com" blocks the host and every subdomain;
// "example.com/path" blocks only URLs whose path starts with /path ("*" matches anything).
const ADS = `
doubleclick.net googlesyndication.com googleadservices.com adservice.google.com 2mdn.net
adnxs.com adsrvr.org rubiconproject.com pubmatic.com openx.net criteo.com criteo.net
taboola.com outbrain.com amazon-adsystem.com advertising.com adform.net smartadserver.com
casalemedia.com indexww.com media.net yieldmo.com sharethrough.com triplelift.com 3lift.com
teads.tv moatads.com adsafeprotected.com doubleverify.com serving-sys.com contextweb.com
gumgum.com spotxchange.com spotx.tv springserve.com lijit.com sovrn.com bidswitch.net
mathtag.com adroll.com revcontent.com mgid.com zedo.com propellerads.com popads.net
popcash.net adcash.com exoclick.com trafficjunky.net juicyads.com ads-twitter.com
ads.linkedin.com ads.yahoo.com gemini.yahoo.com yieldlab.net smaato.net inmobi.com
adtelligent.com onetag-sys.com seedtag.com kargo.com undertone.com districtm.io emxdgt.com
rhythmone.com unrulymedia.com tremorhub.com 33across.com 360yield.com improvedigital.com
adkernel.com adition.com zemanta.com nativo.com primis.tech connatix.com vidazoo.com
adthrive.com ezoic.net ezojs.com buysellads.com carbonads.net googletagservices.com
adsterra.com hilltopads.net clickadu.com admaven.com a-ads.com bidvertiser.com
infolinks.com yllix.com richpush.co pushground.com adspyglass.com ad-maven.com
trafficstars.com tsyndicate.com realsrv.com magsrv.com adskeeper.com lkqd.net
adcolony.com applovin.com vungle.com chartboost.com unityads.unity3d.com
adsystem.amazon.com aax.amazon-adsystem.com ad.atdmt.com atdmt.com
pub.network fsrv.io servenobid.com a-mo.net a-mx.com amxrtb.com 1rx.io sonobi.com
ingage.tech programmaticx.ai kueezrtb.com cootlogix.com yellowblue.io openwebmp.com
minutemedia-prebid.com richaudience.com adtarget.biz krushmedia.com plusoneads.com
smilewanted.com loopme.me omnitagjs.com 4dex.io rtb.mx rfihub.com postrelease.com
dxtech.ai rbstsystems.live marphezis.com trustedstack.com nexx360.io bfmio.com
dotomi.com the-ozone-project.com stackadapt.com adentifi.com sitescout.com adotmob.com
acuityplatform.com turn.com s-onetag.com ay.delivery shigotech.io bricks-co.com sparteo.com
adswizz.com concert.io ssp.disqus.com pubgw.yahoo.com adtrafficquality.google
geoedge.be clean.gg cadmus.script.ac tag.wknd.ai
`;

// Ad-recovery services: scripts a site loads to detect a blocker and then deliver the same
// ads (or a "turn off your ad blocker" wall) through hosts of their own. Without these, the
// ads the list above stops simply come back through the service. Counted as ads.
const AD_RECOVERY = `
html-load.com html-load.cc content-loader.com css-load.com 07c225f3.online ad-shield.io
error-report.com btloader.com ad-delivery.net dns-finder.com fundingchoicesmessages.google.com
getadmiral.com blockthrough.com content-settings.com site-config.com cdn-vitals.com frfigures.com
`;

const TRACKERS = `
google-analytics.com analytics.google.com googletagmanager.com stats.g.doubleclick.net
connect.facebook.net/*/fbevents.js connect.facebook.net/signals facebook.com/tr
hotjar.com hotjar.io mouseflow.com fullstory.com crazyegg.com luckyorange.com
luckyorange.net clarity.ms mixpanel.com mxpnl.com segment.io cdn.segment.com
api.segment.io amplitude.com heap.io heapanalytics.com kissmetrics.com chartbeat.com
chartbeat.net parsely.com parse.ly nr-data.net omtrdc.net 2o7.net demdex.net
everesttech.net krxd.net bluekai.com exelator.com rlcdn.com agkn.com adsymptotic.com
tapad.com liadm.com pippio.com crwdcntrl.net addthis.com sharethis.com quantcount.com
quantserve.com scorecardresearch.com comscore.com imrworldwide.com mookie1.com
mc.yandex.ru mc.yandex.com top-fwz1.mail.ru hm.baidu.com cnzz.com analytics.tiktok.com
tr.snapchat.com sc-static.net ct.pinterest.com px.ads.linkedin.com snap.licdn.com
analytics.twitter.com static.ads-twitter.com alb.reddit.com events.redditmedia.com
q.quora.com bat.bing.com statcounter.com histats.com appsflyer.com adjust.com
kochava.com siteimproveanalytics.com rum-static.pingdom.net tealiumiq.com
mparticle.com branch.io/v1/pageview bounceexchange.com bouncex.net
onesignal.com/api/v1/sync zdassets.com/ekr quantummetric.com contentsquare.net
smartlook.com inspectlet.com clicktale.net decibelinsight.net glassboxdigital.io
id5-sync.com id5-tech.io ad.gt ml314.com permutive.app permutive.com prmutv.co hadronid.net
eyeota.net securedvisit.com ups.analytics.yahoo.com cloudflareinsights.com sail-track.com
rapidedge.io trinityanalytics.io uidapi.com connectid.analytics.yahoo.com ats-wrapper.privacymanager.io
`;

// Commercial browser-fingerprinting services (not fraud-prevention ones, which banks need).
const FINGERPRINTERS = `
fpjs.io fpcdn.io openfpcdn.io fpnpmcdn.net fingerprintjs.com/api
`;

// Query parameters that only exist to track the click. Removed from top-level navigations.
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'mc_eid', 'mc_cid',
  'igshid', 'igsh', 'yclid', 'ysclid', '_hsenc', '_hsmi', '__hssc', '__hstc', '__hsfp', 'hsctatracking',
  'twclid', 'ttclid', 'li_fat_id', 'epik', 'scclid', 'rdt_cid', 'oly_anon_id', 'oly_enc_id',
  'vero_id', 'vero_conv', 'mkt_tok', '_openstat', 'wickedid', 's_cid', 'srsltid', 'si_trk',
  'ef_id', 'irclickid', 'ncid', 'sms_click', 'sms_source', 'sms_uph', 'ml_subscriber',
  'ml_subscriber_hash', 'rb_clickid', 'soc_src', 'soc_trk', 'cvid', 'oicd', 'gad_source',
  '_kx', 'trk_contact', 'trk_msg', 'trk_module', 'trk_sid', 'mtm_cid', 'pk_cid', 'unicorn_click_id'
]);
// Any parameter with these prefixes is tracking (utm_source, utm_medium, …).
const TRACKING_PREFIXES = ['utm_', 'pk_campaign', 'pk_kwd', 'mtm_campaign', 'mtm_kwd', 'hsa_'];

function parseList(text) {
  const hosts = new Set();
  const paths = new Map(); // host -> [RegExp]
  for (const raw of text.split(/\s+/)) {
    const entry = raw.trim().toLowerCase();
    if (!entry || entry.startsWith('#')) continue;
    const slash = entry.indexOf('/');
    if (slash < 0) {
      hosts.add(entry);
      continue;
    }
    const host = entry.slice(0, slash);
    const glob = entry.slice(slash).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^?#]*');
    if (!paths.has(host)) paths.set(host, []);
    paths.get(host).push(new RegExp('^' + glob));
  }
  return { hosts, paths };
}

const LISTS = {
  ads: parseList(ADS + AD_RECOVERY),
  trackers: parseList(TRACKERS),
  fingerprinting: parseList(FINGERPRINTERS)
};

let malicious = null;
function maliciousHosts() {
  if (malicious) return malicious;
  malicious = new Set();
  try {
    const text = fs.readFileSync(path.join(__dirname, 'data', 'shields', 'malicious-hosts.txt'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const h = line.trim().toLowerCase();
      if (h && !h.startsWith('#')) malicious.add(h);
    }
  } catch {
    /* list missing: malicious-site protection has nothing to match */
  }
  return malicious;
}

/** Every suffix of a hostname that could be a list entry: a.b.example.com → [a.b.example.com, b.example.com, example.com]. */
function suffixes(host) {
  const labels = String(host || '').toLowerCase().replace(/\.$/, '').split('.');
  const out = [];
  for (let i = 0; i < labels.length - 1; i++) out.push(labels.slice(i).join('.'));
  return out;
}

function listHas(list, host, pathname) {
  for (const s of suffixes(host)) {
    if (list.hosts.has(s)) return true;
    const rx = list.paths.get(s);
    if (rx && rx.some((r) => r.test(pathname || '/'))) return true;
  }
  return false;
}

/**
 * Which Shields category (if any) a URL's host belongs to.
 * @returns {'ads'|'trackers'|'fingerprinting'|null}
 */
function classify(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!/^(https?|wss?):$/.test(u.protocol)) return null;
  const path = u.pathname.toLowerCase();
  if (listHas(LISTS.fingerprinting, u.hostname, path)) return 'fingerprinting';
  if (listHas(LISTS.ads, u.hostname, path)) return 'ads';
  if (listHas(LISTS.trackers, u.hostname, path)) return 'trackers';
  return null;
}

/**
 * Does this third-party request belong to an ad-recovery service? These services move to a new,
 * meaningless domain whenever the old one gets blocked, so hosts alone can't keep up. What they
 * can't easily change is how their addresses are built, and no ordinary CDN builds them so:
 *   - a loader named after the page:   /script/<base64 of the page's hostname>.js
 *   - ads tunnelled through a proxy:   /word/x1y/2z3/<page's hostname>/abc/<very long code>
 *   - the page's ad scripts renamed: /8aqc/<three or more long codes in a row>…
 *   - a detection + delivery bundle:   /public/js/g_17885aq/…   or   /aadetect/…
 * @param {string} url      the request
 * @param {string} topHost  hostname of the page in the tab
 */
function isAdRecovery(url, topHost) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const p = u.pathname;
  if (/^\/aadetect\//.test(p) || /^\/public\/js\/g_[a-z0-9]{6,10}\//.test(p)) return true;
  if (/^\/[a-z0-9]{4}(\/(?=[a-z]*\d)[a-z0-9]{18,64}){3,}/.test(p)) return true;
  if (!topHost) return false;
  const loader = /^\/script\/([A-Za-z0-9_-]{8,})={0,2}\.js$/.exec(p);
  if (loader) {
    const named = Buffer.from(loader[1], 'base64url').toString('latin1').toLowerCase();
    return named === topHost || topHost === 'www.' + named || topHost.endsWith('.' + named);
  }
  const parts = p.split('/').slice(1);
  const at = parts.indexOf(topHost);
  return at >= 3 && at <= 6 && at === parts.length - 3 && parts.slice(1, at).every((x) => /^[a-z0-9]{2,4}$/.test(x)) && /^[a-z0-9]{2,4}$/.test(parts[at + 1]) && /^[a-z0-9]{40,}$/.test(parts[at + 2]);
}

// CDNs and platforms shared by countless sites.
const SHARED_HOSTING = new Set(['jsdelivr.net', 'unpkg.com', 'cloudflare.com', 'cloudfront.net', 'googleapis.com', 'gstatic.com', 'google.com', 'amazonaws.com', 'akamaihd.net', 'akamaized.net', 'fastly.net', 'azureedge.net', 'b-cdn.net', 'bootstrapcdn.com', 'jquery.com', 'githubusercontent.com', 'wp.com', 'shopify.com', 'cloudinary.com']);

/** The "please allow ads" wall an ad-recovery script sends the whole tab to, or its reload-and-retry. */
function isAdWall(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return suffixes(u.hostname).includes('error-report.com') || u.searchParams.has('_as_bfa_retry');
}

/**
 * What makes a blocked thing "the same thing" for the count on the Shields button.
 * Ads and trackers: one per host and first path segment, because ad scripts ask the same
 * exchange again and again with new ids. Cookies: one per site that tried to use them.
 */
function countKey(kind, what) {
  let u;
  try {
    u = new URL(what);
  } catch {
    return String(what);
  }
  if (kind === 'cookies') return siteOf(u.hostname) || u.hostname;
  return u.hostname + '/' + (u.pathname.split('/')[1] || '');
}

function isMaliciousHost(host) {
  const set = maliciousHosts();
  if (!set.size) return false;
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  if (set.has(h)) return true;
  return suffixes(h).some((s) => set.has(s));
}

function isTrackingParam(name) {
  const k = name.toLowerCase();
  return TRACKING_PARAMS.has(k) || TRACKING_PREFIXES.some((p) => k.startsWith(p));
}

/**
 * Remove click-tracking parameters from a URL.
 * @returns {{ url: string, removed: number }} url is unchanged when nothing was removed
 */
function stripTrackingParams(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return { url, removed: 0 };
  }
  if (!/^https?:$/.test(u.protocol) || !u.search) return { url, removed: 0 };
  const keep = [];
  let removed = 0;
  // Work on the raw query so parameters we keep are byte-for-byte unchanged.
  for (const part of u.search.slice(1).split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    let name = eq < 0 ? part : part.slice(0, eq);
    try {
      name = decodeURIComponent(name.replace(/\+/g, ' '));
    } catch {
      /* keep raw */
    }
    if (isTrackingParam(name)) removed++;
    else keep.push(part);
  }
  if (!removed) return { url, removed: 0 };
  u.search = keep.length ? '?' + keep.join('&') : '';
  return { url: u.href, removed };
}

const NON_PUBLIC_TLDS = new Set(['localhost', 'local', 'lan', 'internal', 'intranet', 'home', 'corp', 'test', 'example', 'invalid', 'onion', 'arpa', 'localdomain']);

/** Should Vexa try https:// first for this http:// URL? Only public hostnames on the default port. */
function httpsUpgradeCandidate(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.')) return null; // single-label intranet names
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return null; // IP literals
  const tld = host.split('.').pop();
  if (NON_PUBLIC_TLDS.has(tld) || host.endsWith('.home.arpa')) return null;
  u.protocol = 'https:';
  return u.href;
}

// The protections, in display order. `cookies` is third-party cookie blocking.
const PROTECTIONS = ['ads', 'trackers', 'cookies', 'fingerprinting', 'https', 'malicious', 'params', 'popups'];

module.exports = { classify, isAdRecovery, isAdWall, SHARED_HOSTING, countKey, isMaliciousHost, maliciousHosts, stripTrackingParams, isTrackingParam, httpsUpgradeCandidate, suffixes, PROTECTIONS, LISTS };
