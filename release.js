(() => {
  'use strict';
  // One ledger and dialog for every independent Pages deployment.
  const home = document.body.classList.contains('intro');
  const base = new URL('/Personal-Website/', location.href);
  const calendar = document.querySelector('#welcome + #app');
  const host = document.createElement('cz-version');
  const root = home ? document.body : host.attachShadow({mode:'open'});
  if (!home) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('release.css?v=2', base);
    root.append(css);
    const layout = document.createElement('style');
    layout.textContent = `
      @media(max-width:1050px) {
        :is(nav.top,#account-slot) .cz-profile:has(cz-version) {
          display:grid; grid-auto-flow:column; grid-template-rows:auto auto;
          grid-template-columns:auto auto; row-gap:0; justify-items:center;
        }
        :is(nav.top,#account-slot) .cz-profile:has(cz-version):has(.cz-edit-toggle) {grid-template-columns:auto auto auto}
        .cz-profile:has(cz-version) > button {grid-row:1}
        .cz-profile > cz-version {grid-row:2; grid-column:1/-1; justify-self:center}
      }
      @media(max-width:360px) {
        nav.top.modes .cz-profile:has(cz-version):has(.cz-edit-toggle) {
          display:flex; flex-basis:100%; justify-content:center; gap:8px; padding-block:4px;
        }
      }`;
    document.head.append(layout);
    const mount = () => {
      if (calendar) {
        host.setAttribute('calendar', '');
        const welcome = document.querySelector('#welcome');
        host.toggleAttribute('floating', !welcome.hidden);
        const slot = welcome.hidden ? document.querySelector('.version-slot') : welcome;
        if (host.parentNode !== slot) slot.append(host);
        return;
      }
      const toolbar = document.querySelector('.cz-profile');
      const target = toolbar || document.querySelector('#account-slot, header nav.top') || document.body;
      host.toggleAttribute('floating', target === document.body);
      host.toggleAttribute('compact', !!target.closest('nav.top, #account-slot'));
      if (target !== host.parentNode) {
        const modal = root.querySelector('dialog[open]');
        if (modal) {
          modal.addEventListener('close', mount, {once:true});
          return;
        }
        if (toolbar) target.prepend(host);
        else target.append(host);
      }
    };
    mount();
    if (calendar) {
      new MutationObserver(mount).observe(document.querySelector('#welcome'), {attributes:true, attributeFilter:['hidden']});
    } else if (!document.querySelector('.cz-profile')) {
      // Also work if the account service is slow or unavailable.
      const observer = new MutationObserver(() => {
        if (!document.querySelector('.cz-profile')) return;
        observer.disconnect();
        mount();
      });
      observer.observe(document.querySelector('#account-slot, header nav.top') || document.body, {childList:true});
    }
  }
  const markup = document.createElement('template');
  markup.innerHTML = `
  <button id="release-tag" type="button" aria-haspopup="dialog" aria-controls="changelog" title="Changelog" hidden>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
      <defs><linearGradient id="tag-ink" x1="0" x2="1" y1="0" y2="1"><stop stop-color="var(--a)"/><stop offset="1" stop-color="var(--b)"/></linearGradient></defs>
      <path d="M4.75 3H12l9 8.9a1.7 1.7 0 0 1 0 2.4l-6.7 6.7a1.7 1.7 0 0 1-2.4 0L3 12V4.75A1.75 1.75 0 0 1 4.75 3Z" stroke="url(#tag-ink)"/>
      <circle cx="7.8" cy="7.8" r="1.55" fill="currentColor"/>
    </svg>
    <span></span>
  </button>
  <dialog id="changelog" aria-labelledby="release-heading">
    <header>
      <h2 id="release-heading">Changelog</h2>
      <label>
        <select id="release-area" aria-label="Filter updates by area"><option value="">All areas</option></select>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      </label>
      <button type="button" autofocus aria-label="Close changelog">
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
      </button>
    </header>
    <div class="releases" tabindex="0" role="region" aria-label="Release history">
      <ol></ol>
      <p id="release-status" role="status">Loading updates…</p>
    </div>
  </dialog>`;
  root.append(markup.content);
  const tag = root.querySelector('#release-tag');
  const dialog = root.querySelector('#changelog');
  const area = root.querySelector('#release-area');
  const list = dialog.querySelector('ol');
  const status = root.querySelector('#release-status');
  const dates = new Intl.DateTimeFormat('en-US', {
    month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
  });
  let releases = [], loading = false;

  function add(root, name, value) {
    const node = document.createElement(name);
    if(value) node.textContent = value;
    root.append(node);
    return node;
  }
  function render() {
    const rows = document.createDocumentFragment();
    for (const release of releases) {
      if (area.value && !release.areas.includes(area.value)) continue;
      const row = add(rows, 'li');
      const meta = add(row, 'div');
      add(meta, 'strong', release.version);
      add(meta, 'time', dates.format(new Date(release.date))).dateTime = release.date;
      const details = add(row, 'div');
      add(details, 'h3', release.title);
      add(details, 'p', release.note);
    }
    list.replaceChildren(rows);
    list.parentElement.scrollTop = 0;
  }

  // A single public file, independent of the account service and browser storage.
  async function load() {
    if (loading) return;
    loading = true;
    area.disabled = true;
    try {
      const response = await fetch(new URL('releases.json', base), {cache:'no-cache'});
      if (!response.ok) throw Error();
      const history = await response.json();
      if (!history.length) throw Error();
      releases = history.reverse();
      const latest = releases[0].version;
      const choices = [...new Set(releases.flatMap(r => r.areas))].sort();
      const selected = area.value;
      area.length = 1;
      for (const label of choices) area.add(new Option(label,label));
      area.value = selected;
      area.disabled = false;
      tag.querySelector('span').textContent = latest;
      tag.setAttribute('aria-label', latest + ' · Open changelog');
      status.hidden = true;
      if (dialog.open) render();
    } catch {
      if (releases.length) return;
      status.hidden = false;
      status.textContent = 'Could not load updates. Check your connection and reopen the changelog.';
      tag.querySelector('span').textContent = 'Updates';
    } finally {
      loading = false;
      tag.hidden = false;
    }
  }

  const requested = () => new URLSearchParams(location.search).has('changelog');
  function open() {
    if (dialog.open) return;
    area.value = '';
    dialog.showModal();
    if (releases.length) render();
    else load();
  }
  tag.onclick = () => {
    if (!home) return open();
    const url = new URL(location.href);
    url.searchParams.set('changelog','');
    history.pushState({releaseDialog:true},'',url);
    open();
  };
  area.onchange = render;
  // Only explicit dismissal changes history. A delayed native close event from
  // going Back must never pop the page again when the visitor goes Forward.
  function dismiss() {
    if (!home && !requested()) return dialog.close();
    if (history.state?.releaseDialog) {
      history.back();
      return;
    }
    const url = new URL(location.href);
    url.searchParams.delete('changelog');
    history.replaceState(history.state,'',url);
    dialog.close();
  }
  dialog.querySelector('button').onclick = dismiss;
  dialog.oncancel = event => { event.preventDefault(); dismiss(); };
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right ||
        event.clientY < r.top || event.clientY > r.bottom) dismiss();
  };
  window.addEventListener('popstate', () => {
    if (requested()) open();
    else if (dialog.open) dialog.close();
  });
  // Keep the deck's global wheel, keyboard and swipe handlers off the dialog.
  for (const name of ['keydown','wheel','touchstart','touchmove','touchend','pointermove'])
    dialog.addEventListener(name, event => event.stopPropagation(), {passive:true});
  tag.onkeydown = event => { if(event.key === ' ') event.stopPropagation(); };
  window.addEventListener('pageshow', e => { if (e.persisted) load(); });
  load();
  if (requested()) open();
})();
