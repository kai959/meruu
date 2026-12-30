(() => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: `
  .barra-toque{display:none}
  .tela-cheia .barra-toque{display:block;position:absolute;left:0;right:0;bottom:0;height:26px;z-index:4;padding:0;border:0;background:linear-gradient(#fff4,#fff4) bottom/100% 3px no-repeat;touch-action:none;transform:none!important}
  .tela-cheia .post-card .tc-progresso{height:4px;pointer-events:none;z-index:5}
  .tela-cheia .post-card.arrastando .tc-progresso{height:8px}
  video{-webkit-touch-callout:none;user-select:none}
  #selo-2x{position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:100000;padding:8px 16px;border-radius:999px;background:#000b;color:#fff;font:700 13px sans-serif;pointer-events:none}` }));

  // barra de progresso arrastável
  function montar() {
    document.querySelectorAll(".post-card > .tc-progresso").forEach(barra => {
      const card = barra.parentElement, video = card.querySelector("video");
      if (!video || card.querySelector(":scope > .barra-toque")) return;
      const toque = document.createElement("button");
      toque.type = "button";
      toque.className = "barra-toque";
      toque.setAttribute("aria-label", "Avançar ou voltar o vídeo");
      let ponto = null, tocava = false;
      const posicao = e => {
        const r = toque.getBoundingClientRect();
        ponto = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        barra.style.width = ponto * 100 + "%";
        if (video.duration) video.currentTime = ponto * video.duration;
      };
      toque.onpointerdown = e => {
        e.stopPropagation();
        tocava = !video.paused;
        video.pause();
        toque.setPointerCapture(e.pointerId);
        card.classList.add("arrastando");
        posicao(e);
      };
      toque.onpointermove = e => { if (ponto !== null) posicao(e); };
      toque.onpointerup = toque.onpointercancel = () => {
        if (ponto === null) return;
        ponto = null;
        card.classList.remove("arrastando");
        if (tocava) video.play().catch(() => {});
      };
      toque.onclick = e => e.stopPropagation();
      card.append(toque);
    });
  }
  new MutationObserver(montar).observe(document.body, { childList: true, subtree: true });

  // segurar no canto = 2x
  let espera, rapido = null, inicio, ignorarAte = 0;
  const soltar = () => {
    clearTimeout(espera);
    if (!rapido) return;
    rapido.playbackRate = 1;
    rapido = null;
    ignorarAte = Date.now() + 400;
    document.getElementById("selo-2x")?.remove();
  };
  document.addEventListener("pointerdown", e => {
    const video = e.target.closest("video") || e.target.closest(".scroll-post")?.querySelector("video");
    if (!video) return;
    const r = video.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (x > .3 && x < .7) return;
    inicio = { x: e.clientX, y: e.clientY };
    espera = setTimeout(() => {
      if (video.paused) return;
      rapido = video;
      video.playbackRate = 2;
      document.body.append(Object.assign(document.createElement("div"), { id: "selo-2x", textContent: "2x ▶▶" }));
    }, 350);
  }, true);
  document.addEventListener("touchmove", e => {
    const p = e.touches[0];
    if (inicio && Math.hypot(p.clientX - inicio.x, p.clientY - inicio.y) > 12) soltar();
  }, { capture: true, passive: true });
  for (const tipo of ["pointerup", "touchcancel"]) document.addEventListener(tipo, soltar, true);
  // no Android o toque longo cancela o ponteiro: o touchend garante a volta para 1x
  document.addEventListener("touchend", soltar, true);
  document.addEventListener("contextmenu", e => { if (e.target.closest("video,.scroll-post")) e.preventDefault(); }, true);
  window.addEventListener("click", e => {
    if (Date.now() < ignorarAte) { e.stopPropagation(); e.preventDefault(); }
  }, true);
})();
