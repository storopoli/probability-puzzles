// GitHub Pages shows 404.html at whatever address was missing, so a relative
// link home depends on how deep that address was. This file's own address
// does not.

export function start(document) {
  document.getElementById("home").href = new URL("./", import.meta.url).href;
}
