/* Visitor analytics for dosbenq.github.io
 *
 * Counts go to GoatCounter (free, open source, no cookies).
 * Dashboard: https://dosbenq.goatcounter.com (set the code to '' to switch it off).
 * Session replays and heatmaps go to Microsoft Clarity (sets cookies, masks text
 * typed into fields). Dashboard: https://clarity.microsoft.com (set the ID to ''
 * to switch it off). Every GoatCounter event is also sent to Clarity as a custom
 * event, so recordings can be filtered by e.g. "film/complete" or "click/resume".
 *
 * Useful URL switches:
 *   /?debug=1    shows every event as it fires, sends nothing (safe to test)
 *   /?notrack=1  stops counting YOUR visits in this browser (/?notrack=0 undoes it)
 *
 * What gets recorded is listed in ANALYTICS.md.
 */
(function () {
  'use strict';

  const GOATCOUNTER_CODE = 'dosbenq';
  const CLARITY_ID = '';   // project ID from clarity.microsoft.com → Settings → Overview

  const params = new URLSearchParams(location.search);
  const debug = params.get('debug') === '1';
  try {
    if (params.get('notrack') === '1') localStorage.setItem('ax-notrack', '1');
    if (params.get('notrack') === '0') localStorage.removeItem('ax-notrack');
  } catch (e) { /* storage blocked: counting simply stays on */ }
  let optedOut = false;
  try { optedOut = localStorage.getItem('ax-notrack') === '1'; } catch (e) { /* ignore */ }
  const dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1';

  let off = '';
  if (!GOATCOUNTER_CODE) off = 'no site code yet';
  else if (optedOut) off = 'you opted out (?notrack=1)';
  else if (dnt) off = 'Do Not Track is on';
  const sending = !off && !debug;
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname) || location.protocol === 'file:';
  const replays = !!CLARITY_ID && !optedOut && !dnt && !debug && !local;

  /* ---------- sending ---------- */
  const queue = [];
  let loaded = false;
  const seen = new Set();

  function deliver(path, title) {
    if (window.goatcounter && typeof window.goatcounter.count === 'function') {
      window.goatcounter.count({ path, title: title || path, event: true });
    }
  }

  function track(path, title) {
    show(path);
    if (replays) window.clarity('event', path);
    if (!sending) return;
    if (loaded) deliver(path, title); else queue.push([path, title]);
  }

  // Each event is sent at most once per visit.
  function once(path, title) {
    if (seen.has(path)) return;
    seen.add(path);
    track(path, title);
  }

  if (sending) {
    window.goatcounter = window.goatcounter || {};
    window.goatcounter.endpoint = 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count';
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.dataset.goatcounter = window.goatcounter.endpoint;
    s.onload = () => { loaded = true; queue.splice(0).forEach(q => deliver(q[0], q[1])); };
    document.head.appendChild(s);
  }

  if (replays) {
    // Microsoft's standard loader: queues calls until the script arrives.
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    const c = document.createElement('script');
    c.async = true;
    c.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(CLARITY_ID);
    document.head.appendChild(c);
    const camp = params.get('campaign') || params.get('utm_campaign');
    if (camp) window.clarity('set', 'campaign', camp);
    if (document.referrer) {
      try { window.clarity('set', 'referrer', new URL(document.referrer).hostname); } catch (e) { /* ignore */ }
    }
  }

  const foot = document.querySelector('.foot');
  if (foot && (sending || replays)) {
    foot.append(replays
      ? ' · Anonymous visit stats and session replays (GoatCounter, Microsoft Clarity). Add ?notrack=1 to opt out'
      : ' · Anonymous visit counts, no cookies');
  }

  /* ---------- ?debug=1 overlay ---------- */
  const lines = [];
  let panel;
  function show(path) {
    if (!debug) return;
    console.log('[analytics]', path);
    if (!panel) {
      panel = document.createElement('pre');
      panel.setAttribute('aria-hidden', 'true');
      panel.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;margin:0;padding:8px 10px;' +
        'max-width:min(360px,calc(100vw - 16px));font:11px/1.45 ui-monospace,Menlo,monospace;color:#9fffc4;' +
        'background:rgba(8,12,24,.92);border:1px solid #2a3a55;border-radius:8px;pointer-events:none;white-space:pre-wrap';
      document.body.appendChild(panel);
    }
    lines.unshift(((performance.now() / 1000) | 0) + 's  ' + path);
    lines.length = Math.min(lines.length, 12);
    panel.textContent = 'analytics dry run (' + (off || 'would send') + ')\n' + lines.join('\n');
  }

  const pad = n => String(n).padStart(2, '0');
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'unknown';

  /* ---------- how far down the road they get ---------- */
  const stops = Array.prototype.slice.call(document.querySelectorAll('section.stop'));
  if ('IntersectionObserver' in window && stops.length) {
    // fires when a stop crosses the middle of the screen: it was actually on screen
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      once('stop/' + pad(stops.indexOf(e.target)) + '-' + (e.target.id || 'hero'));
    }), { rootMargin: '-50% 0px -50% 0px' });
    stops.forEach(s => io.observe(s));
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const pct = (window.scrollY + window.innerHeight) / document.documentElement.scrollHeight * 100;
      [25, 50, 75].forEach(m => { if (pct >= m) once('depth/' + m); });
      if (pct >= 98) once('depth/100');
    });
  }, { passive: true });

  /* ---------- how long they actually engage (tab visible + recent input) ---------- */
  let lastInput = Date.now(), engaged = 0;
  ['scroll', 'wheel', 'pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true }));
  setInterval(() => {
    if (document.visibilityState !== 'visible' || Date.now() - lastInput > 8000) return;
    engaged++;
    if ([15, 30, 60, 120, 300].indexOf(engaged) > -1) once('time/' + engaged + 's');
  }, 1000);

  /* ---------- clicks ---------- */
  function where(el) {
    if (el.closest('.hud-top')) return 'hud';
    const dlg = el.closest('dialog');
    if (dlg) return dlg.id;
    const st = el.closest('section.stop');
    return st ? (st.id || 'hero') : 'page';
  }

  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('a[href], button');
    if (!el) return;
    const at = where(el);
    if (el.hasAttribute('data-film')) {
      const from = el.classList.contains('filmcard__media') ? 'hero-card' : (at === 'hero' ? 'hero-button' : at);
      return once('film/open/' + from);
    }
    if (el.hasAttribute('data-express')) return once('express/open/' + (at === 'hud' ? 'hud' : 'hero'));
    if (el.classList.contains('express__scenic')) return once('express/scenic');
    if (el.id === 'copy-email') return once('click/email-copy/' + at);
    if (el.id === 'tsi-camera' || el.id === 'tsi-feature') return once('demo/' + el.id);
    if (el.tagName !== 'A') return;
    const href = el.getAttribute('href') || '';
    if (href.charAt(0) === '#') return once('click/jump/' + slug(href));
    if (href.indexOf('mailto:') === 0) return once('click/email/' + at);
    if (/Resume\.pdf/i.test(href)) return once('click/resume/' + at);
    if (/PayPal_Strategy\.pdf/i.test(href)) return once('click/strategy-pdf');
    if (/pointsmax/i.test(el.host)) return once('click/pointsmax/' + (el.closest('.shot') ? 'screenshot' : at));
    if (/linkedin\.com/i.test(href)) return once('click/linkedin/' + at);
    if (/github\.com/i.test(href)) return once('click/github/' + at);
    if (/\/post\//i.test(href)) return once('click/blog/' + slug(href.split('/post/')[1] || ''));
    if (el.host && el.host !== location.host) once('click/other/' + slug(el.host));
  }, true);

  /* ---------- the film: seconds actually watched, not scrubbed ---------- */
  const video = document.getElementById('film-video');
  if (video) {
    let watched = 0, last = null;
    video.addEventListener('seeking', () => { last = null; });
    video.addEventListener('pause', () => { last = null; });
    video.addEventListener('playing', () => once('film/audio/' + (video.muted || video.volume === 0 ? 'muted' : 'on')));
    video.addEventListener('timeupdate', () => {
      const t = video.currentTime;
      if (last !== null && t > last && t - last < 2 * Math.max(1, video.playbackRate)) watched += t - last;
      last = t;
      lastInput = Date.now();
      if (!video.duration) return;
      const pct = watched / video.duration * 100;
      [25, 50, 75].forEach(m => { if (pct >= m) once('film/' + m); });
      if (pct >= 95) once('film/complete');
    });
    video.addEventListener('error', () => once('error/film'));
  }

  /* ---------- what's going wrong, and for whom ---------- */
  let errors = 0;
  window.addEventListener('error', e => {
    if (errors >= 3) return;
    const t = e.target;
    if (t && t !== window && t.tagName) {          // a file that failed to load
      errors++;
      return track('error/asset/' + slug((t.currentSrc || t.src || t.href || t.tagName).split('/').pop()));
    }
    if (e.filename && e.filename.indexOf(location.origin) !== 0) return;   // extensions, not us
    errors++;
    track('error/js/' + slug(e.message), e.message);
  }, true);

  try {
    let lcp = 0;
    new PerformanceObserver(list => {
      const entries = list.getEntries();
      lcp = entries[entries.length - 1].startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    setTimeout(() => { if (lcp) once('perf/lcp-' + (lcp < 2500 ? 'good' : lcp < 4000 ? 'ok' : 'slow')); }, 6000);
  } catch (e) { /* older browsers: skip */ }

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) once('pref/reduced-motion');
})();
