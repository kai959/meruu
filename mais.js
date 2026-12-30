(() => {
  const css = document.createElement("style");
  css.textContent = `.ic{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vertical-align:-4px;margin-right:6px;flex:none}.ic:only-child{margin:0}
  button{touch-action:manipulation}button:focus-visible,a:focus-visible{outline:2px solid #a18aff;outline-offset:2px}button:disabled{opacity:.45}
  nav button,#sair,#trocar{min-height:48px}
  #contas{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}#contas button{padding:8px 14px;border:1.5px solid #a18aff;border-radius:999px;background:#a18aff22;color:inherit}
  @keyframes cai{to{transform:translateY(110vh) rotate(540deg)}}`;
  document.head.append(css);

  // voltar para a página anterior
  document.addEventListener("click", e => {
    if (!e.target.closest('#backButton,#back-button,#voltar,a[aria-label="Voltar"]') || /editar-scroll|public/.test(decodeURI(location.pathname))) return;
    if (history.length < 2 || !document.referrer.startsWith(location.origin) || /index\.html|cadastro|\/$/.test(document.referrer)) return;
    e.preventDefault(); e.stopImmediatePropagation(); history.back();
  }, true);

  const ler = () => { try { return JSON.parse(localStorage.getItem("meru-perfis")) || []; } catch { return []; } };
  const contas = () => import("./contas.js?v=31");
  async function entrar(c) {
    try {
      const m = await contas();
      await window.meruDesligarPush?.().catch(console.error);
      await m.entrar(c.uid);
      location.replace("Meru.html");
    } catch (e) {
      console.error(e);
      alert("Entre nessa conta mais uma vez. Motivo: " + (e.code || e.message));
      ir("meru-entrar", c.email);
    }
  }
  window.meruSalvar = async c => {
    await contas().then(m => m.guardar(c.uid)).catch(e => console.error("guardar conta", e));
    const l = ler(), i = l.findIndex(x => x.uid === c.uid);
    if (i < 0) l.push(c); else l[i] = { ...l[i], ...c };
    try { localStorage.setItem("meru-perfis", JSON.stringify(l.slice(-5))); } catch {}
  };
  const el = (tag, cls, txt = "") => Object.assign(document.createElement(tag), { className: cls, textContent: txt });
  let trocando = false;
  const ir = (chave, valor) => { trocando = true; sessionStorage.setItem(chave, valor); document.getElementById("sair")?.click(); };
  // "Sair" de verdade esquece a conta neste aparelho
  document.addEventListener("click", e => {
    if (!e.target.closest("#sair") || trocando) return;
    const atual = document.getElementById("usuario")?.textContent;
    ler().filter(x => "@" + x.user === atual).forEach(x => contas().then(m => m.esquecer(x.uid)).catch(console.error));
    try { localStorage.setItem("meru-perfis", JSON.stringify(ler().filter(x => "@" + x.user !== atual))); } catch {}
  }, true);
  function janela() {
    const fundo = el("div", "tc-fundo"), folha = el("div", "tc");
    fundo.onclick = e => { if (e.target === fundo) fundo.remove(); };
    folha.append(el("h3", "", "Trocar de conta"));
    const atual = document.getElementById("usuario")?.textContent;
    ler().forEach(c => {
      const linha = el("button", "tc-conta"), foto = el("span", "tc-foto", (c.nome || "?")[0].toUpperCase()), texto = el("span", "tc-texto");
      if (c.foto) foto.replaceChildren(Object.assign(el("img", ""), { src: c.foto, alt: "" }));
      const eAtual = atual === "@" + c.user;
      texto.append(el("b", "", c.nome), el("small", "", "@" + c.user + (eAtual ? " (atual)" : "")));
      linha.type = "button"; linha.append(foto, texto);
      if (c.n > 0) linha.append(el("span", "tc-n", c.n > 9 ? "+9" : c.n));
      linha.onclick = () => eAtual ? fundo.remove() : entrar(c);
      folha.append(linha);
    });
    [["Criar nova conta", "meru-novo"], ["Entrar em conta existente", "meru-entrar"]].forEach(([t, k]) => {
      const b = el("button", "tc-acao", t); b.type = "button"; b.onclick = () => ir(k, ""); folha.append(b);
    });
    fundo.append(folha); document.body.append(fundo);
  }
  css.textContent += `.tc-fundo{position:fixed;inset:0;z-index:99990;background:#0009;display:flex;align-items:flex-end}
  .tc{width:100%;max-height:70vh;overflow:auto;background:#222229;color:#f2f1f7;border-radius:24px 24px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}
  .tc button{border:0;background:#2b2b34;color:inherit;font:inherit;padding:10px 12px;min-height:52px;flex:none}
  .tc .tc-conta{display:flex;align-items:center;gap:12px;text-align:left}.tc-texto{flex:1;display:flex;flex-direction:column}.tc-texto small{color:#92919d}
  .tc-foto{width:46px;height:46px;border-radius:50%;overflow:hidden;background:#8b5cf6;display:grid;place-items:center}.tc-foto img{width:100%;height:100%;object-fit:cover}
  .tc-n{min-width:24px;padding:3px 7px;border-radius:99px;background:#8b5cf6;color:#fff;font-size:12px;font-weight:800;text-align:center}
  .tc .tc-acao{border:1.5px solid #8b5cf6;font-weight:700}`;

  // segredos
  const chuva = (s, n = 40) => { for (let i = 0; i < n; i++) { const e = document.createElement("div"); e.textContent = s;
    e.style.cssText = `position:fixed;top:-40px;left:${Math.random() * 100}vw;z-index:99999;pointer-events:none;color:#a18aff;font:800 ${18 + Math.random() * 26}px sans-serif;animation:cai ${2 + Math.random() * 2}s ${Math.random()}s linear forwards`;
    document.body.append(e); setTimeout(() => e.remove(), 6000); } };
  let toques = 0, ultimo = 0, segura;
  document.addEventListener("click", e => {
    if (e.target.closest("#trocar")) { janela(); return; }
    if (!e.target.closest(".brand-symbol,h1")) return;
    toques = Date.now() - ultimo < 600 ? toques + 1 : 1; ultimo = Date.now();
    if (toques === 7) chuva("m.");
  });
  document.addEventListener("input", e => {
    if (e.target.type !== "password" && /gira meru$/i.test(e.target.value || "")) {
      document.body.animate([{ rotate: "0deg" }, { rotate: "360deg" }], 1200);
    }
  });
  addEventListener("touchstart", e => { if (e.touches.length === 3) segura = setTimeout(() => chuva("★", 60), 2000); }, { passive: true });
  addEventListener("touchend", () => clearTimeout(segura));

  addEventListener("DOMContentLoaded", () => {
    const email = document.getElementById("email");
    if (document.getElementById("login-form")) {
      if (sessionStorage.getItem("meru-novo") !== null) { sessionStorage.removeItem("meru-novo"); return location.assign("cadastro.html"); }
      const v = sessionStorage.getItem("meru-entrar");
      if (v) { email.value = v; document.getElementById("password").focus(); }
      sessionStorage.removeItem("meru-entrar");
    }
    const h = new Date(); if (h.getHours() === 3 && h.getMinutes() === 33) chuva("👁", 3);
    
  });
})();

// capa parada no lugar do play cinza enquanto o vídeo carrega
(() => {
  const vazio = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const capa = v => {
    const src = v.getAttribute("src");
    if (v.poster || !src || v.srcObject) return;
    const url = src.split("#")[0];
    v.poster = url.includes("res.cloudinary.com") && url.includes("/video/upload/")
      ? url.replace("/video/upload/", "/video/upload/so_0/").replace(/\.\w+(\?.*)?$/, ".jpg") : vazio;
  };
  const todos = () => document.querySelectorAll("video[src]").forEach(capa);
  addEventListener("DOMContentLoaded", () => {
    todos();
    new MutationObserver(todos).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
  });
})();
