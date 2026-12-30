window.verFoto = function (url, trocar) {
  const tela = document.createElement("div");
  tela.style.cssText = "position:fixed;inset:0;z-index:99999;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:20px";
  const img = document.createElement("img");
  img.src = url;
  img.alt = "Foto de perfil";
  img.style.cssText = "max-width:100%;max-height:75vh;object-fit:contain";
  const botao = (texto, acao) => {
    const b = document.createElement("button");
    b.textContent = texto;
    b.style.cssText = "padding:12px 28px;border:0;border-radius:14px;background:#1d1d21;color:#fff;font:700 14px sans-serif";
    b.onclick = e => { e.stopPropagation(); tela.remove(); acao && acao(); };
    return b;
  };
  tela.append(img);
  if (trocar) tela.append(botao("Trocar foto", trocar));
  tela.append(botao("Fechar"));
  tela.onclick = () => tela.remove();
  document.body.append(tela);
};
let pular = false;
document.addEventListener("click", e => {
  const alvo = e.target.closest("#profile-avatar, #avatar");
  const img = alvo && alvo.querySelector("img");
  if (!img || pular) return;
  e.stopPropagation();
  e.preventDefault();
  window.verFoto(img.src, alvo.id === "avatar" ? () => { pular = true; alvo.click(); pular = false; } : null);
}, true);
