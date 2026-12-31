/* Microinterações globais Meru: ícones SVG e animações discretas */
(() => {
  const icon = (kind) => {
    const paths = {
      back: '<path d="M15 18 9 12l6-6"/>',
      close: '<path d="m18 6-12 12M6 6l12 12"/>'
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind]}</svg>`;
  };
  const convert = root => {
    root.querySelectorAll('button,a,[role="button"]').forEach(el => {
      if (el.dataset.svgControlDone) return;
      const label = (el.getAttribute('aria-label') || el.title || '').toLowerCase();
      const t = (el.textContent || '').trim();
      let kind = null;
      if (/^(×|✕|✖|x)$/i.test(t) || /fechar|close/.test(label)) kind = 'close';
      else if (/^(‹|←|❮|<)$/i.test(t) || /voltar|back/.test(label)) kind = 'back';
      if (!kind) return;
      el.dataset.svgControlDone = '1';
      el.innerHTML = icon(kind);
      el.setAttribute('aria-label', kind === 'close' ? 'Fechar' : 'Voltar');
      el.classList.add(kind === 'close' ? 'svg-close-control' : 'svg-back-control');
    });
  };
  const start = () => {
    convert(document);
    new MutationObserver(records => records.forEach(r => r.addedNodes.forEach(n => {
      if (n.nodeType === 1) { if (n.matches?.('button,a,[role="button"]')) convert({querySelectorAll:()=>[n]}); convert(n); }
    }))).observe(document.body, {childList:true,subtree:true});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true}); else start();
})();
