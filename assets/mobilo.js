/* Mobilo (themobilo.com) : le comportement du site, pour les 4 pages.
   Sans dépendance. Tout ce qui bouge s'arrête si le visiteur a demandé moins de mouvement. */
(() => {
  'use strict';
  const root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const navH = () => parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 64;
  const smooth = () => (reduce.matches ? 'auto' : 'smooth');
  const NB = '\u00A0';

  /* ---------- Langue ----------
     Chaque langue a ses pages : le français à la racine, l'anglais dans en/ (pages faites par _src/construire.py).
     La langue de la page est dans <html data-langue>, et la page de l'autre langue dans data-autre.
     Le bouton EN / FR est un vrai lien vers l'autre page ; il retient aussi le choix du visiteur
     (la tête des pages françaises s'en sert pour aller tout de suite en anglais, voir _src/gabarits/tete.html). */
  const Lang = (() => {
    const cur = root.getAttribute('data-langue') === 'en' ? 'en' : 'fr';
    return {
      get cur() { return cur; },
      // la langue ne change plus sur place : on change de page (gardé pour les modules qui s'y abonnent)
      suivre() {},
      demarrer() {
        if (!window.mobiloAilleurs) root.classList.remove('en-attente');
        $$('[data-lang]').forEach(b => b.addEventListener('click', e => {
          const vers = cur === 'en' ? 'fr' : 'en';
          try { localStorage.setItem('mobilo-langue', vers); } catch (_) {}
          const href = b.getAttribute('href');
          if (!href || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          location.href = href + location.hash;
        }));
      }
    };
  })();
  // le chemin des fichiers du site depuis cette page (« ../ » pour les pages anglaises de en/)
  const BASE = root.getAttribute('data-base') || '';
  const t = (fr, en) => (Lang.cur === 'en' ? en : fr);
  Lang.demarrer();

  /* ---------- Chiffres qui roulent ---------- */
  const ODO = (() => {
    const isD = c => c >= '0' && c <= '9';
    const STRIP = '<span> </span>' + '0123456789'.split('').map(d => '<span>' + d + '</span>').join('');
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const groups = s => {
      const out = [];
      let cur = null;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        const sep = (c === '\u00A0' || c === '\u202F' || c === ' ') && cur && cur.num && isD(s[i + 1] || '');
        const num = isD(c) || !!sep;
        if (!cur || cur.num !== num) { cur = { num, t: '' }; out.push(cur); }
        cur.t += c;
      }
      return out;
    };
    // from : 'prev' (depuis la valeur affichée), 'blank' (depuis le vide), sinon sans animation ; hold : prépare sans rouler
    const set = (el, str, from, hold) => {
      const prev = el.__odo;
      el.__odo = str;
      el.dataset.final = str;
      if (!from || reduce.matches) { el.textContent = str; return; }
      const g1 = groups(str);
      const g0 = from === 'prev' && prev != null ? groups(prev) : [];
      const same = g0.length === g1.length && g0.every((g, i) => g.num === g1[i].num);
      let html = '';
      const targets = [];
      g1.forEach((g, gi) => {
        if (!g.num) { html += '<span class="odo__t">' + esc(g.t) + '</span>'; return; }
        const nd = g.t.replace(/\D/g, '');
        const od = same ? g0[gi].t.replace(/\D/g, '') : '';
        let di = 0;
        for (const c of g.t) {
          if (!isD(c)) { html += '<span class="odo__t">' + c + '</span>'; continue; }
          const oi = od.length - (nd.length - di);
          const start = oi >= 0 ? +od[oi] + 1 : 0;
          html += '<span class="odo__c"><span class="odo__s" style="--v:' + start + '">' + STRIP + '</span></span>';
          targets.push(+c + 1);
          di++;
        }
      });
      el.innerHTML = html;
      if (hold) return;
      const strips = el.querySelectorAll('.odo__s');
      void el.offsetWidth;
      strips.forEach((s, i) => { s.style.transitionDelay = (i * 45) + 'ms'; s.style.setProperty('--v', targets[i]); });
    };
    return { set };
  })();

  /* ---------- Haut de page : animations d’entrée retirées une fois finies ---------- */
  const hero = $('.hero');
  if (hero) hero.addEventListener('animationend', e => { e.target.style.animation = 'none'; });

  /* ---------- Barre du haut : sombre ou claire selon la section dessous, lien de la section en cours ---------- */
  const nav = $('[data-nav]');
  const darkZones = $$('[data-dark]');
  const meta = $('meta[name="theme-color"]');
  let navRaf = 0;
  const onNav = () => {
    navRaf = 0;
    nav.classList.toggle('is-scrolled', scrollY > 4);
    const y = navH() / 2;
    const dark = darkZones.some(z => { const r = z.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
    if (nav.classList.contains('is-light') === dark) {
      nav.classList.toggle('is-light', !dark);
      if (meta) meta.setAttribute('content', dark ? '#16301F' : '#FFFFFF');
    }
  };
  addEventListener('scroll', () => { if (!navRaf) navRaf = requestAnimationFrame(onNav); }, { passive: true });
  addEventListener('resize', onNav);
  onNav();

  // page d'accueil seulement : le lien de la section visible est souligné
  if (!$('.nav__links [aria-current="page"]') && 'IntersectionObserver' in window) {
    const navLinks = $$('.nav__links a').filter(a => (a.getAttribute('href') || '').charAt(0) === '#');
    const byId = new Map(navLinks.map(a => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        navLinks.forEach(l => l.classList.remove('is-current'));
        const a = byId.get(e.target.id);
        if (a) a.classList.add('is-current');
      });
    }, { rootMargin: '-45% 0px -54% 0px' });
    ['hero', 'cta', ...byId.keys()].forEach(id => { const s = document.getElementById(id); if (s) spy.observe(s); });
  }

  /* ---------- Menu (téléphone) ---------- */
  const menuBtn = $('.menu-btn'), menu = $('#menu');
  const menuOuvert = () => menuBtn.getAttribute('aria-expanded') === 'true';
  const setMenu = open => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? t('Fermer le menu', 'Close menu') : t('Ouvrir le menu', 'Open menu'));
    if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add('is-open')); }
    else { menu.classList.remove('is-open'); menu.hidden = true; }
  };
  menuBtn.addEventListener('click', () => setMenu(!menuOuvert()));
  menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && menuOuvert()) { setMenu(false); menuBtn.focus(); }
  });
  addEventListener('resize', () => { if (menuOuvert() && getComputedStyle(menuBtn).display === 'none') setMenu(false); });
  Lang.suivre(() => setMenu(menuOuvert()));
  setMenu(false);

  /* ---------- Barre d’appel fixe (téléphone) : cachée quand un bouton d’appel ou le formulaire est déjà à l’écran ---------- */
  const callbar = $('[data-callbar]');
  if (callbar && 'IntersectionObserver' in window) {
    const seen = new Set();
    const cbIO = new IntersectionObserver(entries => {
      entries.forEach(e => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      callbar.classList.toggle('is-hidden', seen.size > 0);
    });
    $$('[data-cta-watch], .formbox').forEach(el => cbIO.observe(el));
  }

  /* ---------- Parallaxe douce des photos (18 px au plus de chaque côté) ---------- */
  const pxEls = $$('[data-px]');
  if (pxEls.length && 'IntersectionObserver' in window) {
    const vis = new Set();
    let pxRaf = 0;
    const runPx = () => {
      pxRaf = 0;
      if (reduce.matches) return;
      const vh = innerHeight;
      vis.forEach(el => {
        const r = el.parentElement.getBoundingClientRect();
        const c = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
        el.style.transform = 'translate3d(0,' + (-c * (+el.dataset.px || 14)).toFixed(2) + 'px,0)';
      });
    };
    const pio = new IntersectionObserver(es => {
      es.forEach(e => { const el = e.target.__px; if (e.isIntersecting) vis.add(el); else vis.delete(el); });
      if (!pxRaf) pxRaf = requestAnimationFrame(runPx);
    }, { rootMargin: '12% 0px' });
    pxEls.forEach(el => { el.parentElement.__px = el; pio.observe(el.parentElement); });
    addEventListener('scroll', () => { if (!pxRaf) pxRaf = requestAnimationFrame(runPx); }, { passive: true });
    addEventListener('resize', runPx);
  }

  /* ---------- Avant / après ---------- */
  const baEls = $$('[data-ba]');
  const baApi = new Map();
  baEls.forEach(el => {
    const range = $('.ba__range', el);
    let drag = null;
    const api = {
      user: false,
      set(v) {
        v = clamp(v, 0, 100);
        el.style.setProperty('--ba', v.toFixed(2));
        range.value = String(Math.round(v));
        range.setAttribute('aria-valuetext', t(Math.round(v) + NB + '% de l’avant visible', Math.round(v) + '% of the before photo showing'));
      }
    };
    baApi.set(el, api);
    const fromEvent = e => { const r = el.getBoundingClientRect(); api.set((e.clientX - r.left) / r.width * 100); };
    const touched = () => { api.user = true; el.classList.remove('hint'); };
    el.addEventListener('dragstart', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, moved: false, mouse: e.pointerType === 'mouse' };
      if (drag.mouse) { el.setPointerCapture(e.pointerId); el.classList.add('is-drag'); fromEvent(e); touched(); }
    });
    el.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.moved && Math.abs(e.clientX - drag.x) > 4) {
        drag.moved = true;
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        el.classList.add('is-drag');
      }
      if (drag.mouse || drag.moved) { fromEvent(e); touched(); }
    });
    const end = e => {
      if (drag && e.type === 'pointerup' && !drag.mouse && !drag.moved) { fromEvent(e); touched(); }
      drag = null; el.classList.remove('is-drag');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    range.addEventListener('input', () => { api.set(+range.value); touched(); });
    api.set(50);
  });

  // hors de la vitrine des services (page Désencombrement) : la poignée bouge une fois, pour montrer qu'elle glisse
  if ('IntersectionObserver' in window) baEls.filter(el => !el.closest('[data-svc]')).forEach(el => {
    const api = baApi.get(el);
    const io = new IntersectionObserver(es => {
      es.forEach(e => {
        if (e.isIntersecting && !reduce.matches && !api.user) { el.classList.add('hint'); io.disconnect(); }
      });
    }, { threshold: 0.6 });
    io.observe(el);
    el.addEventListener('animationend', () => el.classList.remove('hint'));
  });

  /* ---------- Les tunnels (ordi) ----------
     Le décor fait 300 × 170 unités, posé au bout droit de la scène, à l’échelle s ; l’ouverture va de 52 à 100 unités
     (100 : le côté proche de l’arche, qui cache le camion). Le camion (81 × 50 unités) suit une cible k de 0 à 1 donnée
     par le défilement, lissée : une molette qui saute de 100 px le fait glisser au lieu de le téléporter.
     Entrée : il arrive de la gauche, allume ses phares en approchant et s’enfonce dans la colline.
     Sortie : il ressort de la colline vers la gauche, éteint ses phares une fois dehors et quitte l’écran. */
  const Tunnel = (el, sortie) => {
    const doux = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
    let L = 0, s = 1, vu = false, cible = 0, k = 0, raf = 0, avant = 0;
    const mesures = () => {
      const TW = 81 * s, art = L - 300 * s;
      return { TW, g: art + 52 * s, d: art + 100 * s };
    };
    const poser = () => {
      const { TW, g, d } = mesures();
      let x, f, lueur;
      if (!sortie) {
        const nez = k * (d + TW);                                   // l’avant du camion, depuis le bord de l’écran
        x = nez - TW;
        f = reduce.matches ? 1 : doux((nez - Math.max(TW, g - 300 * s)) / (140 * s));
        // ses phares éclairent l’intérieur pendant qu’il entre, puis la lueur s’en va avec lui
        lueur = doux((nez - (g - 24 * s)) / (d - g + 24 * s)) * (1 - doux((nez - TW - g) / (d - g)));
      } else {
        const fond = d + 0.8 * TW;                                  // il part de plus loin dans la colline (caché)
        x = fond - k * (fond + TW + 24 * s);                        // l’avant (le bord gauche) du camion qui repart
        f = reduce.matches ? 0 : 1 - doux((g - TW - x) / (180 * s));
        lueur = doux((d + 0.6 * TW - x) / (0.6 * TW)) * (1 - doux((g - x) / TW));
      }
      el.style.setProperty('--x', x.toFixed(1) + 'px');
      el.style.setProperty('--f', f.toFixed(3));
      el.style.setProperty('--g', lueur.toFixed(3));
    };
    const glisser = now => {
      raf = 0;
      const dt = avant ? Math.min(now - avant, 50) : 16;
      avant = now;
      k += (cible - k) * (1 - Math.exp(-dt / 110));
      if (Math.abs(cible - k) < 0.0006) k = cible;
      poser();
      if (k !== cible) raf = requestAnimationFrame(glisser); else avant = 0;
    };
    return {
      regler(longueur, echelle) {
        L = longueur; s = echelle;
        el.style.setProperty('--tl', Math.round(L) + 'px');
        el.style.setProperty('--s', s.toFixed(3));
        if (vu) poser();
      },
      montrer(oui) { el.classList.toggle('is-on', oui); if (!oui) vu = false; },
      // en mouvement réduit, le camion reste arrêté : devant le tunnel, ou juste sorti
      repos() {
        if (!sortie) return 0.55;
        const { TW, g, d } = mesures();
        const fond = d + 0.8 * TW;
        return clamp((fond - (g - TW - 30 * s)) / (fond + TW + 24 * s), 0, 1);
      },
      aller(c) {
        cible = clamp(c, 0, 1);
        // en arrivant sur la scène (ou en mouvement réduit), le camion est déjà à sa place
        if (!vu || reduce.matches) { vu = true; k = cible; if (raf) { cancelAnimationFrame(raf); raf = 0; avant = 0; } poser(); return; }
        if (!raf) raf = requestAnimationFrame(glisser);
      }
    };
  };

  /* ---------- Services : vitrine collante ---------- */
  const svc = $('[data-svc]');
  if (svc) {
    const texts = $$('.svc__text', svc);
    const medias = $$('.svc__media', svc);
    const baEl = $('[data-ba]', svc);
    const ba = baEl ? baApi.get(baEl) : null;
    const mq = matchMedia('(min-width: 960px) and (min-height: 600px)');
    const bounds = [0, 0.25, 0.75, 1];
    const targets = [0.02, 0.27, 0.8];
    let on = false, cur = -1, top0 = 0, D = 1, raf = 0;

    const measure = () => {
      const r = svc.getBoundingClientRect();
      top0 = r.top + scrollY;
      D = Math.max(1, svc.offsetHeight - (innerHeight - navH()));
      svc.style.removeProperty('--spec-h');
      if (on) {
        const h = Math.max(...$$('.svc__spec', svc).map(s => s.scrollHeight));
        svc.style.setProperty('--spec-h', Math.ceil(h) + 'px');
      }
    };
    const setActive = i => {
      if (i === cur) return;
      cur = i;
      texts.forEach((t, k) => t.classList.toggle('is-on', k === i));
      medias.forEach((m, k) => m.classList.toggle('is-on', k === i));
      if (ba && i !== 1) ba.user = false;
    };
    // le tunnel : la scène va dans l’espace blanc sous le texte ouvert de « Petites livraisons » (son contenu complet, même
    // replié) et au-dessus de « Combien ça coûte ? », plutôt vers le bas ; la colline s’arrête avant la photo et le prix
    const tun = $('.tunnel', svc);
    const tunnel = tun ? Tunnel(tun, false) : null;
    let tunOk = false;
    const placeTunnel = () => {
      tunOk = false;
      if (!tun || !on) return;
      const g = $('.svc__grid', svc).getBoundingClientRect();
      const m = $('.svc__media[data-i="2"]', svc);
      const ph = m && $('.svc__photo', m);
      const lt = texts[2];
      const ft = $('.svc__foot', svc);
      if (!ph || !lt || !ft) return;
      const px = ph.getBoundingClientRect().left - g.left;
      // (mesuré comme si « Petites livraisons » était ouvert et les deux autres repliés, quel que soit le défilement)
      const more = $('.svc__more', lt);
      const ouverts = texts.slice(0, 2).reduce((h, t) => h + $('.svc__more', t).offsetHeight, 0);
      const haut = lt.getBoundingClientRect().top - g.top - ouverts + (lt.offsetHeight - more.offsetHeight) + more.firstElementChild.scrollHeight + 24;
      const bas = ft.getBoundingClientRect().top - g.top - 40;
      const ex = -g.left;
      const L = px - clamp(innerWidth * 0.033, 28, 56) - ex;     // du bord de l’écran au pied de la colline
      // la colline et 40 px d’air au-dessus ; au moins 180 px de route avant elle
      const s = Math.min(1.1, (bas - haut - 40) / 170, (L - 180) / 300);
      tunOk = s >= 0.7;
      if (!tunOk) return;
      tun.style.setProperty('--ty', Math.round(bas - (bas - haut - 40 - 170 * s) * 0.35) + 'px');
      tun.style.setProperty('--ex', Math.round(ex) + 'px');
      tunnel.regler(L, s);
    };
    const driveTunnel = p => {
      if (!tun) return;
      const vis = tunOk && p >= 0.76;
      tunnel.montrer(vis);
      if (!vis) return;
      tun.style.setProperty('--r', (reduce.matches ? 1 : clamp((p - 0.76) / 0.06, 0, 1)).toFixed(3));
      tunnel.aller(reduce.matches ? tunnel.repos() : clamp((p - 0.8) / 0.17, 0, 1));
    };
    const update = () => {
      raf = 0;
      if (!on) return;
      const p = clamp((scrollY + navH() - top0) / D, 0, 1);
      driveTunnel(p);
      const i = p < bounds[1] ? 0 : p < bounds[2] ? 1 : 2;
      setActive(i);
      texts.forEach((t, k) => {
        const lp = clamp((p - bounds[k]) / (bounds[k + 1] - bounds[k]), 0, 1);
        t.style.setProperty('--p', lp.toFixed(4));
      });
      if (ba && !ba.user) {
        if (reduce.matches) { ba.set(50); return; }
        const w = clamp((p - 0.3) / 0.22, 0, 1);
        const e = 1 - Math.pow(1 - w, 3);
        ba.set(100 - 50 * e);
      }
    };
    const onScroll = () => { if (on && !raf) raf = requestAnimationFrame(update); };
    const grid = $('.svc__grid', svc);
    const foot = $('.svc__foot', svc);
    const fits = () => {
      let need = foot.offsetHeight + 16, more = 0;
      texts.forEach(t => {
        const m = $('.svc__more', t);
        need += t.offsetHeight - m.offsetHeight;
        more = Math.max(more, m.firstElementChild.scrollHeight);
      });
      const room = grid.clientHeight;
      const spec = parseFloat(svc.style.getPropertyValue('--spec-h')) || 0;
      return need + more <= room && room - spec - 12 >= 240;
    };
    const setMode = () => {
      on = mq.matches && !document.documentElement.classList.contains('capture');
      svc.classList.toggle('is-show', on);
      if (on) {
        measure();
        if (!fits()) { on = false; svc.classList.remove('is-show'); }
      }
      placeTunnel();
      if (!on) {
        texts.forEach(t => { t.classList.remove('is-on'); t.style.removeProperty('--p'); });
        medias.forEach(m => m.classList.remove('is-on'));
        cur = -1;
        if (ba) ba.set(50);
        svc.style.removeProperty('--spec-h');
        return;
      }
      update();
    };
    texts.forEach((t, k) => t.addEventListener('click', e => {
      if (!on || e.target.closest('a')) return;
      scrollTo({ top: top0 - navH() + targets[k] * D + 1, behavior: smooth() });
    }));
    svc.addEventListener('focusin', e => {
      if (!on) return;
      const host = e.target.closest('.svc__text, .svc__media');
      if (!host) return;
      const k = +host.dataset.i;
      if (k !== cur) scrollTo({ top: top0 - navH() + targets[k] * D + 1, behavior: 'instant' });
    });
    addEventListener('scroll', onScroll, { passive: true });
    let rz = 0;
    addEventListener('resize', () => { if (!rz) rz = requestAnimationFrame(() => { rz = 0; setMode(); }); });
    mq.addEventListener('change', setMode);
    new ResizeObserver(() => { if (on) { measure(); placeTunnel(); update(); } }).observe(document.body);
    setMode();
    if (document.fonts) document.fonts.ready.then(setMode);

    if (baEl && 'IntersectionObserver' in window) {
      const hio = new IntersectionObserver(es => {
        es.forEach(e => {
          if (e.isIntersecting && !on && !reduce.matches && !ba.user) { baEl.classList.add('hint'); hio.disconnect(); }
        });
      }, { threshold: 0.6 });
      hio.observe(baEl);
      baEl.addEventListener('animationend', () => baEl.classList.remove('hint'));
    }
  }

  /* ---------- Contrôles segmentés ---------- */
  const placeThumb = seg => {
    const t = $('.seg__thumb', seg);
    const input = $('input:checked', seg);
    if (!t || !input || !seg.offsetParent) return;
    const lab = input.closest('label');
    t.style.width = lab.offsetWidth + 'px';
    t.style.height = lab.offsetHeight + 'px';
    t.style.transform = `translate(${lab.offsetLeft}px, ${lab.offsetTop}px)`;
    if (!seg.classList.contains('is-ready')) requestAnimationFrame(() => seg.classList.add('is-ready'));
  };
  const segs = $$('[data-seg]');
  segs.forEach(seg => {
    seg.addEventListener('change', () => placeThumb(seg));
    new ResizeObserver(() => placeThumb(seg)).observe(seg);
    placeThumb(seg);
  });

  /* ---------- La remorque : la charge glisse depuis la droite, se pose, la jauge monte ---------- */
  const rigEl = $('[data-rig]');
  const Rig = rigEl ? (() => {
    const items = $$('.it', rigEl);
    const sprung = $$('.sprung', rigEl);
    const tagNum = $('[data-gauge-num]', rigEl);
    const F = [0.12, 0.25, 0.5, 0.75, 1];
    const TAG = () => (Lang.cur === 'en' ? ['1 item', '25%', '50%', '75%', '100%'] : ['1 meuble', '25 %', '50 %', '75 %', '100 %']).map(s => s.replace(' ', NB));
    let level = 2, rot = 0, boxes = null;
    const bbox = () => {
      if (!boxes) boxes = items.map(it => { try { const b = it.getBBox(); return b.width ? b : null; } catch (_) { return null; } });
      return boxes;
    };
    const stopAll = () => rigEl.querySelectorAll('.it, .tr-trail, .sprung').forEach(el => el.getAnimations().forEach(a => a.cancel()));
    const go = (L, animate) => {
      const prev = level;
      level = L;
      stopAll();
      items.forEach(it => it.classList.toggle('is-in', +it.dataset.l <= L));
      if (!animate) rigEl.style.transition = 'none';
      rigEl.style.setProperty('--f', L < 0 ? 0 : F[L]);
      if (!animate) { void getComputedStyle(rigEl).getPropertyValue('--f'); void rigEl.offsetWidth; rigEl.style.transition = ''; }
      rigEl.dataset.level = String(L);
      if (L >= 0) ODO.set(tagNum, TAG()[L], animate ? (prev >= 0 ? 'prev' : 'blank') : null);
      if (Rig3D) Rig3D.niveau(L, animate);
      if (!animate || prev === L) return;
      const up = L > prev;
      if (reduce.matches) {
        items.forEach(it => {
          const l = +it.dataset.l;
          if (l > Math.min(prev, L) && l <= Math.max(prev, L)) it.animate([{ opacity: up ? 0 : 1 }, { opacity: up ? 1 : 0 }], { duration: 240, fill: 'backwards' });
        });
        return;
      }
      rot += up ? -90 : 90;
      rigEl.style.setProperty('--rot', rot + 'deg');
      const B = bbox();
      let land = 0;
      let k = 0;
      items.forEach((it, i) => {
        const l = +it.dataset.l;
        if (!(l > prev && l <= L)) return;
        const x0 = B[i] ? B[i].x : 300;
        const dx = Math.round(660 - x0);
        const delay = 40 + k * 80;
        const dur = Math.round(760 + Math.min(300, dx * 0.55));
        it.animate([
          { transform: `translate(${dx}px,-13px)`, opacity: 0, easing: 'cubic-bezier(.3,.6,.4,1)' },
          { transform: `translate(${Math.round(dx * 0.78)}px,-13px)`, opacity: 1, offset: 0.1, easing: 'cubic-bezier(.16,1,.3,1)' },
          { transform: 'translate(0px,-13px)', offset: 0.64, easing: 'cubic-bezier(.55,0,.9,.45)' },
          { transform: 'translate(0px,1.6px)', offset: 0.78, easing: 'cubic-bezier(.25,.8,.3,1)' },
          { transform: 'translate(0px,-2.6px)', offset: 0.89, easing: 'cubic-bezier(.45,0,.55,1)' },
          { transform: 'translate(0px,0px)', opacity: 1 }
        ], { duration: dur, delay, fill: 'backwards' });
        const tr = $('.tr-trail', it);
        if (tr) tr.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0.85, offset: 0.48 }, { opacity: 0, offset: 0.68 }], { duration: dur, delay, fill: 'backwards' });
        land = Math.max(land, delay + dur * 0.78);
        k++;
      });
      let j = 0;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i], l = +it.dataset.l;
        if (!(l > L && l <= prev)) continue;
        it.animate([
          { transform: 'translate(0px,0px)', opacity: 1 },
          { transform: 'translate(0px,-9px)', opacity: 1, offset: 0.22 },
          { transform: 'translate(260px,-12px)', opacity: 0 }
        ], { duration: 560, delay: j * 55, easing: 'cubic-bezier(.55,0,.75,.3)', fill: 'backwards' });
        j++;
      }
      // la caisse plie un peu sous le poids quand la charge se pose (ou remonte quand on la vide)
      sprung.forEach(s => s.animate(up
        ? [{ transform: 'translateY(0px)' }, { transform: 'translateY(2px)', offset: 0.35 }, { transform: 'translateY(-.6px)', offset: 0.7 }, { transform: 'translateY(0px)' }]
        : [{ transform: 'translateY(0px)' }, { transform: 'translateY(-1.4px)', offset: 0.4 }, { transform: 'translateY(0px)' }],
        { duration: 520, delay: up ? land : 140, easing: 'ease-out' }));
    };
    return { go, get level() { return level; }, relabel() { if (level >= 0) ODO.set(tagNum, TAG()[level], null); } };
  })() : null;

  /* ---------- La remorque en 3D (assets/remorque3d.js, environ 150 Ko compressés) ----------
     Jamais sans WebGL ni avec « économie de données ». Quand la 3D va venir (classe r3d posée sur <html> dès
     le <head>), l’ancien dessin 2D ne se montre jamais : une image de ce même rendu (img/remorque-3d*.webp)
     tient sa place, puis la 3D vient en fondu par-dessus dès sa première image. Le script se charge à
     l’approche de la remorque, l’image un peu avant. Si la 3D ne peut pas venir, le dessin revient. */
  const Rig3D = (() => {
    const html = document.documentElement;
    const sans3D = () => { html.classList.remove('r3d'); return null; };
    if (!rigEl || !('IntersectionObserver' in window)) return sans3D();
    const cx = navigator.connection;
    if (cx && cx.saveData) return sans3D();
    try {
      const essai = document.createElement('canvas');
      const gl = essai.getContext('webgl2') || essai.getContext('webgl');
      if (!gl) return sans3D();
      const perdre = gl.getExtension('WEBGL_lose_context');
      if (perdre) perdre.loseContext();
    } catch (_) { return sans3D(); }
    html.classList.add('r3d');
    const affiche = $('.rig__affiche img', rigEl);
    let ctrl = null, demande = false;
    const brancher = () => {
      const R3 = window.MobiloRemorque3D;
      if (!R3) { sans3D(); return; }
      R3.monter(rigEl, {
        niveau: Rig.level,
        reduit: reduce.matches,
        // l’image était déjà là : la remorque est à sa place, elle ne pivote pas en arrivant
        arrivee: !(affiche && affiche.complete && affiche.naturalWidth),
        pret: () => rigEl.classList.add('is-3d'),
        perdu: () => { ctrl = null; rigEl.classList.remove('is-3d'); sans3D(); }
      })
        .then(c => { if (c) ctrl = c; else sans3D(); })
        .catch(() => sans3D());
    };
    // l’image d’attente se charge un peu avant (aussi quand le panneau est encore caché, à l’accueil)
    if (affiche) {
      const pres = new IntersectionObserver(es => {
        if (!es.some(e => e.isIntersecting)) return;
        pres.disconnect();
        affiche.loading = 'eager';
      }, { rootMargin: '1400px 0px' });
      pres.observe(rigEl.closest('[data-est]') || rigEl);
    }
    const io = new IntersectionObserver(es => {
      if (demande || !es.some(e => e.isIntersecting)) return;
      demande = true;
      io.disconnect();
      const s = document.createElement('script');
      s.src = BASE + 'assets/remorque3d.js';
      s.async = true;
      s.onload = brancher;
      s.onerror = sans3D;
      document.head.appendChild(s);
    }, { rootMargin: '900px 0px' });
    io.observe(rigEl);
    return { niveau: (L, anime) => { if (ctrl) ctrl.niveau(L, anime); } };
  })();

  // La date du jour au Québec (AAAA-MM-JJ), quelle que soit l'heure de l'appareil
  const dateQuebec = (quand = new Date()) => {
    try {
      const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(quand);
      const v = k => (p.find(x => x.type === k) || {}).value;
      if (v('year') && v('month') && v('day')) return v('year') + '-' + v('month') + '-' + v('day');
    } catch (_) { }
    const d = new Date(quand.getTime() - quand.getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 10);
  };
  // Ce que montre l'estimateur, pour la demande de devis (rempli par l'estimateur s'il y en a un sur la page)
  let Estimation = null;

  /* ---------- Estimateur ----------
     Les formules sont celles de Mobilo (à changer ici seulement s'ils changent leurs prix) :
     déménagement = fourchette selon le logement + 3 $ par km ; désencombrement = prix selon le volume ;
     petite livraison = prix selon le nombre d'items + 2 $ par km au-delà de 25 km. */
  const est = $('[data-est]');
  if (est) {
    const BASE = [[300, 500], [400, 750], [700, 1200], [875, null]];
    const VOL = [100, 300, 550, 750, 950];
    const ITEMS = [140, 160, 175];
    const KM_DEM = 3, KM_LIV = 2, KM_INCLUS = 25, LONGUE = 100;
    const tailles = () => ['Studio / 1½', '2½ / 3½', '4½ / 5½', t('6½ et plus', '6½ and up')];
    const volumes = () => [t('1 meuble', '1 item'), t('¼ de remorque', '¼ trailer'), t('½ remorque', '½ trailer'), t('¾ de remorque', '¾ trailer'), t('Remorque pleine', 'Full trailer')];
    const money = n => {
      n = Math.round(n);
      return Lang.cur === 'en' ? '$' + n.toLocaleString('en-CA') : n.toLocaleString('fr-CA').replace(/\s/g, NB) + NB + '$';
    };
    const fourchette = (lo, hi, plus) => (hi != null ? money(lo) + ' – ' + money(hi) : plus ? money(lo) + t(' et plus', ' and up') : money(lo));

    const form = $('.est__controls', est);
    const panels = $$('[data-panel]', est);
    const kmWrap = $('[data-km]', est);
    const kmRange = $('#km-range', est);
    const kmInput = $('#km', est);
    const kmHint = $('[data-km-hint]', est);
    const priceEl = $('[data-price]', est);
    const liveEl = $('[data-price-live]', est);
    const calcEl = $('[data-calc]', est);
    const val = name => ($('input[name="' + name + '"]:checked', form) || {}).value;
    const type = () => est.dataset.type || val('type');
    const km = () => {
      if (!kmInput) return 0;
      const texte = kmInput.value.trim().replace(',', '.');
      if (!/^\d+(\.\d+)?$/.test(texte)) return null;
      const v = Math.round(parseFloat(texte));
      return v <= 500 ? v : null;
    };
    const syncRange = v => {
      kmRange.value = String(clamp(v, 0, 100));
      kmRange.style.setProperty('--p', clamp(v, 0, 100) + '%');
    };
    // la feuille d'estimation : le service, ce qui est inclus et la date du jour
    const serviceEl = $('[data-est-service]', est);
    const inclus = $$('[data-inclus]', est);
    const dateEl = $('[data-est-date]', est);
    const NOMS_SERVICE = { dem: ['Déménagement', 'Moving'], deb: ['Désencombrement', 'Junk removal'], liv: ['Petite livraison', 'Small delivery'] };
    const dater = () => {
      if (!dateEl) return;
      const d = new Date();
      dateEl.dateTime = dateQuebec(d);
      try { dateEl.textContent = new Intl.DateTimeFormat(Lang.cur === 'en' ? 'en-CA' : 'fr-CA', { timeZone: 'America/Toronto', day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { dateEl.textContent = ''; }
    };
    const compute = () => {
      const ty = type();
      const d = km();
      if (ty !== 'deb' && d === null) return { texte: t('À préciser', 'To be confirmed'), rows: [['Distance', t('à préciser', 'to be confirmed')]] };
      if (ty === 'dem') {
        const i = +val('taille');
        const a = BASE[i][0], b = BASE[i][1];
        // 100 km et plus : longue distance, le prix se donne sur demande (100 km pile : à confirmer par Mobilo)
        if (d >= LONGUE) return {
          texte: t('Sur demande', 'On request'),
          rows: [
            [t('Logement ', 'Home size ') + tailles()[i], '—'],
            ['Distance' + t('\u202F: ', ': ') + d + NB + 'km', t('longue distance', 'long distance')]
          ]
        };
        const rows = [
          [t('Logement ', 'Home size ') + tailles()[i], fourchette(a, b, b == null)],
          ['Distance' + t('\u202F: ', ': ') + d + NB + 'km × ' + money(KM_DEM), '+' + NB + money(d * KM_DEM)]
        ];
        return { lo: a + d * KM_DEM, hi: b == null ? null : b + d * KM_DEM, plus: b == null, rows };
      }
      if (ty === 'deb') {
        const v = +val('volume');
        return { lo: VOL[v], hi: null, plus: false, rows: [[volumes()[v], money(VOL[v])]] };
      }
      const n = +val('items');
      const extra = Math.max(0, d - KM_INCLUS) * KM_LIV;
      const rows = [[n + t(' article', ' item') + (n > 1 ? 's' : ''), money(ITEMS[n - 1])]];
      rows.push(d > KM_INCLUS
        ? [(d - KM_INCLUS) + NB + 'km × ' + money(KM_LIV) + t(' (25 km inclus)', ' (25 km included)'), '+' + NB + money(extra)]
        : ['Distance' + t('\u202F: ', ': ') + d + NB + 'km', t('inclus', 'included')]);
      return { lo: ITEMS[n - 1] + extra, hi: null, plus: false, rows };
    };
    const fit = () => {
      priceEl.style.fontSize = '';
      const max = parseFloat(getComputedStyle(priceEl).fontSize);
      const avail = priceEl.clientWidth;
      const need = priceEl.scrollWidth;
      if (need > avail && avail > 0) priceEl.style.fontSize = Math.floor(max * avail / need) + 'px';
    };
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const total = r => r.texte || fourchette(r.lo, r.hi, r.plus);
    const render = (r, animate) => {
      const final = total(r);
      liveEl.textContent = final;
      calcEl.innerHTML = r.rows.map(x => '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>').join('');
      priceEl.classList.toggle('is-mot', !!r.texte);
      if (priceEl.dataset.final === final && priceEl.__odo != null) return;
      ODO.set(priceEl, final, animate && !r.texte ? 'prev' : null);
      fit();
    };
    let lastType = type();
    const update = animate => {
      const ty = type();
      panels.forEach(p => { p.hidden = p.dataset.panel !== ty; });
      if (kmWrap) {
        kmWrap.hidden = ty === 'deb';
        const d = km();
        const mauvais = ty !== 'deb' && d === null;
        kmInput.setAttribute('aria-invalid', mauvais ? 'true' : 'false');
        kmHint.classList.toggle('is-err', mauvais);
        kmHint.textContent = (mauvais
          ? t('Écrivez une distance de 0 à 500 km.', 'Enter a distance from 0 to 500 km.')
          : ty === 'liv'
            ? t('Distance entre le vendeur et chez vous. 25 km inclus, puis 2 $ par kilomètre.', 'Distance from the seller to your place. 25 km included, then $2 per kilometre.')
            : d >= LONGUE
              ? t('100 km et plus : longue distance, prix sur demande.', '100 km or more: long distance, price on request.')
              : t('Distance entre les deux adresses. 3 $ par kilomètre.', 'Distance between the two addresses. $3 per kilometre.')).replace(/ (km|\$)/g, NB + '$1').replace(/ :/g, '\u202F:');
      }
      if (serviceEl && NOMS_SERVICE[ty]) serviceEl.textContent = t(NOMS_SERVICE[ty][0], NOMS_SERVICE[ty][1]);
      inclus.forEach(u => { u.hidden = u.dataset.inclus !== ty; });
      render(compute(), animate);
      if (Rig && ty === 'deb') {
        const L = +val('volume');
        if (animate && lastType !== 'deb') { Rig.go(-1, false); Rig.go(L, true); }
        else if (L !== Rig.level) Rig.go(L, animate);
      }
      lastType = ty;
      $$('[data-seg]', est).forEach(placeThumb);
      abonnes.forEach(cb => cb());
    };
    form.addEventListener('change', e => { if (e.target.type === 'radio') update(true); });
    if (kmRange) {
      kmRange.addEventListener('input', () => { kmInput.value = kmRange.value; syncRange(+kmRange.value); update(false); });
      kmInput.addEventListener('input', () => { const d = km(); if (d !== null) syncRange(d); update(false); });
      // une distance lisible est écrite proprement (12,4 → 12) ; une distance à préciser reste telle quelle, avec son message
      kmInput.addEventListener('blur', () => { const d = km(); if (d !== null && kmInput.value !== String(d)) kmInput.value = String(d); });
    }
    addEventListener('resize', fit);
    Lang.suivre(() => { priceEl.__odo = null; dater(); if (Rig) Rig.relabel(); update(false); });
    // Pour la demande de devis : le service, le détail, la distance et le total, tels que l'estimateur les montre
    // (« 2½ / 3½ · 15 km · 445 $ – 795 $ »), dans la langue du moment
    const abonnes = [];
    Estimation = {
      type,
      texte: () => {
        const ty = type(), d = km(), n = +val('items');
        const detail = ty === 'dem' ? tailles()[+val('taille')] : ty === 'deb' ? volumes()[+val('volume')] : n + t(' article', ' item') + (n > 1 ? 's' : '');
        const distance = ty === 'deb' ? '' : ' · ' + (d === null ? t('distance à préciser', 'distance to be confirmed') : d + NB + 'km');
        return detail + distance + ' · ' + total(compute());
      },
      suivre: cb => { abonnes.push(cb); }
    };
    // le bouton « Obtenir mon vrai devis » choisit le bon service dans le formulaire et y joint l'estimation
    const cta = $('[data-est-cta]', est);
    if (cta) cta.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('mobilo-estimation', { detail: { code: type() } }));
    });
    dater();
    if (kmRange && km() !== null) syncRange(km());
    update(false);
    if (Rig && type() === 'deb') Rig.relabel();
  }

  /* ---------- La sortie du tunnel, sous les questions fréquentes (ordi) ----------
     La route est au bas de la colonne du titre, à la hauteur du dernier trait des questions ; le pied de la colline est au
     bord droit de cette colonne. Le camion sort quand la route monte dans l’écran et part à gauche. */
  const faqEl = $('.faq');
  const tunSortie = faqEl && $('.tunnel--sortie', faqEl);
  if (tunSortie) {
    const sortie = Tunnel(tunSortie, true);
    const intro = tunSortie.parentElement;
    const phrase = tunSortie.previousElementSibling;
    const deuxCol = matchMedia('(min-width: 960px)');
    let ok = false, raf = 0;
    const suivre = () => {
      raf = 0;
      if (!ok) return;
      const route = intro.getBoundingClientRect().bottom;
      const vis = route > navH() && route - 200 < innerHeight;
      sortie.montrer(vis);
      if (!vis) return;
      sortie.aller(reduce.matches ? sortie.repos() : clamp((innerHeight * 0.95 - route) / (innerHeight * 0.6), 0, 1));
    };
    const placer = () => {
      const r = intro.getBoundingClientRect();
      const s = Math.min(1.1, (r.bottom - phrase.getBoundingClientRect().bottom - 28) / 170, (r.right - 180) / 300);
      ok = deuxCol.matches && !root.classList.contains('capture') && s >= 0.7;
      faqEl.classList.toggle('tun-ok', ok);
      if (!ok) return;
      tunSortie.style.setProperty('--ex', Math.round(-r.left) + 'px');
      sortie.regler(r.right, s);
      suivre();
    };
    addEventListener('scroll', () => { if (ok && !raf) raf = requestAnimationFrame(suivre); }, { passive: true });
    addEventListener('resize', placer);
    deuxCol.addEventListener('change', placer);
    if ('ResizeObserver' in window) new ResizeObserver(placer).observe(intro);
    placer();
    if (document.fonts) document.fonts.ready.then(placer);
  }

  /* ---------- Rangées qui défilent toutes seules, sans fin (avis, « En action ») ----------
     La série est copiée une fois avant et au moins une fois après : la rangée glisse d'une copie à l'autre sans qu'on voie
     le raccord. Les copies sont cachées des lecteurs d'écran et du clavier. Une rangée s'arrête quand la souris est dessus,
     quand on la touche ou la tire, quand le clavier est dans sa section, hors de l'écran, avec son bouton Pause et avec
     moins de mouvement. Les flèches (boutons et clavier) avancent d'un élément ; on peut aussi la tirer ou la pousser au
     pavé tactile. Sans ce script, chaque rangée défile à la main.
     o : liste, items (la série d'origine), sens (1 : vers la gauche, -1 : vers la droite), zone (le clavier y arrête tout),
         copie (classe des copies), prev / next (boutons). Rend { arreter(oui), reduit() }. */
  const Defile = (sc, o) => {
    const liste = o.liste, originaux = o.items, n = originaux.length, sens = o.sens || 1, zone = o.zone || sc;
    // une copie garde le français d'origine de chaque élément (la page a pu commencer en anglais)
    const copier = el => {
      const c = el.cloneNode(true);
      const a = [el].concat($$('*', el)), b = [c].concat($$('*', c));
      a.forEach((x, i) => Object.keys(x).forEach(k => { if (k.indexOf('__fr') === 0 && b[i]) b[i][k] = x[k]; }));
      c.classList.add(o.copie || 'defile-copie');
      c.setAttribute('aria-hidden', 'true');
      c.setAttribute('inert', '');
      return c;
    };
    // assez de copies après pour couvrir le plus large écran de l'appareil
    const g0 = originaux[0].getBoundingClientRect(), g1 = originaux[n - 1].getBoundingClientRect();
    const ecart = n > 1 ? originaux[1].getBoundingClientRect().left - g0.right : 0;
    const serie = g1.right - g0.left + ecart;
    const apres = serie > 0 ? clamp(Math.ceil(Math.max(innerWidth, (screen && screen.width) || 0, 1920) / serie), 1, 6) : 1;
    const avantF = document.createDocumentFragment(), apresF = document.createDocumentFragment();
    originaux.forEach(el => avantF.appendChild(copier(el)));
    for (let k = 0; k < apres; k++) originaux.forEach(el => apresF.appendChild(copier(el)));
    liste.insertBefore(avantF, liste.firstChild);
    liste.appendChild(apresF);
    sc.classList.add('is-boucle');
    sc.scrollLeft = 0;

    // x : de combien la rangée a avancé vers la gauche (px) ; W : la longueur d'une série ; pas : un élément et son espace
    // (en moyenne) ; pts : où commence chaque élément dans sa série (les photos n'ont pas toutes la même largeur)
    let x = 0, W = 0, pas = 1, pts = [0];
    const mod = (a, m) => ((a % m) + m) % m;
    const mesurer = () => {
      const g = originaux[0].getBoundingClientRect().left;
      const w = liste.children[2 * n].getBoundingClientRect().left - g;
      if (w > 0) { W = w; pas = w / n; pts = originaux.map(el => el.getBoundingClientRect().left - g); }
    };
    // les débuts d'éléments qui entourent v : a <= v < b (la suite se répète à chaque série)
    const voisins = v => {
      const k = Math.floor(v / W), r = v - k * W;
      let i = pts.length - 1;
      while (i > 0 && pts[i] > r) i--;
      return [k * W + pts[i], i + 1 < pts.length ? k * W + pts[i + 1] : (k + 1) * W];
    };
    const caler = v => { const [a, b] = voisins(v); return v - a <= b - v ? a : b; };
    const poser = () => {
      if (!(W > 0)) return;
      const d = window.devicePixelRatio || 1;
      liste.style.transform = 'translate3d(' + (-Math.round((W + mod(x, W)) * d) / d) + 'px,0,0)';
    };
    const VITESSE = () => clamp(innerWidth * 0.018, 14, 30);   // px par seconde
    let v = 0, raf = 0, dernier = 0, anim = null, tire = null;
    let survol = false, tenu = false, clavier = false, vue = !('IntersectionObserver' in window), arret = false;
    let attente = 0, minuterie = 0, demarre = false;
    const roule = () => !reduce.matches && !arret && !survol && !tenu && !clavier && vue && !document.hidden && performance.now() >= attente;
    const tick = now => {
      raf = 0;
      const dt = dernier ? Math.min(0.05, Math.max(0, (now - dernier) / 1000)) : 0;
      dernier = now;
      if (anim) {
        const p = Math.min(1, (now - anim.t0) / anim.duree);
        x = anim.de + (anim.a - anim.de) * (1 - Math.pow(1 - p, 3));
        if (p >= 1) anim = null;
        v = 0;
      } else if (!tire) {
        const cible = roule() ? VITESSE() : 0;
        v += (cible - v) * (1 - Math.exp(-dt / (cible > v ? 0.6 : 0.25)));
        if (!cible && v < 0.5) v = 0;
        x += sens * v * dt;
      }
      poser();
      if (anim || v > 0 || roule()) raf = requestAnimationFrame(tick);
      else dernier = 0;
    };
    const reveiller = () => { if (!raf && vue && !document.hidden) raf = requestAnimationFrame(tick); };
    // après un geste, la rangée attend un peu avant de repartir
    const attendre = ms => {
      attente = Math.max(attente, performance.now() + ms);
      clearTimeout(minuterie);
      minuterie = setTimeout(reveiller, attente - performance.now() + 30);
    };
    const glisserVers = (cible, max) => {
      if (reduce.matches) { anim = null; v = 0; x = cible; poser(); return; }
      anim = { de: x, a: cible, t0: performance.now(), duree: clamp(Math.abs(cible - x) * 1.6, 260, max) };
      v = 0;
      reveiller();
    };
    // un élément de plus (vers la gauche) ou de moins, toujours aligné au bord (au moins un tiers d'élément de mouvement)
    const aller = dir => {
      if (!(W > 0)) return;
      const base = anim ? anim.a : x;
      const cible = dir > 0 ? voisins(base + pas * 0.35)[1] : voisins(base - pas * 0.35)[0];
      attendre(4000);
      glisserVers(cible, 700);
    };
    if (o.prev) o.prev.addEventListener('click', () => aller(-1));
    if (o.next) o.next.addEventListener('click', () => aller(1));
    sc.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); aller(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); aller(-1); }
    });

    // la souris dessus : elle ralentit et s'arrête, le temps de regarder
    sc.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') survol = true; });
    sc.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { survol = false; attendre(500); } });
    // le clavier dans la section (rangée, flèches, Pause, liens) : rien ne bouge
    const auClavier = el => { try { return el.matches(':focus-visible'); } catch (_) { return false; } };
    zone.addEventListener('focusin', e => { clavier = auClavier(e.target); if (!clavier) reveiller(); });
    zone.addEventListener('focusout', e => { if (!zone.contains(e.relatedTarget)) { clavier = false; attendre(800); } });

    // la tirer au doigt ou à la souris ; lâchée, elle se cale sur un élément en gardant son élan
    sc.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      tenu = true; v = 0; anim = null;
      tire = { id: e.pointerId, x0: e.clientX, xs: x, actif: false, pts: [[performance.now(), e.clientX]] };
    });
    sc.addEventListener('pointermove', e => {
      if (!tire || e.pointerId !== tire.id) return;
      const dx = e.clientX - tire.x0;
      if (!tire.actif) {
        if (Math.abs(dx) < 6) return;
        tire.actif = true;
        sc.classList.add('is-tire');
        try { sc.setPointerCapture(e.pointerId); } catch (_) {}
        const sel = window.getSelection && getSelection();
        if (sel && sel.removeAllRanges) sel.removeAllRanges();
      }
      const now = performance.now();
      x = tire.xs - dx;
      tire.pts.push([now, e.clientX]);
      while (tire.pts.length > 2 && now - tire.pts[0][0] > 100) tire.pts.shift();
      poser();
    });
    const lacher = e => {
      if (!tire || e.pointerId !== tire.id) return;
      const t0 = tire;
      tire = null; tenu = false;
      sc.classList.remove('is-tire');
      attendre(e.pointerType === 'mouse' ? 1200 : 3000);
      if (!t0.actif) { reveiller(); return; }
      const a = t0.pts[0], b = t0.pts[t0.pts.length - 1];
      const elan = b[0] - a[0] > 8 ? -(b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0;   // px/s, positif = vers la gauche
      if (W > 0) glisserVers(caler(x + clamp(elan, -3000, 3000) * 0.3), 900);
    };
    sc.addEventListener('pointerup', lacher);
    sc.addEventListener('pointercancel', lacher);
    sc.addEventListener('lostpointercapture', lacher);
    // une image tirée ne part pas en glisser-déposer
    sc.addEventListener('dragstart', e => e.preventDefault());
    // pavé tactile ou molette de côté
    let roueT = 0;
    sc.addEventListener('wheel', e => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      anim = null; v = 0;
      x += e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? sc.clientWidth : 1);
      poser();
      attendre(2500);
      clearTimeout(roueT);
      roueT = setTimeout(() => { if (W > 0) glisserVers(caler(x), 600); }, 160);
    }, { passive: false });
    // la recherche du navigateur (Ctrl+F) fait défiler la rangée : on le reporte sur x, et elle attend
    sc.addEventListener('scroll', () => {
      const s = sc.scrollLeft;
      if (!s) return;
      sc.scrollLeft = 0;
      anim = null; v = 0;
      x += s;
      poser();
      attendre(8000);
    }, { passive: true });

    // elle ne roule qu'à l'écran, et part un peu après l'arrivée de la section ; ses images se chargent un peu avant
    if (!vue) new IntersectionObserver(es => {
      vue = es[es.length - 1].isIntersecting;
      if (vue && !demarre) { demarre = true; attendre(1200); }
      if (vue) reveiller();
    }, { rootMargin: '80px 0px' }).observe(sc);
    const images = $$('img[loading="lazy"]', liste);
    if (images.length && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        if (es.some(e => e.isIntersecting)) { io.disconnect(); images.forEach(i => { i.loading = 'eager'; }); }
      }, { rootMargin: '600px 0px' });
      io.observe(sc);
    }
    document.addEventListener('visibilitychange', () => { dernier = 0; if (!document.hidden) reveiller(); });
    // une autre largeur d'écran : la rangée garde sa place
    const remesurer = () => {
      const avant = pas;
      mesurer();
      if (avant > 1 && pas !== avant) x = x / avant * pas;
      if (anim) { x = anim.a / avant * pas; anim = null; }
      poser();
    };
    if ('ResizeObserver' in window) new ResizeObserver(remesurer).observe(liste); else addEventListener('resize', remesurer);
    mesurer();
    poser();
    return {
      arreter(oui) { arret = !!oui; if (!arret) { attente = 0; reveiller(); } },
      reduit() { if (reduce.matches) { anim = null; v = 0; if (W > 0) x = caler(x); poser(); } else { attente = 0; reveiller(); } }
    };
  };
  // un bouton Pause pour une ou plusieurs rangées (caché avec moins de mouvement : rien n'y bouge tout seul)
  const pauseDefile = (btn, rangees, arreter, lancer) => {
    let arret = false;
    const etiquette = () => {
      if (btn) {
        btn.hidden = reduce.matches;
        btn.setAttribute('aria-label', arret ? t(lancer[0], lancer[1]) : t(arreter[0], arreter[1]));
        const u = $('use', btn);
        if (u) u.setAttribute('href', arret ? '#i-play' : '#i-pause');
      }
    };
    if (btn) btn.addEventListener('click', () => {
      arret = !arret;
      rangees.forEach(r => r.arreter(arret));
      etiquette();
    });
    Lang.suivre(etiquette);
    const surReduce = () => { etiquette(); rangees.forEach(r => r.reduit()); };
    if (reduce.addEventListener) reduce.addEventListener('change', surReduce); else if (reduce.addListener) reduce.addListener(surReduce);
    etiquette();
  };

  /* Avis : vers la gauche, avec les flèches de la section */
  const avisEl = $('.avis');
  const avisSc = avisEl && $('.avis__scroller', avisEl);
  if (avisSc && $$('.review', avisSc).length > 2) {
    const r = Defile(avisSc, { liste: $('.avis__list', avisSc), items: $$('.review', avisSc), sens: 1, zone: avisEl, copie: 'review--copie',
      prev: $('[data-prev]', avisEl), next: $('[data-next]', avisEl) });
    pauseDefile($('[data-pause]', avisEl), [r], ['Arrêter le défilement des avis', 'Stop the reviews from scrolling'], ['Faire défiler les avis', 'Scroll the reviews']);
  }

  /* « En action » (accueil) : les photos vers la droite */
  const actionEl = $('[data-action]');
  if (actionEl) {
    const rangees = $$('[data-defile]', actionEl).map(sc => {
      const items = $$(':scope > ul > li', sc);
      return items.length > 2 ? Defile(sc, { liste: $('ul', sc), items, sens: sc.dataset.defile === 'droite' ? -1 : 1, zone: actionEl, copie: 'defile-copie' }) : null;
    }).filter(Boolean);
    if (rangees.length) pauseDefile($('[data-pause]', actionEl), rangees, ['Arrêter le défilement des photos', 'Stop the photos from scrolling'], ['Faire défiler les photos', 'Scroll the photos']);
  }

  /* ---------- Demande de devis : 3 étapes, puis l'envoi ----------
     data-envoi : l'adresse Formspree qui envoie la demande à Mobilo par courriel.
     data-copie : une copie pour « Vos demandes » de l'espace client (Agence UIO), sans jamais bloquer l'envoi.
     Sans data-envoi (aperçu, démonstration), rien ne part : on montre seulement l'écran de fin. */
  const f = $('[data-form]');
  if (f) {
    const steps = $$('.step', f);
    const etapes = $('[data-etapes]', f);
    const noms = $$('.etapes__noms li', f);
    const points = $$('.etapes__voie i', f);
    const now = $('[data-step-now]', f);
    const back = $('[data-back]', f);
    const next = $('[data-next]', f);
    const fail = $('[data-fail]', f);
    const incertain = $('[data-incertain]', f);
    const done = $('[data-done]');
    const again = $('[data-again]');
    const groups = $$('[data-group]', f);
    const choice = $('[data-choice]', f);
    const NOMS = [['Vos coordonnées', 'Your details'], ['Les détails', 'The job'], ['La date', 'The date']];
    let s = 0, occupe = false;
    f.noValidate = true;

    // Suggestions d'adresses (Google, par uio-backend /adresses) : le client choisit son adresse dans une liste, avec la
    // ville et le code postal ; sans réponse (Google, réseau), la case reste une case à écrire comme avant.
    // Le choix est obligatoire (Yacine, 25 déc. 2026) : data-achoisir bloque « Continuer » tant qu'une adresse de la liste, ou
    // « Mon adresse n'est pas dans la liste » (construction neuve, rang de campagne), n'est pas choisie. Il s'enlève si Google
    // ne trouve rien ou ne répond pas en 5 s : personne ne reste coincé.
    // Pourquoi : une adresse tapée sans ville (« 123, rue Principale ») était placée à Québec au lieu de Maniwaki.
    const baseAdr = f.dataset.adresses;
    if (baseAdr && window.fetch) {
      const jeton = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9-]/g, '');
      // la case dont la liste est ouverte (une seule à la fois) ; si la souris ou un doigt est appuyé, et quand la dernière fois
      let ouverte = null, appui = false, tAppui = -Infinity;
      [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['contextmenu', false]]
        .forEach(([n, v]) => addEventListener(n, () => { appui = v; tAppui = performance.now(); }, true));
      $$('[data-adresse]', f).forEach(inp => {
        const champ = inp.closest('.f') || inp.parentNode, etape = inp.closest('.step');
        champ.classList.add('f--adr');
        const liste = document.createElement('ul');
        liste.className = 'adr-liste';
        liste.id = inp.id + '-sugg';
        liste.setAttribute('role', 'listbox');
        liste.setAttribute('aria-label', t('Adresses suggérées', 'Suggested addresses'));
        liste.hidden = true;
        inp.after(liste);
        inp.setAttribute('role', 'combobox');
        inp.setAttribute('aria-autocomplete', 'list');
        inp.setAttribute('aria-expanded', 'false');
        inp.setAttribute('aria-controls', liste.id);
        inp.setAttribute('autocomplete', 'off');               // la liste de Google, pas celle du navigateur par-dessus
        let session = jeton(), vues = [], actif = -1, minuterie = 0, ctrl = null, demande = 0;
        const fermer = () => {
          liste.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); actif = -1;
          if (ouverte !== inp) return;
          ouverte = null;
          etape.style.paddingBottom = '';
          root.classList.remove('adr-ouverte');
        };
        const marquer = i => {
          actif = i;
          $$('[role="option"]', liste).forEach((li, k) => {
            li.setAttribute('aria-selected', String(k === i));
            if (k === i) li.scrollIntoView({ block: 'nearest', behavior: smooth() });
          });
          if (i >= 0) inp.setAttribute('aria-activedescendant', liste.id + '-' + i); else inp.removeAttribute('aria-activedescendant');
        };
        // Sa place : juste sous la case (même avec un message d'erreur). Plus longue que le reste de l'étape, elle ne va jamais
        // sur « Retour » et « Continuer » : l'étape s'allonge et les boutons descendent sous elle.
        const placer = () => {
          liste.classList.toggle('adr-liste--large', champ.offsetWidth >= 460);   // case large : la ville à côté de la rue
          liste.style.top = (inp.offsetTop + inp.offsetHeight) + 'px';
          const deja = parseFloat(etape.style.paddingBottom) || 0;
          const trop = liste.getBoundingClientRect().bottom - (etape.getBoundingClientRect().bottom - deja);
          etape.style.paddingBottom = trop > 0 ? Math.ceil(trop) + 'px' : '';
        };
        // Ouverte trop bas dans l'écran (ou derrière le clavier du téléphone) : la page monte juste assez pour la montrer en
        // entier, sans que la case et son nom passent sous la barre du haut.
        const amener = () => {
          const vv = window.visualViewport;
          if (vv && vv.scale > 1.05) return;                     // page agrandie avec les doigts : on ne bouge rien
          const haut = Math.max(navH(), vv ? vv.offsetTop : 0), bas = vv ? vv.offsetTop + vv.height : innerHeight;
          const dy = Math.min(liste.getBoundingClientRect().bottom + 16 - bas, champ.getBoundingClientRect().top - haut - 12);
          if (dy > 8) scrollBy({ top: dy, behavior: smooth() });
        };
        // Case reprise (« Continuer » refusé, doigt dans la case) : le navigateur ramène lui-même la case et le clavier s'ouvre
        // après coup. On attend que l'écran ne bouge plus (1,5 s au plus), sauf si la personne touche déjà la page.
        const amenerApres = (vu = '', k = 0) => {
          const vv = window.visualViewport, ici = [scrollY, vv ? vv.height : 0, vv ? vv.offsetTop : 0].join();
          if (ouverte !== inp || appui) return;
          if (ici === vu) amener(); else if (k < 8) setTimeout(amenerApres, 150, ici, k + 1);
        };
        const montrer = () => {
          liste.textContent = '';
          const titre = document.createElement('li');
          titre.className = 'adr-liste__t'; titre.setAttribute('role', 'presentation');
          titre.textContent = t('Choisissez votre adresse', 'Choose your address');
          liste.append(titre);
          vues.forEach((v, i) => {
            const li = document.createElement('li');
            li.id = liste.id + '-' + i;
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', 'false');
            const a = document.createElement('span'); a.className = 'adr-liste__p'; a.textContent = v.principal || v.texte;
            li.append(a);
            if (v.secondaire) { const b = document.createElement('span'); b.className = 'adr-liste__s'; b.textContent = v.secondaire; li.append(b); }
            li.addEventListener('pointerdown', e => e.preventDefault());      // la case garde le focus
            li.addEventListener('click', () => choisir(i));
            liste.append(li);
          });
          const g = document.createElement('li');
          g.className = 'adr-liste__g'; g.setAttribute('role', 'presentation'); g.setAttribute('translate', 'no'); g.textContent = 'Google Maps';
          liste.append(g);
          const autre = document.createElement('li');
          autre.id = liste.id + '-' + vues.length;
          autre.className = 'adr-liste__a'; autre.setAttribute('role', 'option'); autre.setAttribute('aria-selected', 'false');
          autre.textContent = t('Mon adresse n’est pas dans la liste', 'My address is not in the list');
          autre.addEventListener('pointerdown', e => e.preventDefault());
          autre.addEventListener('click', garder);
          liste.append(autre);
          const nouvelle = liste.hidden;
          liste.hidden = false;
          inp.setAttribute('aria-expanded', 'true');
          marquer(-1);
          ouverte = inp;
          root.classList.add('adr-ouverte');                     // rien ne flotte par-dessus : le carton du clavardage s'efface
          placer();
          if (nouvelle) amener();
        };
        const liberer = () => { delete inp.dataset.achoisir; if (inp.value.trim()) setErr(inp, false); };
        const garder = () => { inp.dataset.choisie = inp.value; liberer(); vues = []; fermer(); };
        const chercher = async () => {
          const q = inp.value.trim();
          if (q.length < 4 || inp.dataset.choisie === inp.value) { vues = []; fermer(); return; }
          if (ctrl) ctrl.abort();
          ctrl = new AbortController();
          const ici = ++demande, c = ctrl;
          const trop = setTimeout(() => c.abort(), 5000);
          try {
            const r = await fetch(baseAdr + '/suggestions?c=' + encodeURIComponent(f.dataset.client || 'mobilo') + '&q=' + encodeURIComponent(q) + '&s=' + session, { credentials: 'omit', signal: ctrl.signal });
            const d = r.ok ? await r.json() : {};
            if (ici !== demande) return;
            vues = Array.isArray(d.suggestions) ? d.suggestions.slice(0, 5) : [];
            if (!vues.length) { liberer(); fermer(); }
            else if (document.activeElement === inp) montrer();
          } catch (_) { if (ici === demande) { vues = []; liberer(); fermer(); } }
          finally { clearTimeout(trop); }
        };
        const choisir = async i => {
          const v = vues[i];
          if (!v) return;
          inp.value = v.texte;
          inp.dataset.choisie = v.texte;
          vues = []; fermer(); liberer();
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          const s = session; session = jeton();
          try {
            const r = await fetch(baseAdr + '/choisir?c=' + encodeURIComponent(f.dataset.client || 'mobilo') + '&id=' + encodeURIComponent(v.id) + '&s=' + s, { credentials: 'omit' });
            const d = r.ok ? await r.json() : {};
            if (d.adresse && inp.value === v.texte) {
              // un commerce (IKEA…) : son nom devant l'adresse ; une adresse : l'adresse complète, avec le code postal
              const nom = (v.principal || '').trim();
              const plein = v.commerce && nom ? nom + ', ' + d.adresse : d.adresse;
              inp.value = plein; inp.dataset.choisie = plein;
            }
          } catch (_) {}
        };
        inp.addEventListener('input', () => {
          if (inp.dataset.choisie && inp.value !== inp.dataset.choisie) delete inp.dataset.choisie;
          demande++;                                             // une réponse à l'ancien texte ne compte plus
          if (inp.value.trim().length >= 4 && !inp.dataset.choisie) inp.dataset.achoisir = ''; else delete inp.dataset.achoisir;
          clearTimeout(minuterie);
          minuterie = setTimeout(chercher, 250);
        });
        inp.addEventListener('keydown', e => {
          if (liste.hidden) return;
          const nb = vues.length + 1;                            // les adresses, puis « pas dans la liste »
          if (e.key === 'ArrowDown') { e.preventDefault(); marquer((actif + 1) % nb); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); marquer(actif <= 0 ? nb - 1 : actif - 1); }
          else if (e.key === 'Enter' && actif >= 0) { e.preventDefault(); if (actif < vues.length) choisir(actif); else garder(); }
          else if (e.key === 'Escape') { e.preventDefault(); fermer(); }
        });
        // La case quittée, la liste se ferme, mais pas pendant un clic : les boutons remonteraient sous la souris et le clic sur
        // « Continuer » serait perdu (1,5 s au plus, si le bouton relevé n'est jamais annoncé).
        // Le clavier du téléphone rangé (« OK ») : la case n'a plus le curseur mais on n'a rien touché d'autre, la liste reste.
        const quitter = (k = 0) => {
          if (document.activeElement === inp) return;
          if (!k && document.activeElement === document.body && performance.now() - tAppui > 1000) return;
          if (appui && k < 25) setTimeout(quitter, 60, k + 1); else fermer();
        };
        inp.addEventListener('blur', () => setTimeout(quitter, 120));
        document.addEventListener('pointerdown', e => {
          if (ouverte === inp && document.activeElement !== inp && !champ.contains(e.target)) setTimeout(quitter, 120);
        });
        inp.addEventListener('focus', () => { if (inp.dataset.achoisir !== undefined && vues.length) { montrer(); setTimeout(amenerApres, 250); } });
        addEventListener('resize', () => { if (ouverte === inp) placer(); });
      });
    }

    const service = () => { const r = $('input[name="Service"]:checked', f); return r ? r.dataset.code : ''; };
    // les champs vérifiés : les cases à écrire, et les listes obligatoires (pièces, ascenseur)
    const CHAMPS = 'input.input, textarea.input, select.input[data-requis]';
    // Déménagement : l'étage et l'ascenseur seulement pour un appartement (demande de Mobilo, 15 déc.)
    const logements = $$('[data-logement]', f).map(bloc => {
      const typeEl = $('[data-type-logement]', bloc);
      const appart = $('[data-appart]', bloc);
      const maj = () => {
        const oui = typeEl.value === 'Appartement';
        appart.hidden = !oui;
        $$('select', appart).forEach(el => { el.disabled = !oui; if (!oui) setErr(el, false); });
      };
      typeEl.addEventListener('change', maj);
      return maj;
    });
    const majLogements = () => logements.forEach(m => m());
    const setGroups = () => {
      const v = service();
      groups.forEach(g => { g.disabled = g.dataset.group !== v; });
    };
    const libelles = () => {
      now.textContent = t('Étape ' + (s + 1) + ' sur 3 : ' + NOMS[s][0], 'Step ' + (s + 1) + ' of 3: ' + NOMS[s][1]);
      next.textContent = occupe ? t('Envoi…', 'Sending…') : s === 2 ? t('Envoyer la demande', 'Send request') : t('Continuer', 'Continue');
    };
    const show = (n, focus) => {
      s = n;
      steps.forEach((st, i) => {
        st.hidden = i !== n;
        if (i === n && focus) { st.classList.remove('is-enter'); void st.offsetWidth; st.classList.add('is-enter'); }
      });
      etapes.style.setProperty('--n', n);
      noms.forEach((li, i) => li.classList.toggle('is-on', i === n));
      points.forEach((p, i) => { p.classList.toggle('is-on', i === n); p.classList.toggle('is-fait', i <= n); });
      back.hidden = n === 0;
      fail.hidden = true;
      if (incertain) incertain.hidden = true;
      libelles();
      if (focus) {
        const cible = n === 0 ? $('#f-nom', f) : $$('.input', steps[n]).find(el => !el.matches(':disabled'));
        if (cible) cible.focus({ preventScroll: true });
        const top = f.getBoundingClientRect().top;
        if (top < navH() || top > innerHeight * 0.6) scrollTo({ top: scrollY + top - navH() - 24, behavior: smooth() });
      }
    };
    // le message d'erreur d'un champ : le premier .err nommé par son aria-describedby
    const errFor = el => {
      for (const id of (el.getAttribute('aria-describedby') || '').split(/\s+/)) {
        const e = id && document.getElementById(id);
        if (e && e.classList.contains('err')) return e;
      }
      return null;
    };
    // la date souhaitée : aujourd'hui ou plus tard, au Québec (relue à chaque fois : la page peut rester ouverte après minuit)
    const dateEl = $('#f-date', f);
    const dateMin = () => { const m = dateQuebec(); if (dateEl && dateEl.min !== m) dateEl.min = m; return m; };
    const setErr = (el, bad) => {
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      const e = errFor(el); if (!e) return;
      e.hidden = !bad;
      if (el.dataset.adresse !== undefined) {                    // vide, ou écrite sans être choisie dans la liste
        const m = $('span', e);
        if (!e.dataset.vide) e.dataset.vide = m.textContent;
        m.textContent = el.value.trim() ? t('Choisissez votre adresse dans la liste.', 'Choose your address from the list.') : e.dataset.vide;
      }
    };
    const check = el => {
      const v = el.value.trim();
      if (el.type === 'date') return !(el.validity && el.validity.badInput) && (!v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= dateMin()));
      if (el.dataset.phone !== undefined) return v.replace(/\D/g, '').length >= 10;
      if (el.dataset.email !== undefined) return !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
      if (el.dataset.achoisir !== undefined && v) return false;
      return !(el.required || el.dataset.requis !== undefined) || v.length > 0;
    };
    const validate = n => {
      let firstBad = null;
      if (n === 0) {
        const ok = !!service();
        choice.setAttribute('aria-invalid', ok ? 'false' : 'true');
        $('#err-service', f).hidden = ok;
        if (!ok) firstBad = $('input[name="Service"]', f);
      }
      $$(CHAMPS, steps[n]).forEach(el => {
        if (el.matches(':disabled')) return;
        const ok = check(el);
        setErr(el, !ok);
        if (!ok && !firstBad) firstBad = el;
      });
      if (firstBad) firstBad.focus();
      return !firstBad;
    };
    // la même vérification, sans rien montrer : pour relire les étapes d'avant juste avant l'envoi
    const valide = n => (n !== 0 || !!service()) && $$(CHAMPS, steps[n]).every(el => el.matches(':disabled') || check(el));
    // L'estimation de l'estimateur, jointe à la demande quand on arrive par « Obtenir mon vrai devis » ; seulement tant que
    // le service du formulaire est celui de l'estimateur (« Retirer » la détache)
    const estimBox = $('[data-estimation]', f);
    const estimTexte = $('[data-estimation-texte]', f);
    let lie = false;
    const estimation = () => (lie && Estimation && Estimation.type() === service() ? Estimation.texte() : '');
    const montrerEstimation = () => {
      if (!estimBox) return;
      const texte = estimation();
      estimBox.hidden = !texte;
      if (estimTexte.textContent !== texte) estimTexte.textContent = texte;
    };
    const val = id => { const el = $('#' + id, f); return el ? el.value.trim() : ''; };
    // Les noms des champs et leur ordre sont ceux que Mobilo reçoit : ne pas les changer sans lui (déménagement revu à sa
    // demande le 15 déc. : pièces, étage et ascenseur au lieu des boîtes et des meubles).
    const demande = () => {
      const code = service();
      const en = Lang.cur === 'en';
      const libelle = code === 'deb' ? (en ? 'Junk removal' : 'Désencombrement')
        : code === 'liv' ? (en ? 'Small delivery' : 'Petite livraison')
        : (en ? 'Moving' : 'Déménagement');
      const nom = val('f-nom');
      const d = {
        _subject: 'Nouvelle demande — ' + nom + ' (' + libelle + ')',
        'Nom': nom,
        'Téléphone': val('f-tel'),
        'Courriel': val('f-mail') || '—',
        'Service': libelle
      };
      if (code === 'deb') {
        d['Adresse ramassage'] = val('f-ram');
        d['Items à ramasser'] = val('f-quoi');
      } else if (code === 'liv') {
        d['Ramassage chez'] = val('f-pick');
        d['Item à livrer'] = val('f-item');
        d['Adresse livraison'] = val('f-livr');
        d['Étage livraison'] = val('f-livr-etage');
      } else {
        // pour chaque adresse : le type de logement, le nombre de pièces, puis l'étage et l'ascenseur d'un appartement
        // (Mobilo, 15 déc. : plus de nombre de boîtes ni de liste de meubles)
        [['f-dep', 'départ'], ['f-dest', 'destination']].forEach(([id, ou]) => {
          d[ou === 'départ' ? 'Adresse départ' : 'Adresse destination'] = val(id);
          d['Type ' + ou] = val(id + '-type');
          d['Pièces ' + ou] = val(id + '-pieces') || 'Non précisé';
          if (val(id + '-type') === 'Appartement') {
            d['Étage ' + ou] = val(id + '-etage');
            d['Ascenseur ' + ou] = val(id + '-asc') || 'Non précisé';
          }
        });
      }
      d['Date souhaitée'] = val('f-date') || '—';
      d['Heure'] = val('f-heure') || 'Flexible';
      d['Notes'] = val('f-notes') || '—';
      const estime = estimation();
      if (estime) d['Estimation indicative'] = estime;
      return d;
    };
    const fini = () => {
      f.hidden = true;
      done.hidden = false;
      done.focus({ preventScroll: true });
      const top = done.getBoundingClientRect().top;
      if (top < navH() || top > innerHeight * 0.6) scrollTo({ top: scrollY + top - navH() - 80, behavior: smooth() });
    };
    // La copie pour « Vos demandes » de l'espace client : sendBeacon, sinon (refusé ou absent) un fetch qui survit à la
    // page. Elle ne bloque jamais la demande.
    const copier = d => {
      const url = f.dataset.copie;
      if (!url) return;
      try {
        const corps = JSON.stringify(Object.assign({ c: f.dataset.client || 'mobilo' }, d));
        if (navigator.sendBeacon && navigator.sendBeacon(url, corps)) return;
        fetch(url, { method: 'POST', body: corps, keepalive: true, mode: 'no-cors', credentials: 'omit' }).catch(() => {});
      } catch (_) {}
    };
    // Formspree répond d'habitude en une ou deux secondes. Après 20 s sans réponse, on arrête d'attendre : la demande est
    // peut-être partie, donc on ne dit pas « échec » (un 2e envoi ferait un doublon) mais d'appeler Mobilo avant de renvoyer.
    const DELAI_ENVOI = 20000;
    const envoyer = async () => {
      const url = f.dataset.envoi;
      const piege = $('[data-piege]', f);
      if (!url || (piege && piege.value)) { fini(); return; }
      const d = demande();
      occupe = true;
      next.setAttribute('aria-busy', 'true');
      back.disabled = true;
      fail.hidden = true;
      if (incertain) incertain.hidden = true;
      libelles();
      const arret = typeof AbortController === 'function' ? new AbortController() : null;
      const minuterie = arret ? setTimeout(() => arret.abort(), DELAI_ENVOI) : 0;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(d),
          signal: arret ? arret.signal : undefined
        });
        if (!res.ok) throw new Error('envoi');
        try { if (window.gtag) window.gtag('event', 'generate_lead', { form_name: 'soumission', transport_type: 'beacon' }); } catch (_) {}
        copier(d);
        fini();
      } catch (err) {
        if (err && err.name === 'AbortError' && incertain) incertain.hidden = false;
        else fail.hidden = false;
      } finally {
        clearTimeout(minuterie);
        occupe = false;
        next.removeAttribute('aria-busy');
        back.disabled = false;
        libelles();
      }
    };
    f.addEventListener('input', e => {
      const el = e.target;
      if (el.getAttribute && el.getAttribute('aria-invalid') === 'true' && check(el)) setErr(el, false);
    });
    f.addEventListener('change', e => {
      if (e.target.name === 'Service') {
        setGroups();
        choice.setAttribute('aria-invalid', 'false');
        $('#err-service', f).hidden = true;
        montrerEstimation();
      }
    });
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (occupe || !validate(s)) return;
      if (s < 2) { show(s + 1, true); return; }
      // juste avant l'envoi, les étapes d'avant sont relues : le service a pu changer depuis (bouton de l'estimateur)
      const aRevoir = [0, 1].find(n => !valide(n));
      if (aRevoir !== undefined) { show(aRevoir, true); validate(aRevoir); return; }
      envoyer();
    });
    back.addEventListener('click', () => show(Math.max(0, s - 1), true));
    again.addEventListener('click', () => {
      const garde = f.dataset.service;
      f.reset();
      if (garde) { const r = $('input[name="Service"][data-code="' + garde + '"]', f); if (r) r.checked = true; }
      $$('[aria-invalid]', f).forEach(el => el.setAttribute('aria-invalid', 'false'));
      $$('.err', f).forEach(e => { e.hidden = true; });
      setGroups();
      majLogements();
      lie = false;
      montrerEstimation();
      done.hidden = true;
      f.hidden = false;
      show(0, true);
    });
    // le bouton « Obtenir mon vrai devis » de l'estimateur : le bon service est choisi et l'estimation est jointe
    document.addEventListener('mobilo-estimation', e => {
      if (!done.hidden) again.click();
      const code = e.detail && e.detail.code;
      const r = code ? $('input[name="Service"][data-code="' + code + '"]', f) : null;
      if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
      lie = true;
      montrerEstimation();
    });
    const retirer = $('[data-estimation-retirer]', f);
    if (retirer) retirer.addEventListener('click', () => {
      lie = false;
      montrerEstimation();
      const r = $('input[name="Service"]:checked', f);
      if (r) r.focus();
    });
    if (Estimation) Estimation.suivre(montrerEstimation);
    if (dateEl) { dateMin(); dateEl.addEventListener('focus', dateMin); }
    Lang.suivre(libelles);
    setGroups();
    majLogements();
    show(0, false);
  }

  /* ---------- Le camion du logo ----------
     Au bout des mots du titre, il a la taille du logo. Dès qu’on descend, ses quatre traits s’allongent derrière lui
     pendant qu’il prend de la vitesse, puis il sort par la droite et ses traits le suivent. Revenu tout en haut de la
     page, un camion revient de derrière les mots. Moins de mouvement : il reste au bout des mots. */
  (() => {
    let mk = $('.speed .mk');
    if (!mk) return;
    // Les quatre traits du logo : un seul tracé, dans le même SVG que la cabine, allongé de E unités vers la gauche
    // (E = 126 : le logo tel quel). Pour chacun : haut, bout du trait, fin de la partie mince, et son décalage à gauche.
    const TRAITS = [
      [7, 301.5, 295, 35.4, 238.5, 219, 17.1, 0],
      [46.1, 293.8, 287.4, 75, 225.4, 205.6, 56.4, 15.7],
      [85.9, 285.5, 279.2, 114.8, 211.2, 191.8, 96.1, 31.5],
      [125, 276.9, 270.4, 154.4, 198.2, 177.9, 135.8, 47.5]
    ];
    const n1 = v => Math.round(v * 10) / 10;
    let dejaE = -1;
    const tracer = largeur => {
      const p = $('.mk__traits', mk);
      if (!p || !(g.H > 1)) return;
      const E = n1(Math.max(0, largeur / (g.H / 155.4) - 252));
      if (E === dejaE && p.__mk === mk) return;
      dejaE = E; p.__mk = mk;
      p.setAttribute('d', TRAITS.map(([y0, a, b, y1, c, e, y2, dec]) => {
        const x0 = n1(Math.min(175, 175 - E + dec));
        return 'M' + n1(x0 + Math.min(2.3, 175 - x0)) + ' ' + y0 + 'H' + a + 'L' + b + ' ' + y1 + 'H' + c + 'L' + e + ' ' + y2 + 'H' + x0 + 'Z';
      }).join(''));
    };
    let etat = 'la';                 // la, depart, parti, retour
    let raf = 0, t0 = 0, duree = 1, attend = false;
    const g = { A: 0, W0: 0, C: 0, H: 1, bord: 0, fin: 0 };
    const mesurer = () => {
      const sp = mk.parentElement;
      const r = sp.getBoundingClientRect();
      const hero = mk.closest('.hero');
      g.H = mk.getBoundingClientRect().height || 1;
      const u = g.H / 155.4;          // une unité du dessin du logo
      g.A = r.width;                  // la place au bout des mots
      g.W0 = Math.min(g.A, 378 * u);  // le camion et ses traits, comme dans le logo
      g.C = 252 * u;                  // le camion seul
      g.bord = (hero ? hero.getBoundingClientRect().right : innerWidth) - r.left;
      g.fin = g.bord + Math.max(g.A, g.C) + 4;   // l’avant du camion quand le bout de ses traits est sorti aussi
    };
    const poser = (x, long) => {
      mk.style.setProperty('--x', x.toFixed(1) + 'px');
      if (long == null) mk.style.removeProperty('--long');
      else mk.style.setProperty('--long', long.toFixed(1) + 'px');
      tracer(long == null ? g.W0 : long);
    };
    const repos = () => {
      if (etat === 'parti') poser(g.bord + 4, g.W0);
      else { mk.style.removeProperty('--x'); mk.style.removeProperty('--long'); tracer(g.W0); }
    };
    const image = now => {
      raf = 0;
      if (!t0) t0 = now;
      const f = Math.min((now - t0) / duree, 1);
      if (etat === 'depart') {
        // il part arrêté et accélère ; les traits restent accrochés aux mots jusqu’à prendre toute la ligne
        const avant = g.W0 + (g.fin - g.W0) * f * f;
        const queue = Math.max(0, avant - g.A);
        poser(queue, avant - queue);
      } else {
        poser(-(g.W0 + 6) * Math.pow(1 - f, 3), null);
      }
      if (f < 1) { raf = requestAnimationFrame(image); return; }
      etat = etat === 'depart' ? 'parti' : 'la';
      repos();
      decider();
    };
    const lancer = e => {
      etat = e; t0 = 0;
      mesurer();
      duree = e === 'depart' ? clamp(Math.sqrt(2 * (g.fin - g.W0) / (40 * g.H)), .7, 1.25) * 1000 : 950;
      raf = requestAnimationFrame(image);
    };
    // l’arrivée du chargement de la page (une animation CSS) se termine d’abord ; une animation finie qui garde son
    // dernier état reste dans getAnimations() : seules celles qui jouent encore comptent
    const enCours = () => (mk.getAnimations ? mk.getAnimations() : []).filter(a => a.playState === 'running' || a.playState === 'pending');
    function decider() {
      if (raf || attend || reduce.matches) return;
      const bas = scrollY > 6;
      if (bas && etat === 'la') {
        const anims = enCours();
        if (anims.length) {
          attend = true;
          Promise.all(anims.map(a => a.finished.catch(() => {}))).then(() => setTimeout(() => { attend = false; decider(); }, 0));
          return;
        }
        lancer('depart');
      } else if (scrollY <= 2 && etat === 'parti') lancer('retour');
    }
    const arreter = () => { if (raf) cancelAnimationFrame(raf); raf = 0; if (etat === 'depart') etat = 'parti'; if (etat === 'retour') etat = 'la'; };
    mesurer();
    if (scrollY > 6 && !reduce.matches) { etat = 'parti'; mk.style.animation = 'none'; }
    repos();
    addEventListener('scroll', decider, { passive: true });
    addEventListener('resize', () => { if (!raf) { mesurer(); repos(); } });
    Lang.suivre(() => {
      arreter();
      mk = $('.speed .mk');
      if (!mk) return;
      mesurer();
      if (etat === 'parti') mk.style.animation = 'none';
      repos();
      decider();
    });
    const moins = () => {
      arreter();
      if (reduce.matches) { etat = 'la'; repos(); } else decider();
    };
    if (reduce.addEventListener) reduce.addEventListener('change', moins);
  })();

  /* ---------- Le logo au survol ----------
     Le camion du logo sort à droite et revient par la gauche, une fois par survol et jusqu'au bout.
     Sur un écran tactile, il le fait une seule fois par visite, peu après l'arrivée. */
  const logos = $$('svg.logo');
  const jouerLogo = svg => {
    if (!svg || reduce.matches || svg.__joue) return;
    svg.__joue = true;
    svg.classList.remove('is-joue');
    void svg.getBoundingClientRect();
    svg.classList.add('is-joue');
    setTimeout(() => { svg.classList.remove('is-joue'); svg.__joue = false; }, 1250);
  };
  logos.forEach(svg => {
    const a = svg.closest('a');
    if (!a) return;
    a.addEventListener('pointerenter', () => jouerLogo(svg));
    a.addEventListener('focus', () => { let v = true; try { v = a.matches(':focus-visible'); } catch (_) {} if (v) jouerLogo(svg); });
  });
  if (logos.length && matchMedia('(hover: none)').matches) {
    let vu = false;
    try { vu = sessionStorage.getItem('mobilo-logo') === '1'; sessionStorage.setItem('mobilo-logo', '1'); } catch (_) {}
    if (!vu) setTimeout(() => jouerLogo(logos[0]), 1600);
  }

  /* ---------- Le carton du clavardage ----------
     Le clavardage de l'Agence UIO (chatbot.js, partagé par ses clients) ajoute son bouton #uio-btn. Le site garde ce
     bouton et tout ce qu'il fait (ouvrir, fermer, clavier) et ne change que son habit : un carton de déménagement Mobilo
     bien fermé, rangé dans le coin. Quand on appuie dessus, il s'ouvre d'un coup et la petite bulle de discussion en sort ;
     quand la fenêtre se ferme, la bulle rentre et le carton se referme. De temps en temps, il se secoue un peu (ses rabats
     se soulèvent, comme poussés de l'intérieur) ; il se secoue aussi juste avant de parler (à son arrivée, puis une fois
     près du formulaire). Sous la souris, ses rabats se soulèvent un peu.
     Ses 26 poses sont des images faites d'avance (img/carton-clavardage.webp, une bande de 26 cases de 240 px ; source et
     rendu dans _src/carton/) : aucune 3D dans la page. Sans clavardage (bloqué, serveur muet) ou sans l'image, rien ne
     change. Moins de mouvement : ni secousse ni transition, fermé ou ouvert. */
  const Carton = (() => {
    const MOTS = {
      fr: { ouvrir: 'Clavarder avec Mobilo', fermer: 'Fermer le clavardage', salut: 'Une question\u202F? Écrivez-moi ici, je réponds tout de suite.', devis: 'Besoin d’aide pour votre devis\u202F? Demandez-moi.' },
      en: { ouvrir: 'Chat with Mobilo', fermer: 'Close chat', salut: 'Got a question? Write to me here, I answer right away.', devis: 'Need help with your quote? Just ask me.' }
    };
    const mot = k => MOTS[Lang.cur === 'en' ? 'en' : 'fr'][k];
    const IMAGE = BASE + 'img/carton-clavardage.webp', CASES = 26;
    // les poses : 0 fermé ; 1 à 4 « toc » (les rabats se soulèvent un peu) ; 5 à 22 il s'ouvre d'un coup (les rabats, puis
    // la bulle sort et rebondit) ; 22 ouvert ; 23 à 25 les trois points de la bulle écrivent.
    const FERME = 0, TOC = 4, OUVERT = 22, ECRIT = [23, 24, 25];
    const PAS_OUVRE = 26, PAS_FERME = 34, PAS_TOC = 45, SECOUSSE = 720;    // ms par case ; durée de la secousse
    const toc = i => i >= FERME && i <= TOC;
    // les cases à montrer, dans l'ordre, pour aller de « de » à « a » (sans « de », avec « a ») : les « toc » font une
    // petite branche à côté du fermé ; depuis un « toc », l'ouverture part tout de suite
    const chemin = (de, a) => {
      if (de > OUVERT) de = OUVERT;
      const p = [];
      if (de < 0 || de === a) { if (de !== a) p.push(a); return p; }
      const pas = (x, y) => { const s = y > x ? 1 : -1; for (let k = x + s; s > 0 ? k <= y : k >= y; k += s) p.push(k); };
      if (toc(a)) {
        if (toc(de)) pas(de, a);
        else { pas(de, TOC + 1); p.push(FERME); pas(FERME, a); }
      } else if (toc(de)) {
        pas(TOC, a);
      } else pas(de, a);
      return p;
    };
    const memoire = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (_) {} return null; };
    let btn = null, image = null, bulle = null, bulleT = 0, cas = -1, marche = 0, ecritT = 0, tocT = 0, secoueT = 0, planT = 0, secousses = 0, survol = false;
    const ouvert = () => !!btn && btn.getAttribute('aria-expanded') === 'true';
    const pret = () => !!btn && !btn.classList.contains('ct-attend');
    const etiquette = () => { if (btn) btn.setAttribute('aria-label', mot(ouvert() ? 'fermer' : 'ouvrir')); };
    const montrer = i => { if (i === cas) return; cas = i; image.style.backgroundPosition = (i * 100 / (CASES - 1)).toFixed(4) + '% 0'; };
    const pose = () => ouvert() ? OUVERT : FERME;
    const arreter = () => { cancelAnimationFrame(marche); marche = 0; clearTimeout(ecritT); ecritT = 0; clearTimeout(tocT); tocT = 0; };
    // d'une pose à une autre, une case toutes les « pas » ms (moins de mouvement : tout de suite) ; s'il a changé d'idée
    // en chemin (la fenêtre s'est ouverte ou fermée entre-temps), il continue vers la bonne pose
    const aller = (fin, puis, pas) => {
      arreter();
      if (!pas) pas = fin === OUVERT ? PAS_OUVRE : PAS_FERME;
      const p = chemin(cas, fin);
      const fini = () => {
        marche = 0;
        if (puis) puis();
        else if (pret() && (fin === FERME || fin === OUVERT) && fin !== pose()) aller(pose());
      };
      if (reduce.matches || document.hidden || p.length <= 1) { montrer(fin); fini(); return; }
      let t0 = 0;
      const etape = t => {
        if (!t0) t0 = t;
        const k = Math.min(p.length, 1 + Math.floor((t - t0) / pas));
        montrer(p[k - 1]);
        if (k < p.length) { marche = requestAnimationFrame(etape); return; }
        fini();
      };
      marche = requestAnimationFrame(etape);
    };
    // ouvert : les trois points de sa bulle « écrivent » (une petite vague, « fois » de suite)
    const ecrire3 = (fois = 1) => {
      if (reduce.matches || marche || ecritT || !pret() || cas !== OUVERT) return;
      const suite = [];
      for (let f = 0; f < fois; f++) suite.push(...ECRIT);
      let k = 0;
      const un = () => {
        ecritT = 0;
        if (marche || !ouvert() || (cas !== OUVERT && !ECRIT.includes(cas))) return;
        if (k < suite.length) { montrer(suite[k++]); ecritT = setTimeout(un, 115); return; }
        montrer(OUVERT);
      };
      un();
    };
    // la secousse : le carton bascule un peu d'un côté puis de l'autre (CSS) pendant que ses rabats se soulèvent
    const secouer = () => {
      if (reduce.matches || marche || !pret() || ouvert() || cas !== FERME) return false;
      btn.classList.remove('ct-secoue');
      void btn.offsetWidth;
      btn.classList.add('ct-secoue');
      clearTimeout(secoueT);
      secoueT = setTimeout(() => btn.classList.remove('ct-secoue'), SECOUSSE + 60);
      aller(TOC, () => { tocT = setTimeout(() => { tocT = 0; if (!ouvert() && cas === TOC) aller(survol ? 2 : FERME, null, PAS_TOC); }, 150); }, PAS_TOC);
      return true;
    };
    // de temps en temps pendant la visite : une première fois après 12 à 18 s, puis toutes les 25 à 45 s, puis plus
    // rarement (50 à 80 s après la 4e) ; jamais pendant le défilement, quand il parle ou quand la fenêtre est ouverte
    const planifier = ms => {
      clearTimeout(planT);
      planT = setTimeout(() => {
        if (reduce.matches) { planifier(30000); return; }       // moins de mouvement : jamais de secousse
        if (document.hidden || defileT || !pret() || ouvert() || btn.classList.contains('is-parle') || (bulle && bulle.classList.contains('is-vue')) || !secouer()) { planifier(4000); return; }
        secousses++;
        planifier(secousses < 4 ? 25000 + Math.random() * 20000 : 50000 + Math.random() * 30000);
      }, ms);
    };
    // Ses mots ne cachent jamais un bouton, un lien ni un champ de la page : un mot attend (15 s au plus) un arrêt du
    // défilement où la bulle tombe sur une place libre, et la bulle s'en va dès que la page bouge sous elle.
    const INTERACTIF = 'a[href],button,input,select,textarea,label,summary,[role="button"],[role="slider"],[role="tab"],[role="listbox"],[tabindex]:not([tabindex="-1"])';
    let envie = null, defileT = 0, bulleY = 0;
    const libre = () => {
      const q = bulle.getBoundingClientRect(), y0 = q.top - 6, h = q.height + 12;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
        const n = document.elementFromPoint(q.left + q.width * (i + 0.5) / 6, y0 + h * (j + 0.5) / 4);
        if (n && n !== bulle && !btn.contains(n) && n.closest(INTERACTIF)) return false;
      }
      return true;
    };
    const ecrire = cle => {
      if (!bulle) {
        bulle = document.createElement('div');
        bulle.className = 'ct-bulle';
        bulle.setAttribute('aria-hidden', 'true');
        bulle.addEventListener('click', () => { taire(); if (window.UIOChat && window.UIOChat.open) window.UIOChat.open(); else btn.click(); });
        document.body.appendChild(bulle);
      }
      bulle.__cle = cle;
      bulle.textContent = mot(cle);
    };
    const taire = () => { clearTimeout(bulleT); if (bulle) bulle.classList.remove('is-vue'); if (btn) btn.classList.remove('is-parle', 'is-dit'); };
    // téléphone : la bulle tomberait sur le bandeau des cookies ; elle parle une fois le choix fait
    const temoins = $('#temoins-choix'), etroit = matchMedia('(max-width: 759.98px)');
    const occupe = () => !pret() || ouvert() || defileT || root.classList.contains('adr-ouverte') || (temoins && !temoins.hidden && etroit.matches) || btn.classList.contains('is-parle') || (bulle && bulle.classList.contains('is-vue'));
    const tenter = () => {
      if (!envie || occupe()) return;
      if (Date.now() > envie.fin) { envie = null; return; }
      ecrire(envie.cle);
      if (!libre()) return;
      const e = envie;
      envie = null;
      btn.classList.add('is-parle');                    // il se secoue d'abord, puis sa bulle parle
      secouer();
      clearTimeout(bulleT);
      bulleT = setTimeout(() => {
        btn.classList.remove('is-parle');
        if (ouvert()) return;
        if (defileT || !libre()) { envie = e; return; }   // la page a bougé entre-temps : il attend encore
        btn.classList.add('is-dit');
        bulle.classList.add('is-vue');
        bulleY = scrollY;
        bulleT = setTimeout(taire, e.ms);
      }, reduce.matches ? 0 : 760);
    };
    const dire = (cle, ms) => { envie = { cle, ms, fin: Date.now() + 15000 }; tenter(); };
    const defile = () => {
      if (bulle && bulle.classList.contains('is-vue') && Math.abs(scrollY - bulleY) > 40) taire();
      clearTimeout(defileT);
      defileT = setTimeout(() => { defileT = 0; tenter(); }, 350);
    };
    // l'arrivée (une fois par visite) : le carton fermé apparaît au coin, se secoue, puis dit bonjour
    const arriver = () => {
      if (document.hidden) { document.addEventListener('visibilitychange', arriver, { once: true }); return; }
      btn.classList.remove('ct-attend');
      montrer(pose());
      planifier(14000 + Math.random() * 4000);
      if (ouvert() || reduce.matches || !btn.animate) { if (!ouvert()) setTimeout(() => dire('salut', 6500), 400); return; }
      btn.animate([{ opacity: 0, transform: 'translate3d(0,10px,0)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,.6,.28,1)' });
      setTimeout(() => dire('salut', 6500), 700);
    };
    const habiller = b => {
      if (b.__carton) return;
      b.__carton = true;
      const src = new URL(IMAGE, document.baseURI).href;
      const premiere = memoire('mobilo-carton') !== '1';
      memoire('mobilo-carton', '1');
      b.classList.add('ct-attend');                     // le rond du clavardage ne fait pas d'éclair avant le carton
      let fini = false;
      const renoncer = () => { if (fini) return; fini = true; b.classList.remove('ct-attend'); };
      setTimeout(renoncer, 10000);
      const img = new Image();
      img.src = src;
      (img.decode ? img.decode() : new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; })).then(() => {
        if (fini) return;
        fini = true;
        btn = b;
        root.classList.add('carton-chat');
        b.innerHTML = '<span class="ct" aria-hidden="true"></span>';
        image = $('.ct', b);
        image.style.backgroundImage = 'url("' + src + '")';
        image.style.backgroundSize = CASES * 100 + '% 100%';
        b.classList.toggle('is-ouvert', ouvert());
        root.classList.toggle('chat-ouvert', ouvert());
        etiquette();
        new MutationObserver(() => {
          const o = ouvert();
          if (o === b.classList.contains('is-ouvert')) return;
          b.classList.toggle('is-ouvert', o);
          root.classList.toggle('chat-ouvert', o);
          etiquette();
          if (o) { envie = null; taire(); memoire('mobilo-carton-ouvert', '1'); }
          b.classList.remove('ct-secoue');
          // ouvert : la bulle sort, puis ses points écrivent une fois ; fermé : la bulle rentre et le carton se referme
          if (pret()) aller(pose(), o ? () => { ecritT = setTimeout(() => { ecritT = 0; ecrire3(2); }, 220); } : null);
        }).observe(b, { attributes: true, attributeFilter: ['aria-expanded'] });
        Lang.suivre(() => { etiquette(); if (bulle && bulle.__cle) bulle.textContent = mot(bulle.__cle); });
        if (matchMedia('(hover: hover)').matches) {
          b.addEventListener('pointerenter', () => {
            survol = true;
            if (ouvert()) ecrire3(2);
            else if (!reduce.matches && !marche && cas === FERME) aller(2, () => { if (!survol && !ouvert() && cas === 2) aller(FERME, null, PAS_TOC); }, PAS_TOC);
          });
          b.addEventListener('pointerleave', () => {
            survol = false;
            if (!ouvert() && !tocT && !marche && toc(cas) && cas !== FERME) aller(FERME, null, PAS_TOC);
          });
        }
        addEventListener('scroll', defile, { passive: true });
        if (temoins) new MutationObserver(() => {
          if (!temoins.hidden || !envie) return;
          envie.fin = Date.now() + 15000;
          setTimeout(tenter, 2500);
        }).observe(temoins, { attributes: true, attributeFilter: ['hidden'] });
        // une seule arrivée par visite, et pas si la fenêtre était restée ouverte d'une page à l'autre ;
        // moins de mouvement : il est déjà là, et dit bonjour au même moment
        if (premiere && !ouvert() && !reduce.matches) setTimeout(arriver, 2600);
        else {
          b.classList.remove('ct-attend');
          montrer(pose());
          planifier(12000 + Math.random() * 6000);
          if (premiere && !ouvert()) setTimeout(() => dire('salut', 6500), 2600);
        }
        // près du formulaire : une seule fois par visite, si le clavardage n'a pas encore servi
        const form = $('.formbox');
        if (form && 'IntersectionObserver' in window) {
          const io = new IntersectionObserver(es => {
            if (!es.some(e => e.isIntersecting)) return;
            io.disconnect();
            if (memoire('mobilo-carton-devis') === '1' || memoire('mobilo-carton-ouvert') === '1') return;
            memoire('mobilo-carton-devis', '1');
            setTimeout(() => dire('devis', 5500), 900);
          }, { threshold: 0.35 });
          io.observe(form);
        }
      }).catch(renoncer);
    };
    const attendre = () => {
      const b = document.getElementById('uio-btn');
      if (b) return habiller(b);
      const mo = new MutationObserver(() => { const x = document.getElementById('uio-btn'); if (x) { mo.disconnect(); habiller(x); } });
      mo.observe(document.body, { childList: true });
      setTimeout(() => mo.disconnect(), 60000);
    };
    return { attendre };
  })();
  Carton.attendre();

  /* ---------- Apparitions au défilement ----------
     Tout passe du flou au net (« mise au point ») : les titres mot par mot, les photos et le reste par petits groupes.
     Ce qui est déjà à l'écran à l'arrivée est montré tel quel. Rien de caché sans ce script ni avec moins de mouvement. */
  const RV = [
    ['bloc', '.formbox, .est, .tarifs, .svc__spec, .end__actions, .end__contact'],
    ['photo', '.gallery > li, .svc__photo, .about__photo, .zmap__cadre'],
    ['liste', '.points > li, .facts > div, .review, .faq__item, .coord > li, .inclus > li, .pour > li, .duo__plus .checks > li, .tarifs-note > li'],
    ['titre', 'main .h2, main .svc__title, .gallery-head h3, .duo__plus h3, .end__title'],
    ['texte', 'main .lead, .about__text > p:not(.lead), .duo__intro > p:not(.lead), .duo__plus > p, .zones__loin, .rating, .gallery-cap, .svc__desc, .end__sub']
  ];
  const RV_HORS = '.hero, .nav, .menu, .callbar, .done, [hidden]';
  const RV_DUREE = { titre: 1300, texte: 1250, liste: 1250, bloc: 1250, photo: 1700 };
  const avant = (a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  // un titre est coupé en mots (<span class="rv-m"><span class="rv-mi">) le temps de l'apparition, puis remis tel quel ;
  // chaque mot a son rang (--w) : il se met au point 45 ms après le précédent
  const fendre = el => {
    el.__rvHTML = el.innerHTML;
    let n = 0;
    const textes = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) textes.push(w.currentNode);
    textes.forEach(tn => {
      if (!tn.nodeValue.trim()) return;
      const frag = document.createDocumentFragment();
      tn.nodeValue.split(/([ \t\n]+)/).forEach(p => {
        if (!p) return;
        if (/^[ \t\n]+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
        const m = document.createElement('span');
        const i = document.createElement('span');
        m.className = 'rv-m'; i.className = 'rv-mi'; i.textContent = p;
        m.style.setProperty('--w', Math.min(n++, 16));
        m.appendChild(i); frag.appendChild(m);
      });
      tn.parentNode.replaceChild(frag, tn);
    });
    el.__rvN = Math.min(n, 17);
  };
  const rvFinir = el => {
    el.classList.add('rv-ok', 'rv-fin');
    if (el.__rvHTML !== undefined) {
      if (el.querySelector('.rv-m')) el.innerHTML = el.__rvHTML;
      if (typeof el.__fr === 'string' && el.__fr.indexOf('rv-m') > -1) el.__fr = el.__rvHTML;
      delete el.__rvHTML;
    }
  };
  if (!reduce.matches && 'IntersectionObserver' in window) {
    const vitrine = el => !!el.closest('.svc.is-show');
    RV.forEach(([role, sel]) => $$(sel).forEach(el => {
      if (!el.dataset.rv && !el.closest(RV_HORS) && !vitrine(el)) el.dataset.rv = role;
    }));
    // jamais une cible dans une autre : la plus grande gagne
    $$('[data-rv]').sort(avant).forEach(el => { if (el.parentElement && el.parentElement.closest('[data-rv]')) el.removeAttribute('data-rv'); });
    const cibles = $$('[data-rv]');
    cibles.forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) el.classList.add('rv-ok', 'rv-fin');
      else if (el.dataset.rv === 'titre') fendre(el);
    });
    root.classList.add('rv');
    const ouvrir = lot => {
      lot.sort(avant);
      // dans une rangée qui défile (copiée avant et après), l'ordre est celui de l'écran : de gauche à droite
      const places = [], avis = [];
      lot.forEach((el, i) => { if (el.closest('.avis__scroller, .defile')) { places.push(i); avis.push(el); } });
      if (avis.length > 1) {
        const g = new Map(avis.map(el => { const r = el.getBoundingClientRect(); return [el, (r.right <= 0 || r.left >= innerWidth ? 1e9 : 0) + r.left]; }));
        avis.sort((a, b) => g.get(a) - g.get(b)).forEach((el, k) => { lot[places[k]] = el; });
      }
      lot.forEach((el, k) => el.style.setProperty('--rv-d', Math.min(k, 6) * 80 + 'ms'));
      void document.body.offsetWidth;
      lot.forEach((el, k) => {
        el.classList.add('rv-ok');
        // un titre dure le temps de son dernier mot
        const t = RV_DUREE[el.dataset.rv] + (el.dataset.rv === 'titre' ? (el.__rvN || 0) * 45 : 0);
        el.__rvT = setTimeout(() => rvFinir(el), Math.min(k, 6) * 80 + t + 150);
      });
    };
    // une rangée qui défile de côté (avis, galerie au téléphone) s'ouvre en entier dès qu'elle arrive :
    // ce qui est encore hors de l'écran est prêt quand on la fait glisser
    const rangee = el => {
      const r = el.closest('.avis__scroller, .defile, .gallery');
      return r && r.scrollWidth > r.clientWidth + 4 ? r : null;
    };
    const rvIO = new IntersectionObserver(es => {
      const lot = es.filter(e => e.isIntersecting).map(e => e.target);
      lot.slice().forEach(el => {
        const r = rangee(el);
        if (r) $$('[data-rv]', r).forEach(x => { if (!x.classList.contains('rv-ok') && lot.indexOf(x) < 0) lot.push(x); });
      });
      lot.forEach(el => rvIO.unobserve(el));
      if (lot.length) ouvrir(lot);
    }, { rootMargin: '0px 0px -9% 0px', threshold: 0 });
    cibles.filter(el => !el.classList.contains('rv-ok')).forEach(el => rvIO.observe(el));
    // la vitrine des services s'allume selon la taille de l'écran : ses cibles sont alors montrées telles quelles
    const svcEl = $('.svc');
    if (svcEl && 'MutationObserver' in window) new MutationObserver(() => {
      if (svcEl.classList.contains('is-show')) $$('[data-rv]', svcEl).forEach(el => { rvIO.unobserve(el); rvFinir(el); });
    }).observe(svcEl, { attributes: true, attributeFilter: ['class'] });
    // une autre langue remplace le texte des titres : ceux encore coupés sont montrés tels quels
    Lang.suivre(() => $$('[data-rv]').forEach(el => { if (el.__rvHTML !== undefined) { rvIO.unobserve(el); clearTimeout(el.__rvT); rvFinir(el); } }));
  }
})();
