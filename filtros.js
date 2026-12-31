// prévia em CSS e efeito equivalente no Cloudinary
window.montarFiltros = (barra, video, aoEscolher) => {
  const FILTROS = [
    ["Original", "none", ""],
    ["P&B", "grayscale(1)", "e_grayscale"],
    ["Vivo", "saturate(1.5)", "e_saturation:50"],
    ["Contraste", "contrast(1.3)", "e_contrast:30"],
    ["Claro", "brightness(1.2)", "e_brightness:20"],
    ["Suave", "saturate(.6)", "e_saturation:-40"],
    ["Sépia", "sepia(.8)", "e_sepia:80"],
    ["Negativo", "invert(1)", "e_negate"]
  ];
  const usar = i => {
    const [, css, efeito] = FILTROS[i];
    video.style.filter = css;
    aoEscolher?.(efeito);
    [...barra.children].forEach((b, n) => b.setAttribute("aria-pressed", n === i));
    try { localStorage.setItem("meru-filtro", i); } catch {}
  };
  FILTROS.forEach(([nome], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = nome;
    b.onclick = () => usar(i);
    barra.append(b);
  });
  let salvo = 0;
  try { salvo = +localStorage.getItem("meru-filtro") || 0; } catch {}
  usar(FILTROS[salvo] ? salvo : 0);
};
