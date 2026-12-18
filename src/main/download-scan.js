'use strict';
// Download virus scanning (0.92). A download is saved under a temporary name ending in
// TEMP_EXT, so nothing can open or run it; when it finishes, Windows Defender's command-line
// scanner checks the whole file, and only a clean file gets its real name.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const TEMP_EXT = '.vexa-scan';
const SCAN_TIMEOUT = 5 * 60 * 1000;

let cachedScanner;
/** MpCmdRun.exe (newest Defender platform first), or null when there is none (or not Windows). */
function scannerPath() {
  if (cachedScanner !== undefined) return cachedScanner;
  cachedScanner = null;
  if (process.platform !== 'win32') return cachedScanner;
  const candidates = [];
  const platformDir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows Defender', 'Platform');
  try {
    const versions = fs.readdirSync(platformDir).filter((v) => /^\d+(\.\d+)*(-\d+)?$/.test(v));
    versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) candidates.push(path.join(platformDir, v, 'MpCmdRun.exe'));
  } catch {
    /* no platform folder */
  }
  candidates.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe'));
  cachedScanner = candidates.find((p) => fs.existsSync(p)) || null;
  return cachedScanner;
}

/** End-to-end tests only: decide by file name instead of running Defender. */
const fake = () => process.env.VEXA_FAKE_SCAN === '1';

function available() {
  return fake() || !!scannerPath();
}

/** Defender prints "Threat : Virus:DOS/EICAR_Test_File" for each detection. */
function threatName(output) {
  const m = /Threat\s*:\s*(.+)/i.exec(String(output || ''));
  return m ? m[1].trim().slice(0, 120) : '';
}

// One scan at a time: several finishing downloads queue up instead of competing.
let queue = Promise.resolve();

/**
 * Scan one file.
 * @returns {Promise<{ result: 'clean' | 'threat' | 'unavailable' | 'error', threat?: string, detail?: string }>}
 */
function scanFile(file) {
  const run = () =>
    new Promise((resolve) => {
      // Defender's real-time protection may already have removed it while it was written.
      if (!fs.existsSync(file)) return resolve({ result: 'threat', threat: 'Removed by Windows Security' });
      if (fake()) return resolve(/eicar/i.test(path.basename(file)) ? { result: 'threat', threat: 'Virus:DOS/EICAR_Test_File' } : { result: 'clean' });
      const exe = scannerPath();
      if (!exe) return resolve({ result: 'unavailable' });
      execFile(exe, ['-Scan', '-ScanType', '3', '-File', file, '-DisableRemediation'], { timeout: SCAN_TIMEOUT, windowsHide: true }, (err, stdout, stderr) => {
        const code = err ? (typeof err.code === 'number' ? err.code : -1) : 0;
        if (code === 2) return resolve({ result: 'threat', threat: threatName(stdout) || 'Virus found' });
        if (!fs.existsSync(file)) return resolve({ result: 'threat', threat: 'Removed by Windows Security' });
        if (code === 0) return resolve({ result: 'clean' });
        resolve({ result: 'error', detail: (err && err.killed ? 'timed out' : String(stderr || stdout || (err && err.message) || code)).trim().slice(0, 200) });
      });
    });
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

/** Mark a file as downloaded from the internet, so Windows SmartScreen checks it when it is first run. */
function markOfTheWeb(file, { url = '', referrer = '', isPrivate = false } = {}) {
  if (process.platform !== 'win32') return;
  const ads = file + ':Zone.Identifier';
  try {
    if (fs.existsSync(ads)) return; // Chromium already wrote one
  } catch {
    /* not NTFS */
  }
  const lines = ['[ZoneTransfer]', 'ZoneId=3'];
  // Like Chrome, private windows leave the addresses out.
  if (!isPrivate && /^https?:/i.test(referrer)) lines.push('ReferrerUrl=' + referrer);
  if (!isPrivate && /^https?:/i.test(url)) lines.push('HostUrl=' + url);
  try {
    fs.writeFileSync(ads, lines.join('\r\n') + '\r\n');
  } catch {
    /* FAT/exFAT drives have no alternate data streams */
  }
}

module.exports = { TEMP_EXT, scannerPath, available, scanFile, threatName, markOfTheWeb };
