/* Page-to-page motion: fade the page out the same way it fades in, then follow the link. */
(() => {
  const instant = matchMedia("(max-width:700px), (hover:none), (pointer:coarse), (prefers-reduced-motion:reduce)");
  // Keep third-party font requests off the mobile browsing path.
  const desktop = matchMedia("(min-width:701px) and (hover:hover) and (pointer:fine)");
  function loadNavFont() {
    if (!desktop.matches) return;
    const font = document.createElement("link");
    font.rel = "stylesheet";
    font.href = "https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700&display=swap";
    document.head.appendChild(font);
    desktop.removeEventListener("change", loadNavFont);
  }
  desktop.addEventListener("change", loadNavFont);
  loadNavFont();
  // new-tab links: a bloom of the page colour from the click point while the browser opens the tab (this page stays in place)
  function launch(a, e) {
    const veil = document.createElement("div");
    veil.className = "launch-veil";
    veil.style.setProperty("--x", (e.clientX || innerWidth / 2) + "px");
    veil.style.setProperty("--y", (e.clientY || innerHeight / 2) + "px");
    document.body.appendChild(veil);
    const target = a.closest(".company-card, .project-card, .contact-item") || a;
    target.classList.add("is-launching");
    setTimeout(() => { veil.remove(); target.classList.remove("is-launching"); }, 1250);
  }
  // hold ~0.95s on the colour bloom, then open the new tab (this page never navigates)
  function openLater(a) {
    setTimeout(() => {
      const w = window.open(a.href, "_blank");
      if (w) { try { w.opener = null; } catch (_) {} }
    }, 950);
  }
  document.addEventListener("click", (e) => {
    if (instant.matches || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.hasAttribute("download")) return;
    if (a.target === "_blank") { // play the effect, pause, then open a new tab; this page stays put
      if (/^(mailto|tel):/i.test(a.href)) return;
      // Keep practice and explorer launches inside the browser’s user gesture.
      if (a.matches(".company-card .view-detail")) { launch(a, e); return; }
      e.preventDefault(); if (a.dataset.busy) return; a.dataset.busy = 1;
      launch(a, e); openLater(a);
      setTimeout(() => { delete a.dataset.busy; }, 1300);
      return;
    }
    let u; try { u = new URL(a.href, location.href); } catch (_) { return; }
    if (u.origin !== location.origin || u.pathname === location.pathname) return;
    if (!/(\.html|\/)$/.test(u.pathname)) return;
    e.preventDefault();
    document.documentElement.classList.add("is-leaving");
    setTimeout(() => { location.href = a.href; }, 230);
  });
  addEventListener("pageshow", (e) => { if (e.persisted) document.documentElement.classList.remove("is-leaving"); });
})();

// The account menu is optional. Navigation works independently.
import('./study/account.js?v=7').catch(() => {});
