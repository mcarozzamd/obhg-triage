// Run the older browser checks as the INSTALLED app (home-screen / standalone), which is where board links import.
// In a plain browser tab the board now shows the "Copy this link, then open your OB OnCall app and tap Import" banner instead of importing.
// Use: NODE_OPTIONS="--require ./tests/_standalone_preload.cjs" BASE=http://127.0.0.1:8931/ node tests/<name>_browser.js
const {chromium} = require('playwright-core');
const launch = chromium.launch.bind(chromium);
chromium.launch = async (...a) => {
  const b = await launch(...a);
  const nc = b.newContext.bind(b);
  b.newContext = async (...x) => {
    const ctx = await nc(...x);
    await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'standalone', {get: () => true}); } catch (e) {} });
    return ctx;
  };
  return b;
};
