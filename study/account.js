import config from './config.js?v=2';
export const ready = config ? import('./connect.js?v=3').then(m => m.start(config)).catch(() => {
  console.warn('Account service unavailable. Local study records are still accessible.');
  return null;
}) : Promise.resolve(null);
