/* Aperçu seulement, jamais sur le vrai site (construire.py --apercu le copie dans assets/).
   Une copie muette du clavardage de l'Agence UIO : mêmes éléments que chatbot.js (#uio-btn, #uio-box, #uio-close,
   window.UIOChat), même allure et même accueil que la fiche de Mobilo, pour voir le petit camion et la fenêtre.
   Rien ne part : une question reçoit une note qui dit que c'est un aperçu. */
(function () {
  'use strict';
  if (document.getElementById('uio-btn')) return;
  var T = {
    fr: {
      ouvrir: 'Ouvrir le chat', fermer: 'Fermer le chat', placeholder: 'Votre message…', envoyer: 'Envoyer', photo: 'Envoyer une photo', credit: 'Fait avec ',
      accueil: "Bonjour, je suis l'assistant de Mobilo. Je peux vous aider à estimer un prix ou répondre à vos questions sur nos services de déménagement, désencombrement ou livraison. Que puis-je faire pour vous ?",
      suggestions: ['💰 Combien coûte mon déménagement ?', '🗑️ Comment me débarrasser de vieux meubles ?', '📦 Pouvez-vous livrer un achat Marketplace/IKEA ?', '📍 Desservez-vous ma région ?'],
      note: 'Aperçu : sur le vrai site, l’assistant de Mobilo vous répond ici en quelques secondes.',
      notePhoto: 'Aperçu : sur le vrai site, vous pouvez envoyer une photo de vos objets pour une estimation.'
    },
    en: {
      ouvrir: 'Open chat', fermer: 'Close chat', placeholder: 'Your message…', envoyer: 'Send', photo: 'Send a photo', credit: 'Made with ',
      accueil: "Hello, I'm Mobilo's assistant. I can help you get a price estimate or answer questions about our moving, junk removal, or delivery services. What can I do for you?",
      suggestions: ['💰 How much does my move cost?', '🗑️ How do I get rid of old furniture?', '📦 Can you deliver a Marketplace/IKEA purchase?', '📍 Do you serve my area?'],
      note: 'Preview: on the real site, Mobilo’s assistant answers you here within seconds.',
      notePhoto: 'Preview: on the real site, you can send a photo of your items for an estimate.'
    }
  };
  var langue = function () { return /^en/i.test(document.documentElement.lang || '') ? 'en' : 'fr'; };
  var t = function (k) { return T[langue()][k]; };

  var css = [
    '#uio-btn,#uio-box{--uio-c:#3A7D44;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;}',
    '#uio-box *,#uio-btn *{box-sizing:border-box;}',
    '#uio-btn{position:fixed;bottom:24px;right:24px;width:56px;height:56px;border-radius:50%;background:var(--uio-c);border:none;cursor:pointer;box-shadow:0 4px 20px rgba(0,0,0,.2);z-index:2147483000;display:flex;align-items:center;justify-content:center;transition:transform .2s;}',
    '#uio-btn:hover{transform:scale(1.06);}',
    '#uio-btn:focus-visible,#uio-box button:focus-visible,#uio-box input:focus-visible{outline:2px solid var(--uio-c);outline-offset:2px;}',
    '#uio-box{position:fixed;bottom:92px;right:24px;width:360px;height:540px;max-height:calc(100vh - 120px);background:#fff;border-radius:16px;box-shadow:0 8px 40px rgba(0,0,0,.18);display:none;flex-direction:column;z-index:2147483000;overflow:hidden;color:#111;font-size:14px;line-height:1.45;text-align:left;}',
    '@media (max-width:480px){#uio-btn{bottom:16px;right:16px;width:52px;height:52px;}#uio-box{bottom:78px;right:10px;left:10px;width:auto;height:min(72vh,560px);border-radius:14px;}}',
    '#uio-head{background:var(--uio-c);padding:12px 12px 12px 16px;color:#fff;font-weight:600;font-size:15px;display:flex;align-items:center;gap:10px;}',
    '#uio-head span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '#uio-online{width:8px;height:8px;border-radius:50%;background:#5DCAA5;flex-shrink:0;}',
    '#uio-close{background:rgba(255,255,255,.18);border:none;color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:18px;line-height:1;}',
    '#uio-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain;}',
    '.uio-bubble{max-width:86%;padding:9px 13px;border-radius:12px;font-size:14px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word;}',
    '.uio-bot{background:#f1f0f0;color:#111;align-self:flex-start;border-bottom-left-radius:3px;}',
    '.uio-user{background:var(--uio-c);color:#fff;align-self:flex-end;border-bottom-right-radius:3px;}',
    '.uio-apercu{background:#FFF8E1;color:#5D4A00;}',
    '#uio-suggestions{display:flex;flex-direction:column;gap:6px;margin-top:2px;}',
    '.uio-sugg{background:transparent;border:1px solid var(--uio-c);color:var(--uio-c);border-radius:20px;padding:7px 14px;font-size:13px;cursor:pointer;text-align:left;transition:all .2s;font-family:inherit;}',
    '.uio-sugg:hover{background:var(--uio-c);color:#fff;}',
    '#uio-input-row{display:flex;gap:8px;padding:10px;border-top:1px solid #eee;align-items:center;}',
    '#uio-photo-btn{background:transparent;border:1px solid #ddd;border-radius:8px;width:38px;height:38px;flex-shrink:0;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#666;font-size:17px;padding:0;}',
    '#uio-photo-btn:hover{border-color:var(--uio-c);}',
    '#uio-input{flex:1;min-width:0;border:1px solid #ddd;border-radius:8px;padding:9px 12px;font-size:16px;outline:none;font-family:inherit;color:#111;background:#fff;}',
    '#uio-input:focus{border-color:var(--uio-c);}',
    '#uio-send{background:var(--uio-c);color:#fff;border:none;border-radius:8px;padding:9px 14px;cursor:pointer;font-size:14px;font-family:inherit;}',
    '#uio-credit{text-align:center;font-size:10px;padding:2px 0 6px;color:#bbb;}',
    '#uio-credit a{color:#bbb;text-decoration:none;}',
    '@media (prefers-reduced-motion:reduce){#uio-btn{transition:none}}'
  ].join('\n');
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var el = function (tag, attrs, texte) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (texte != null) n.textContent = texte;
    return n;
  };
  var btn = el('button', { id: 'uio-btn', type: 'button', 'aria-label': t('ouvrir'), 'aria-expanded': 'false' });
  btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
  var box = el('div', { id: 'uio-box', role: 'dialog', 'aria-label': 'Assistant Mobilo' });
  var head = el('div', { id: 'uio-head' });
  head.appendChild(el('div', { id: 'uio-online', 'aria-hidden': 'true' }));
  head.appendChild(el('span', null, 'Assistant Mobilo'));
  var fermerBtn = el('button', { id: 'uio-close', type: 'button', 'aria-label': t('fermer') }, '×');
  head.appendChild(fermerBtn);
  var msgs = el('div', { id: 'uio-msgs', role: 'log', 'aria-live': 'polite' });
  var rangee = el('div', { id: 'uio-input-row' });
  var photoBtn = el('button', { id: 'uio-photo-btn', type: 'button', title: t('photo'), 'aria-label': t('photo') }, '📷');
  var input = el('input', { id: 'uio-input', type: 'text', autocomplete: 'off', maxlength: '1500', placeholder: t('placeholder'), 'aria-label': t('placeholder') });
  var envoyer = el('button', { id: 'uio-send', type: 'button' }, t('envoyer'));
  rangee.appendChild(photoBtn); rangee.appendChild(input); rangee.appendChild(envoyer);
  var credit = el('div', { id: 'uio-credit' }, t('credit'));
  var lien = el('a', { href: 'https://agenceuio.ca', target: '_blank', rel: 'noopener' }, 'Agence UIO');
  credit.appendChild(lien);
  box.appendChild(head); box.appendChild(msgs); box.appendChild(rangee); box.appendChild(credit);
  document.body.appendChild(btn);
  document.body.appendChild(box);

  var CLE = 'uio_chat_apercu';
  var commence = false;
  var bulle = function (texte, role) {
    var d = el('div', { 'class': 'uio-bubble ' + (role === 'user' ? 'uio-user' : role === 'apercu' ? 'uio-bot uio-apercu' : 'uio-bot') }, texte);
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  };
  var accueil = function () {
    bulle(t('accueil'), 'bot');
    var s = el('div', { id: 'uio-suggestions' });
    t('suggestions').forEach(function (q) {
      var b = el('button', { type: 'button', 'class': 'uio-sugg' }, q);
      b.onclick = function () { s.remove(); demander(q); };
      s.appendChild(b);
    });
    msgs.appendChild(s);
  };
  var demander = function (q) {
    if (!q) return;
    bulle(q, 'user');
    input.value = '';
    setTimeout(function () { bulle(t('note'), 'apercu'); }, 450);
  };
  var garder = function () { try { sessionStorage.setItem(CLE, box.style.display === 'flex' ? '1' : '0'); } catch (e) {} };
  var ouvrir = function (focus) {
    input.placeholder = t('placeholder'); input.setAttribute('aria-label', t('placeholder'));
    envoyer.textContent = t('envoyer');
    box.style.display = 'flex';
    btn.setAttribute('aria-expanded', 'true');
    if (!commence) { commence = true; accueil(); }
    if (focus !== false) setTimeout(function () { input.focus(); }, 50);
    garder();
  };
  var fermer = function () {
    box.style.display = 'none';
    btn.setAttribute('aria-expanded', 'false');
    garder();
  };
  btn.onclick = function () { box.style.display === 'flex' ? fermer() : ouvrir(); };
  fermerBtn.onclick = function () { fermer(); btn.focus(); };
  box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { fermer(); btn.focus(); } });
  envoyer.onclick = function () { demander(input.value.trim()); };
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') demander(input.value.trim()); });
  photoBtn.onclick = function () { bulle(t('notePhoto'), 'apercu'); };
  try { if (sessionStorage.getItem(CLE) === '1') ouvrir(false); } catch (e) {}
  window.UIOChat = { open: ouvrir, close: fermer, toggle: function () { box.style.display === 'flex' ? fermer() : ouvrir(); } };
})();
