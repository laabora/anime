/* ================= أنيمي بلس — app ================= */
(function () {
  'use strict';
  const TITLES = (window.CATALOG && window.CATALOG.titles) || [];
  const BY = {};
  TITLES.forEach(t => { BY[t.id] = t; });

  /* ---------- storage ---------- */
  const KEY = { later: 'ap.later.v1', prog: 'ap.progress.v1', dl: 'ap.downloads.v1', fav: 'ap.fav.v1', hist: 'ap.hist.v1', watched: 'ap.watched.v1', subs: 'ap.subs.v1', snap: 'ap.snap.v1', notices: 'ap.notices.v1', lang: 'ap.lang.v1' };
  const store = {
    read(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const S = {
    later: store.read(KEY.later, []), prog: store.read(KEY.prog, {}), dl: store.read(KEY.dl, {}),
    fav: store.read(KEY.fav, []), hist: store.read(KEY.hist, []), watched: store.read(KEY.watched, {}),
    subs: store.read(KEY.subs, []), notices: store.read(KEY.notices, []), lang: store.read(KEY.lang, {})
  };
  const saveLater = () => store.write(KEY.later, S.later);
  const saveProg = () => store.write(KEY.prog, S.prog);
  const saveDl = () => store.write(KEY.dl, S.dl);

  /* ---------- helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isArchive = t => t.lang === 'public-domain';
  const thumbOf = t => t.poster || '';
  /* صور الكروت بقت نسخة أخف (320x180) بدل 480x360 — نفس الشكل بـ16:9 وأقل من نص الحجم */
  const down = u => String(u || '').replace(/\/(hq|sd|maxres)default\.jpg/, '/mqdefault.jpg').replace('/hq720.jpg', '/mqdefault.jpg');
  const cardThumb = t => down(t.poster || '');
  const langLabel = t => t.lang === 'ar-dub' ? 'مدبلج بالعربي' : t.lang === 'public-domain' ? 'أرشيف' : 'مترجم';
  const langClass = t => t.lang === 'ar-dub' ? 'pill ar' : t.lang === 'public-domain' ? 'pill sub' : 'pill sub';
  function fmtDur(s) {
    s = Math.max(0, Math.round(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    if (h) return h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0');
    return m + ':' + String(x).padStart(2, '0');
  }
  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2400);
  }
  const bridge = () => (window.AnimeBridge && typeof window.AnimeBridge === 'object') ? window.AnimeBridge : null;
  function openExternal(url) {
    const b = bridge();
    if (b && b.openExternal) { try { b.openExternal(url); return; } catch (e) {} }
    window.open(url, '_blank', 'noopener');
  }
  function downloadFile(url, name) {
    const b = bridge();
    if (b && b.download) { try { b.download(url, name); return true; } catch (e) {} }
    const a = document.createElement('a');
    a.href = url; a.download = name || ''; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    return true;
  }
  const inLater = id => S.later.indexOf(id) >= 0;
  function toggleLater(id) {
    const i = S.later.indexOf(id);
    if (i >= 0) { S.later.splice(i, 1); toast('اتشال من قائمتك'); }
    else { S.later.unshift(id); toast('اتضاف لقائمتك'); }
    saveLater(); paintLaterBadge();
  }
  function paintLaterBadge() {
    const b = $('#laterBadge');
    if (!b) return;
    if (S.later.length) { b.textContent = S.later.length > 99 ? '99+' : S.later.length; b.hidden = false; }
    else b.hidden = true;
  }
  function progressOf(id) { return S.prog[id] || null; }
  function setProgress(id, ep, pos, dur) {
    if (!dur || pos < 5) return;
    S.prog[id] = { ep: ep, pos: Math.round(pos), dur: Math.round(dur), at: Date.now() };
    saveProg();
  }
  const pct = p => p && p.dur ? Math.min(100, Math.max(2, (p.pos / p.dur) * 100)) : 0;

  /* ---------- library: مفضلة / اتفرجت / سجل / تنبيهات ---------- */
  const inFav = id => S.fav.indexOf(id) >= 0;
  function toggleFav(id) {
    const i = S.fav.indexOf(id);
    if (i >= 0) { S.fav.splice(i, 1); toast('اتشال من المفضلة'); }
    else { S.fav.unshift(id); toast('اتضاف للمفضلة'); }
    store.write(KEY.fav, S.fav);
    return i < 0;
  }
  const isWatched = (id, ep) => !!(S.watched[id] && S.watched[id].indexOf(ep) >= 0);
  function toggleWatched(id, ep) {
    S.watched[id] = S.watched[id] || [];
    const i = S.watched[id].indexOf(ep);
    if (i >= 0) S.watched[id].splice(i, 1); else S.watched[id].push(ep);
    store.write(KEY.watched, S.watched);
    return i < 0;
  }
  function pushHist(id, ep) {
    S.hist = S.hist.filter(function (x) { return !(x.id === id && x.ep === ep); });
    S.hist.unshift({ id: id, ep: ep, at: Date.now() });
    if (S.hist.length > 150) S.hist.length = 150;
    store.write(KEY.hist, S.hist);
  }
  const isSub = id => S.subs.indexOf(id) >= 0;
  function askNotifyPerm() {
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  }
  function toggleSub(id) {
    const i = S.subs.indexOf(id);
    if (i >= 0) { S.subs.splice(i, 1); store.write(KEY.subs, S.subs); return false; }
    S.subs.unshift(id); store.write(KEY.subs, S.subs);
    askNotifyPerm();
    return true;
  }
  function localNotify(title, body) {
    const b = bridge();
    if (b && b.notify) { try { b.notify(title, body); return; } catch (e) {} }
    try {
      if (window.Notification && Notification.permission === 'granted') { new Notification(title, { body: body }); return; }
    } catch (e) {}
    toast(title + ' — ' + body);
  }
  function pushNotice(n) {
    S.notices.unshift(n);
    if (S.notices.length > 60) S.notices.length = 60;
    store.write(KEY.notices, S.notices);
    localNotify('أنيمي بلس', n.text);
    paintBell();
  }
  function paintBell() {
    const b = $('#bellBadge');
    if (!b) return;
    const n = (S.notices || []).filter(function (x) { return !x.seen; }).length;
    if (n) { b.textContent = n > 99 ? '99+' : n; b.hidden = false; } else b.hidden = true;
  }
  function checkNewEpisodes() {
    const snap = store.read(KEY.snap, null);
    const now = {};
    TITLES.forEach(function (t) { now[t.id] = t.eps.length; });
    if (snap) {
      S.subs.forEach(function (id) {
        const t = BY[id];
        if (!t) return;
        const was = snap[id] || 0;
        if (now[id] > was) pushNotice({ id: id, at: Date.now(), seen: false, text: 'نزل ' + (now[id] - was) + ' حلقة جديدة من «' + t.ar + '»' });
      });
    }
    store.write(KEY.snap, now);
  }
  function surprise() {
    const pool = TITLES.filter(function (t) { return t.eps && t.eps.length; });
    const t = pool[Math.floor(Math.random() * pool.length)];
    if (t) location.hash = '#/t/' + t.id;
  }
  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('اتنسخ اللينك'); }, function () { toast(txt); });
    } else {
      const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta);
      ta.select(); try { document.execCommand('copy'); toast('اتنسخ اللينك'); } catch (e) { toast(txt); }
      ta.remove();
    }
  }
  function shareLink(path, title) {
    const url = location.origin + location.pathname + '#' + path;
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    copyText(url);
  }
  function qualitiesOf(e) { return (e.files && e.files.length) ? e.files : [{ q: 'الأصلية', url: e.file }]; }
  /* ---------- نسخ اللغة: مدبلج / مترجم ---------- */
  const LANGNAME = { dub: 'مدبلج عربي', sub: 'مترجم' };
  function langsOf(t) { return (t.langs && t.langs.length) ? t.langs : (t.lang === 'ar-dub' ? ['dub'] : ['sub']); }
  function defaultLang(t) { return t.lang === 'ar-dub' ? 'dub' : 'sub'; }
  function pickedLang(t) {
    const p = S.lang[t.id];
    return (p && langsOf(t).indexOf(p) >= 0) ? p : defaultLang(t);
  }
  function setLang(t, lang) {
    if (langsOf(t).indexOf(lang) < 0) return false;
    S.lang[t.id] = lang; store.write(KEY.lang, S.lang);
    return true;
  }
  function variantOf(t, e, lang) {
    if (e.v && e.v[lang]) return e.v[lang];
    if (langsOf(t).indexOf(lang) < 0) return null;
    return { yt: e.yt, file: e.file, files: e.files, t: e.t, d: e.d };
  }
  function langSwitchHTML(t, ctx) {
    const have = langsOf(t), cur = pickedLang(t);
    return '<div class="langsw">' + ['dub', 'sub'].map(function (l) {
      const ok = have.indexOf(l) >= 0;
      const on = ok && cur === l;
      const why = ok ? '' : 'المصدر الرسمي بينزل ' + LANGNAME[cur] + ' بس — ' + LANGNAME[l] + ' مش متاح للأنمي ده';
      return '<button class="chip' + (on ? ' on' : '') + (ok ? '' : ' is-off') + '" ' +
        (ok ? 'data-setlang="' + esc(t.id) + ':' + l + '"' : 'disabled title="' + esc(why) + '"') + '>' +
        esc(LANGNAME[l]) + (ok ? '' : ' (مش متاح)') + '</button>';
    }).join('') + '<span class="langsw-note">' + esc(ctx === 'watch' ? 'الاختيار بيتطبق على باقي الحلقات وبيتفضل محفوظ' : 'بتختار النسخة اللي تتفرج بيها') + '</span></div>';
  }
  function avgDur(t) {
    const ds = (t.eps || []).map(function (e) { return e.d || 0; }).filter(Boolean);
    if (!ds.length) return 0;
    return ds.reduce(function (a, b) { return a + b; }, 0) / ds.length;
  }
  function durBucket(t) {
    const d = avgDur(t);
    if (!d) return 'unknown';
    if (d < 600) return 'short';
    if (d <= 1500) return 'mid';
    return 'long';
  }
  /* ---------- توصيات من سلوك المستخدم — محلية بالكامل ---------- */
  function profileOf() {
    const tags = {}, langs = {};
    const add = function (t, w) {
      if (!t) return;
      tagsOf(t).forEach(function (g) { tags[g] = (tags[g] || 0) + w; });
      const lb = langBucket(t);
      langs[lb] = (langs[lb] || 0) + w;
    };
    (S.fav || []).forEach(function (id) { add(BY[id], 3); });
    (S.later || []).forEach(function (id) { add(BY[id], 1.5); });
    Object.keys(S.watched || {}).forEach(function (id) {
      const n = (S.watched[id] || []).length;
      if (n) add(BY[id], Math.min(4, 1 + n * 0.5));
    });
    (S.hist || []).forEach(function (h) { add(BY[h.id], 0.6); });
    Object.keys(S.prog || {}).forEach(function (id) {
      const p = S.prog[id];
      add(BY[id], p && p.dur && (p.pos / p.dur) > 0.6 ? 2 : 0.8);
    });
    return { tags: tags, langs: langs };
  }
  function seenTitle(id) {
    return inFav(id) || (S.watched[id] && S.watched[id].length) || !!S.prog[id] ||
      (S.hist || []).some(function (h) { return h.id === id; });
  }
  function recommend(n) {
    const pr = profileOf();
    const keys = Object.keys(pr.tags);
    if (!keys.length) return [];
    const total = keys.reduce(function (a, k) { return a + pr.tags[k]; }, 0) || 1;
    const lbTop = Object.keys(pr.langs).sort(function (a, b) { return pr.langs[b] - pr.langs[a]; })[0];
    return TITLES.filter(function (t) { return !seenTitle(t.id); }).map(function (t) {
      const shared = [];
      let s = 0;
      tagsOf(t).forEach(function (g) { if (pr.tags[g]) { s += pr.tags[g] / total; shared.push(g); } });
      s = s * 20;
      if (lbTop && langBucket(t) === lbTop) s += 2.5;
      if (t.eps.length >= 10) s += 0.8;
      shared.sort(function (a, b) { return (pr.tags[b] || 0) - (pr.tags[a] || 0); });
      return { t: t, s: s, shared: shared.slice(0, 2) };
    }).filter(function (x) { return x.s > 0.5; }).sort(function (a, b) { return b.s - a.s; }).slice(0, n);
  }
  function arDate(d) {
    const x = new Date((d || '') + 'T00:00:00');
    return isNaN(x) ? '' : x.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  }
  function newThisWeek() {
    const cut = Date.now() - 7 * 864e5;
    const fresh = TITLES.filter(function (t) { const d = Date.parse(t.added || '') || 0; return d >= cut; });
    if (fresh.length) return fresh.sort(function (a, b) { return (Date.parse(b.added || '') || 0) - (Date.parse(a.added || '') || 0); });
    return TITLES.slice().sort(function (a, b) { return (Date.parse(b.added || '') || 0) - (Date.parse(a.added || '') || 0); }).slice(0, 12);
  }

  /* ---------- icons ---------- */
  const I = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72c0 .8.87 1.3 1.56.9l10.6-6.86a1.05 1.05 0 0 0 0-1.8L9.56 4.24A1.05 1.05 0 0 0 8 5.14z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10.5 9-7 9 7V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1z"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4.2-4.2M12 15l-4.2-4.2"/><path d="M4.5 17.5V19a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1.5"/></svg>',
    yt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.8 2.8 0 0 0-1.97-1.98C17.88 4.75 12 4.75 12 4.75s-5.88 0-7.63.47A2.8 2.8 0 0 0 2.4 7.2C1.93 8.95 1.93 12 1.93 12s0 3.05.47 4.8a2.8 2.8 0 0 0 1.97 1.98c1.75.47 7.63.47 7.63.47s5.88 0 7.63-.47a2.8 2.8 0 0 0 1.97-1.98c.47-1.75.47-4.8.47-4.8s0-3.05-.47-4.8zM10.1 15.3V8.7L15.8 12z"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7 3.1C19 15.6 12 20 12 20z"/></svg>',
    heartOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7 3.1C19 15.6 12 20 12 20z"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>',
    bellOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 2 6H4c.5-.5 2-2 2-6z"/><path d="M10 19a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8 15.7 6.7M8.3 13.2l7.4 4.1"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/></svg>'
  };


  /* ---------- الوضع الليلي/النهاري ---------- */
  (function themeInit() {
    const KEY = 'animeplus-theme';
    const saved = (function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } })();
    if (saved === 'light') document.documentElement.setAttribute('data-theme', 'light');
    const bind = function () {
      const b = document.getElementById('themeBtn');
      if (!b || b._bound) return;
      b._bound = true;
      b.addEventListener('click', function () {
        const light = document.documentElement.getAttribute('data-theme') === 'light';
        if (light) document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', 'light');
        try { localStorage.setItem(KEY, light ? 'dark' : 'light'); } catch (e) {}
      });
    };
    if (document.readyState !== 'loading') bind(); else document.addEventListener('DOMContentLoaded', bind);
  })();

  /* ---------- tolerant search ---------- */
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  /* بدون «ال» التعريف: البحث بـ«التنين» يلاقي «تنين» والعكس */
  function stripAl(w) {
    return (w.length > 3 && w.indexOf('ال') === 0) ? w.slice(2) : w;
  }
  /* مسافة تحرير محدودة — للتسامح مع غلطة حرف أو حرفين */
  function editDist(a, b) {
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 2) return 9;
    let prev = new Array(lb + 1), cur = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      cur[0] = i;
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const t = prev; prev = cur; cur = t;
    }
    return prev[lb];
  }
  function fuzzyHit(nq, hay) {
    const toks = nq.split(' ').filter(Boolean);
    if (!toks.length) return 0;
    const words = hay.split(' ');
    let score = 0;
    toks.forEach(function (tk) {
      const t = stripAl(tk);
      if (t.length < 3) return;
      let best = 9;
      for (let i = 0; i < words.length; i++) {
        const w = stripAl(words[i]);
        if (w.indexOf(t) >= 0 || t.indexOf(w) >= 0) { best = 0; break; }
        if (Math.abs(w.length - t.length) > 2) continue;
        const d = editDist(t, w);
        if (d < best) best = d;
        if (best === 0) break;
      }
      const allow = t.length >= 6 ? 2 : 1;
      if (best <= allow) score += (best === 0 ? 8 : 5);
    });
    return score;
  }
  function hayOf(t) {
    return norm([t.ar, t.en, (t.alt || []).join(' '), (t.genres || []).join(' '), (t.tags || []).join(' '), t.year, t.syn].join(' '));
  }
  const HAY = {};
  TITLES.forEach(function (t) { HAY[t.id] = hayOf(t); });
  function scoreTitle(t, nq) {
    if (!nq) return 0;
    const toks = nq.split(' ').filter(Boolean);
    const hay = HAY[t.id] || '';
    const nar = norm(t.ar), nen = norm(t.en);
    let s = 0;
    if (nar === nq || nen === nq) s += 60;
    if (nar.indexOf(nq) === 0 || nen.indexOf(nq) === 0) s += 30;
    else if (nar.indexOf(nq) >= 0 || nen.indexOf(nq) >= 0) s += 18;
    if ((t.alt || []).some(function (x) { return norm(x) === nq; })) s += 40;
    let hit = 0;
    toks.forEach(function (tk) { if (hay.indexOf(tk) >= 0) { hit++; s += 6; } });
    if (toks.length && hit === toks.length) s += 12;
    return s;
  }
  function searchTitles(q, opts) {
    opts = opts || {};
    const nq = norm(q);
    const genre = opts.genre || '';
    const year = opts.year || '';
    const base = TITLES.filter(function (t) {
      if (genre && (t.genres || []).indexOf(genre) < 0) return false;
      if (year && String(t.year) !== String(year)) return false;
      return true;
    });
    if (!nq) return base;
    let list = base.filter(function (t) { return scoreTitle(t, nq) > 0; });
    if (!list.length) {
      /* مفيش نتيجة حرفية: جرّب تسامح الحروف (غلطة أو اتنين) */
      list = base.map(function (t) { return { t: t, f: fuzzyHit(nq, HAY[t.id] || '') }; })
        .filter(function (x) { return x.f > 0; })
        .sort(function (a, b) { return b.f - a.f || (b.t.year || 0) - (a.t.year || 0); })
        .map(function (x) { return x.t; });
      return list;
    }
    return list.sort(function (x, y) {
      const d = scoreTitle(y, nq) - scoreTitle(x, nq);
      return d !== 0 ? d : (y.year || 0) - (x.year || 0);
    });
  }

  /* ---------- card ---------- */
  function card(t) {
    const p = progressOf(t.id);
    const n = t.eps.length;
    return `<a class="card" href="#/t/${esc(t.id)}" aria-label="${esc(t.ar)}">
      <div class="card-thumb">
        <img src="${esc(cardThumb(t))}" alt="${esc(t.ar)}" width="320" height="180" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=this.src.replace('mqdefault','hqdefault')">
        <span class="${langClass(t)}">${langLabel(t)}</span>
        ${isArchive(t) ? '<span class="pill dl">تحميل</span>' : ''}
        <span class="card-play"><span>${I.play}</span></span>
        ${p ? `<span class="prog"><i style="width:${pct(p)}%"></i></span>` : ''}
      </div>
      <div class="card-body">
        <h3 class="card-title">${esc(t.ar)}</h3>
        <div class="card-sub">${esc(t.year || '')} <span class="dot">·</span> ${n < 3 ? `<b>${n} ${n === 1 ? 'حلقة متاحة' : 'حلقتين متاحين'} بس</b>` : n + ' حلقة'} <span class="dot">·</span> ${esc(t.country || 'اليابان')}${t.dubAr === true ? ' <span class="dot">·</span> مدبلج' : ''}</div>
      </div>
    </a>`;
  }
  const rowOf = list => `<div class="row">${list.map(card).join('')}</div>`;

  /* ---------- home ---------- */
  const FEATURED = ['yakitate', 'digimon2020', 'beyblade_evo', 'boogiepop', 'arc_yasuji_murata'];
  let heroIdx = 0, heroTimer = null;
  function heroHTML() {
    const feat = FEATURED.map(id => BY[id]).filter(Boolean);
    return `<section class="hero" id="hero">
      <div class="hero-bg" id="heroBg"></div>
      <div class="wrap hero-in">
        <span class="hero-kicker"><i></i> تشغيل رسمي بالتضمين — من غير استضافة</span>
        <h1 class="hero-title" id="heroTitle"></h1>
        <div class="hero-meta" id="heroMeta"></div>
        <p class="hero-syn" id="heroSyn"></p>
        <div class="hero-actions" id="heroActions"></div>
        <div class="hero-dots" id="heroDots">${feat.map((_, i) => `<button data-hero="${i}" class="${i === 0 ? 'on' : ''}" aria-label="عنوان ${i + 1}"></button>`).join('')}</div>
      </div>
    </section>`;
  }
  function paintHero(i) {
    const feat = FEATURED.map(id => BY[id]).filter(Boolean);
    if (!feat.length) return;
    heroIdx = ((i % feat.length) + feat.length) % feat.length;
    const t = feat[heroIdx];
    $('#heroBg').innerHTML = `<img src="${esc(thumbOf(t))}" alt="" onerror="this.onerror=null;this.src=this.src.replace('hq720','hqdefault')">`;
    $('#heroTitle').textContent = t.ar;
    $('#heroMeta').innerHTML = [String(t.year || ''), (t.genres || []).join(' · '), langLabel(t), t.eps.length + ' حلقة']
      .filter(Boolean).map((x, k) => k ? `<span class="dot"></span><span>${esc(x)}</span>` : `<span>${esc(x)}</span>`).join('');
    $('#heroSyn').textContent = t.syn || '';
    const p = progressOf(t.id);
    const ep = p ? p.ep : 1;
    $('#heroActions').innerHTML =
      `<a class="btn btn-primary" href="#/w/${esc(t.id)}/${ep}">${I.play}<span>${p ? 'كمّل من حيث وقفت' : 'شاهد الآن'}</span></a>
       <a class="btn btn-ghost" href="#/t/${esc(t.id)}">${I.info}<span>التفاصيل</span></a>
       <button class="btn btn-soft" data-later="${esc(t.id)}">${inLater(t.id) ? I.check : I.plus}<span>${inLater(t.id) ? 'في قائمتك' : 'أشاهد لاحقًا'}</span></button>`;
    document.querySelectorAll('#heroDots button').forEach((b, k) => b.classList.toggle('on', k === heroIdx));
  }
  function home() {
    const cont = Object.keys(S.prog).map(id => BY[id]).filter(Boolean).sort((a, b) => (S.prog[b.id].at || 0) - (S.prog[a.id].at || 0));
    const dubbed = TITLES.filter(t => t.lang === 'ar-dub');
    const subbed = TITLES.filter(t => t.lang !== 'ar-dub' && t.lang !== 'public-domain');
    const arc = TITLES.filter(isArchive);
    const newest = TITLES.slice().sort((a, b) => (b.year || 0) - (a.year || 0));
    const later = S.later.map(id => BY[id]).filter(Boolean);
    const html = heroHTML() +
      `<div class="wrap">
        ${cont.length ? `<section class="section"><div class="section-head"><h2>كمّل من حيث وقفت</h2><a class="more" href="#/list">قائمتي ${I.arrow}</a></div>${rowOf(cont.slice(0, 12))}</section>` : ''}
        ${later.length ? `<section class="section"><div class="section-head"><h2>أشاهد لاحقًا</h2><a class="more" href="#/list">قائمتي ${I.arrow}</a></div>${rowOf(later.slice(0, 12))}</section>` : ''}
      ${recommend(12).length ? `<section class="section"><div class="section-head"><h2>مقترح ليك</h2><span class="sub">محسوب من اللي بتتفرج عليه — على جهازك بس</span><a class="more" href="#/foryou">الكل ${I.arrow}</a></div>
        <div class="row">${recommend(12).map(x => `<div class="sim-wrap">${card(x.t)}${x.shared.length ? `<div class="sim-tags">${x.shared.map(g => `<span class="tag chip-tag">لأنك بتحب ${esc(g)}</span>`).join('')}</div>` : ''}</div>`).join('')}</div></section>` : ''}
      <section class="section"><div class="section-head"><h2>جديد الأسبوع</h2><span class="sub">${newThisWeek().length} عنوان · اتضافوا ${arDate((newThisWeek()[newThisWeek().length - 1] || {}).added)} – ${arDate((newThisWeek()[0] || {}).added)}</span><a class="more" href="#/new">الكل ${I.arrow}</a></div>${rowOf(newThisWeek().slice(0, 12))}</section>
        <section class="section"><div class="section-head"><h2>مدبلج بالعربي</h2><span class="sub">قنوات سبيستون الرسمية</span><a class="more" href="#/browse?lang=ar-dub">الكل ${I.arrow}</a></div>${rowOf(dubbed)}</section>
        <section class="section"><div class="section-head"><h2>أنمي بترجمة</h2><span class="sub">It's Anime · Toei Animation</span><a class="more" href="#/browse?lang=sub">الكل ${I.arrow}</a></div>${rowOf(subbed)}</section>
        <section class="section"><div class="section-head"><h2>أرشيف ملك عام — تحميل مباشر</h2><span class="sub">كلاسيكيات يابانية + CC</span><a class="more" href="#/browse?lang=public-domain">الكل ${I.arrow}</a></div>${rowOf(arc)}</section>
        <section class="section"><div class="section-head"><h2>الأحدث</h2></div>${rowOf(newest.slice(0, 14))}</section>
        <div id="libHome"></div>
        ${footer()}
      </div>`;
    render(html);
    paintHero(0);
    homeLibRows();
    clearInterval(heroTimer);
    heroTimer = setInterval(() => { const r = currentPath(); if (r === '/' || r === '') paintHero(heroIdx + 1); }, 7000);
  }

  /* ---------- صفوف المكتبة في الرئيسية (تتحمّل بعد أول رسم) ---------- */
  function homeLibRows() {
    libSec(function (S2) {
      const box = document.getElementById('libHome');
      if (!box) return;
      const row = function (title, list, more) {
        if (!list || !list.length) return '';
        return `<section class="section"><div class="section-head"><h2>${title}</h2>${more ? `<a class="more" href="${more}">الكل ${I.arrow}</a>` : ''}</div><div class="row">${list.map(function (r) { return libCard(rowObj(r)); }).join('')}</div></section>`;
      };
      box.innerHTML = row('الأعلى تقييمًا في المكتبة', S2.top_rated, '#/lib')
        + row('مستمرة الآن', S2.ongoing, '#/lib')
        + row('الأكثر حلقات', S2.longest, '#/lib')
        + row('مكتملة وتقييمها عالي', S2.finished, '#/lib')
        + row('أفضل ١٠٠', (S2.top100 || []).slice(0, 20), '#/lib?s=top100');
    });
  }

  /* ---------- browse ---------- */
  const GENRES = (() => {
    const m = {};
    TITLES.forEach(t => (t.genres || []).forEach(g => { m[g] = (m[g] || 0) + 1; }));
    return Object.keys(m).sort((a, b) => m[b] - m[a]);
  })();
  function browse(params) {
    const lang = params.get('lang') || '';
    const genre = params.get('g') || '';
    const dur = params.get('d') || '';
    const ctry = params.get('c') || '';
    const COUNTRIES = Array.from(new Set(TITLES.map(function (t) { return t.country || 'اليابان'; })));
    let list = TITLES.slice();
    if (lang === 'sub') list = list.filter(t => t.lang !== 'ar-dub' && t.lang !== 'public-domain');
    else if (lang) list = list.filter(t => t.lang === lang);
    if (genre) list = list.filter(t => (t.genres || []).indexOf(genre) >= 0);
    if (dur) list = list.filter(t => durBucket(t) === dur);
    if (ctry) list = list.filter(t => (t.country || 'اليابان') === ctry);
    list.sort(function (a, b) { return b.eps.length - a.eps.length; });
    const q = (k, v) => {
      const p = new URLSearchParams(params.toString());
      if (v) p.set(k, v); else p.delete(k);
      const s = p.toString();
      return '#/browse' + (s ? '?' + s : '');
    };
    const html = `<div class="wrap">
      <div class="page-head"><h1>استكشف</h1><p>${TITLES.length} عنوان · ${TITLES.reduce((a, t) => a + t.eps.length, 0)} حلقة · كلها من مصادر رسمية</p></div>
      <div class="chips">
        <a class="chip ${!lang ? 'on' : ''}" href="${q('lang', '')}">كل اللغات</a>
        <a class="chip ${lang === 'ar-dub' ? 'on' : ''}" href="${q('lang', 'ar-dub')}">مدبلج عربي</a>
        <a class="chip ${lang === 'sub' ? 'on' : ''}" href="${q('lang', 'sub')}">مترجم</a>
        <a class="chip ${lang === 'public-domain' ? 'on' : ''}" href="${q('lang', 'public-domain')}">أرشيف للتحميل</a>
      </div>
      <div class="chips">
        <a class="chip ${!dur ? 'on' : ''}" href="${q('d', '')}">أي مدة</a>
        <a class="chip ${dur === 'short' ? 'on' : ''}" href="${q('d', 'short')}">حلقات قصيرة (أقل من ١٠ د)</a>
        <a class="chip ${dur === 'mid' ? 'on' : ''}" href="${q('d', 'mid')}">١٠–٢٥ دقيقة</a>
        <a class="chip ${dur === 'long' ? 'on' : ''}" href="${q('d', 'long')}">أكثر من ٢٥ دقيقة</a>
      </div>
      <div class="chips">
        <a class="chip ${!genre ? 'on' : ''}" href="${q('g', '')}">كل الأنواع</a>
        ${GENRES.map(g => `<a class="chip ${genre === g ? 'on' : ''}" href="${q('g', g)}">${esc(g)}</a>`).join('')}
      </div>
      <div class="chips">
        <a class="chip ${!ctry ? 'on' : ''}" href="${q('c', '')}">كل البلاد</a>
        ${COUNTRIES.map(c => `<a class="chip ${ctry === c ? 'on' : ''}" href="${q('c', c)}">${esc(c)}</a>`).join('')}
      </div>
      <div class="chips">
        <button class="chip chip-go" data-surprise="1">${I.film} فاجئني بعنوان</button>
        <a class="chip" href="#/new">جديد الأسبوع</a>
      </div>
      ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : emptyHTML('مفيش نتايج', 'جرّب تصنيف تاني أو امسح الفلاتر.')}
      ${footer()}
    </div>`;
    render(html);
  }

  /* ---------- search ---------- */
  function searchView(params) {
    const q = (params.get('q') || '').trim();
    const genre = params.get('g') || '';
    const year = params.get('y') || '';
    const list = (q || genre || year) ? searchTitles(q, { genre: genre, year: year }) : [];
    const YEARS = Array.from(new Set(TITLES.map(function (t) { return t.year; }).filter(Boolean))).sort(function (a, b) { return b - a; }).slice(0, 14);
    const mk = function (k, v) {
      const p = new URLSearchParams(params.toString());
      if (v) p.set(k, v); else p.delete(k);
      const s = p.toString();
      return '#/search' + (s ? '?' + s : '');
    };
    const html = `<div class="wrap">
      <div class="page-head"><h1>بحث</h1><p>بالعربي أو الإنجليزي أو الياباني — ومتسامح مع الهمزات والتاء المربوطة والمسافات</p></div>
      <form class="search-mini" style="display:flex;min-width:0;margin-bottom:14px" id="searchForm">
        ${I.search}<input id="searchInput" type="search" value="${esc(q)}" placeholder="مثال: بي باتل، Yakitate، 焼きたて، طبخ…" autocomplete="off">
      </form>
      <div class="chips">
        <a class="chip ${!genre ? 'on' : ''}" href="${mk('g', '')}">كل الأنواع</a>
        ${GENRES.slice(0, 12).map(g => `<a class="chip ${genre === g ? 'on' : ''}" href="${mk('g', g)}">${esc(g)}</a>`).join('')}
      </div>
      <div class="chips">
        <a class="chip ${!year ? 'on' : ''}" href="${mk('y', '')}">كل السنوات</a>
        ${YEARS.map(y => `<a class="chip ${String(year) === String(y) ? 'on' : ''}" href="${mk('y', y)}">${esc(y)}</a>`).join('')}
      </div>
      ${(q || genre || year)
        ? (list.length
            ? `<div class="section-head" style="margin-top:6px"><h2>${list.length} نتيجة</h2></div><div class="grid">${list.map(card).join('')}</div>`
            : notFoundHTML(q || genre || year))
        : `<div class="chips">${GENRES.slice(0, 10).map(g => `<a class="chip" href="#/search?g=${encodeURIComponent(g)}">${esc(g)}</a>`).join('')}</div>`}
      ${footer()}
    </div>`;
    render(html);
    const form = $('#searchForm'), input = $('#searchInput');
    if (form) {
      form.addEventListener('submit', function (e) { e.preventDefault(); location.hash = '#/search?q=' + encodeURIComponent(input.value.trim()) + (genre ? '&g=' + encodeURIComponent(genre) : '') + (year ? '&y=' + encodeURIComponent(year) : ''); });
      input.addEventListener('input', function () {
        clearTimeout(input._t);
        input._t = setTimeout(function () { location.hash = '#/search?q=' + encodeURIComponent(input.value.trim()) + (genre ? '&g=' + encodeURIComponent(genre) : '') + (year ? '&y=' + encodeURIComponent(year) : ''); }, 350);
      });
      if (!q) input.focus();
    }
  }


  /* ---------- similar titles (computed from tags + language, year is minor) ---------- */
  function langBucket(t) { return t.lang === 'ar-dub' ? 'ar' : (t.lang === 'public-domain' ? 'arc' : 'sub'); }
  function tagsOf(t) { return (t.tags && t.tags.length) ? t.tags : (t.genres || []); }
  function similarTo(t, n) {
    const a = tagsOf(t);
    const scored = TITLES.filter(function (x) { return x.id !== t.id; }).map(function (x) {
      const b = tagsOf(x);
      const shared = b.filter(function (g) { return a.indexOf(g) >= 0; });
      const uni = (a.length + b.length - shared.length) || 1;
      let s = (shared.length / uni) * 20;
      if (!shared.length) s -= 6;
      if (langBucket(x) === langBucket(t)) s += 4;
      const dy = Math.abs((x.year || 0) - (t.year || 0));
      if (dy <= 2) s += 0.9; else if (dy <= 6) s += 0.45; else if (dy <= 12) s += 0.2;
      return { t: x, s: s };
    }).sort(function (p, q) { return q.s - p.s || (q.t.year || 0) - (p.t.year || 0); });
    const picks = scored.filter(function (x) { return x.s > 1.5; }).map(function (x) { return x.t; }).slice(0, n);
    if (picks.length < n) scored.forEach(function (x) { if (picks.length < n && picks.indexOf(x.t) < 0) picks.push(x.t); });
    return picks;
  }
  function sharedTagsOf(t, x) {
    const a = tagsOf(t);
    return tagsOf(x).filter(function (g) { return a.indexOf(g) >= 0; }).slice(0, 3);
  }

  /* ---------- title page ---------- */
  function titleView(id) {
    const t = BY[id];
    if (!t) return home();
    const p = progressOf(t.id);
    const inList = inLater(t.id), fav = inFav(t.id), sub = isSub(t.id);
    const watchedCount = (S.watched[t.id] || []).length;
    const html = `<div class="tp">
      <div class="tp-bg"><img src="${esc(thumbOf(t))}" alt="" onerror="this.onerror=null;this.src=this.src.replace('hq720','hqdefault')"></div>
      <div class="wrap">
        <div class="crumb"><a href="#/">الرئيسية</a> ${I.arrow} <span>${esc(t.ar)}</span></div>
        <div class="tp-in">
          <div><div class="tp-poster"><img src="${esc(thumbOf(t))}" alt="${esc(t.ar)}" onerror="this.onerror=null;this.src=this.src.replace('hq720','hqdefault')"></div></div>
          <div>
            <h1 class="tp-title">${esc(t.ar)}</h1>
            <p class="tp-en">${esc(t.en)}</p>
            <div class="tp-meta">
              <span class="tag gold">${esc(t.year || '')}</span>
              ${(t.genres || []).map(g => `<span class="tag">${esc(g)}</span>`).join('')}
              <span class="tag ${t.lang === 'ar-dub' ? 'pink' : t.lang === 'public-domain' ? 'mint' : ''}">${langLabel(t)}</span>
              <span class="tag">${t.eps.length} حلقة</span>
              <span class="tag">${esc(t.country || 'اليابان')}</span>
              <span class="tag">الأصلية: ${esc(t.langOriginal || 'اليابانية')}</span>
              <span class="tag ${t.dubAr === true ? 'mint' : ''}">${t.dubAr === true ? 'له دبلجة عربية' : (t.dubAr === false ? 'مفيش دبلجة عربية' : 'دبلجة عربية: مش متحقق')}</span>
              ${watchedCount ? `<span class="tag mint">اتفرجت ${watchedCount}</span>` : ''}
            </div>
            <div class="tagrow">${(t.tags || []).map(g => `<a class="tag chip-tag" href="#/search?q=${encodeURIComponent(g)}">${esc(g)}</a>`).join('')}</div>
            ${langSwitchHTML(t, 'title')}
            <p class="tp-syn">${esc(t.syn)}</p>
            <div class="tp-actions">
              <a class="btn btn-primary" href="#/w/${esc(t.id)}/${p ? p.ep : 1}">${I.play}<span>${p ? 'كمّل الحلقة ' + p.ep : 'ابدأ المشاهدة'}</span></a>
              <button class="btn btn-ghost" data-later="${esc(t.id)}">${inList ? I.check : I.plus}<span>${inList ? 'في قائمتك' : 'أشاهد لاحقًا'}</span></button>
              <button class="btn btn-ghost" data-fav="${esc(t.id)}">${fav ? I.heartOn : I.heart}<span>${fav ? 'في المفضلة' : 'مفضلة'}</span></button>
              <button class="btn btn-ghost" data-sub="${esc(t.id)}">${sub ? I.bellOn : I.bell}<span>${sub ? 'التنبيه شغّال' : 'نبّهني'}</span></button>
              <button class="btn btn-ghost" data-share="${esc(t.id)}">${I.share}<span>شارك</span></button>
              ${isArchive(t) ? `<button class="btn btn-soft" data-dlall="${esc(t.id)}">${I.download}<span>حمّل أول ٥ حلقات</span></button>` : ''}
            </div>
            <div class="src-card">${I.shield}
              <div><b>المصدر:</b> ${esc(t.source)} — <a href="${esc(t.sourceUrl)}" target="_blank" rel="noopener">صفحة القناة الرسمية</a><br>
              <b>الترخيص:</b> ${esc(t.license)}<br>
              ${isArchive(t) ? 'الحلقات هنا ملفات مفتوحة للتحميل مباشرة، فتشتغل أوفلاين.' : 'التشغيل بيحصل جوّه مشغّل يوتيوب الرسمي، والموقع مش بيستضيف ولا بيحمّل الحلقات.'}</div>
            </div>
          </div>
        </div>
        <section class="section">
          <div class="section-head"><h2>الحلقات</h2><span class="sub">${t.eps.length} حلقة${watchedCount ? ' · اتفرجت ' + watchedCount : ''}</span></div>
          <div class="eps">${t.eps.map(e => {
            const cur = p && p.ep === e.i;
            const w = isWatched(t.id, e.i);
            return `<div class="ep${w ? ' is-watched' : ''}">
              <span class="ep-num">${e.i}</span>
              <div class="ep-main">
                <div class="ep-t">${esc(e.t)}</div>
                <div class="ep-d">${e.d ? fmtDur(e.d) : (isArchive(t) ? 'ملف للتحميل' : 'حلقة كاملة')}${w ? ' · اتفرجت' : ''}</div>
                ${cur ? `<div class="ep-prog"><i style="width:${pct(p)}%"></i></div>` : ''}
              </div>
              <div class="ep-side">
                <button class="mini ${w ? 'on' : ''}" data-watched="${esc(t.id)}:${e.i}" aria-label="اتفرجت على الحلقة ${e.i}">${w ? I.check : I.eye}</button>
                <a class="mini" href="#/w/${esc(t.id)}/${e.i}" aria-label="شاهد الحلقة ${e.i}">${I.play}</a>
                ${isArchive(t) ? `<button class="mini" data-dlq="${esc(t.id)}:${e.i}" aria-label="تحميل">${I.download}</button>`
                  : `<a class="mini" href="https://www.youtube.com/watch?v=${esc(e.yt)}" target="_blank" rel="noopener" aria-label="افتح في يوتيوب">${I.yt}</a>`}
              </div>
            </div>`;
          }).join('')}</div>
        </section>
        ${t.eps.length < 3 ? `<div class="src-card" style="margin-top:14px">${I.info}
          <div><b>المتاح للتضمين من المصدر الرسمي ${t.eps.length === 1 ? 'حلقة واحدة' : 'حلقتين'} بس.</b> باقي الحلقات مش مسموح بتضمينها هنا. مش متحققين إن الموسم ده نفسه متاح في مصر على المنصات دي، فدوّر عليه على:
          ${PLATFORMS.map(p => `<a href="${p.url(t.en || t.ar)}" target="_blank" rel="noopener">${esc(p.name)}</a>`).join(' · ')}</div></div>` : ''}
        <section class="section">
          <div class="section-head"><h2>أنميات مشابهة</h2><span class="sub">تشابه القصة والوسوم أولًا، واللغة بعدها، والسنة عامل صغير</span></div>
          <div class="row">${similarTo(t, 10).map(x => {
            const st = sharedTagsOf(t, x);
            return `<div class="sim-wrap">${card(x)}${st.length ? `<div class="sim-tags">${st.map(g => `<span class="tag chip-tag">#${esc(g)}</span>`).join('')}</div>` : ''}</div>`;
          }).join('')}</div>
        </section>
        ${footer()}
      </div>
    </div>`;
    render(html);
  }

  /* ---------- player ---------- */
  let ytApi = null, ytPlayer = null, progTimer = null, currentWatch = null;
  function loadYT(cb) {
    if (window.YT && window.YT.Player) return cb();
    if (!ytApi) {
      ytApi = new Promise(res => { window.onYouTubeIframeAPIReady = () => res(); });
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true; document.head.appendChild(s);
    }
    ytApi.then(cb);
  }
  function watchView(id, idx) {
    const t = BY[id];
    if (!t) return home();
    const i = Math.max(1, Math.min(t.eps.length, parseInt(idx || '1', 10) || 1));
    const e = t.eps[i - 1];
    const p = progressOf(t.id);
    const resume = p && p.ep === i && p.pos > 10 && p.pos < (p.dur - 15) ? p.pos : 0;
    const lang = pickedLang(t);
    const vsrc = variantOf(t, e, lang) || e;
    currentWatch = { id: t.id, i: i };
    pushHist(t.id, i);
    const next = i < t.eps.length ? `#/w/${t.id}/${i + 1}` : '';
    const qs = isArchive(t) ? qualitiesOf(e) : [];
    const html = `<div class="wrap watch">
      <div class="crumb"><a href="#/t/${esc(t.id)}">${I.arrow} ${esc(t.ar)}</a></div>
      <div class="player" id="playerBox">${isArchive(t)
        ? `<video id="vid" controls autoplay playsinline preload="metadata" src="${esc(vsrc.file)}"></video>`
        : `<div id="ytbox"></div>`}
        ${next ? `<a class="next-over" href="${next}">الحلقة اللي بعدها ${I.next}</a>` : ''}
      </div>
      <div class="watch-bar">
        <div>
          <h2 class="watch-t">${esc(t.ar)} — ${esc(e.t)}</h2>
          <p class="watch-sub">${esc(t.source)} · ${langLabel(t)}${e.d ? ' · ' + fmtDur(e.d) : ''}${isWatched(t.id, i) ? ' · اتفرجت' : ''}</p>
        </div>
        <span class="sp"></span>
        ${isArchive(t)
          ? `<button class="btn btn-soft btn-sm" data-dlq="${esc(t.id)}:${i}">${I.download}<span>تحميل${qs.length > 1 ? ' (اختر الجودة)' : ''}</span></button>`
          : `<a class="btn btn-soft btn-sm" href="https://www.youtube.com/watch?v=${esc(vsrc.yt)}" target="_blank" rel="noopener">${I.yt}<span>شوفها أوفلاين على يوتيوب</span></a>`}
        <button class="btn btn-ghost btn-sm" data-watched="${esc(t.id)}:${i}">${isWatched(t.id, i) ? I.check : I.eye}<span>${isWatched(t.id, i) ? 'اتفرجت' : 'علّم اتفرجت'}</span></button>
        <button class="btn btn-ghost btn-sm" data-later="${esc(t.id)}">${inLater(t.id) ? I.check : I.plus}<span>قائمتي</span></button>
        <button class="btn btn-ghost btn-sm" data-share="${esc(t.id)}:${i}">${I.share}<span>شارك</span></button>
        ${next ? `<a class="btn btn-primary btn-sm" href="${next}">الحلقة اللي بعدها ${I.next}</a>` : ''}
      </div>
      ${langSwitchHTML(t, 'watch')}
      <div class="qpanel" id="qpanel" hidden></div>
      <div class="ep-strip">${t.eps.map(x => `<a class="ep-chip ${x.i === i ? 'on' : ''}" href="#/w/${esc(t.id)}/${x.i}">${x.i}. ${esc(x.t.length > 26 ? x.t.slice(0, 26) + '…' : x.t)}</a>`).join('')}</div>
      <div class="src-card" style="margin-top:16px">${I.shield}<div>${isArchive(t)
        ? `ملف من <a href="${esc(t.sourceUrl)}" target="_blank" rel="noopener">${esc(t.source)}</a> — ${esc(t.license)}.`
        : `بيتشغّل من مشغّل يوتيوب الرسمي عبر قناة <a href="${esc(t.sourceUrl)}" target="_blank" rel="noopener">${esc(t.source)}</a>. لو الحلقة مش بتفتح عندك، اضغط «شوفها أوفلاين».`}</div></div>
      ${footer()}
    </div>`;
    render(html);
    if (isArchive(t)) {
      const v = $('#vid');
      if (v) {
        v.addEventListener('loadedmetadata', () => { if (resume) v.currentTime = resume; });
        v.addEventListener('timeupdate', () => {
          if (!v.duration) return;
          setProgress(t.id, i, v.currentTime, v.duration);
          if (v.currentTime > v.duration * 0.85 && !isWatched(t.id, i)) { toggleWatched(t.id, i); paintNextOver(true); }
        });
        v.addEventListener('ended', () => { if (!isWatched(t.id, i)) toggleWatched(t.id, i); paintNextOver(true); });
        v.addEventListener('error', () => playerError(t, e));
      }
    } else {
      loadYT(() => {
        const box = $('#ytbox');
        if (!box) return;
        ytPlayer = new YT.Player(box, {
          videoId: vsrc.yt,
          playerVars: { autoplay: 1, rel: 0, modestbranding: 1, playsinline: 1, hl: 'ar', start: Math.floor(resume) },
          events: {
            onReady: ev => { try { ev.target.playVideo(); } catch (x) {} },
            onStateChange: ev => { if (ev.data === 1) startYTPoll(); },
            onError: () => playerError(t, e)
          }
        });
      });
    }
  }
  function paintNextOver(show) {
    const b = document.querySelector('.next-over');
    if (b && show) b.classList.add('on');
  }
  function startYTPoll() {
    clearInterval(progTimer);
    progTimer = setInterval(() => {
      if (!ytPlayer || !currentWatch) return;
      try {
        const d = ytPlayer.getDuration(), c = ytPlayer.getCurrentTime();
        if (d && c) {
          setProgress(currentWatch.id, currentWatch.i, c, d);
          if (c > d - 25 && !isWatched(currentWatch.id, currentWatch.i)) { toggleWatched(currentWatch.id, currentWatch.i); paintNextOver(true); }
        }
      } catch (err) {}
    }, 5000);
  }
  function playerError(t, e) {
    const box = $('#playerBox');
    if (!box || box.querySelector('.player-msg')) return;
    const url = isArchive(t) ? e.file : 'https://www.youtube.com/watch?v=' + e.yt;
    const div = document.createElement('div');
    div.className = 'player-msg';
    div.innerHTML = `<div><h3>الحلقة مش بتفتح هنا</h3>
      <p>${isArchive(t) ? 'المتصفح مش قادر يشغّل صيغة الملف دي. حمّلها وشغّلها على جهازك.' : 'يوتيوب رفض التضمين أو الحلقة مش متاحة في بلدك.'}</p>
      <a class="btn btn-primary btn-sm" href="${esc(url)}" target="_blank" rel="noopener">${I.play}<span>${isArchive(t) ? 'افتح الملف' : 'شوفها على يوتيوب'}</span></a></div>`;
    box.appendChild(div);
  }

  /* ---------- list / offline ---------- */
  function listView() {
    const later = S.later.map(id => BY[id]).filter(Boolean);
    const favs = S.fav.map(id => BY[id]).filter(Boolean);
    const cont = Object.keys(S.prog).map(id => BY[id]).filter(Boolean).sort((a, b) => (S.prog[b.id].at || 0) - (S.prog[a.id].at || 0));
    const hist = S.hist.map(h => ({ t: BY[h.id], h: h })).filter(x => x.t).slice(0, 20);
    const subs = S.subs.map(id => BY[id]).filter(Boolean);
    const watchedTotal = Object.keys(S.watched).reduce((a, k) => a + (S.watched[k] || []).length, 0);
    const html = `<div class="wrap">
      <div class="page-head"><h1>مكتبتي</h1><p>محفوظة على جهازك بس — بدون حساب ولا تسجيل دخول · ${watchedTotal} حلقة اتفرجت</p></div>
      <div class="chips" style="margin-bottom:6px">
        <a class="chip" href="#/list">المفضلة (${favs.length})</a>
        <a class="chip" href="#/list">السجل (${S.hist.length})</a>
        <a class="chip" href="#/notices">التنبيهات (${(S.notices || []).filter(n => !n.seen).length})</a>
      </div>
      <section class="section" id="fav"><div class="section-head"><h2>المفضلة</h2><span class="sub">${favs.length} عنوان</span></div>
        ${favs.length ? `<div class="grid">${favs.map(card).join('')}</div>` : emptyHTML('المفضلة فاضية', 'اضغط القلب على أي أنمي وهتلاقيه هنا، منفصل عن «أشاهد لاحقًا».')}</section>
      <section class="section"><div class="section-head"><h2>أشاهد لاحقًا</h2><span class="sub">${later.length} عنوان</span></div>
        ${later.length ? `<div class="grid">${later.map(card).join('')}</div>` : emptyHTML('قائمتك فاضية', 'اضغط «أشاهد لاحقًا» على أي أنمي وهتلاقيه هنا.')}</section>
      <section class="section"><div class="section-head"><h2>كمّل من حيث وقفت</h2><span class="sub">${cont.length} عنوان</span></div>
        ${cont.length ? `<div class="grid">${cont.map(card).join('')}</div>` : emptyHTML('لسه مبدئتش حاجة', 'أي حلقة تفتحها بنحفظ مكانك فيها.')}</section>
      <section class="section"><div class="section-head"><h2>سجل المشاهدة</h2><span class="sub">آخر ${hist.length} حلقة</span></div>
        ${hist.length ? `<div class="eps">${hist.map(x => `<div class="ep">
            <span class="ep-num">${x.h.ep}</span>
            <div class="ep-main"><div class="ep-t">${esc(x.t.ar)}</div><div class="ep-d">${isWatched(x.t.id, x.h.ep) ? 'اتفرجت · ' : ''}${new Date(x.h.at).toLocaleDateString('ar-EG')}</div></div>
            <div class="ep-side"><a class="mini" href="#/w/${esc(x.t.id)}/${x.h.ep}">${I.play}</a></div>
          </div>`).join('')}</div>` : emptyHTML('السجل فاضي', 'أي حلقة تفتحها هتتسجل هنا.')}</section>
      <section class="section"><div class="section-head"><h2>عناوين بتنبّهني عليها</h2><span class="sub">${subs.length} عنوان</span></div>
        ${subs.length ? `<div class="chips">${subs.map(t => `<a class="chip on" href="#/t/${esc(t.id)}">${I.bell} ${esc(t.ar)}</a>`).join('')}</div>` : emptyHTML('مفيش تنبيهات مفعّلة', 'افتح أي أنمي واضغط «نبّهني» عشان يوصلك تنبيه لما تنزل حلقة جديدة.')}</section>
      ${footer()}
    </div>`;
    render(html);
  }
  function newView() {
    const list = newThisWeek();
    const eps = list.reduce((a, t) => a + t.eps.length, 0);
    const dates = list.map(function (t) { return t.added || ''; }).filter(Boolean).sort();
    const span = dates.length ? (arDate(dates[0]) + ' – ' + arDate(dates[dates.length - 1])) : '';
    const html = `<div class="wrap">
      <div class="page-head"><h1>جديد الأسبوع</h1><p>${list.length} عنوان · ${eps} حلقة · تواريخ الإضافة: ${span || '—'} · بيتحدّث مع كل تحديث للكتالوج</p></div>
      <div class="chips" style="margin-bottom:8px"><button class="chip chip-go" data-surprise="1">${I.film} فاجئني بعنوان</button><a class="chip" href="#/browse">كل الكتالوج</a></div>
      ${list.length ? `<div class="grid">${list.map(function (t) {
        return `<div class="sim-wrap">${card(t)}<div class="sim-tags"><span class="tag chip-tag">اتضاف ${arDate(t.added)}</span></div></div>`;
      }).join('')}</div>` : emptyHTML('مفيش جديد', 'لسه مفيش عناوين جديدة الأسبوع ده.')}
      ${footer()}
    </div>`;
    render(html);
  }
  function forYouView() {
    const rec = recommend(24);
    const pr = profileOf();
    const top = Object.keys(pr.tags).sort(function (a, b) { return pr.tags[b] - pr.tags[a]; }).slice(0, 6);
    const html = `<div class="wrap">
      <div class="page-head"><h1>مقترح ليك</h1><p>محسوب من اللي فتحته وخلّصته وحطّيته في المفضلة. كله على جهازك، مفيش حساب ولا رفع لأي حاجة.</p></div>
      ${top.length ? `<div class="chips" style="margin-bottom:10px"><span class="chip on">ذوقك دلوقتي: ${top.map(function (g) { return esc(g); }).join(' · ')}</span></div>` : ''}
      ${rec.length ? `<div class="grid">${rec.map(function (x) {
        return `<div class="sim-wrap">${card(x.t)}${x.shared.length ? `<div class="sim-tags">${x.shared.map(function (g) { return `<span class="tag chip-tag">لأنك بتحب ${esc(g)}</span>`; }).join('')}</div>` : ''}</div>`;
      }).join('')}</div>`
        : `<div class="empty"><div class="ico">${I.film}</div><h3>لسه محتاج أعرف ذوقك</h3><p>افتح حلقة أو حلقتين، أو ضيف عنوان للمفضلة، وأنا أقترح عليك من الوسوم اللي بتحبها.</p><a class="btn btn-primary" href="#/browse" style="margin-top:12px">${I.grid}<span>استكشف</span></a></div>`}
      ${footer()}
    </div>`;
    render(html);
  }
  function noticesView() {
    const list = S.notices || [];
    list.forEach(n => { n.seen = true; });
    store.write(KEY.notices, list);
    paintBell();
    const html = `<div class="wrap">
      <div class="page-head"><h1>التنبيهات</h1><p>محلية على جهازك · بتتولد لما عدد حلقات عنوان مشترك فيه يزيد في الكتالوج</p></div>
      <div class="chips" style="margin-bottom:8px"><a class="chip" href="#/list">عناوين بتنبّهني عليها (${S.subs.length})</a></div>
      ${list.length ? `<div class="eps">${list.map(n => `<div class="ep">
          <span class="ep-num">${I.bell}</span>
          <div class="ep-main"><div class="ep-t">${esc(n.text)}</div><div class="ep-d">${new Date(n.at).toLocaleString('ar-EG')}</div></div>
          <div class="ep-side">${BY[n.id] ? `<a class="mini" href="#/t/${esc(n.id)}">${I.play}</a>` : ''}</div>
        </div>`).join('')}</div>` : emptyHTML('مفيش تنبيهات', 'اشترك في عنوان بـ«نبّهني» وهنقولك أول ما تنزل حلقة جديدة.')}
      ${footer()}
    </div>`;
    render(html);
  }
  function offlineView() {
    const html = `<div class="wrap">
      <div class="page-head"><h1>التحميلات</h1><p>٣ تحميلات في نفس الوقت، والباقي في الطابور · <span id="dlCount"></span></p></div>
      <div class="chips" style="margin-bottom:8px">
        <button class="chip" data-dlclear="1">مسح المنتهية</button>
        <a class="chip" href="#/browse?lang=public-domain">أرشيف ملك عام</a>
      </div>
      <div class="src-card" style="margin-bottom:14px">${I.shield}<div>التحميل هنا للملفات اللي إعادة توزيعها مسموحة بس: ملك عام وCreative Commons من ويكيميديا كومنز وأرشيف الإنترنت، وكل ملف معاه مصدره وترخيصه. التضمين من يوتيوب مش ترخيص تحميل، فمفيش زرار تحميل لأي حلقة على يوتيوب.</div></div>
      <div class="eps" id="dlBox"></div>
      ${footer()}
    </div>`;
    render(html);
    paintDl();
  }

  function notFoundHTML(q) {
    const sims = similarTitles(q, 3);
    return `<div class="empty" style="padding:40px 16px 24px">
        <div class="ico">${I.search}</div>
        <h3>«${esc(q)}» مش في كتالوجنا</h3>
        <p>الكتالوج فيه بس اللي متاح مجانًا ورسميًا بالتضمين. العنوان ده ممكن يكون على منصة مدفوعة — دوّر عليه فيها:</p>
      </div>
      <div class="src-card" style="margin-bottom:22px">${I.shield}
        <div><b>روابط بحث رسمية</b> (بتفتح صفحة المنصة نفسها، مش تضمين ولا تحميل):<br>
        ${PLATFORMS.map(p => `<a href="${p.url(q)}" target="_blank" rel="noopener">${esc(p.name)}</a> — ${esc(p.note)}`).join('<br>')}</div>
      </div>
      ${sims.length ? `<section class="section"><div class="section-head"><h2>عناوين قريبة موجودة عندنا</h2></div><div class="grid">${sims.map(card).join('')}</div></section>` : ''}`;
  }
  function emptyHTML(h, p) {
    return `<div class="empty"><div class="ico">${I.film}</div><h3>${h}</h3><p>${p}</p></div>`;
  }
  function footer() {
    return `<footer class="ftr">
      <b>أنيمي بلس</b> — دليل عربي لمشاهدة الأنمي من مصادر رسمية.
      <div class="legal">${I.shield} بيانات المكتبة من anime-offline-database بترخيص ODbL 1.0 (نسخة معدّلة، متاحة تحت نفس الترخيص). كل الحلقات بتتفرّج من مشغّل المصدر الرسمي نفسه (تضمين يوتيوب) أو بملفات ملك عام / Creative Commons من ويكيميديا وأرشيف الإنترنت. الموقع مش بيستضيف أي حلقة، ومش بيفك أي حماية، ومش بينزّل من يوتيوب. حقوق كل عمل لأصحابها.</div>
    </footer>`;
  }


  /* ---------- download manager: 3 parallel + queue ---------- */
  const DL = { items: [], max: 3, running: 0 };
  const dlKey = (id, i) => id + ':' + i;
  function dlItem(id, i, qi) {
    const t = BY[id]; if (!t) return null;
    const ep = t.eps[i - 1]; if (!ep || !ep.file) return null;
    const vsrc = variantOf(t, ep, pickedLang(t)) || ep;
    const qs = qualitiesOf(vsrc);
    const pick = (qi != null && qs[qi]) ? qs[qi] : qs[0];
    const ext = (pick.url.split('?')[0].match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'ogv';
    const name = (t.ar + ' - ' + ep.i + (qs.length > 1 ? ' - ' + pick.q : '') + '.' + ext).replace(/[\\/:*?"<>|]/g, '-');
    return { key: dlKey(id, i) + (qi != null ? ':' + qi : ''), id: id, i: ep.i, title: t.ar, epTitle: ep.t, url: pick.url, name: name, q: pick.q,
             status: 'queued', loaded: 0, total: 0, ctrl: null };
  }
  function dlEnqueue(id, i, qi) {
    const key = dlKey(id, i) + (qi != null ? ':' + qi : '');
    const existing = DL.items.filter(function (x) { return x.key === key; })[0];
    if (existing) {
      if (existing.status === 'queued' || existing.status === 'downloading') { toast('التحميل ده شغّال بالفعل'); return; }
      DL.items = DL.items.filter(function (x) { return x.key !== key; });
    }
    const it = dlItem(id, i, qi);
    if (!it) return;
    DL.items.push(it);
    S.dl[key] = { id: id, i: it.i, t: it.epTitle, url: it.url, when: new Date().toLocaleDateString('ar-EG'), name: it.name };
    saveDl();
    toast('اتضاف للطابور');
    pumpDl(); paintDl();
  }
  function pumpDl() {
    while (DL.running < DL.max) {
      const next = DL.items.filter(function (x) { return x.status === 'queued'; })[0];
      if (!next) break;
      runDl(next);
    }
  }
  function runDl(it) {
    DL.running++;
    it.status = 'downloading'; it.loaded = 0; it.total = 0;
    paintDl();
    const b = bridge();
    if (b && b.download) {
      try {
        b.download(it.url, it.name);
        it.status = 'handed'; DL.running--;
        paintDl(); pumpDl();
        return;
      } catch (e) { }
    }
    const ctrl = new AbortController();
    it.ctrl = ctrl;
    fetch(it.url, { signal: ctrl.signal })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        it.total = parseInt(res.headers.get('content-length') || '0', 10) || 0;
        if (!res.body || !res.body.getReader) return res.blob();
        const reader = res.body.getReader();
        const chunks = [];
        function step() {
          return reader.read().then(function (r) {
            if (r.done) return new Blob(chunks, { type: 'application/octet-stream' });
            chunks.push(r.value);
            it.loaded += r.value.length;
            paintDl();
            return step();
          });
        }
        return step();
      })
      .then(function (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = it.name; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        it.status = 'done'; it.loaded = it.total || it.loaded;
        finishDl(it);
      })
      .catch(function (err) {
        if (it.status === 'canceled') return;
        it.status = 'error'; it.err = String(err && err.message || err);
        finishDl(it);
      });
  }
  function finishDl(it) {
    DL.running = Math.max(0, DL.running - 1);
    paintDl(); pumpDl();
    if (it.status === 'done') toast('خلص تحميل: ' + it.title);
  }
  function dlCancel(key) {
    const it = DL.items.filter(function (x) { return x.key === key; })[0];
    if (!it) return;
    it.status = 'canceled';
    if (it.ctrl) { try { it.ctrl.abort(); } catch (e) { } }
    delete S.dl[key]; saveDl();
    finishDl(it);
    toast('اتلغى التحميل');
  }
  function dlClear() {
    DL.items = DL.items.filter(function (x) { return x.status === 'downloading' || x.status === 'queued'; });
    paintDl();
  }
  function dlPct(it) {
    if (it.status === 'done') return 100;
    if (!it.total) return 0;
    return Math.min(99, Math.round((it.loaded / it.total) * 100));
  }
  function dlRow(it) {
    const st = it.status;
    const label = st === 'queued' ? 'في الطابور' : st === 'downloading' ? (it.total ? dlPct(it) + '%' : 'بيتحمّل…')
      : st === 'done' ? 'خلص' : st === 'handed' ? 'بيتحمّل في مدير التنزيلات' : st === 'canceled' ? 'اتلغى' : 'فشل';
    const bytes = it.total ? (Math.round(it.loaded / 1048576 * 10) / 10) + ' / ' + (Math.round(it.total / 1048576 * 10) / 10) + ' م.ب' : '';
    return '<div class="ep"><span class="ep-num">' + esc(it.i) + '</span>' +
      '<div class="ep-main"><div class="ep-t">' + esc(it.title) + ' — ' + esc(it.epTitle) + '</div>' +
      '<div class="ep-d">' + esc(label) + (bytes ? ' · ' + bytes : '') + (it.err ? ' · ' + esc(it.err) : '') + '</div>' +
      (st === 'downloading' ? '<div class="ep-prog"><i style="width:' + dlPct(it) + '%"></i></div>' : '') + '</div>' +
      '<div class="ep-side">' +
      (st === 'downloading' || st === 'queued'
        ? '<button class="mini" data-dlcancel="' + esc(it.key) + '" aria-label="إلغاء">' + ICON_X + '</button>'
        : '<a class="mini" href="' + esc(it.url) + '" target="_blank" rel="noopener" aria-label="افتح">' + I.download + '</a>') +
      '</div></div>';
  }
  const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  function paintDl() {
    const box = document.getElementById('dlBox');
    if (!box) return;
    const items = DL.items.slice().reverse();
    box.innerHTML = items.length
      ? items.map(dlRow).join('')
      : '<div class="empty" style="padding:34px 16px"><div class="ico">' + I.download + '</div><h3>مفيش تحميلات</h3><p>الحلقات القابلة للتحميل في «أرشيف ملك عام» — افتح أي عنوان واضغط تحميل.</p></div>';
    const cnt = document.getElementById('dlCount');
    if (cnt) {
      const act = DL.items.filter(function (x) { return x.status === 'downloading'; }).length;
      const q = DL.items.filter(function (x) { return x.status === 'queued'; }).length;
      cnt.textContent = act || q ? (act + ' شغّال · ' + q + ' في الطابور') : '';
    }
  }

  /* ---------- official platform fallbacks ---------- */
  const PLATFORMS = [
    { name: 'كرانشي رول', note: 'أنمي بترجمة ودبلجة عربية — فيها تحميل داخل التطبيق', url: function (q) { return 'https://www.crunchyroll.com/search?q=' + encodeURIComponent(q); } },
    { name: 'نتفليكس', note: 'أنمي مختار — تحميل داخل التطبيق', url: function (q) { return 'https://www.netflix.com/search?q=' + encodeURIComponent(q); } },
    { name: 'شاهد VIP', note: 'أنمي مدبلج بالعربي — تحميل داخل التطبيق', url: function (q) { return 'https://shahid.mbc.net/ar/search?q=' + encodeURIComponent(q); } }
  ];
  function similarTitles(q, n) {
    const norm = function (s) { return String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه'); };
    const toks = norm(q).split(/[\s,،\-–—:!؟?]+/).filter(function (t) { return t.length > 1; });
    const scored = TITLES.map(function (t) {
      const hay = norm(t.ar + ' ' + t.en + ' ' + (t.genres || []).join(' ') + ' ' + t.syn);
      let s = 0;
      toks.forEach(function (tk) { if (hay.indexOf(tk) >= 0) s += 2; });
      (t.genres || []).forEach(function (g) { if (norm(q).indexOf(norm(g)) >= 0) s += 3; });
      return { t: t, s: s };
    }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; });
    let picks = scored.slice(0, n).map(function (x) { return x.t; });
    if (picks.length < n) {
      const rest = TITLES.filter(function (t) { return picks.indexOf(t) < 0 && t.lang !== 'public-domain'; });
      picks = picks.concat(rest.slice(0, n - picks.length));
    }
    return picks;
  }


  /* ================= المكتبة (فهرس مُجزّأ من داتاسيت ODbL) ================= */
  const LIB = { sec: null, shards: {}, loadingSec: false, wait: [] };
  const LIBSRC = 'anime-offline-database (ODbL 1.0)';

  function rowObj(r) {
    return {
      id: r[0], title: r[1] || '', fmt: r[2] || 'UNKNOWN', eps: r[3] || 0,
      status: r[4] || 'UNKNOWN', year: r[5] || 0, score: r[6] || 0,
      genres: r[7] ? r[7].split('|') : [], cover: r[8] || r[9] || '', thumb: r[9] || r[8] || '',
      syn: r[10] ? r[10].split('|') : []
    };
  }
  function letterOf(title) {
    const t = libNorm(title || '');
    if (!t) return '_other';
    const c = t[0];
    return (c >= 'a' && c <= 'z') ? c : '_other';
  }
  function libShard(letter, cb) {
    if (LIB.shards[letter]) return cb(LIB.shards[letter]);
    fetch('library/' + letter + '.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (rows) {
      LIB.shards[letter] = rows.map(rowObj);
      cb(LIB.shards[letter]);
    }).catch(function () {
      if (LIB.full) {
        LIB.shards[letter] = LIB.full.filter(function (x) { return letterOf(x.title) === letter; });
        return cb(LIB.shards[letter]);
      }
      LIB.shards[letter] = []; cb([]);
    });
  }
  function libSyn(cb) {
    if (LIB.syn) return cb(LIB.syn);
    LIB.synWait = LIB.synWait || [];
    LIB.synWait.push(cb);
    if (LIB.synLoading) return;
    LIB.synLoading = true;
    const done = function (d) {
      LIB.syn = d || {}; LIB.synLoading = false;
      LIB.synWait.splice(0).forEach(function (f) { try { f(LIB.syn); } catch (e) {} });
    };
    fetch('library/syn.json').then(function (r) { if (!r.ok) throw new Error('no syn'); return r.json(); }).then(done).catch(function () { done({}); });
  }
  function libSec(cb) {
    if (LIB.sec) return cb(LIB.sec);
    LIB.wait.push(cb);
    if (LIB.loadingSec) return;
    LIB.loadingSec = true;
    const done = function (d) {
      LIB.sec = d; LIB.loadingSec = false;
      LIB.wait.splice(0).forEach(function (f) { try { f(d); } catch (e) {} });
    };
    fetch('library/sec.json').then(function (r) { if (!r.ok) throw new Error('no sec'); return r.json(); }).then(done).catch(function () {
      fetch('library/index.json').then(function (r) { return r.json(); }).then(function (rows) {
        LIB.full = rows.map(rowObj);
        const rated = LIB.full.filter(function (x) { return x.score > 0 && x.status !== 'UPCOMING'; }).sort(function (a, b) { return b.score - a.score; });
        const slim = function (x) { return [x.id, x.title, x.fmt, x.eps, x.status, x.year, x.score, (x.genres || []).join('|'), x.cover, x.thumb, (x.syn || []).join('|')]; };
        done({
          total: LIB.full.length,
          top_rated: rated.slice(0, 20).map(slim),
          longest: LIB.full.slice().sort(function (a, b) { return (b.eps || 0) - (a.eps || 0); }).slice(0, 20).map(slim),
          newest: LIB.full.filter(function (x) { return x.year >= 2024; }).sort(function (a, b) { return b.year - a.year; }).slice(0, 20).map(slim),
          ongoing: LIB.full.filter(function (x) { return x.status === 'ONGOING'; }).slice(0, 20).map(slim),
          finished: LIB.full.filter(function (x) { return x.status === 'FINISHED' && x.score >= 7; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 20).map(slim),
          top100: rated.slice(0, 100).map(slim)
        });
      }).catch(function () { done({ total: 0 }); });
    });
  }
  const FMT = { TV: 'مسلسل', TV_SHORT: 'مسلسل قصير', MOVIE: 'فيلم', SPECIAL: 'حلقة خاصة', OVA: 'OVA', ONA: 'ONA', MUSIC: 'موسيقى' };
  const ST = { ONGOING: 'مستمر', FINISHED: 'مكتمل', UPCOMING: 'لسه ما نزلش', UNKNOWN: 'غير معروف' };
  const fmtLabel = f => FMT[f] || f || 'غير متاح';
  const stLabel = x => ST[x] || x || 'غير متاح';
  function libNorm(x) {
    return String(x || '').toLowerCase().replace(/[\u064B-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function libScore(x) { return x.score ? Number(x.score).toFixed(1) : ''; }
  function curatedMatch(x) {
    const n1 = libNorm(x.title || '');
    for (let i = 0; i < TITLES.length; i++) {
      const t = TITLES[i];
      const a = libNorm(t.en), b = libNorm(t.ar);
      if ((a && a === n1) || (b && b === n1)) return t;
    }
    return null;
  }
  function libCard(x) {
    const w = curatedMatch(x);
    const l = letterOf(x.title);
    return `<a class="card" href="#/a/${l}/${x.id}">
      <div class="card-thumb">
        <img src="${esc(down(x.cover || x.thumb))}" alt="" width="320" height="180" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${esc(x.thumb)}'">
        <span class="pill sub">${esc(fmtLabel(x.fmt))}</span>
        ${x.score ? `<span class="pill gold" style="inset-inline-start:8px;inset-inline-end:auto">${libScore(x)}</span>` : ''}
        ${w ? '<span class="pill dl">متاح للمشاهدة</span>' : ''}
      </div>
      <div class="card-body">
        <h3 class="card-title">${esc(x.title)}</h3>
        <div class="card-sub">${esc(x.year || '')} <span class="dot">·</span> ${x.eps ? x.eps + ' حلقة' : 'عدد الحلقات غير متاح'} <span class="dot">·</span> ${esc(stLabel(x.status))}</div>
      </div>
    </a>`;
  }
  function libAttribution() {
    return `<p class="langsw-note">مصدر البيانات: <a href="https://github.com/manami-project/anime-offline-database" target="_blank" rel="noopener">anime-offline-database</a> — مرخّص <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a>. النسخة المعدّلة عندنا متاحة تحت نفس الترخيص.</p>`;
  }
  function libView(params) {
    const q = (params.get('q') || '').trim();
    const sec = params.get('s') || '';
    libSec(function (S2) {
      const total = S2.total || 0;
      const row = (title, list, more) => list && list.length
        ? `<section class="section"><div class="section-head"><h2>${title}</h2>${more ? `<a class="more" href="${more}">الكل ${I.arrow}</a>` : ''}</div><div class="row">${list.map(r => libCard(rowObj(r))).join('')}</div></section>`
        : '';
      const head = `<div class="page-head"><h1>المكتبة</h1><p>${total.toLocaleString('ar-EG')} عنوان — كل الأنواع والأفلام وOVA وONA والسبيشال. البيانات الوصفية مش دليل إن فيه مصدر مشاهدة مرخّص.</p>${libAttribution()}</div>`;
      const searchBox = `<form class="search-mini" style="display:flex;min-width:0;margin-bottom:14px" id="libSearchForm">
        ${I.search}<input id="libSearchInput" type="search" value="${esc(q)}" placeholder="دوّر بالاسم الإنجليزي أو الياباني أو الروماجي…" autocomplete="off"></form>`;
      const chips = `<div class="chips" style="margin-bottom:8px">
        <a class="chip ${!sec && !q ? 'on' : ''}" href="#/lib">الرئيسية</a>
        <a class="chip ${sec === 'top100' ? 'on' : ''}" href="#/lib?s=top100">أفضل ١٠٠</a>
        <a class="chip" href="#/browse">الكتالوج المتاح للمشاهدة</a></div>`;
      if (q) {
        const letter = letterOf(q);
        render(`<div class="wrap">${head}${searchBox}${chips}<div id="libResults"><div class="empty"><div class="ico">${I.search}</div><h3>بندوّر…</h3><p>جاري تحميل حزمة الحرف «${esc(letter)}».</p></div></div>${footer()}</div>`);
        bindLibSearch();
        libShard(letter, function (rows) {
          const nq = libNorm(q);
          const toks = nq.split(' ').filter(Boolean);
          const hits = rows.filter(function (x) {
            const hay = libNorm([x.title, (x.syn || []).join(' '), (x.genres || []).join(' ')].join(' '));
            return toks.every(function (t) { return hay.indexOf(t) >= 0; });
          }).sort(function (a, b) { return (b.score || 0) - (a.score || 0); }).slice(0, 120);
          const box = document.getElementById('libResults');
          if (!box) return;
          box.innerHTML = hits.length
            ? `<div class="section-head"><h2>${hits.length} نتيجة</h2><span class="sub">في حزمة الحرف «${esc(letter)}»</span></div><div class="grid">${hits.map(libCard).join('')}</div>`
            : notFoundHTML(q);
        });
        return;
      }
      if (sec === 'top100') {
        render(`<div class="wrap">${head}${searchBox}${chips}<div class="section-head"><h2>أفضل ١٠٠</h2><span class="sub">حسب التقييم في المصدر</span></div><div class="grid">${(S2.top100 || []).map(r => libCard(rowObj(r))).join('')}</div>${footer()}</div>`);
        bindLibSearch();
        return;
      }
      render(`<div class="wrap">${head}${searchBox}${chips}
        ${row('الأعلى تقييمًا', S2.top_rated, '#/lib?s=top100')}
        ${row('الأطول (عدد الحلقات)', S2.longest)}
        ${row('أنميات جديدة', S2.newest)}
        ${row('مستمرة الآن', S2.ongoing)}
        ${row('مكتملة وتقييمها عالي', S2.finished)}
        ${row('أفضل ١٠٠', (S2.top100 || []).slice(0, 20), '#/lib?s=top100')}
        ${footer()}</div>`);
      bindLibSearch();
    });
  }
  function bindLibSearch() {
    const f = $('#libSearchForm'), inp = $('#libSearchInput');
    if (!f || !inp) return;
    f.addEventListener('submit', function (e) { e.preventDefault(); location.hash = '#/lib?q=' + encodeURIComponent(inp.value.trim()); });
    inp.addEventListener('input', function () { clearTimeout(inp._t); inp._t = setTimeout(function () { location.hash = '#/lib?q=' + encodeURIComponent(inp.value.trim()); }, 450); });
  }
  function libTitleView(id, letter) {
    const show = function (x) {
      if (!x) {
        render(`<div class="wrap">${emptyHTML('العنوان مش موجود', 'الحزمة مش محمّلة أو العنوان اتشال من المصدر.')}<a class="btn btn-ghost" href="#/lib">رجوع للمكتبة</a>${footer()}</div>`);
        return;
      }
      const w = curatedMatch(x);
      const eps = x.eps || 0;
      const html = `<div class="tp">
        <div class="tp-bg"><img src="${esc(x.cover)}" alt=""></div>
        <div class="wrap">
          <div class="crumb"><a href="#/lib">المكتبة</a> ${I.arrow} <span>${esc(x.title)}</span></div>
          <div class="tp-in">
            <div><div class="tp-poster"><img src="${esc(x.cover)}" alt=""></div></div>
            <div>
              <h1 class="tp-title">${esc(x.title)}</h1>
              <p class="tp-en">${(x.syn || []).slice(0, 2).map(esc).join(' · ')}</p>
              <div class="tp-meta">
                <span class="tag gold">${x.score ? libScore(x) : 'بدون تقييم'}</span>
                <span class="tag">${esc(x.year || 'سنة غير متاحة')}</span>
                <span class="tag">${eps ? eps + ' حلقة' : 'عدد الحلقات غير متاح'}</span>
                <span class="tag">${esc(fmtLabel(x.fmt))}</span>
                <span class="tag">${esc(stLabel(x.status))}</span>
                ${(x.genres || []).slice(0, 5).map(function (g) { return `<span class="tag">${esc(g)}</span>`; }).join('')}
              </div>
              <div id="tpSyn"><p class="tp-syn">بنجهّز القصة…</p></div>
              <div class="tp-actions">
                ${w ? `<a class="btn btn-primary" href="#/t/${esc(w.id)}">${I.play}<span>شاهد في الكتالوج (${esc(w.ar)})</span></a>`
                    : `<span class="btn btn-ghost" style="opacity:.6;cursor:default">${I.info}<span>مفيش مصدر مشاهدة مرخّص متاح</span></span>`}
                <a class="btn btn-ghost" href="#/lib?q=${encodeURIComponent(x.title)}">${I.search}<span>بحث بالمكتبة</span></a>
              </div>
              <div class="src-card">${I.shield}<div><b>مصدر البيانات:</b> ${LIBSRC} — الاسم والتصنيفات والسنة وعدد الحلقات والتقييم والصورة. البيانات دي مش دليل على وجود نسخة مرخّصة تتفرج عليها.${w ? '' : ' العنوان ده مفهرس بس، ومفيش له مصدر بث مرخّص عندنا، فمفيش زرار مشاهدة.'}</div></div>
            </div>
          </div>
          <section class="section"><div class="section-head"><h2>الحلقات</h2><span class="sub">${eps ? eps + ' حلقة (أرقام من المصدر)' : 'عدد الحلقات غير متاح'}</span></div>
            ${eps ? `<div class="src-card" style="margin-bottom:12px">${I.info}<div>عناوين الحلقات وتواريخ نزولها <b>غير متاحة</b> في هذه البيانات. كل حلقة لها صفحتها بأرقامها.</div></div>
              <div class="chips ep-chips">${Array.from({ length: eps }, function (_, i) { return i + 1; }).map(function (n) { return `<a class="chip" href="#/a/${letter}/${x.id}/ep/${n}">${n}</a>`; }).join('')}</div>`
              : `<div class="empty"><div class="ico">${I.film}</div><h3>عدد الحلقات غير متاح</h3><p>المصدر ماعندهوش عدد حلقات للعنوان ده — مش هنخترع رقم.</p></div>`}
          </section>
          ${footer()}
        </div></div>`;
      render(html);
      libSyn(function (S) {
        const box = document.getElementById('tpSyn');
        if (!box) return;
        const e = S[String(x.id)];
        if (e && e[0]) {
          const langName = e[1] === 'ar' ? 'ويكيبيديا العربية' : 'ويكيبيديا الإنجليزية';
          const art = (e[2] || '').split('/wiki/')[1] ? decodeURIComponent((e[2] || '').split('/wiki/')[1]).replace(/_/g, ' ') : '';
          const alt = (e.length >= 8 && e[5]) ? { text: e[5], url: e[6], title: e[7] } : null;
          const altArt = alt && (alt.url || '').split('/wiki/')[1] ? decodeURIComponent((alt.url || '').split('/wiki/')[1]).replace(/_/g, ' ') : '';
          box.innerHTML = `<p class="tp-syn">${esc(e[0])}</p>
            <p class="langsw-note">النص مقتبس حرفيًا من <a href="${esc(e[2])}" target="_blank" rel="noopener">${langName}</a>${art ? ' — المقالة: «' + esc(art) + '»' : ''} — الترخيص <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ar" target="_blank" rel="noopener">CC BY-SA 4.0</a>. مش نص من تأليفنا.</p>`
            + (alt ? `<button class="syn-alt" id="synAlt" type="button">الملخص الإنجليزي ${I.arrow}</button>
            <div id="synAltBox" hidden><p class="tp-syn tp-syn-en">${esc(alt.text)}</p>
            <p class="langsw-note">النص الإنجليزي من <a href="${esc(alt.url)}" target="_blank" rel="noopener">ويكيبيديا الإنجليزية</a>${altArt ? ' — المقالة: «' + esc(altArt) + '»' : ''} — CC BY-SA 4.0.</p></div>` : '');
          const altBtn = document.getElementById('synAlt');
          if (altBtn) altBtn.addEventListener('click', function () {
            const b = document.getElementById('synAltBox');
            if (!b) return;
            b.hidden = !b.hidden;
            altBtn.textContent = b.hidden ? 'الملخص الإنجليزي' : 'اقفل الإنجليزي';
          });
        } else {
          box.innerHTML = `<p class="tp-syn">القصة غير متاحة — مفيش مقال ويكيبيديا مطابق للعنوان ده، ومش هنخترع قصة.</p>`;
        }
      });
    };
    if (letter) libShard(letter, function (rows) { show(rows.filter(function (x) { return String(x.id) === String(id); })[0]); });
    else libSec(function () {
      const all = (LIB.sec && LIB.sec.top100) || [];
      show(all.map(rowObj).filter(function (x) { return String(x.id) === String(id); })[0]);
    });
  }
  function libEpisodeView(id, letter, n) {
    const num = parseInt(n, 10) || 1;
    const draw = function (x) {
      if (!x) { location.hash = '#/lib'; return; }
      const total = x.eps || 0;
      const w = curatedMatch(x);
      const prev = num > 1 ? `#/a/${letter}/${x.id}/ep/${num - 1}` : '';
      const next = total && num < total ? `#/a/${letter}/${x.id}/ep/${num + 1}` : '';
      render(`<div class="wrap watch">
        <div class="crumb"><a href="#/a/${letter}/${x.id}">${I.arrow} ${esc(x.title)}</a></div>
        <div class="page-head"><h1>الحلقة ${num}${total ? ' من ' + total : ''}</h1><p>${esc(x.title)} · ${esc(fmtLabel(x.fmt))} · ${esc(x.year || '')}</p></div>
        <div class="src-card">${I.info}<div><b>الحلقة دي مش متاحة للمشاهدة جوه التطبيق.</b> عندنا بيانات العنوان من ${LIBSRC}، ومفيش مصدر بث مرخّص بيسمح بالتضمين للحلقة دي. عنوان الحلقة وتاريخها: <b>غير متاح</b>.</div></div>
        <div class="chips" style="margin-top:14px">
          ${prev ? `<a class="btn btn-ghost btn-sm" href="${prev}">${I.arrow}<span>الحلقة السابقة</span></a>` : ''}
          ${next ? `<a class="btn btn-ghost btn-sm" href="${next}"><span>الحلقة التالية</span>${I.next}</a>` : ''}
          <a class="chip" href="#/a/${letter}/${x.id}">كل الحلقات</a>
          ${w ? `<a class="chip chip-go" href="#/t/${esc(w.id)}">${I.play} الكتالوج المتاح</a>` : ''}
        </div>
        ${footer()}
      </div>`);
    };
    if (letter) libShard(letter, function (rows) { draw(rows.filter(function (x) { return String(x.id) === String(id); })[0]); });
    else location.hash = '#/lib';
  }

  /* ---------- router ---------- */
  function openQuality(id, i) {
    const t = BY[id]; if (!t) return;
    const ep = t.eps[i - 1]; if (!ep) return;
    const qs = qualitiesOf(ep);
    let panel = $('#qpanel');
    if (!panel) {
      panel = document.createElement('div'); panel.id = 'qpanel'; panel.className = 'qpanel';
      const box = $('#playerBox');
      if (box && box.parentNode) box.parentNode.insertBefore(panel, box.nextSibling); else return;
    }
    panel.innerHTML = '<div class="qp-head">اختر جودة التحميل — ' + esc(t.ar) + ' · حلقة ' + i + '</div>' +
      '<div class="qp-lic">الترخيص: ' + esc(t.license) + ' · المصدر: ' + esc(t.source) + '</div><div class="chips">' +
      qs.map(function (q, qi) { return '<button class="chip" data-dl="' + esc(id) + ':' + i + ':' + qi + '">' + esc(q.q) + '</button>'; }).join('') +
      '<button class="chip" data-qclose="1">إلغاء</button></div>';
    panel.hidden = false;
    try { panel.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  function render(html) {
    const app = $('#app');
    app.innerHTML = html;
    window.scrollTo(0, 0);
    const here = '#' + currentPath();
    document.querySelectorAll('.bnav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === here || (here.indexOf('#/browse') === 0 && a.getAttribute('href') === '#/browse')));
  }
  function currentPath() { return (location.hash || '#/').replace(/^#/, ''); }
  function route() {
    clearInterval(progTimer);
    if (ytPlayer && ytPlayer.destroy) { try { ytPlayer.destroy(); } catch (e) {} ytPlayer = null; }
    const raw = currentPath();
    const parts = raw.split('?');
    const params = new URLSearchParams(parts[1] || '');
    const seg = parts[0].split('/').filter(Boolean);
    paintLaterBadge();
    if (!seg.length) return home();
    if (seg[0] === 'browse') return browse(params);
    if (seg[0] === 'search') return searchView(params);
    if (seg[0] === 'list') return listView();
    if (seg[0] === 'new') return newView();
    if (seg[0] === 'foryou') return forYouView();
    if (seg[0] === 'notices') return noticesView();
    if (seg[0] === 'offline') return offlineView();
    if (seg[0] === 't' && seg[1]) return titleView(seg[1]);
    if (seg[0] === 'lib') return libView(params);
    if (seg[0] === 'a' && seg[1]) {
      if (seg.length >= 3 && seg[2] !== 'ep') {
        if (seg[3] === 'ep' && seg[4]) return libEpisodeView(seg[2], seg[1], seg[4]);
        return libTitleView(seg[2], seg[1]);
      }
      if (seg[2] === 'ep' && seg[3]) return libEpisodeView(seg[1], null, seg[3]);
      return libTitleView(seg[1], null);
    }
    if (seg[0] === 'w' && seg[1]) return watchView(seg[1], seg[2]);
    return home();
  }

  /* ---------- global events ---------- */
  document.addEventListener('click', e => {
    const laterBtn = e.target.closest('[data-later]');
    if (laterBtn) {
      e.preventDefault();
      const id = laterBtn.getAttribute('data-later');
      toggleLater(id);
      const has = inLater(id);
      laterBtn.innerHTML = (has ? I.check : I.plus) + '<span>' + (has ? 'في قائمتك' : 'أشاهد لاحقًا') + '</span>';
      return;
    }
    const heroDot = e.target.closest('[data-hero]');
    if (heroDot) { paintHero(parseInt(heroDot.getAttribute('data-hero'), 10) || 0); return; }
    const dlCancelBtn = e.target.closest('[data-dlcancel]');
    if (dlCancelBtn) { e.preventDefault(); dlCancel(dlCancelBtn.getAttribute('data-dlcancel')); return; }
    const dlClearBtn = e.target.closest('[data-dlclear]');
    if (dlClearBtn) { e.preventDefault(); dlClear(); return; }
    const favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      e.preventDefault();
      const on = toggleFav(favBtn.getAttribute('data-fav'));
      favBtn.innerHTML = (on ? I.heartOn : I.heart) + '<span>' + (on ? 'في المفضلة' : 'مفضلة') + '</span>';
      return;
    }
    const subBtn = e.target.closest('[data-sub]');
    if (subBtn) {
      e.preventDefault();
      const on = toggleSub(subBtn.getAttribute('data-sub'));
      subBtn.innerHTML = (on ? I.bellOn : I.bell) + '<span>' + (on ? 'التنبيه شغّال' : 'نبّهني') + '</span>';
      toast(on ? 'هنقولك أول ما تنزل حلقة جديدة' : 'التنبيهات اتوقفت للعنوان ده');
      return;
    }
    const shBtn = e.target.closest('[data-share]');
    if (shBtn) {
      e.preventDefault();
      const v = shBtn.getAttribute('data-share').split(':');
      const t = BY[v[0]];
      if (!t) return;
      if (v[1]) shareLink('/w/' + v[0] + '/' + v[1], t.ar + ' — حلقة ' + v[1]);
      else shareLink('/t/' + v[0], t.ar);
      return;
    }
    const langBtn = e.target.closest('[data-setlang]');
    if (langBtn) {
      e.preventDefault();
      const v = langBtn.getAttribute('data-setlang').split(':');
      const t = BY[v[0]];
      if (t && setLang(t, v[1])) { toast('اتغيرت النسخة لـ' + LANGNAME[v[1]]); route(); }
      return;
    }
    const synBtn = e.target.closest('[data-syntoggle]');
    if (synBtn) {
      e.preventDefault();
      const which = synBtn.getAttribute('data-syntoggle');
      const a = $('#synAr'), b = $('#synEn');
      if (a && b) { a.hidden = which !== 'ar'; b.hidden = which !== 'en'; }
      document.querySelectorAll('[data-syntoggle]').forEach(function (x) { x.classList.toggle('on', x === synBtn); });
      return;
    }
    const surBtn = e.target.closest('[data-surprise]');
    if (surBtn) { e.preventDefault(); surprise(); return; }
    const wBtn = e.target.closest('[data-watched]');
    if (wBtn) {
      e.preventDefault();
      const v = wBtn.getAttribute('data-watched').split(':');
      const on = toggleWatched(v[0], parseInt(v[1], 10));
      toast(on ? 'اتعلّمت كمتفرَّجة' : 'اتشالت علامة المشاهدة');
      if (wBtn.classList.contains('mini')) { wBtn.classList.toggle('on', on); wBtn.innerHTML = on ? I.check : I.eye; }
      else { wBtn.innerHTML = (on ? I.check : I.eye) + '<span>' + (on ? 'اتفرجت' : 'علّم اتفرجت') + '</span>'; }
      return;
    }
    const qBtn = e.target.closest('[data-dlq]');
    if (qBtn) {
      e.preventDefault();
      const v = qBtn.getAttribute('data-dlq').split(':');
      openQuality(v[0], parseInt(v[1], 10));
      return;
    }
    const qClose = e.target.closest('[data-qclose]');
    if (qClose) { e.preventDefault(); const p = $('#qpanel'); if (p) p.hidden = true; return; }
    const dlBtn = e.target.closest('[data-dl]');
    if (dlBtn) {
      e.preventDefault();
      const bits = dlBtn.getAttribute('data-dl').split(':');
      dlEnqueue(bits[0], parseInt(bits[1], 10), bits[2] != null && bits[2] !== '' ? parseInt(bits[2], 10) : null);
      const p = $('#qpanel'); if (p) p.hidden = true;
      return;
    }
    const dlAll = e.target.closest('[data-dlall]');
    if (dlAll) {
      e.preventDefault();
      const t = BY[dlAll.getAttribute('data-dlall')];
      if (!t) return;
      t.eps.slice(0, 10).forEach(function (ep) { dlEnqueue(t.id, ep.i); });
      toast('اتضافت أول ١٠ حلقات للطابور');
    }
  });

  /* ---------- header type-ahead ---------- */
  function initTypeahead() {
    const form = document.getElementById('topSearch');
    if (!form) return;
    const input = form.querySelector('input');
    if (!input) return;
    let box = document.getElementById('suggBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'suggBox';
      box.className = 'sugg';
      box.hidden = true;
      form.appendChild(box);
    }
    function hide() { box.hidden = true; box.innerHTML = ''; }
    function paint() {
      const q = input.value.trim();
      if (norm(q).length < 2) { hide(); return; }
      const hits = searchTitles(q, {}).slice(0, 6);
      if (!hits.length) {
        box.innerHTML = '<div class="sugg-empty">مفيش عنوان مطابق — اضغط Enter للبحث الكامل</div>';
        box.hidden = false;
        return;
      }
      box.innerHTML = hits.map(function (t) {
        return '<a class="sugg-item" href="#/t/' + esc(t.id) + '">' +
          '<img src="' + esc(cardThumb(t)) + '" alt="" width="320" height="180" loading="lazy" decoding="async">' +
          '<span><b>' + esc(t.ar) + '</b><i>' + esc(t.year || '') + ' · ' + esc((t.genres || [])[0] || '') + '</i></span></a>';
      }).join('');
      box.hidden = false;
    }
    input.addEventListener('input', function () { clearTimeout(input._s); input._s = setTimeout(paint, 180); });
    input.addEventListener('focus', function () { if (input.value.trim().length >= 2) paint(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    document.addEventListener('click', function (e) { if (!form.contains(e.target)) hide(); });
  }

  window.addEventListener('hashchange', function () { var b = document.getElementById('suggBox'); if (b) b.hidden = true; route(); });
  window.addEventListener('scroll', () => {
    const h = $('.hdr'); if (h) h.classList.toggle('is-stuck', window.scrollY > 8);
  }, { passive: true });
  function boot() {
    paintLaterBadge(); paintBell(); checkNewEpisodes(); initTypeahead(); route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
