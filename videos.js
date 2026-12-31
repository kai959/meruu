(() => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: `
  .barra-toque{display:none}
  .tela-cheia .barra-toque,#player .barra-toque{display:block;position:absolute;left:0;right:0;bottom:0;width:100%!important;max-width:none!important;height:34px;box-sizing:border-box;z-index:4;margin:0;padding:0;border:0;background:none;touch-action:none;transform:none!important}
  .barra-toque::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:#444;z-index:-1}
  .tela-cheia .post-card .tc-progresso,#player .pl-barra{height:4px;pointer-events:none;z-index:5;transition:none!important}
  .tela-cheia .post-card.arrastando .tc-progresso,#player .arrastando .pl-barra{height:9px}
  .tela-cheia .tc-info{padding-bottom:40px}
  #player .pl-info{bottom:40px}
  .selo-tempo{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:6;padding:8px 14px;border-radius:999px;background:#000;color:#fff;font:700 15px sans-serif;white-space:nowrap;pointer-events:none}
  video{-webkit-touch-callout:none;user-select:none}
  #selo-2x{position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:100000;padding:8px 16px;border-radius:999px;background:#000b;color:#fff;font:700 13px sans-serif;pointer-events:none}` }));

  // barra de progresso arrastável
  const relogio = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
  function duracao(v) {
    if (isFinite(v.duration)) return v.duration;
    return v.seekable.length && isFinite(v.seekable.end(0)) ? v.seekable.end(0) : 0;
  }
  function montar() {
    document.querySelectorAll(".post-card > .tc-progresso, #player section > .pl-barra").forEach(barra => {
      const card = barra.parentElement, video = card.querySelector("video");
      if (!video || card.querySelector(":scope > .barra-toque")) return;
      const toque = document.createElement("button");
      toque.type = "button";
      toque.className = "barra-toque";
      toque.setAttribute("aria-label", "Avançar ou voltar o vídeo");
      let ponto = null, tocava = false, selo;
      // vídeo gravado sem duração: descobre o tamanho na primeira vez
      const descobrir = () => {
        if (video.duration !== Infinity) return;
        video.addEventListener("durationchange", () => mostrar(), { once: true });
        video.currentTime = 1e7;
      };
      const alvo = () => Math.min(ponto * duracao(video), Math.max(0, duracao(video) - 0.05));
      function mostrar() {
        if (ponto === null) return;
        barra.style.width = ponto * 100 + "%";
        const d = duracao(video);
        selo.textContent = d ? relogio(ponto * d) + " / " + relogio(d) : "...";
        if (d && !video.seeking) video.currentTime = alvo();
      }
      const seguir = () => {
        if (ponto !== null && Math.abs(video.currentTime - alvo()) > 0.1) video.currentTime = alvo();
      };
      const posicao = e => {
        const r = toque.getBoundingClientRect();
        ponto = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        mostrar();
      };
      toque.onpointerdown = e => {
        e.stopPropagation();
        tocava = !video.paused;
        video.pause();
        toque.setPointerCapture(e.pointerId);
        card.classList.add("arrastando");
        selo = Object.assign(document.createElement("div"), { className: "selo-tempo" });
        card.append(selo);
        video.addEventListener("seeked", seguir);
        descobrir();
        posicao(e);
      };
      toque.onpointermove = e => { if (ponto !== null) posicao(e); };
      const largar = e => {
        if (ponto === null) return;
        if (e.type === "pointerup") posicao(e);
        // vai exatamente para onde o dedo soltou e só então volta a tocar
        const fim = () => {
          if (tocava) video.play().catch(() => {});
        };
        if (duracao(video)) {
          video.addEventListener("seeked", fim, { once: true });
          video.currentTime = alvo();
        } else fim();
        video.removeEventListener("seeked", seguir);
        ponto = null;
        card.classList.remove("arrastando");
        selo.remove();
      };
      toque.onpointerup = toque.onpointercancel = largar;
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
