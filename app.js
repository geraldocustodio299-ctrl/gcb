const sb = supabase.createClient(GCB.SUPABASE_URL, GCB.SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s), au = $("#au");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let tracks = [], artists = [], queue = [], idx = -1, shuf = false, rep = false, gen = "Todas", term = "", failed = false;

async function load() {
  const [a, t] = await Promise.all([
    sb.from("artists").select("*").order("name"),
    sb.from("tracks").select("*, artists(name)").eq("published", true).order("created_at", { ascending: false })
  ]);
  failed = !!(a.error || t.error);
  artists = a.data || [];
  tracks = (t.data || []).map(x => ({ ...x, artist: x.artists?.name || "Artista desconhecido" }));
  render();
}
const PAL = [["#FF3D81","#8B45FF"],["#8B45FF","#00CFFF"],["#00CFFF","#20D6A0"],["#FFB627","#FF3D81"],["#20D6A0","#8B45FF"]];
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const cover = (url, txt, cls = "cv") => { const g = PAL[hash(txt) % 5]; return url ? `<img class="${cls}" src="${esc(url)}" alt="" loading="lazy">` : `<div class="${cls}" style="background:linear-gradient(135deg,${g[0]},${g[1]})">${esc((txt || "").slice(0, 1).toUpperCase())}</div>`; };
// Botão de download: o parâmetro ?download= faz o Supabase Storage descarregar o ficheiro
const dl = t => {
  if (!t.audio_url) return "";
  const u = new URL(t.audio_url, location.href);
  const ext = u.pathname.split(".").pop();
  u.searchParams.set("download", `${t.artist} - ${t.title}.${ext}`);
  return `<a class="btn alt" data-dl="${esc(t.id)}" href="${esc(u.href)}" aria-label="Baixar ${esc(t.title)}">⬇ Baixar</a>`;
};
const row = t => `<div style="display:flex;gap:8px;align-items:center"><button class="row" style="flex:1;min-width:0" data-t="${esc(t.id)}">${cover(t.cover_url, t.title)}<div class="m"><b>${esc(t.title)}</b><span>${esc(t.artist)}${t.genre ? ", " + esc(t.genre) : ""}</span></div><i class="go">Ouvir</i></button>${dl(t)}</div>`;
const list = a => a.length ? a.map(row).join("") : `<p class="empty">Ainda não há músicas aqui.</p>`;
const card = a => `<a href="#" data-a="${esc(a.id)}">${cover(a.photo_url, a.name, "cv")}<b>${esc(a.name)}</b></a>`;
const grid = a => a.length ? `<div class="grid">${a.map(card).join("")}</div>` : `<p class="empty">Ainda não há artistas.</p>`;
const err = () => failed ? `<div class="note">Não foi possível carregar os conteúdos. Confirma o ficheiro js/config.js e a ligação à internet.</div>` : "";

const V = {
  inicio: () => { const f = tracks[0]; const ft = f ? `<h2>Em destaque</h2><div class="feat">${cover(f.cover_url, f.title)}<div><p class="kick">Última publicação</p><h3>${esc(f.title)}</h3><p>${esc(f.artist)}${f.genre ? ", " + esc(f.genre) : ""}</p><button class="btn" data-t="${esc(f.id)}">Ouvir agora</button> ${dl(f)}</div></div>` : ""; const g = ["Afrobeat","Kizomba","Semba","Kuduro","Amapiano","Rap","Gospel","R&amp;B"].map(x => x + "<span>/</span>").join(""); return `<section class="hero"><p class="kick">Portal de música independente</p><h1>Música de <em>Angola</em> e de África, sem fronteiras.</h1><p class="lead">Faixas, artistas e novidades, publicadas com a autorização de quem as faz.</p><div class="cta"><button class="btn" data-go="musicas">Explorar músicas</button><button class="btn alt" data-go="artistas">Ver artistas</button></div></section><div class="mq"><div>${g}${g}</div></div>${err()}${ft}<h2>Últimas músicas</h2>${list(tracks.slice(0, 8))}<h2>Artistas</h2>${grid(artists.slice(0, 6))}`; },
  musicas: () => { const gs = ["Todas", ...new Set(tracks.map(t => t.genre).filter(Boolean))]; return `<h1>Música</h1>${err()}<div class="chips">${gs.map(g => `<button class="chip ${g === gen ? "on" : ""}" data-g="${esc(g)}">${esc(g)}</button>`).join("")}</div>${list(cur())}`; },
  artistas: () => `<h1>Artistas</h1>${err()}${grid(artists)}`,
  pesquisa: () => { const n = norm(term), t = tracks.filter(x => norm(x.title + " " + x.artist + " " + x.genre).includes(n)), a = artists.filter(x => norm(x.name).includes(n)); return `<h1>Resultados para “${esc(term)}”</h1><h2>Músicas</h2>${t.length ? t.map(row).join("") : '<p class="empty">Nenhuma música encontrada.</p>'}<h2>Artistas</h2>${a.length ? grid(a) : '<p class="empty">Nenhum artista encontrado.</p>'}`; },
  direitos: () => `<h1>Direitos de autor</h1><p class="lead">Só publicamos áudio, capas e letras com autorização do titular. Quando não há autorização, mostramos apenas ligações para as plataformas oficiais.</p><div class="note">Se és titular de direitos e queres que um conteúdo seja analisado ou retirado, escreve-nos para o contacto indicado na página Sobre.</div>`,
  sobre: () => `<h1>Sobre o GCB</h1><p class="lead">O Geraldo Custódio Blog é um portal de música independente, gratuito, feito em Angola para quem ouve música de Angola, de África e do resto do mundo.</p><h2>Contactos</h2><p><a href="tel:+244935366319">935 366 319</a><br><a href="tel:+244931422619">931 422 619</a></p>`
};
const cur = () => gen === "Todas" ? tracks : tracks.filter(t => t.genre === gen);
function route() { const r = (location.hash || "#inicio").slice(1); return V[r] ? r : "inicio"; }
function render() {
  const k = route(); $("#app").innerHTML = V[k]();
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.r === k));
  const src = k === "musicas" ? cur() : k === "pesquisa" ? tracks.filter(x => norm(x.title + " " + x.artist + " " + x.genre).includes(norm(term))) : k === "inicio" ? tracks.slice(0, 8) : tracks;
  document.querySelectorAll("[data-t]").forEach(e => e.onclick = () => play(src, e.dataset.t));
  document.querySelectorAll("[data-g]").forEach(e => e.onclick = () => { gen = e.dataset.g; render(); });
  document.querySelectorAll("[data-go]").forEach(e => e.onclick = () => location.hash = e.dataset.go);
  document.querySelectorAll("[data-a]").forEach(e => e.onclick = ev => { ev.preventDefault(); term = artists.find(x => x.id == e.dataset.a).name; $("#q").value = term; location.hash = "pesquisa"; render(); });
}
addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
$("#q").addEventListener("input", e => { term = e.target.value.trim(); if (!term) { location.hash = "inicio"; return; } if (location.hash !== "#pesquisa") location.hash = "pesquisa"; else render(); });

// Leitor: fica fora da área que muda, por isso não pára ao navegar.
const fmt = s => isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") : "0:00";
const msg = m => $("#msg").textContent = m;
function play(l, id) { queue = l.slice(); idx = queue.findIndex(t => String(t.id) === id); load1(); }
function load1() {
  const t = queue[idx]; if (!t) return;
  $("#pt").textContent = t.title; $("#pa").textContent = t.artist;
  $("#pc").outerHTML = cover(t.cover_url, t.title).replace('class="cv"', 'class="cv" id="pc"');
  msg(""); $("#sk").value = 0; au.src = t.audio_url;
  au.play().catch(e => msg(e.name === "NotAllowedError" ? "Toca em Ouvir para começar." : "Este ficheiro de áudio não está disponível."));
}
function step(d) { if (!queue.length) return; idx = shuf && queue.length > 1 ? (idx + 1 + Math.floor(Math.random() * (queue.length - 1))) % queue.length : (idx + d + queue.length) % queue.length; load1(); }
$("#pp").onclick = () => { if (!queue.length) return msg("Escolhe uma música primeiro."); au.paused ? au.play().catch(() => msg("Erro ao reproduzir.")) : au.pause(); };
$("#nx").onclick = () => step(1); $("#pv").onclick = () => step(-1);
$("#sh").onclick = e => { shuf = !shuf; e.currentTarget.classList.toggle("on", shuf); e.currentTarget.setAttribute("aria-pressed", shuf); };
$("#rp").onclick = e => { rep = !rep; e.currentTarget.classList.toggle("on", rep); e.currentTarget.setAttribute("aria-pressed", rep); };
$("#vo").oninput = e => au.volume = +e.target.value; au.volume = .8;
$("#sk").oninput = e => { if (au.duration) au.currentTime = au.duration * e.target.value / 100; };
au.onplay = () => { $("#pp").textContent = "Pausar"; document.body.classList.add("playing"); };
au.onpause = () => { $("#pp").textContent = "Ouvir"; document.body.classList.remove("playing"); };
au.ontimeupdate = () => { $("#cu").textContent = fmt(au.currentTime); if (au.duration) $("#sk").value = au.currentTime / au.duration * 100; };
au.onloadedmetadata = () => $("#du").textContent = fmt(au.duration);
au.onended = () => { if (rep && queue.length === 1) { au.currentTime = 0; au.play(); } else if (rep || shuf || idx < queue.length - 1) step(1); };
au.onerror = () => { if (au.getAttribute("src")) msg("Este ficheiro de áudio não está disponível."); };
load();

// Ao baixar, grava dentro do MP3 a capa, o título, o artista e o nome do blogue
const toJpg = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error("capa");
  const img = await createImageBitmap(await r.blob());
  const k = Math.min(1, 800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", .9));
  return b.arrayBuffer();
};
const baixar = async t => {
  const { default: ID3Writer } = await import("https://cdn.jsdelivr.net/npm/browser-id3-writer@4.4.0/+esm");
  const r = await fetch(t.audio_url);
  if (!r.ok) throw new Error("audio");
  const w = new ID3Writer(await r.arrayBuffer());
  w.setFrame("TIT2", t.title || "").setFrame("TPE1", [t.artist]).setFrame("TALB", "Geraldo Custódio Blog")
   .setFrame("COMM", { description: "", text: "Baixado em " + location.origin + location.pathname });
  if (t.genre) w.setFrame("TCON", [t.genre]);
  if (t.cover_url) {
    try { w.setFrame("APIC", { type: 3, data: await toJpg(t.cover_url), description: "Capa" }); }
    catch (e) { console.warn("Capa não inserida", e); }
  }
  w.addTag();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(w.getBlob());
  a.download = `${t.artist} - ${t.title}.mp3`.replace(/[\\/:*?"<>|]/g, "");
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};
document.addEventListener("click", async e => {
  const l = e.target.closest("[data-dl]"); if (!l) return;
  const t = tracks.find(x => String(x.id) === l.dataset.dl);
  if (!t || !new URL(t.audio_url, location.href).pathname.toLowerCase().endsWith(".mp3")) return;
  e.preventDefault();
  if (l.dataset.busy) return;
  l.dataset.busy = "1"; const txt = l.textContent; l.textContent = "A baixar…";
  try { await baixar(t); }
  catch (err) { console.error(err); location.href = l.href; }
  finally { delete l.dataset.busy; l.textContent = txt; }
});

// Fundo animado: ondas sonoras. Mais intensas quando há música a tocar.
(() => {
  const cv = document.getElementById("bg"); if (!cv) return;
  const x = cv.getContext("2d"), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const W = [["#FF3D81", 1.0, .011, 1.0], ["#8B45FF", 1.25, .008, .7], ["#00CFFF", .75, .014, 1.3], ["#FFB627", .5, .017, .5]];
  let w, h, t = 0, a = 1;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 1.5); w = innerWidth; h = innerHeight; cv.width = w * d; cv.height = h * d; x.setTransform(d, 0, 0, d, 0, 0); };
  function draw() {
    a += ((document.body.classList.contains("playing") ? 1.9 : 1) - a) * .04;
    x.clearRect(0, 0, w, h); x.globalCompositeOperation = "lighter"; x.lineWidth = 2; x.globalAlpha = .33;
    W.forEach((p, i) => { x.strokeStyle = p[0]; x.beginPath();
      for (let px = 0; px <= w; px += 8) { const y = h * .34 + Math.sin(px * p[2] + t * p[3] + i * 1.7) * 46 * p[1] * a * (.55 + .45 * Math.sin(px * .004 + t * .3 + i)); px ? x.lineTo(px, y) : x.moveTo(px, y); }
      x.stroke(); });
    t += .018; if (!reduce) requestAnimationFrame(draw);
  }
  size(); addEventListener("resize", size); draw();
})();
