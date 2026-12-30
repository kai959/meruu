(() => {
  const AREAS = ".post-card p,.comment-text,.scroll-title,.group-post-name,.tc-legenda,#bio,#profile-bio,.profile-viewer-content p,.profile-viewer-content h2";
  const RE = /(?<=^|[\s(])[#@][\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*/gu;
  function marcar(area) {
    const andar = document.createTreeWalker(area, NodeFilter.SHOW_TEXT), nos = [];
    while (andar.nextNode()) {
      const n = andar.currentNode;
      if (!n.parentElement.closest(".meru-link,.post-mention,.c-mencao,a,button.post-menu-button")) nos.push(n);
    }
    for (const n of nos) {
      const t = n.textContent, achados = [...t.matchAll(RE)];
      if (!achados.length) continue;
      const partes = [];
      let i = 0;
      for (const a of achados) {
        const s = document.createElement("span");
        s.className = "meru-link";
        s.textContent = a[0];
        partes.push(t.slice(i, a.index), s);
        i = a.index + a[0].length;
      }
      n.replaceWith(...partes, t.slice(i));
    }
  }
  const tudo = () => document.querySelectorAll(AREAS).forEach(marcar);
  new MutationObserver(tudo).observe(document.body, { childList: true, subtree: true, characterData: true });
  tudo();
  const ir = (e, q) => {
    e.preventDefault();
    e.stopPropagation();
    location.href = "explorar.html?" + q;
  };
  document.addEventListener("click", e => {
    const t = e.target;
    const link = t.closest(".meru-link,.post-mention,.c-mencao");
    if (link) {
      const v = link.textContent.trim();
      return ir(e, v.startsWith("#") ? "q=" + encodeURIComponent(v) : "at=" + encodeURIComponent(v.slice(1)));
    }
    const com = t.closest(".comment-item[data-autor]");
    if (com && (t.closest(".comment-author,.comment-username,[class*=nome]") || t === com.querySelector(":scope > div[style]"))) {
      return com.dataset.autor && ir(e, "u=" + encodeURIComponent(com.dataset.autor));
    }
    const card = t.closest(".post-card[data-uid]");
    if (card?.dataset.uid && t.closest(".post-avatar,.post-author-name,.post-author-username,.tc-autor")) ir(e, "u=" + encodeURIComponent(card.dataset.uid));
  }, true);
})();
