// Janelas que fecham arrastando a parte de cima para baixo, seguindo o dedo
(() => {
  const X = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const JANELAS = ".meru-tela, .comments-panel.sheet-open, #menu nav, #profile-menu, #contaTela form, .tc, .a-folha";
  const css = document.createElement("style");
  css.textContent = `
  html body .meru-tela{background:#121212!important}
  html body .x-fechar,html body #menu nav button.x-fechar{position:absolute;top:8px;right:10px;width:36px!important;height:36px;min-height:36px!important;margin:0!important;padding:0!important;display:grid;place-items:center;border:0;border-radius:50%;background:#2a2a2a;color:#fff;z-index:2}
  html body .x-fechar::before,html body .x-fechar::after,html body #menu nav button.x-fechar::before,html body #menu nav button.x-fechar::after{display:none}
  .meru-tela::before,#profile-menu::before{content:"";display:block;width:40px;height:4px;margin:0 auto 10px;border-radius:4px;background:#555}
  html body #menu nav{padding-top:14px}
  html body #menu nav button:not(.x-fechar):first-of-type,html body #menu nav .x-fechar+button{margin-top:34px}
  html body #profile-menu{top:auto;left:0;right:0;bottom:0;width:100%;box-sizing:border-box;padding:10px 14px calc(18px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:#121212;animation:sobe .25s ease-out}
  html body #profile-menu button:not(.x-fechar){margin-top:40px;background:#1c1c1c;text-align:center}
  html body #profile-menu button:not(.x-fechar)~button{margin-top:8px}
  @keyframes sobe{from{transform:translateY(100%)}}`;
  document.head.append(css);

  // trocar de conta, senha, e-mail e denúncias: sem botão, fecha arrastando ou tocando fora
  css.textContent += `
  #cancelarConta,.a-fechar{display:none!important}
  #contaTela form::before,.tc::before,.a-folha::before{content:"";display:block;flex:none;width:40px;height:4px;margin:0 auto 12px;border-radius:4px;background:#555}
  .tc-fundo,.a-fundo,#contaTela{backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);touch-action:none}
  .tc,.a-folha,#contaTela form{touch-action:pan-y;overscroll-behavior:contain}`;
  document.addEventListener("click", e => {
    if (e.target.matches(".a-fundo")) e.target.remove();
    else if (e.target.id === "contaTela") e.target.hidden = true;
  });

  const fechar = j => {
    if (j.matches("#contaTela form")) { j.parentElement.hidden = true; return; }
    if (j.matches(".tc, .a-folha")) { j.parentElement.remove(); return; }
    if (j._closeSheet) j._closeSheet();
    else if (j.matches("#menu nav")) j.parentElement.classList.remove("aberto");
    else if (j.id === "profile-menu") j.hidden = true;
    else j.remove();
  };

  // botão X nos menus do perfil
  document.querySelectorAll("#menu nav, #profile-menu").forEach(j => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "x-fechar";
    b.innerHTML = X;
    b.dataset.svgControlDone = "1";
    b.setAttribute("aria-label", "Fechar");
    b.onclick = () => fechar(j);
    j.append(b);
  });
  window.meruX = X;

  // fundo desfocado e travado enquanto houver janela aberta
  css.textContent += `
  #meru-veu{position:fixed;inset:0;background:#0007;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);touch-action:none;animation:veu .2s ease-out}
  html body .s-fundo,html body #menu{backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
  .s-fundo,#menu{touch-action:none}
  .s-folha,#menu nav{touch-action:pan-y}
  .meru-tela,.comments-panel,.comments-list,.s-folha,#menu nav{overscroll-behavior:contain}
  @keyframes veu{from{opacity:0}}`;
  const veu = document.createElement("div");
  veu.id = "meru-veu";
  let atual = null;
  veu.addEventListener("click", e => {
    e.stopPropagation();
    if (atual) fechar(atual);
  });
  for (const tipo of ["touchstart", "touchmove", "wheel"])
    veu.addEventListener(tipo, e => { e.stopPropagation(); if (tipo !== "touchstart") e.preventDefault(); }, { passive: false });
  const zDe = j => parseInt(getComputedStyle(j).zIndex) || 1;
  function revisar() {
    let topo = null;
    document.querySelectorAll(".meru-tela, .comments-panel.sheet-open, #profile-menu:not([hidden])").forEach(j => {
      if (!topo || zDe(j) >= zDe(topo)) topo = j;
    });
    atual = topo;
    if (!topo) return veu.remove();
    veu.style.zIndex = zDe(topo) - 1;
    if (veu.nextElementSibling !== topo) topo.before(veu);
  }
  new MutationObserver(revisar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });

  let toque = null;
  document.addEventListener("touchstart", e => {
    toque = null;
    const j = e.target.closest?.(JANELAS);
    if (!j || e.touches.length > 1 || e.target.closest("input,textarea")) return;
    const y = e.touches[0].clientY;
    if (y - j.getBoundingClientRect().top > 90 || j.scrollTop > 0) return;
    toque = { j, y, x: e.touches[0].clientX, dy: 0, t: e.timeStamp, arrastando: false };
  }, { capture: true, passive: true });

  document.addEventListener("touchmove", e => {
    if (!toque) return;
    const dy = e.touches[0].clientY - toque.y, dx = e.touches[0].clientX - toque.x;
    if (!toque.arrastando) {
      if (Math.hypot(dx, dy) < 6) return;
      if (dy <= 0 || Math.abs(dx) > dy) { toque = null; return; }
      toque.arrastando = true;
      toque.j.style.transition = "none";
    }
    e.preventDefault();
    toque.dy = Math.max(0, dy);
    toque.j.style.translate = "0 " + toque.dy + "px";
  }, { capture: true, passive: false });

  const soltar = e => {
    if (!toque?.arrastando) { toque = null; return; }
    const { j, dy, t } = toque;
    toque = null;
    // um arrasto curto (ou um puxão rápido) já fecha
    const sai = e.type === "touchend" && (dy > 70 || (dy > 30 && e.timeStamp - t < 250));
    j.style.transition = "translate .22s ease-out";
    j.style.translate = sai ? "0 " + j.offsetHeight + "px" : "0 0";
    setTimeout(() => {
      if (sai) fechar(j);
      j.style.transition = j.style.translate = "";
    }, 230);
  };
  document.addEventListener("touchend", soltar, true);
  document.addEventListener("touchcancel", soltar, true);
})();
