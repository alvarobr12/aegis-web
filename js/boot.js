"use strict";
(() => {
  const html = document.documentElement;
  let lang = "";
  try { lang = localStorage.getItem("aegis-lang") || ""; } catch { }
  if (lang !== "en" && lang !== "es") lang = (navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en";
  html.lang = lang;
  html.classList.add("js");
  if (lang === "es") html.classList.add("swap");
  setTimeout(() => { if (!window.AEGIS) html.classList.remove("js", "swap"); }, 4000);
})();
