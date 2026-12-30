// Notificações (Free HTML To APK). Só funciona dentro do APK com Notifications ligado.
const temPush = () => !!(window.FreeApp && window.FreeApp.push);

// Chame depois do login (e quando o app abrir com o usuário já logado)
async function ativarNotificacoes(meuId) {
  if (!temPush()) return;
  try {
    if (await FreeApp.push.request()) await FreeApp.push.login(String(meuId));
  } catch (e) {
    console.log('Erro ao ativar notificações:', e.code || e);
  }
}

// Chame no botão de sair
async function desativarNotificacoes() {
  if (temPush()) await FreeApp.push.logout();
}

// Chame só depois que o Scroll for publicado com sucesso
async function avisarSeguidores(seguidores, meuNome) {
  if (!temPush()) return;
  for (const id of new Set(seguidores)) {
    try {
      await FreeApp.notifyUser(String(id), {
        title: 'Scroll novo 🎬',
        body: `${meuNome} acabou de postar um Scroll`.slice(0, 500)
      });
    } catch (e) {
      console.log('Erro ao notificar:', e.code || e);
      if (e.code === 'rate_limited' || e.code === 'not_enabled' || e.code === 'offline') break;
    }
  }
}

async function notificar(id, title, body) {
  if (!temPush()) return;
  try {
    await FreeApp.notifyUser(String(id), { title, body: body.slice(0, 500) });
  } catch (e) {
    console.log('Erro ao notificar:', e.code || e);
  }
}

// Chame quando alguém começar a seguir
const avisarNovoSeguidor = (idSeguido, meuNome) =>
  notificar(idSeguido, 'Novo seguidor', `${meuNome} começou a seguir você`);

// Chame para cada pessoa mencionada
const avisarMencao = (idMencionado, meuNome) =>
  notificar(idMencionado, 'Você foi mencionado', `${meuNome} mencionou você`);

// Seguidores de um usuário (coleção "follows")
async function listarSeguidores(db, fs, uid) {
  const r = await fs.getDocs(fs.query(fs.collection(db, 'follows'), fs.where('followingId', '==', uid)));
  return r.docs.map(d => d.data().followerId);
}

// Descobre o uid de cada @username mencionado
async function uidsDasMencoes(db, fs, mencoes) {
  const ids = new Set();
  for (const m of mencoes || []) {
    if (m.uid) { ids.add(m.uid); continue; }
    const r = await fs.getDocs(fs.query(fs.collection(db, 'publicUsers'), fs.where('username', '==', m.username.toLowerCase())));
    r.forEach(d => ids.add(d.id));
  }
  return [...ids];
}

// Mensagem de DM ou grupo, com foto, nome e prévia
async function avisarMensagem({ destinos, foto, nome, previa, pagina }) {
  if (!temPush()) return;
  const aviso = {
    title: String(nome).slice(0, 100),
    body: previa.length > 120 ? previa.slice(0, 117) + '...' : previa,
    url: pagina
  };
  if (foto && foto.startsWith('https://')) aviso.image = foto;
  for (const id of destinos) {
    try {
      await FreeApp.notifyUser(String(id), aviso);
    } catch (e) {
      console.log('Erro ao notificar:', e.code || e);
      if (e.code === 'rate_limited' && e.limit !== 'recipient') break;
      if (e.code === 'not_enabled' || e.code === 'offline') break;
    }
  }
}
