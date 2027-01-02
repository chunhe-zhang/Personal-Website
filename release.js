(() => {
  'use strict';
  const tag = document.getElementById('release-tag');
  const dialog = document.getElementById('changelog');
  const area = document.getElementById('release-area');
  const list = dialog.querySelector('ol');
  const status = document.getElementById('release-status');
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
      const response = await fetch('./releases.json', {cache:'no-cache'});
      if (!response.ok) throw Error();
      const history = await response.json();
      if (!history.length) throw Error();
      releases = history.reverse();
      const latest = releases[0].version;
      const choices = [...new Set(releases.flatMap(r => r.areas))].sort();
      for (const label of choices) area.add(new Option(label,label));
      area.disabled = false;
      tag.querySelector('span').textContent = latest;
      tag.setAttribute('aria-label', latest + ' · Open changelog');
      status.hidden = true;
      if (dialog.open) render();
    } catch {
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
    const url = new URL(location.href);
    url.searchParams.set('changelog','');
    history.pushState({releaseDialog:true},'',url);
    open();
  };
  area.onchange = render;
  // Only explicit dismissal changes history. A delayed native close event from
  // going Back must never pop the page again when the visitor goes Forward.
  function dismiss() {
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
  load();
  if (requested()) open();
})();
