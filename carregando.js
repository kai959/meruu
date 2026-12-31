(() => {
  const css = document.createElement("style");
  css.textContent = `#carregando{position:fixed;inset:0;z-index:99999;display:flex;gap:12px;align-items:center;justify-content:center;background:#000000;animation:surgir .15s .25s both}
  @keyframes surgir{from{opacity:0}}
  #carregando i{width:14px;height:14px;border-radius:50%;background:#8b5cf6;animation:bolinha 1.05s infinite ease-in-out}
  #carregando i:nth-child(2){animation-delay:.18s}#carregando i:nth-child(3){animation-delay:.36s}
  @keyframes bolinha{0%,60%,100%{transform:scale(.6)}30%{transform:scale(1.4)}}`;
  const tela = document.createElement("div");
  tela.id = "carregando";
  tela.innerHTML = "<i></i><i></i><i></i>";
  document.head.append(css);
  document.body.prepend(tela);
  const sumir = () => tela.remove();
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", sumir);
  else sumir();
  setTimeout(sumir, 4000);
  addEventListener("pageshow", e => { if (e.persisted) tela.remove(); });
})();


// Camada de app: aviso próprio, imagens leves e vibração curta
(() => {
  window.meruAviso = texto => {
    document.querySelector(".meru-toast")?.remove();
    const t = Object.assign(document.createElement("div"), { className: "meru-toast", textContent: texto });
    t.setAttribute("role", "status");
    document.body.append(t);
    setTimeout(() => t.remove(), 2800);
  };
  const leve = img => { img.decoding = "async"; if (!img.hasAttribute("loading")) img.loading = "lazy"; };
  new MutationObserver(lista => {
    for (const m of lista) for (const n of m.addedNodes) {
      if (n.nodeName === "IMG") leve(n);
      else if (n.querySelectorAll) n.querySelectorAll("img").forEach(leve);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("click", e => {
    if (e.target.closest(".nav-button, .like-button")) navigator.vibrate?.(8);
  }, { passive: true });
  document.addEventListener("contextmenu", e => {
    if (!e.target.closest("input,textarea,[contenteditable]")) e.preventDefault();
  });
})();
