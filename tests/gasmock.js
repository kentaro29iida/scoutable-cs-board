// 画面のサーバー側（WebApp.js）を node で動かすための、Apps Script のごく簡単なまね。
// スプレッドシート・スクリプトのプロパティ・一時保存・日付の書式だけ。架空のデータで使う。
const crypto = require('crypto');

function fmt(date, pattern) {
  // Asia/Tokyo（+9時間）で書く
  const d = new Date(date.getTime() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return pattern
    .replace('yyyy', d.getUTCFullYear()).replace('MM', p(d.getUTCMonth() + 1)).replace('dd', p(d.getUTCDate()))
    .replace('HH', p(d.getUTCHours())).replace('mm', p(d.getUTCMinutes())).replace('ss', p(d.getUTCSeconds()));
}

function makeSheet(name, rows) {
  const data = rows.map((r) => r.slice());
  const width = () => data.reduce((w, r) => Math.max(w, r.length), 0);
  // タブの大きさ（新しいタブは 1000行 × 26列。中身がそれより大きければ中身に合わせる）
  const grid = { rows: Math.max(1000, data.length), cols: Math.max(26, width()) };
  const sheet = {
    data,
    grid,
    writes: 0,
    getName: () => name,
    getSheetId: () => 1,
    getLastRow: () => data.length,
    getLastColumn: () => width(),
    getMaxRows: () => grid.rows,
    getMaxColumns: () => grid.cols,
    insertRowsAfter: (after, n) => { grid.rows += n; return sheet; },
    insertColumnsAfter: (after, n) => { grid.cols += n; return sheet; },
    deleteRows: (start, n) => {
      if (start < 1 || start + n - 1 > grid.rows) throw new Error('行の範囲がタブの外です');
      data.splice(start - 1, n); grid.rows -= n; sheet.writes++;
    },
    deleteColumns: (start, n) => {
      if (start < 1 || start + n - 1 > grid.cols) throw new Error('列の範囲がタブの外です');
      data.forEach((r) => { r.splice(start - 1, n); }); grid.cols -= n; sheet.writes++;
    },
    clearContents: () => { data.length = 0; sheet.writes++; },
    setFrozenRows: () => sheet,
    appendRow: (row) => {
      data.push(row.map((v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v)));
      grid.rows = Math.max(grid.rows, data.length); grid.cols = Math.max(grid.cols, row.length);
      sheet.writes++;
    },
    getRange: (r, c, nr, nc) => {
      nr = nr || 1; nc = nc || 1;
      const read = (display) => {
        if (c + nc - 1 > grid.cols || r + nr - 1 > grid.rows) throw new Error('範囲の座標がシートの大きさを超えています');
        const out = [];
        for (let i = 0; i < nr; i++) {
          const row = data[r - 1 + i] || [];
          const o = [];
          for (let j = 0; j < nc; j++) {
            const v = row[c - 1 + j];
            o.push(display ? (v == null ? '' : v instanceof Date ? fmt(v, 'yyyy/MM/dd') : String(v)) : (v == null ? '' : v));
          }
          out.push(o);
        }
        return out;
      };
      const range = {
        getValues: () => read(false),
        getDisplayValues: () => read(true),
        getValue: () => read(false)[0][0],
        setValues: (vals) => {
          vals.forEach((row, i) => {
            while (data.length < r + i) data.push([]);
            row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; });
          });
          grid.rows = Math.max(grid.rows, r + vals.length - 1);
          grid.cols = Math.max(grid.cols, c + (vals[0] ? vals[0].length : 0) - 1);
          sheet.writes++;
          return range;
        },
        setValue: (v) => range.setValues([[v]]),
        setNumberFormat: () => range,
        setFontWeight: () => range,
        createTextFinder: (text) => {
          const f = {
            matchEntireCell: () => f, matchCase: () => f,
            findAll: () => {
              const cells = [];
              for (let i = 0; i < nr; i++) {
                for (let j = 0; j < nc; j++) {
                  const v = (data[r - 1 + i] || [])[c - 1 + j];
                  if (String(v == null ? '' : v) === text) cells.push({ getRow: () => r + i });
                }
              }
              return cells;
            },
          };
          return f;
        },
      };
      return range;
    },
  };
  return sheet;
}

/**
 * @param {Object<string, Array<Array>>} tabs タブ名 → 行（1行目は見出し）
 * @param {string} email 画面を開いた人
 */
module.exports = function gasMock(tabs, email) {
  const sheets = {};
  Object.keys(tabs).forEach((n) => { sheets[n] = makeSheet(n, tabs[n]); });
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    getSheets: () => Object.keys(sheets).map((n) => sheets[n]),
    insertSheet: (n) => (sheets[n] = makeSheet(n, [])),
  };
  const props = {};
  const cache = {};
  const counts = { propReads: 0 };
  return {
    sheets,
    props,
    cache,
    counts,
    globals: {
      SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ({ getSheetByName: () => ({ getSheetId: () => 7 }) }) },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: (k) => { counts.propReads++; return k in props ? props[k] : null; },
          setProperty: (k, v) => { props[k] = String(v); },
          setProperties: (o) => { Object.keys(o).forEach((k) => { props[k] = String(o[k]); }); },
          getProperties: () => { counts.propReads++; return Object.assign({}, props); },
        }),
      },
      CacheService: {
        getScriptCache: () => ({
          get: (k) => (k in cache ? cache[k] : null),
          put: (k, v) => { cache[k] = v; },
          getAll: (ks) => { const o = {}; ks.forEach((k) => { if (k in cache) o[k] = cache[k]; }); return o; },
          putAll: (o) => { Object.assign(cache, o); },
          remove: (k) => { delete cache[k]; },
        }),
      },
      Utilities: {
        formatDate: (d, tz, p) => fmt(d, p),
        parseDate: (s) => new Date(String(s).replace(' ', 'T') + ':00+09:00'),
        DigestAlgorithm: { MD5: 'md5' },
        Charset: { UTF_8: 'utf8' },
        computeDigest: (alg, s) => Array.from(crypto.createHash('md5').update(s, 'utf8').digest()),
        base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
      },
      Session: { getActiveUser: () => ({ getEmail: () => email }), getScriptTimeZone: () => 'Asia/Tokyo' },
      HtmlService: {
        createHtmlOutput: (html) => { const o = { setTitle: () => o, addMetaTag: () => o, getContent: () => html }; return o; },
      },
      LockService: {
        getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }),
        getDocumentLock: () => ({ tryLock: () => true, releaseLock: () => {} }),
      },
    },
  };
};
