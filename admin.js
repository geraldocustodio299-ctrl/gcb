const sb = supabase.createClient(GCB.SUPABASE_URL, GCB.SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const AUDIO = [], AEXT = { mp3:"audio/mpeg", m4a:"audio/mp4", mp4:"audio/mp4", aac:"audio/aac", ogg:"audio/ogg", oga:"audio/ogg", opus:"audio/ogg", wav:"audio/wav", flac:"audio/flac", webm:"audio/webm" }, IMG = ["image/jpeg","image/png","image/webp"];
const say = (id, m, cls = "") => { const e = $(id); e.textContent = m; e.className = "st " + cls; };

const unlocked = () => { try { return sessionStorage.getItem("gcbpin") === "ok"; } catch (e) { return false; } };
let tries = 0, lockedUntil = 0;
$("#pin").onsubmit = e => {
  e.preventDefault();
  if (Date.now() < lockedUntil) return say("#ps", "Demasiadas tentativas. Espera um minuto.", "err");
  if ($("#pn").value.trim() === GCB.ADMIN_PIN) { try { sessionStorage.setItem("gcbpin", "ok"); } catch (x) {} $("#pn").value = ""; say("#ps", ""); return start(); }
  if (++tries >= 5) { tries = 0; lockedUntil = Date.now() + 60000; }
  say("#ps", "Código incorrecto.", "err"); $("#pn").value = "";
};

async function start() {
  if (!unlocked()) { $("#pin").hidden = false; $("#login").hidden = true; return; }
  $("#pin").hidden = true;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return show(false);
  // O servidor decide: só quem está na tabela "admins" consegue ver este registo.
  const { data, error } = await sb.from("admins").select("user_id").maybeSingle();
  if (error || !data) { await sb.auth.signOut(); show(false); say("#ls", "Esta conta não tem acesso de administrador.", "err"); return; }
  show(true); refresh();
}
function show(ok) { $("#login").hidden = ok; $("#panel").hidden = !ok; $("#out").hidden = !ok; }

$("#login").onsubmit = async e => {
  e.preventDefault(); say("#ls", "A entrar…");
  const { error } = await sb.auth.signInWithPassword({ email: $("#em").value.trim(), password: $("#pw").value });
  if (error) return say("#ls", "Email ou palavra-passe incorrectos.", "err");
  $("#pw").value = ""; say("#ls", ""); start();
};
$("#out").onclick = async () => { await sb.auth.signOut(); try { sessionStorage.removeItem("gcbpin"); } catch (e) {} location.reload(); };

async function upload(file, types, maxMb, folder) {
  if (!file) return null;
  const ext0 = (file.name.split(".").pop() || "").toLowerCase();
  const type = types === AUDIO ? AEXT[ext0] : file.type;
  if (!type || (types !== AUDIO && !types.includes(type))) throw new Error(types === AUDIO ? "Formato não suportado. Usa MP3, M4A, AAC, OGG, OPUS, WAV, FLAC ou WEBM." : "Tipo de ficheiro não permitido: " + file.name);
  if (file.size > maxMb * 1048576) throw new Error(file.name + " ultrapassa " + maxMb + " MB.");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from("media").upload(path, file, { contentType: type, upsert: false });
  if (error) throw new Error("Falha no envio: " + error.message);
  return sb.storage.from("media").getPublicUrl(path).data.publicUrl;
}
const pathOf = url => url ? decodeURIComponent(url.split("/media/")[1] || "") : "";

$("#fa").onsubmit = async e => {
  e.preventDefault(); say("#as", "A guardar…");
  try {
    const photo_url = await upload($("#ap").files[0], IMG, 5, "artistas");
    const { error } = await sb.from("artists").insert({ name: $("#an").value.trim(), bio: $("#ab").value.trim() || null, photo_url });
    if (error) throw error;
    e.target.reset(); say("#as", "Artista guardado.", "ok"); refresh();
  } catch (x) { say("#as", x.message, "err"); }
};
$("#ft").onsubmit = async e => {
  e.preventDefault(); say("#ts", "A enviar ficheiros…");
  try {
    const audio_url = await upload($("#tf").files[0], AUDIO, 50, "audio");
    const cover_url = await upload($("#tc").files[0], IMG, 5, "capas");
    const { error } = await sb.from("tracks").insert({ title: $("#tt").value.trim(), artist_id: $("#tr").value, genre: $("#tg").value.trim() || null, audio_url, cover_url, rights: $("#tx").value.trim(), published: true });
    if (error) throw error;
    e.target.reset(); say("#ts", "Música publicada.", "ok"); refresh();
  } catch (x) { say("#ts", x.message, "err"); }
};

async function refresh() {
  const [a, t] = await Promise.all([sb.from("artists").select("id,name").order("name"), sb.from("tracks").select("*, artists(name)").order("created_at", { ascending: false })]);
  $("#tr").innerHTML = (a.data || []).length ? a.data.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("") : `<option value="">Cria primeiro um artista</option>`;
  const L = t.data || [];
  $("#lst").innerHTML = L.length ? L.map(x => `<div class="arow"><div class="m"><b>${esc(x.title)}</b><br><span style="color:var(--mu);font-size:14px">${esc(x.artists?.name || "Sem artista")}, ${x.published ? "publicada" : "oculta"}</span></div><button class="btn alt" data-p="${esc(x.id)}" data-v="${x.published}">${x.published ? "Ocultar" : "Publicar"}</button><button class="btn alt" data-d="${esc(x.id)}">Apagar</button></div>`).join("") : `<p class="empty">Ainda não publicaste músicas.</p>`;
  document.querySelectorAll("[data-p]").forEach(b => b.onclick = async () => { await sb.from("tracks").update({ published: b.dataset.v !== "true" }).eq("id", b.dataset.p); refresh(); });
  document.querySelectorAll("[data-d]").forEach(b => b.onclick = async () => {
    const x = L.find(y => y.id === b.dataset.d); if (!confirm("Apagar “" + x.title + "” e os seus ficheiros?")) return;
    const files = [pathOf(x.audio_url), pathOf(x.cover_url)].filter(Boolean);
    if (files.length) await sb.storage.from("media").remove(files);
    await sb.from("tracks").delete().eq("id", x.id); refresh();
  });
}
start();
