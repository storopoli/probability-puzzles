// GitHub Pages shows 404.html at whatever address was missing, so a relative
// link home depends on how deep that address was. This file's own address
// does not. The page is written in English; under pt/ it turns Portuguese,
// with the words that each element has in data-pt.

export function start(document, window) {
  const home = new URL("./", import.meta.url).href;
  const portuguese = new URL("./pt/", import.meta.url).href;
  const isPortuguese = window.location.href.startsWith(portuguese);
  const [current, other] = document.querySelector(".languages").children;
  other.href = isPortuguese ? home : portuguese;
  document.getElementById("home").href = isPortuguese ? portuguese : home;
  if (!isPortuguese) return;

  document.documentElement.lang = "pt-BR";
  // English stays the first name on the button, now as the link to the other
  // language: styles.css tells from that which flag to light.
  [current.textContent, other.textContent] = [other.textContent, current.textContent];
  [current.lang, other.lang] = [other.lang, current.lang];
  other.hreflang = other.lang;
  other.parentElement.prepend(other);
  for (const element of document.querySelectorAll("[data-pt]")) element.textContent = element.dataset.pt;
  document.title = document.querySelector("h1").textContent;
}
