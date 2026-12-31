// Player de scrolls do perfil: tela cheia, arrasta para cima/baixo, sem sair da página
(() => {
  const el = (tag, classe, texto) => Object.assign(document.createElement(tag), { className: classe || "", textContent: texto || "" });
  document.head.append(el("style", "", `
  #player{position:fixed;inset:0;z-index:9800;background:#000;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain}
  #player section{position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden}
  #player video{width:100%;height:100%;object-fit:cover}
  #player .pl-info{position:absolute;left:14px;right:14px;bottom:calc(22px + env(safe-area-inset-bottom));color:#fff;font:14px/20px sans-serif;text-shadow:0 1px 3px #000a}
  #player .pl-info p{margin:4px 0;max-height:60px;overflow:auto;overflow-wrap:anywhere}
  #player .pl-info button{margin-top:6px;padding:8px 14px;border:0;border-radius:999px;background:#8b5cf6;color:#fff;font-weight:700}
  #player .pl-barra{position:absolute;left:0;bottom:0;height:3px;width:0;background:#8b5cf6}
  #player .pl-voltar{position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top));z-index:1;width:44px;height:44px;border:0;background:none;color:#fff;font-size:26px;text-shadow:0 1px 3px #000}`));

  window.abrirPlayer = (posts, id) => {
    if (document.getElementById("player")) return;
    const tela = el("div");
    tela.id = "player";
    const voltar = el("button", "pl-voltar", "←");
    voltar.setAttribute("aria-label", "Voltar");
    voltar.onclick = () => history.back();
    tela.append(voltar);

    // só o vídeo que está na tela toca
    const observador = new IntersectionObserver(entradas => entradas.forEach(({ target, intersectionRatio }) => {
      if (intersectionRatio < 0.6) return target.pause();
      target.muted = false;
      target.play().catch(() => { target.muted = true; target.play().catch(() => {}); });
    }), { root: tela, threshold: [0, 0.6] });

    let inicial;
    for (const post of posts.filter(p => p.videoUrl)) {
      const pagina = el("section"), video = el("video"), barra = el("div", "pl-barra"), info = el("div", "pl-info");
      video.src = post.videoUrl;
      video.loop = video.playsInline = true;
      video.preload = "metadata";
      video.onclick = () => video.paused ? video.play().catch(() => {}) : video.pause();
      video.ontimeupdate = () => pagina.classList.contains("arrastando") || video.seeking || (barra.style.width = (video.currentTime / video.duration * 100 || 0) + "%");
      if (post.title) info.append(el("strong", "", post.title));
      if (post.text) info.append(el("p", "", post.text));
      const ver = el("button", "", "Curtidas e comentários");
      ver.onclick = () => location.href = "Meru.html#post-" + post.id;
      info.append(ver);
      pagina.append(video, info, barra);
      tela.append(pagina);
      observador.observe(video);
      if (post.id === id) inicial = pagina;
    }

    // o botão voltar do celular fecha só o player
    const fechar = e => {
      e.stopImmediatePropagation();
      window.removeEventListener("popstate", fechar, true);
      observador.disconnect();
      tela.querySelectorAll("video").forEach(v => v.pause());
      tela.remove();
    };
    history.pushState({ ...history.state, player: true }, "");
    window.addEventListener("popstate", fechar, true);
    document.body.append(tela);
    inicial?.scrollIntoView();
  };
})();
