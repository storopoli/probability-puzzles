// The one script every page loads. It imports the module the page names in
// <html data-entry>, calls its start(), and registers the service worker.
// This is the only file that looks at the document when it is loaded.

export async function boot(document, window) {
  // Addresses here are relative to this file, so they hold on every page.
  const { entry } = document.documentElement.dataset;
  const { start } = await import(new URL(entry, import.meta.url));
  start(document, window);
  // Offline reading is a bonus: the page works without it.
  const worker = new URL("../sw.js", import.meta.url);
  window.navigator.serviceWorker?.register(worker).catch(() => {});
}

if (typeof document !== "undefined") boot(document, window);
