(() => {
  const css = document.createElement("style");
  css.textContent = `#carregando{position:fixed;inset:0;z-index:99999;display:flex;gap:12px;align-items:center;justify-content:center;background:#19191f}
  #carregando i{width:14px;height:14px;border-radius:50%;background:#8b5cf6;animation:bolinha 1.05s infinite ease-in-out}
  #carregando i:nth-child(2){animation-delay:.18s}#carregando i:nth-child(3){animation-delay:.36s}
  @keyframes bolinha{0%,60%,100%{transform:scale(.6)}30%{transform:scale(1.4)}}`;
  const tela = document.createElement("div");
  tela.id = "carregando";
  tela.innerHTML = "<i></i><i></i><i></i>";
  document.head.append(css);
  document.body.prepend(tela);
  const sumir = () => setTimeout(() => tela.remove(), 500);
  addEventListener("load", sumir);
  setTimeout(sumir, 6000);
  addEventListener("beforeunload", () => document.body.append(tela));
  addEventListener("pageshow", e => { if (e.persisted) tela.remove(); });
})();

