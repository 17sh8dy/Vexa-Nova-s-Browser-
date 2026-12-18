'use strict';
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const { app, shell, dialog, BrowserWindow } = require('electron');
const { JsonStore } = require('./store');
const { settings } = require('./settings');
const scan = require('./download-scan');

function uniquePath(dir, filename) {
  const safe = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '_') || 'download';
  const ext = path.extname(safe);
  const base = safe.slice(0, safe.length - ext.length);
  let candidate = path.join(dir, safe);
  const taken = (p) => fs.existsSync(p) || fs.existsSync(p + '.crdownload') || fs.existsSync(p + scan.TEMP_EXT) || fs.existsSync(p + scan.TEMP_EXT + '.crdownload');
  for (let i = 1; taken(candidate); i++) {
    candidate = path.join(dir, `${base} (${i})${ext}`);
  }
  return candidate;
}

class Downloads extends EventEmitter {
  init() {
    this.store = new JsonStore(path.join(app.getPath('userData'), 'downloads.json'), { nextId: 1, items: [] });
    // Anything that was still running when the app closed is now interrupted.
    for (const r of this.store.data.items) if (r.state === 'progressing' || r.state === 'paused') r.state = 'interrupted';
    this.live = new Map(); // id -> DownloadItem
    this.privateRecords = []; // never persisted
    this._emitTimer = null;
    // Scans cut short by quitting: run them again (the file still has its temporary name).
    for (const r of this.store.data.items) if (r.state === 'scanning') setTimeout(() => this._scanAndFinish(r), 2000);
  }

  /** Is virus scanning on and possible? */
  scanning() {
    return settings.get('scanDownloads') !== false && scan.available();
  }

  /**
   * A download finished under its temporary name: scan it, then give a clean file its real
   * name, or delete it if Windows Defender found something.
   */
  async _scanAndFinish(record) {
    const temp = record.finalPath + scan.TEMP_EXT;
    record.state = 'scanning';
    this._changed(true);
    const res = await scan.scanFile(temp);
    if (res.result === 'threat') {
      try {
        fs.unlinkSync(temp);
      } catch {
        /* already removed by Windows Security */
      }
      record.state = 'blocked';
      record.scan = 'threat';
      record.threat = res.threat || '';
      record.savePath = record.finalPath;
    } else {
      // Clean, or the scan couldn't run: give it its real name (marked "not scanned" if so).
      let final = record.finalPath;
      if (fs.existsSync(final)) final = uniquePath(path.dirname(final), path.basename(final));
      try {
        fs.renameSync(temp, final);
        record.savePath = final;
        record.filename = path.basename(final);
        record.state = 'completed';
        record.scan = res.result === 'clean' ? 'clean' : 'not-scanned';
        scan.markOfTheWeb(final, { url: record.url, referrer: record.referrer, isPrivate: record.private });
      } catch (err) {
        record.state = fs.existsSync(temp) ? 'interrupted' : 'blocked';
        record.scan = 'error';
        record.threat = '';
        record.error = String(err.message).slice(0, 200);
      }
    }
    record.endTime = Date.now();
    if (!record.private) this.store.save();
    this._changed(true);
    this.emit('done', record);
  }

  /** All records, newest first. */
  list() {
    const all = [...this.privateRecords, ...this.store.data.items];
    return all
      .map((r) => ({ ...r, exists: r.state === 'completed' ? fs.existsSync(r.savePath) : undefined }))
      .sort((a, b) => b.startTime - a.startTime);
  }

  activeCount() {
    return [...this.live.values()].filter((i) => i.getState() === 'progressing').length;
  }

  _record(id) {
    return this.store.data.items.find((r) => r.id === id) || this.privateRecords.find((r) => r.id === id);
  }

  _changed(immediate = false) {
    if (immediate) {
      clearTimeout(this._emitTimer);
      this._emitTimer = null;
      this.emit('changed');
      return;
    }
    if (this._emitTimer) return;
    this._emitTimer = setTimeout(() => {
      this._emitTimer = null;
      this.emit('changed');
    }, 200);
  }

  attach(ses, { isPrivate = false } = {}) {
    ses.on('will-download', (_event, item, webContents) => {
      const id = 'd' + this.store.data.nextId++;
      this.store.save();
      const filename = item.getFilename();
      const scanning = this.scanning();
      let finalPath = null;
      if (settings.get('askDownloadLocation')) {
        if (scanning) {
          // We need the chosen name now, to download under the temporary one.
          const owner = (webContents && BrowserWindow.fromWebContents(webContents.hostWebContents || webContents)) || BrowserWindow.getFocusedWindow();
          const picked = dialog.showSaveDialogSync(owner || undefined, { defaultPath: path.join(settings.downloadDir(), filename) });
          if (!picked) {
            _event.preventDefault(); // cancelled the dialog: no download
            return;
          }
          finalPath = picked;
        } else item.setSaveDialogOptions({ defaultPath: path.join(settings.downloadDir(), filename) });
      } else {
        const dir = settings.downloadDir();
        try {
          fs.mkdirSync(dir, { recursive: true });
        } catch {
          /* ignore — Chromium will report an error */
        }
        finalPath = uniquePath(dir, filename);
        if (!scanning) item.setSavePath(finalPath);
      }
      if (scanning) item.setSavePath(finalPath + scan.TEMP_EXT);
      else finalPath = null;

      const record = {
        id,
        url: item.getURL(),
        filename,
        savePath: finalPath || item.getSavePath(),
        finalPath, // set while the file has its temporary (scan) name
        referrer: webContents && !webContents.isDestroyed() ? webContents.getURL() : '',
        totalBytes: item.getTotalBytes(),
        receivedBytes: 0,
        mime: item.getMimeType(),
        state: 'progressing',
        startTime: Date.now(),
        endTime: null,
        private: isPrivate
      };
      if (finalPath) record.filename = path.basename(finalPath);
      if (isPrivate) this.privateRecords.push(record);
      else this.store.data.items.push(record);
      this.live.set(id, item);

      item.on('updated', (_e, state) => {
        record.receivedBytes = item.getReceivedBytes();
        record.totalBytes = item.getTotalBytes();
        if (!record.finalPath) {
          record.savePath = item.getSavePath() || record.savePath;
          if (record.savePath) record.filename = path.basename(record.savePath);
        }
        record.state = state === 'interrupted' ? 'interrupted' : item.isPaused() ? 'paused' : 'progressing';
        this._changed();
      });

      item.once('done', (_e, state) => {
        record.receivedBytes = item.getReceivedBytes();
        record.totalBytes = item.getTotalBytes() || record.receivedBytes;
        this.live.delete(id);
        if (record.finalPath) {
          if (state === 'completed') return this._scanAndFinish(record);
          try {
            fs.unlinkSync(record.finalPath + scan.TEMP_EXT); // a cancelled or failed download leaves nothing behind
          } catch {
            /* Chromium already removed it */
          }
        } else {
          record.savePath = item.getSavePath() || record.savePath;
          if (record.savePath) record.filename = path.basename(record.savePath);
        }
        record.state = state; // completed | cancelled | interrupted
        record.endTime = Date.now();
        if (!isPrivate) this.store.save();
        this._changed(true);
        this.emit('done', record);
      });

      if (!isPrivate) this.store.save();
      this._changed(true);
      this.emit('started', record, webContents);
    });
  }

  action(id, action) {
    const item = this.live.get(id);
    const record = this._record(id);
    if (!record) throw new Error('Unknown download');
    switch (action) {
      case 'pause':
        if (item && !item.isPaused()) item.pause();
        record.state = 'paused';
        break;
      case 'resume':
        if (item && item.canResume()) item.resume();
        record.state = 'progressing';
        break;
      case 'cancel':
        if (item) item.cancel();
        break;
      case 'open':
        if (record.state === 'completed') return shell.openPath(record.savePath);
        break;
      case 'show':
        if (record.savePath && fs.existsSync(record.savePath)) shell.showItemInFolder(record.savePath);
        else shell.openPath(path.dirname(record.savePath || settings.downloadDir()));
        break;
      case 'remove':
        if (item) item.cancel();
        this.store.data.items = this.store.data.items.filter((r) => r.id !== id);
        this.privateRecords = this.privateRecords.filter((r) => r.id !== id);
        this.store.save();
        break;
      default:
        throw new Error('Unknown action');
    }
    this._changed(true);
    return true;
  }

  /** Remove finished entries from the list (files are kept). */
  /** Forget finished downloads (optionally only those started at or after `since`). Files stay on disk. */
  clearFinished(since = 0) {
    const keep = (r) => this.live.has(r.id) || (since > 0 && r.startTime < since);
    this.store.data.items = this.store.data.items.filter(keep);
    this.privateRecords = this.privateRecords.filter(keep);
    this.store.save();
    this._changed(true);
  }

  forgetPrivate(sessionRecordsFilter) {
    this.privateRecords = this.privateRecords.filter((r) => !sessionRecordsFilter(r));
    this._changed(true);
  }
}

module.exports = { downloads: new Downloads() };
