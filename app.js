'use strict';
(function () {
  var $ = function (i) { return document.getElementById(i); }, NAME = { home: '家のPC', vps: 'VPS' }, KIND = { a: 'A', b: 'B', s: 'まとめて', w: '' }, NM = function (k) { return k === 'x' ? 'まとめて始めた作業を止める' : k === 'h' ? KIND.b + 'の保留を外す' : KIND[k]; };
  var ls = { g: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, s: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } } };
  // 設定リンク #s=<base64url {u,k}>。# から後ろはサーバーに送られない
  var m = /^#s=([\w-]+)$/.exec(location.hash);
  if (m) {
    try {
      var j = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(j.u) && /^[a-z0-9]{20,}$/.test(j.k) && (!ls.g('cfg') || confirm('このリモコンの接続先を、開いたリンクの内容に変えますか？'))) ls.s('cfg', JSON.stringify(j));
    } catch (e) { }
    history.replaceState(null, '', location.pathname);
  }
  var cfg = null; try { cfg = JSON.parse(ls.g('cfg')); } catch (e) { }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { });
  if (!cfg) { $('setup').hidden = false; $('re').hidden = true; return; }
  $('app').hidden = false;
  // ボタンの名前は設定リンクで受け取る（公開ファイルには書かない）
  Object.keys(KIND).forEach(function (k) { var v = cfg.l && cfg.l[k]; if (typeof v === 'string') KIND[k] = v.slice(0, 12); });
  document.querySelectorAll('[data-l]').forEach(function (e) { e.textContent = KIND[e.dataset.l]; });
  document.querySelectorAll('[data-o]').forEach(function (e) { e.textContent = KIND[e.dataset.o] + 'だけ'; });
  document.querySelectorAll('[data-m]').forEach(function (e) { e.textContent = KIND[e.dataset.m] + 'のモデル'; });
  document.querySelectorAll('[data-c]').forEach(function (e) { e.textContent = KIND[e.dataset.c] + 'の件数'; });
  document.querySelectorAll('[data-k]').forEach(function (e) { e.textContent = KIND[e.dataset.k] + (e.dataset.k === 's' ? '始める' : '開始'); });

  var dev = ls.g('dev') === 'vps' ? 'vps' : 'home', data = null, when = 0, err = '', sending = false, timers = [], ask = null, unsent = null;
  try { data = JSON.parse(ls.g('last')); when = +ls.g('when') || 0; } catch (e) { }
  try { unsent = JSON.parse(ls.g('unsent')); } catch (e) { }   // 届いたか不明の指示は、画面を開き直しても忘れない
  function keep(c) { unsent = c; ls.s('unsent', JSON.stringify(c)); }

  function count(b) {
    var d = new Date().toLocaleDateString('sv'), u; try { u = JSON.parse(ls.g('use')); } catch (e) { }
    if (!u || u.d !== d) u = { d: d, n: 0, b: 0 };
    u.n++; u.b += b; ls.s('use', JSON.stringify(u));
  }
  async function call(p) {
    p.key = cfg.k;
    var body = JSON.stringify(p), ac = new AbortController(), t = setTimeout(function () { ac.abort(); }, 25000);
    try {
      var r = await fetch(cfg.u, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: body, signal: ac.signal, credentials: 'omit' });
      var s = await r.text(); count(new Blob([body, s]).size);
      return JSON.parse(s);
    } finally { clearTimeout(t); }
  }
  function take(r) { if (r && r.home) { data = r; when = Date.now(); ls.s('last', JSON.stringify(r)); ls.s('when', when); } }
  // 更新できたら、届いたか不明だった指示がどうなったかを確定する
  function settle() {
    if (!unsent) return;
    var c = data[unsent.d].c, hit = c && c.id === unsent.id; keep(null);
    if (hit) { if (c.k !== 'x' && c.k !== 'h') { $('t').value = ''; reset(); } follow(); } else err = '前の指示は届いていませんでした。もう一度ボタンを押してください。';
  }
  var ERR = { key: 'キーが無効です。PC で新しいリンクを出してください。', busy: '混み合っています。少し待って、もう一度押してください。', bad: '設定の値が正しくありません。', pending: '前の指示がまだ動いています。', late: 'もう受け取られているので、取り消せません。', gone: 'その指示はもうありません。', ver: '実行先がまだ古い版なので、細かい設定つきでは送れません。設定を元に戻すと送れます。', chg: '様子が変わっています。更新して、見直してください。', old: '選んだものは、もう始められません。更新して、選び直してください。' };
  async function run(p) {
    if (sending) return null;
    sending = true; err = ''; draw();
    var r = null;
    try { r = await call(p); take(r); if (!r.ok) err = ERR[r.e] || '送れませんでした（' + r.e + '）'; else if (p.op === 'rs') settle(); }
    catch (e) { err = p.op === 'rc' ? '通信できず、届いたか分かりません。「もう一度送る」を押しても二重には始まりません。' : '通信できませんでした。'; }
    sending = false; draw(); return r;
  }
  function ago(s) { return s < 90 ? s + '秒前' : s < 5400 ? Math.round(s / 60) + '分前' : s < 172800 ? Math.round(s / 3600) + '時間前' : Math.round(s / 86400) + '日前'; }
  function age(d) { var x = data && data[d]; return x && x.a != null ? x.a + Math.round((Date.now() - when) / 1000) : null; }
  function live(d) { var a = age(d); return a != null && a < 180; }
  function cage(c) { return c.a + Math.round((Date.now() - when) / 1000); }
  function open(c) { return !!c && (c.s === 'w' || c.s === 't') && cage(c) < 1000; }   // 待ち 10 分＋結果待ち 6 分を過ぎたら、もう動いていない
  function draw() {
    var x = (data && data[dev]) || {}, st = x.st || {}, a = age(dev), c = x.c;
    document.body.className = dev;
    document.querySelectorAll('[data-d]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.d === dev); });
    $('on').textContent = NAME[dev] + '：' + (!data ? '未確認' : live(dev) ? '応答あり' : a == null ? '未接続' : '応答なし'); $('on').className = live(dev) ? 'okc' : data ? 'bad' : '';
    $('at').textContent = a == null ? '' : ago(a);
    ['a', 'b', 'late'].forEach(function (k) { $('n' + k).textContent = st[k] == null ? '–' : st[k]; });
    $('due').textContent = st.due ? '次の期限 ' + st.due : '';
    var w = a != null && a <= 7200 ? [] : st.w || []; $('work').hidden = !w.length; $('work').textContent = '';
    w.forEach(function (r) {
      var li = document.createElement('li');
      [r[0] + ' ' + (KIND[r[1]] || ''), (r[2] == null ? '' : r[2] + KIND.w + ' ') + (r[3] || '')].forEach(function (s) { var e = document.createElement('span'); e.textContent = s; li.append(e); });
      $('work').append(li);
    });
    var S = { w: '受け取り待ち', t: '受け取りました。開始中です', ok: '開始しました', ng: '開始できませんでした', q: '開始したか分かりません', x: '10分以内に受け取られず、無効になりました', c: '取り消しました' };
    if (c && (c.k === 'x' || c.k === 'h')) { S.t = '受け取りました'; S.ok = '済みました'; S.ng = 'できませんでした'; S.q = 'できたか分かりません'; }
    var show = err || unsent || sending || (c && cage(c) < 7200);
    $('cmd').hidden = !show;
    $('cs').textContent = sending ? '通信中…' : err ? 'お知らせ' : c ? NM(c.k) + '：' + S[c.s] : '';
    $('cs').className = !sending && (err || (c && /ng|q|x/.test(c.s))) ? 'bad' : '';
    $('cm').textContent = sending ? '' : err || (c ? (c.m || (c.s === 'q' ? 'PC の画面で確かめてください。' : '')) : '');
    $('cx').hidden = sending || !(unsent || (c && c.s === 'w')); $('cx').textContent = unsent ? 'もう一度送る' : '取り消す';
    var hold = sending || !!ask || !!unsent || open(c);
    document.querySelectorAll('[data-k],#spgo').forEach(function (b) { b.disabled = hold; });
    document.querySelectorAll('[data-d]').forEach(function (b) { b.disabled = sending || !!ask || !!unsent; });
    picks(); extra(hold);
    $('re').disabled = $('yes').disabled = $('no').disabled = sending; $('t').disabled = sending || !!unsent;
    var u; try { u = JSON.parse(ls.g('use')); } catch (e) { }
    $('use').textContent = u ? '今日の通信 ' + u.n + ' 回、中身 ' + (u.b / 1024).toFixed(1) + ' KB' : '';
  }
  // 送った後だけ、4 回まで結果を見に行く。画面を閉じている間は通信しない
  function follow() {
    timers.forEach(clearTimeout);
    timers = [30, 75, 130, 240].map(function (s) {
      return setTimeout(function () {
        var c = data && data[dev] && data[dev].c;
        if (!document.hidden && !unsent && c && (c.s === 'w' || c.s === 't')) run({ op: 'rs' });
      }, s * 1000);
    });
  }
  function num(id, lo, hi) { var v = $(id).value.trim(); if ($(id).validity && $(id).validity.badInput) return NaN; if (v === '') return null; v = Number(v); return Number.isInteger(v) && v >= lo && v <= hi ? v : NaN; }
  // 終わっていないタスク：作業中・保留中・確認待ち・まだ始めていないものを 1 つの一覧に。まだのものは、選んで始められる（種類 a・b ごとに、選んだ順に送る）
  var sel = { a: [], b: [] }, seldev = dev, drawn = '', all = false, TOP = 8;
  var STATE = { w: '作業中', h: 'まもなく開始', u: '確認待ち', m: '止めてあります', k: '保留中', p: '途中', r: '差し戻し' };
  function dueN(s) { var m = /^(\d\d)\/(\d\d) (\d\d):(\d\d)$/.exec(s || ''); if (!m) return Infinity; var n = new Date(), y = n.getFullYear(), d = new Date(y, m[1] - 1, +m[2], +m[3], +m[4]); if (d - n > 183 * 864e5) d.setFullYear(y - 1); else if (n - d > 183 * 864e5) d.setFullYear(y + 1); return +d; }   // 年は付いてこない：近い方の年とみる
  function picks() {
    var x = (data && data[dev]) || {}, st = x.st || {}, arr = function (v) { return Array.isArray(v) ? v : []; }, list = arr(st.o), old = age(dev), fresh = old != null && old <= 7200;
    if (seldev !== dev) { sel = { a: [], b: [] }; seldev = dev; all = false; }
    ['a', 'b'].forEach(function (k) { sel[k] = sel[k].filter(function (id) { return list.some(function (r) { return r[0] === id && r[1] === k; }); }); });
    var did = x.c && x.c.s === 'ok' ? doneOf(x.c.id) : null, hd = arr(st.hd).filter(function (r) { return !(did && did.k === 'h' && r[0] === did.ids[0] && r[3] === did.at); });
    var rows = arr(st.w).map(function (r) { return [r[0], r[1], r[2], r[3], 'w']; }).concat(arr(st.nx), hd.map(function (r) { return [r[0], 'b', r[1], '', 'k']; }), list.map(function (r) { return [r[0], r[1], r[2], r[3], r[4] || '', 1]; }));
    rows = rows.map(function (r, i) { return { r: r, d: dueN(r[3]), i: i }; }).sort(function (p, q) { return (p.d === q.d ? 0 : p.d < q.d ? -1 : 1) || p.i - q.i; });
    // 一覧は、どちらの PC で読んでも同じもの。一覧に出す行がないときは、2 台のうち新しいほうの一覧で答える。0 件と出すのは、その PC が新しい一覧を全部読めていて、件数も行（作業中・保留・確認待ち）も 0 のときだけ
    if (!rows.length || !fresh) {
      var ok = function (d) { var y = (data && data[d]) || {}, t = y.st || {}, g = age(d); return g != null && g <= 7200 && Array.isArray(t.o) && t.oa != null && g + t.oa * 60 <= 7200 && t.a != null && t.b != null ? { d: d, s: g + t.oa * 60, left: Math.max((t.a || 0) + (t.b || 0), (t.om || 0) + arr(t.o).length + arr(t.w).length + arr(t.nx).length + arr(t.hd).length) } : null; };
      var od = dev === 'home' ? 'vps' : 'home', k1 = ok(dev), k2 = ok(od), k0 = k1 && k2 ? (k2.s < k1.s ? k2 : k1) : k1 || k2, mine = !!k0 && k0.d === dev, busyPc = '';
      if (k0 && !k0.left) [dev, od].forEach(function (d) { var y = (data && data[d]) || {}, t = y.st || {}, g = age(d), n = g != null && g <= 7200 ? arr(t.w).length + arr(t.hd).length : 0; if (n > k0.left) { k0.left = n; busyPc = NAME[d]; } });   // 一覧を読んだ後に始めたもの・保留にしたもの
      drawn = ''; $('pl').textContent = ''; if ($('pf')) $('pf').hidden = true;
      $('pk').hidden = !fresh && !k0; if ($('pk').hidden) return;
      $('ph').textContent = !k0 ? '終わっていないタスク（不明）' : k0.left ? '終わっていないタスク（' + k0.left + '）' : '残っているタスクはありません（0 件）';
      $('pa').textContent = !k0 ? 'PC が新しい一覧を読めていないので、残りの数は分かりません。' : '一覧は ' + ago(k0.s) + 'のものです' + (mine ? '' : '（' + NAME[k0.d] + 'が読んだもの）') + '。' + (busyPc ? busyPc + 'に、作業中か保留のものがあります。' : k0.left ? (mine ? '番号はまだ届いていません。' : '選んで始めるには、' + NAME[k0.d] + 'に切り替えてください。') : ''); return;
    }
    $('pk').hidden = false; if ($('pf')) $('pf').hidden = !list.length;
    $('ph').textContent = '終わっていないタスク（' + (rows.length + (st.om || 0)) + '）';
    $('pa').textContent = Array.isArray(st.o) && st.oa != null ? '一覧は ' + ago(old + (st.oa || 0) * 60) + 'のものです。' + (st.om ? 'ほかに ' + st.om + ' 件あります。' : '') : '作業中のものだけです（PC が新しい一覧を読めていません）。';
    var now = Date.now(), key = JSON.stringify([dev, rows.map(function (o) { return [o.r, o.d < now]; }), sel, all]); if (key !== drawn) {
      drawn = key; $('pl').textContent = '';
      var show = all || rows.length <= TOP + 2 ? rows : rows.filter(function (o, i) { return i < TOP || (o.r[5] && sel[o.r[1]].indexOf(o.r[0]) >= 0); });
      show.forEach(function (o) {
        var r = o.r, k = r[1], pick = !!r[5], l = document.createElement(pick ? 'label' : 'div'), s = document.createElement('span'), e = document.createElement('span'), at = pick ? sel[k].indexOf(r[0]) : -1, late = o.d < now;
        l.className = 'tk';
        if (pick) {
          var i = document.createElement('input'); i.type = 'checkbox'; i.checked = at >= 0; i.dataset.id = k + r[0];
          i.onchange = function () { var p = sel[k].indexOf(r[0]); if (p >= 0) sel[k].splice(p, 1); else if (sel[k].length < 20) sel[k].push(r[0]); else { err = '一度に選べるのは 20 件までです。'; drawn = ''; } draw(); var n = $('pl').querySelector('[data-id="' + k + r[0] + '"]'); if (n) n.focus(); };
          l.append(i);
        } else { var g0 = document.createElement('span'); g0.className = 'nb'; l.append(g0); }
        s.textContent = r[0] + ' ' + KIND[k] + (at >= 0 && sel[k].length > 1 ? '（' + (at + 1) + '）' : '');
        var tg = function (c, v) { var t = document.createElement('small'); t.className = 'tg ' + c; t.textContent = v; s.append(' ', t); }, ln = function (v, c) { if (!v) return; var t = document.createElement('div'); t.textContent = v; if (c) t.className = c; e.append(t, ' '); };
        if (STATE[r[4]]) tg(r[4], STATE[r[4]]); if (late) tg('k', '期限切れ');
        e.className = 'sub'; ln(r[2] == null ? '' : r[2] + KIND.w); ln(r[3], late ? 'bad' : '');
        l.append(s, e); $('pl').append(l);
      });
      if (show.length < rows.length || (all && rows.length > TOP + 2)) { var mb = document.createElement('button'); mb.className = 'mo'; mb.textContent = all ? '少なく表示' : '残り ' + (rows.length - show.length) + ' 件を表示'; mb.onclick = function () { all = !all; draw(); }; $('pl').append(mb); }
      ['a', 'b'].forEach(function (k) { if (!sel[k].length) return;
        var g = document.createElement('div'), b = document.createElement('button'); g.className = 'go'; b.dataset.p = k; b.textContent = KIND[k] + '：選んだ ' + sel[k].length + ' 件を始める'; b.onclick = function () { press(k, sel[k].slice()); }; g.append(b); $('pl').append(g); });
    }
    var hold = sending || !!ask || !!unsent || open(x.c);
    $('pl').querySelectorAll('button[data-p]').forEach(function (b) { b.disabled = hold; }); $('pl').querySelectorAll('input').forEach(function (i) { i.disabled = sending || !!ask || !!unsent; });
  }
  // 止める・外す：PC が知らせてきたものだけを出す。いつも、もう一度確かめてから送る
  var drawnX = '';
  function extra(hold) {
    var x = (data && data[dev]) || {}, st = x.st || {}, old = age(dev), hd = Array.isArray(st.hd) ? st.hd : [], sx = Array.isArray(st.sx) ? st.sx : null, did = x.c && x.c.s === 'ok' ? doneOf(x.c.id) : null;
    if (did) { hd = hd.filter(function (r) { return !(did.k === 'h' && r[0] === did.ids[0] && r[3] === did.at); }); if (sx && did.k === 'x' && did.r === sx[0]) sx = null; }   // 済んだものは、PC の様子が新しくなるまでの間も出さない
    var on = old != null && old < 7200 && (sx || hd.length);
    $('st').hidden = !on; if (!on) { drawnX = ''; return; }
    var key = JSON.stringify([dev, sx, hd]); if (key !== drawnX) {
      drawnX = key; $('sl').textContent = '';
      var add = function (txt, name, go) { var d = document.createElement('div'), p = document.createElement('p'), b = document.createElement('button'); p.textContent = txt; b.textContent = name; b.onclick = go; d.append(p, b); $('sl').append(d); };
      hd.forEach(function (r) { add(r[0] + ' ' + KIND.b + (r[1] == null ? '' : '（' + r[1] + KIND.w + '）') + 'は、メールの件で保留中です（' + r[2] + ' から）。', KIND.b + 'を進めてよい', function () { ask2({ k: 'h', ids: [r[0]], at: r[3] }, r[0] + ' のメールの内容を確かめましたか？ 進めてよければ「送る」を押してください。'); }); });
      if (sx) add('まとめて始めた作業が動いています' + (sx[1] ? '（始めた数 ' + sx[1] + '）' : '') + '。', '止める', function () { ask2({ k: 'x', r: sx[0] }, 'これから始める分を止めます。もう始まっているものは、自分の分を続けます。止めますか？'); });
    }
    $('sl').querySelectorAll('button').forEach(function (b) { b.disabled = hold; });
  }
  var ctl = null; try { ctl = JSON.parse(ls.g('ctl')); } catch (e) { }
  function doneOf(id) { return ctl && ctl.id === id ? ctl : null; }
  function rid() { var b = new Uint8Array(10); crypto.getRandomValues(b); return Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
  function ask2(o, txt) { if (sending || ask || unsent) return; o.id = rid(); o.d = dev; ask = o; $('mt').textContent = (live(dev) ? '' : NAME[dev] + 'が応答していません。10分以内に動き出さなければ、指示は無効になります。') + txt; $('msg').hidden = false; draw(); $('msg').scrollIntoView({ block: 'nearest' }); $('no').focus(); }
  function build(k, ids) {
    var b = new Uint8Array(10); crypto.getRandomValues(b);
    var c = { id: Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); }).join(''), d: dev, k: k };
    if (ids) { c.ids = ids; if ($('t').value.trim()) c.t = $('t').value.trim(); return c; }
    if (k === 's') { c.min = num('min', 15, 1440); c.max = num('max', 1, 6); if (!c.min || !c.max) return null; }
    else { var n = num(k === 'a' ? 'ca' : 'cb', 1, 50), h = num('h', 0, 10); if (n !== n || h !== h) return null; if (n) c.n = n; if (h !== null) c.h = h; }
    if (k === 's') { if ($('w').value) c.w = $('w').value; var ta = c.w === 'b' ? null : num('ta', 1, 50), tb = c.w === 'a' ? null : num('tb', 1, 50); if (ta !== ta || tb !== tb) return null; if (ta) c.na = ta; if (tb) c.nb = tb; c.ma = Number($('ma').value); c.mb = Number($('mb').value); }
    (k === 's' ? ['ip'] : ['or', 'ip', 'rd', 'ov']).forEach(function (i) { if ($(i).value) c[i] = $(i).value; });
    if (c.ip === 'none' && c.rd === 'none') return null;
    if ($('t').value.trim()) c.t = $('t').value.trim();
    return c;
  }
  async function send(c) {
    if (sending) return;
    if (c.k === 'x' || c.k === 'h') { ctl = c; ls.s('ctl', JSON.stringify(c)); }
    keep(c);                                         // 送る前に控える
    var r = await run({ op: 'rc', c: c });
    if (!r) { draw(); return; }
    if (r.e !== 'busy') keep(null);
    if (r.ok && (c.k === 'x' || c.k === 'h')) { follow(); draw(); }
    else if (r.ok) { if (c.ids) sel = { a: [], b: [] }; $('t').value = ''; if (!c.ids) reset(); $('sp').hidden = true; follow(); draw(); }   // 追加の指示は送るたびに空にする
    else draw();
  }
  // 細かい設定：変えてあるものがあれば、閉じていても見出しで分かる。送ると元に戻す
  var FINE = ['or', 'ip', 'rd', 'ov', 'h'];
  function fine() { var k = FINE.filter(function (i) { return $(i).value.trim() !== ''; }).length; $('dsum').textContent = '細かい設定' + (k ? '（' + k + ' 件変更中）' : ''); }
  function reset() { FINE.forEach(function (i) { $(i).value = ''; }); ['ca', 'cb', 'ta', 'tb'].forEach(function (i) { $(i).value = ''; }); $('w').value = ''; lims(); fine(); }
  function lims() { $('ta').disabled = $('w').value === 'b'; $('tb').disabled = $('w').value === 'a'; }
  $('w').onchange = lims;
  FINE.forEach(function (i) { $(i).oninput = $(i).onchange = fine; }); $('rst').onclick = reset; fine();
  async function press(k, ids) {
    var c = build(k, ids); if (!c) { err = ERR.bad; draw(); return; }
    if (Date.now() - when > 60000) { var r = await run({ op: 'rs' }); if (!r || !r.ok) return; }
    // 相手（PC と中継）が細かい設定を知らない版のときは、設定が黙って捨てられるので、送らない
    var ver = data[dev] && data[dev].st && data[dev].st.v, plain = k === 's' && !c.w && !c.na && !c.nb && c.ma === 1 && c.mb === 2; if ((c.na || c.nb) && !(ver >= 3 && Array.isArray(data[dev].st.hd))) { err = ERR.ver; draw(); return; } if (!(ver >= 2)) { if (plain) { delete c.ma; delete c.mb; } else if (['or', 'rd', 'ov', 'h', 'w', 'ma', 'mb'].some(function (i) { return c[i] != null; })) { err = ERR.ver; draw(); return; } }
    var cur = data[dev] && data[dev].c; if (open(cur)) return;
    var other = dev === 'home' ? 'vps' : 'home', o = data[other] || {}, warn = [];
    if (!live(dev)) warn.push(NAME[dev] + 'が応答していません。10分以内に動き出さなければ、指示は無効になります。');
    if (live(other) && o.st && o.st.w && o.st.w.length) warn.push(NAME[other] + 'でも作業中です。');
    if (open(o.c)) warn.push(NAME[other] + 'に送った指示がまだ残っています。両方で始まるおそれがあります。');
    if (cur && cur.s === 'q' && cage(cur) < 7200) warn.push('前の指示は、開始したかどうか分かっていません。');
    if (!warn.length) return send(c);
    ask = c; $('mt').textContent = warn.join('') + '「' + KIND[k] + (ids ? '（選んだ ' + ids.length + ' 件）' : '') + '」を' + NAME[dev] + 'に送りますか？'; $('msg').hidden = false; draw(); $('no').focus();
  }
  function close() { ask = null; $('msg').hidden = true; draw(); }
  document.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { dev = b.dataset.d; ls.s('dev', dev); err = ''; draw(); }; });
  document.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { if (b.dataset.k === 's') { $('sp').hidden = !$('sp').hidden; if (!$('sp').hidden) $('sp').scrollIntoView({ block: 'nearest' }); } else press(b.dataset.k); }; });
  $('spgo').onclick = function () { press('s'); };
  // 日ごとの数字：開いたときと「読み直す」を押したときにだけ読む。スマホには保存しない（閉じれば消える）
  var svBusy = false;
  async function sales() {
    if (svBusy || !cfg) return; svBusy = true; $('svm').textContent = '読み込み中…'; var r = null;
    try { r = await call({ op: 'rv' }); } catch (e) { r = null; }
    svBusy = false; $('svb').hidden = false;
    if (!r || !r.ok || !Array.isArray(r.d)) { $('svm').textContent = r && r.e === 'key' ? ERR.key : r && r.e === 'none' ? '数字が見つかりませんでした。' : r && (r.e || r.error) ? '読めませんでした。PC 側の更新がまだかもしれません。' : '通信できませんでした。'; return; }
    var t = document.createElement('table'); t.style.cssText = 'border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums';
    var line = function (c, b) { var tr = document.createElement('tr'); c.forEach(function (x, i) { var td = document.createElement(b ? 'th' : 'td'); td.textContent = x; td.style.cssText = 'padding:3px 6px;white-space:nowrap;text-align:' + (i < 2 ? 'left' : 'right'); tr.appendChild(td); }); t.appendChild(tr); };
    var S = function (x) { return String(x == null ? '' : x).slice(0, 24); }; line((Array.isArray(r.h) ? r.h : []).slice(0, 5).map(S), true); line([S(r.tl), ''].concat((r.t || []).slice(0, 3).map(S)), true);
    r.d.slice(0, 31).forEach(function (x) { line([0, 1, 2, 3, 4].map(function (i) { return String(x[i] == null ? '' : x[i]); })); });
    $('svt').textContent = ''; $('svt').appendChild(t); $('svm').textContent = r.d.length ? '' : 'まだ数字がありません。';
  }
  $('svd').addEventListener('toggle', function () { if ($('svd').open && !$('svt').firstChild) sales(); });
  $('svb').onclick = sales;
  $('re').onclick = function () { run({ op: 'rs' }); };
  $('no').onclick = close; $('yes').onclick = function () { var c = ask; close(); send(c); };
  $('cx').onclick = function () { if (unsent) send(unsent); else { var c = data[dev].c; run({ op: 'rx', d: dev, id: c.id }); } };
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { draw(); if (Date.now() - when > 60000 && !ask) run({ op: 'rs' }); } });
  draw(); if (unsent || Date.now() - when > 60000) run({ op: 'rs' });
})();
