import config from './config.js';
export const ready = config ? import('./connect.js').then(m => m.start(config)).catch(() => {
  console.warn('Account service unavailable. Local study records are still accessible.');
  return null;
}) : Promise.resolve(null);
