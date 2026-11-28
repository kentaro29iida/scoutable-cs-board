/**
 * 手順4：ヨミ（トライアルのお客様）の段階を判定し、CSボードの「データ_ヨミ」に書き出す（§20.4）。
 * 材料は受注シート（トライアルの受注・本契約の受注・トライアルの情報）と Zoho 商談（ステージ・日程）。
 * メールと決定報告Chat からの補正は手順5以降で足す。判定の根拠は全件に残す。
 */

var YOMI_STAGE = {
  APPLIED: '申込受付',
  ONBO_PLAN: 'オンボ調整中',
  ONBO_DONE: 'オンボ実施中',
  TRIAL: '稼働中（トライアル）',
  DECIDING: '本契約判断中'
};

var YOMI_HEADER = [
  '照合キー (company_key)', '会社 (company)', '代理店 (agency)', '媒体 (media)', '段階 (stage)',
  '止まっている (stuck)', '受注日 (order_date)', 'トライアル開始 (trial_start)', 'トライアル終了 (trial_end)',
  'オンボ日 (onbo)', '前回連絡 (last_contact)', '最後の動き (last_event)', 'Zohoのステージ (zoho_stage)',
  'Zohoの更新日 (zoho_updated)', '判定の根拠 (reason)', '受注シートの行 (order_row)'
];

/**
 * ヨミの段階を判定する（純粋関数）。
 * @param {Array<Array>} orders データ_受注の行
 * @param {Array<Array>} deals データ_Zoho商談の行
 * @param {string} today 'yyyy-mm-dd'
 * @param {{trialDays:number, stuckDays:number, zohoOnlyDays:number, lostStages:string[],
 *          trialStages:string[], decidingStages:string[], agentWords:string[]}} opt
 *   ステージ名と for エージェントの言葉は設定_全般から渡す（コードに書かない）
 * @param {function(*):string} toYmd
 * @return {{rows:Array<Array>, moved:number, lost:number}}
 */
function buildYomi(orders, deals, today, opt, toYmd) {
  var O = function (k) { return headerIndex(ORDER_HEADER, k); };
  var D = function (k) { return headerIndex(ZOHO_DEAL_HEADER, k); };

  // 会社ごとの最新のトライアル受注と、本契約・延長の受注日
  var trials = {}, paid = {};
  orders.forEach(function (r) {
    var key = String(r[O('company_key')] || '');
    if (!key) return;
    var date = toYmd(r[O('order_date')]);
    if (r[O('kind')] === 'トライアル') {
      if (!trials[key] || date >= trials[key].date) trials[key] = { date: date, row: r };
    } else {
      (paid[key] = paid[key] || []).push(date);
    }
  });

  // 会社ごとに、いちばん新しく更新された商談
  var dealBy = {};
  deals.forEach(function (r) {
    var key = String(r[D('company_key')] || '');
    if (!key) return;
    var up = toYmd(r[D('updated')]);
    if (!dealBy[key] || up > dealBy[key].updated) dealBy[key] = { updated: up, row: r };
  });

  // 受注シートにトライアルがないのに、Zoho ではトライアル中の商談（9月より前の受注など）も拾う
  Object.keys(dealBy).forEach(function (key) {
    if (trials[key]) return;
    var d = dealBy[key];
    var name = String(d.row[D('deal_name')]);
    if (opt.trialStages.indexOf(String(d.row[D('stage')])) < 0) return;
    var nameKeyless = name.replace(/\s+/g, '').toLowerCase();
    if (opt.agentWords.some(function (w) { return nameKeyless.indexOf(w.replace(/\s+/g, '').toLowerCase()) >= 0; })) return;
    // 日付のない商談は判断できないので拾わない。トライアルの日付が直近 zohoOnlyDays 日以内のものだけ
    var since = toYmd(d.row[D('trial_start')]);
    var last = toYmd(d.row[D('trial_end')]) || since;
    if (!last || daysBetween(last, today) > opt.zohoOnlyDays) return;
    trials[key] = { date: since || last, row: null, zohoOnly: true, deal: d.row };
  });

  var rows = [], moved = 0, lost = 0;
  Object.keys(trials).forEach(function (key) {
    var t = trials[key], r = t.row || [];
    // 本契約・延長の受注がトライアルより後にあれば、契約中へ移っている
    if ((paid[key] || []).some(function (d) { return d >= t.date; })) { moved++; return; }

    var deal = t.zohoOnly ? t.deal : (dealBy[key] && dealBy[key].updated >= t.date ? dealBy[key].row : null);
    var stage = deal ? String(deal[D('stage')]) : '';
    if (opt.lostStages.indexOf(stage) >= 0) { lost++; return; }

    // 日程：Zoho の商談を優先し、なければ受注シートのトライアルの情報から
    var fromOrder = t.zohoOnly ? extractSchedule('', t.date) : extractSchedule(r[O('trial_info')], t.date);
    var pick = function (k, orderValue) { return (deal && toYmd(deal[D(k)])) || orderValue || ''; };
    var trialStart = pick('trial_start', toYmd(r[O('start')]) || fromOrder.trialStart);
    var trialEnd = pick('trial_end', toYmd(r[O('end')]) || fromOrder.trialEnd);
    var onbo = pick('onbo', fromOrder.onbo);
    var lastContact = deal ? toYmd(deal[D('last_contact')]) : '';
    if (!trialStart && trialEnd) {
      trialStart = addDays_(trialEnd, -(opt.trialDays - 1)); // 「12/2トライアル終了」だけのときは日数から逆算
    }
    if (trialStart && !trialEnd) {
      trialEnd = addDays_(trialStart, opt.trialDays - 1); // 終わりの記載がなければトライアルの日数から
    }

    var st, why = [];
    if (opt.decidingStages.indexOf(stage) >= 0) {
      st = YOMI_STAGE.DECIDING;
      why.push('Zoho が' + stage + (stage === '正式受注' ? '（受注シートに本契約がまだない）' : ''));
    } else if (trialEnd && trialEnd < today) {
      st = YOMI_STAGE.DECIDING; why.push('トライアル終了 ' + trialEnd + ' を過ぎた');
    } else if (trialStart && trialStart <= today) {
      st = YOMI_STAGE.TRIAL; why.push('トライアル ' + trialStart + '〜' + (trialEnd || ''));
    } else if (onbo) {
      // オンボの日が決まったら「実施中」（モックの分け方）。開始日の前まで
      st = YOMI_STAGE.ONBO_DONE; why.push('オンボ ' + onbo + (onbo <= today ? ' 実施済み' : ' 予定') + '、開始前');
    } else if (trialStart) {
      st = YOMI_STAGE.ONBO_PLAN; why.push('開始予定 ' + trialStart + '、オンボの日は未定');
    } else {
      st = YOMI_STAGE.APPLIED; why.push('日程の記載なし');
    }
    why.push(t.zohoOnly ? '出どころ：Zoho 商談のみ（受注シートにトライアルの行がない）' :
      deal ? '出どころ：受注シート＋Zoho 商談' + (stage ? '（' + stage + '）' : '') : '出どころ：受注シート');

    // 最後の動き：受注日・オンボ・開始・終了・前回連絡のうち、今日までで一番新しいもの
    var lastEvent = [t.date, onbo, trialStart, trialEnd, lastContact].reduce(function (acc, d) {
      return d && d <= today && d > acc ? d : acc;
    }, '');
    // 止まっている：最後の動きから stuckDays 日を超え、この先の予定（オンボ・開始・終了）もない
    var hasPlan = [onbo, trialStart, trialEnd].some(function (d) { return d && d > today; });
    var stuck = !!lastEvent && daysBetween(lastEvent, today) > opt.stuckDays && !hasPlan;

    rows.push([
      key, t.zohoOnly ? deal[D('company')] : r[O('company')], t.zohoOnly ? '' : r[O('agency')],
      t.zohoOnly ? '' : r[O('media')], st, stuck ? '止まっている' : '',
      t.zohoOnly ? '' : t.date, trialStart, trialEnd, onbo, lastContact, lastEvent, stage,
      deal ? toYmd(deal[D('updated')]) : '', why.join('。'), t.zohoOnly ? '' : r[O('row')]
    ]);
  });

  var order = [YOMI_STAGE.APPLIED, YOMI_STAGE.ONBO_PLAN, YOMI_STAGE.ONBO_DONE, YOMI_STAGE.TRIAL, YOMI_STAGE.DECIDING];
  rows.sort(function (a, b) {
    return order.indexOf(a[4]) - order.indexOf(b[4]) || String(a[6]).localeCompare(String(b[6]));
  });
  return { rows: rows, moved: moved, lost: lost };
}

/** 'yyyy-mm-dd' に日数を足す。 */
function addDays_(ymd, n) {
  var p = ymd.split('-').map(Number);
  var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function buildYomiTab() {
  return withLock_(function () {
    var settings = getGeneralSettings();
    var tz = boardTimeZone_(settings);
    var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    var opt = {
      trialDays: Number(settings['トライアルの日数'] || 7),
      stuckDays: Number(settings['ヨミで止まっているとみなす日数'] || 7),
      zohoOnlyDays: Number(settings['Zohoだけのトライアルを拾う日数'] || 90),
      lostStages: requireList_(settings, 'Zohoで失注とみなすステージ'),
      trialStages: requireList_(settings, 'Zohoでトライアル中とみなすステージ'),
      decidingStages: requireList_(settings, 'Zohoで本契約判断中とみなすステージ'),
      agentWords: requireList_(settings, 'for AGENTとみなす商談名の言葉')
    };
    var read = function (name) { return hasTab_(name) ? readTable_(name) : []; };
    var res = buildYomi(read(SHEETS.ORDERS), read(SHEETS.ZOHO_DEALS), today, opt,
      function (v) { return normalizeDateCell(v, tz); });
    replaceDataTab_(SHEETS.YOMI, YOMI_HEADER, res.rows);

    var count = {};
    res.rows.forEach(function (r) { count[r[4]] = (count[r[4]] || 0) + 1; });
    var stuck = res.rows.filter(function (r) { return r[5]; }).length;
    var parts = Object.keys(YOMI_STAGE).map(function (k) { return YOMI_STAGE[k] + ' ' + (count[YOMI_STAGE[k]] || 0); });
    var msg = 'ヨミ ' + res.rows.length + '社（' + parts.join('、') + '。止まっている ' + stuck + '社）。' +
      '本契約に移った ' + res.moved + '社・Zoho で失注 ' + res.lost + '社は外した';
    log_('ヨミの判定', 'OK', res.rows.length, msg);
    return msg;
  });
}
