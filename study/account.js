import config from './config.js?v=2';
// A failed release lookup must never delay sign-in or the exercise editor.
if (!document.body.classList.contains('intro')) import('../release.js?v=3').catch(() => {});
export const ready = config ? import('./connect.js?v=9').then(m => m.start(config)).catch(() => {
  console.warn('Account service unavailable. Local study records are still accessible.');
  return null;
}) : Promise.resolve(null);
