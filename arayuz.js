/* Kütüphaneci arayüzü: maskot, soru-cevap fişi, raflar, sarmal, bilgi ekleme. Sunucu yok. */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const VERI = window.KUTUPHANE_VERI;
  if (!VERI) {
    document.querySelector("main").innerHTML = `<p class="konusma">Veri dosyası (veri.js) bulunamadı. Bu klasörü <code>dna web</code> komutuyla yeniden oluştur.</p>`;
    return;
  }
  const motor = new Kutuphaneci.Motor(VERI);
  const alanRenk = new Map(motor.alanlar.map(a => [a.ad, a.renk]));
  const renk = ad => alanRenk.get(ad) || "#5d6878";

  // ------------------------------------------------------------ maskot
  function durum(d, soz, alt = "") {
    document.body.classList.remove("bekliyor", "dusunuyor", "buldu", "bulamadi", "oneriyor");
    if (d !== "oneriyor") { const o = $("#oneri"); if (o) o.hidden = true; }
    document.body.classList.add(d);
    if (soz !== undefined) { $("#konusma").firstChild.textContent = soz; $("#konusma-alt").textContent = alt; }
    if (d !== "buldu" && typeof yildizSifirla === "function") yildizSifirla();
  }

  // ------------------------------------------------------------ arşivci sahnesi
  const SVGNS = "http://www.w3.org/2000/svg";
  const azHareket = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // arka plandaki yıldızlar: her kayıt alanı kendi renginde, sayısı alanın payı kadar
  function rafCiz() {
    const say = new Map();
    motor.kayitlar.forEach(e => say.set(e.alan, (say.get(e.alan) || 0) + 1));
    const top = motor.kayitlar.length || 1, hedef = 120;
    let t = 11; const rnd = () => (t = (t * 9301 + 49297) % 233280) / 233280;
    const out = [];
    for (const [ad, n] of say) {
      for (let i = 0; i < Math.max(2, Math.round(n / top * hedef)); i++) {
        const a = rnd() * Math.PI * 2, r = 120 + rnd() * 90;
        const x = 200 + Math.cos(a) * r * 1.0, y = 220 + Math.sin(a) * r * 1.05;
        out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.8 + rnd() * 1.6).toFixed(1)}" fill="${renk(ad)}" opacity="${(0.35 + rnd() * 0.4).toFixed(2)}" data-alan="${esc(ad)}"/>`);
      }
    }
    $("#raf-kitaplar").innerHTML = out.join("");
  }
  function sirtSec(alan) {
    document.querySelectorAll("#raf-kitaplar circle").forEach(c => {
      const bu = c.dataset.alan === alan;
      c.style.opacity = bu ? 1 : 0.12; c.setAttribute("r", bu ? 2.6 : c.getAttribute("r"));
    });
    document.body.style.setProperty("--alan-renk", parlak(renk(alan)));
  }
  function yildizSifirla() {
    document.querySelectorAll("#raf-kitaplar circle").forEach(c => c.style.opacity = "");
  }
  // koyu zeminde okunsun diye alan rengini aç
  function parlak(c) {
    const d = document.createElement("span"); d.style.color = c; document.body.appendChild(d);
    const m = getComputedStyle(d).color.match(/\d+/g).map(Number); d.remove();
    return `rgb(${m.slice(0, 3).map(v => Math.round(v + (255 - v) * 0.35)).join(",")})`;
  }
  // paltonun eteğindeki kitap sırtları: depodaki alanların renginde ve payında
  function etekCiz() {
    const say = new Map();
    motor.kayitlar.forEach(e => say.set(e.alan, (say.get(e.alan) || 0) + 1));
    const top = motor.kayitlar.length || 1; let sirt = [];
    [...say].sort((a, b) => b[1] - a[1]).forEach(([ad, n]) => { for (let i = 0; i < Math.max(1, Math.round(n / top * 26)); i++) sirt.push(ad); });
    let t = 5; const rnd = () => (t = (t * 9301 + 49297) % 233280) / 233280;
    sirt = sirt.map(a => [rnd(), a]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const out = []; let x = 112;
    for (const ad of sirt) {
      const w = 6 + Math.floor(rnd() * 5), h = 26 + Math.floor(rnd() * 16), yat = rnd() < .08;
      if (x + w > 290) break;
      out.push(`<rect x="${x}" y="${428 - h}" width="${w}" height="${h}" fill="${renk(ad)}" stroke="#17213b" stroke-width="1.6" ${yat ? `transform="rotate(-10 ${x} 428)"` : ""}/>`);
      x += w + (yat ? 5 : 0);
    }
    $("#etek-kitaplar").innerHTML = out.join("");
  }

  // ------------------------------------------------------------ yerel eklemeler (IndexedDB)
  const DB = {
    ac() { return new Promise((ok, red) => { const r = indexedDB.open("kutuphaneci", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kayitlar", {keyPath: "kod"}); r.onsuccess = () => ok(r.result); r.onerror = () => red(r.error); }); },
    async hepsi() { try { const db = await this.ac(); return await new Promise(ok => { const q = db.transaction("kayitlar").objectStore("kayitlar").getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); }); } catch { return []; } },
    async koy(e) { const db = await this.ac(); return new Promise(ok => { const t = db.transaction("kayitlar", "readwrite"); t.objectStore("kayitlar").put(e); t.oncomplete = ok; }); },
  };
  function alanEkle(ad) {
    if (alanRenk.has(ad)) return;
    const hues = [200, 15, 140, 50, 285, 170, 330, 95];
    const c = `hsl(${hues[alanRenk.size % hues.length]} 55% 40%)`;
    motor.alanlar.push({ad, kod: ad.slice(0, 3).toUpperCase(), renk: c, kenar: 0, i: motor.alanlar.length});
    alanRenk.set(ad, c);
  }
  let yerelSayac = 0;
  function yerelKayit(baslik, icerik, alan) {
    alanEkle(alan);
    const kod = `YRL-${String(900000 + (++yerelSayac) + Date.now() % 90000).padStart(6, "0")}`;
    return {kod, alan, baslik, icerik, kaynak: "bu tarayıcı", konum: motor.kayitlar.length, dizi: ""};
  }
  async function yerelleriYukle() {
    const list = await DB.hepsi();
    for (const e of list) { alanEkle(e.alan); motor.ekle({...e}); }
    yerelSayac = list.length;
    yerelListe(list);
    ozet();
  }
  function yerelListe(list) {
    $("#yerel-liste").textContent = list.length ? `Bu tarayıcıda ${list.length} kayıt eklendi.` : "Bu tarayıcıda henüz eklenmiş kayıt yok.";
  }

  // ------------------------------------------------------------ simge: alan çerçevesi + 32 çentikli ACGT halkası
  const BAZ = {A: "#2e8a55", C: "#2f63bf", G: "#b7861a", T: "#bf3d3d"};
  function simge(e, boy = 52) {
    const a = motor.alanlar.find(x => x.ad === e.alan) || {kenar: 0};
    const r = renk(e.alan), n = a.kenar || 0, c = 30;
    let cerceve = "";
    if (!n) cerceve = `<circle cx="30" cy="30" r="21" fill="none" stroke="${r}" stroke-width="3"/>`;
    else {
      const p = []; for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + i * 2 * Math.PI / n; p.push(`${(c + 22 * Math.cos(t)).toFixed(1)},${(c + 22 * Math.sin(t)).toFixed(1)}`); }
      cerceve = `<polygon points="${p.join(" ")}" fill="none" stroke="${r}" stroke-width="3" stroke-linejoin="round"/>`;
    }
    const dizi = e.dizi || "ACGT".repeat(8);
    let cent = "";
    for (let i = 0; i < 32; i++) {
      const t = -Math.PI / 2 + i * Math.PI / 16;
      cent += `<line x1="${(c + 25 * Math.cos(t)).toFixed(1)}" y1="${(c + 25 * Math.sin(t)).toFixed(1)}" x2="${(c + 29 * Math.cos(t)).toFixed(1)}" y2="${(c + 29 * Math.sin(t)).toFixed(1)}" stroke="${BAZ[dizi[i]] || "#999"}" stroke-width="2" stroke-linecap="round"/>`;
    }
    const harf = esc((e.baslik || "?").trim()[0] || "?");
    return `<svg viewBox="0 0 60 60" width="${boy}" height="${boy}" aria-hidden="true">${cerceve}${cent}<text x="30" y="37" text-anchor="middle" font-family="Sora,sans-serif" font-size="20" font-weight="600" fill="${r}">${harf}</text></svg>`;
  }
  const kitap = e => `<button class="kitap" style="--r:${renk(e.alan)}" data-kod="${esc(e.kod)}">${simge(e)}<div><b>${esc(e.baslik)}</b><span>${esc(e.alan)} · ${esc(e.kod)}</span></div></button>`;

  // ------------------------------------------------------------ gezinme
  function git(v) {
    document.querySelectorAll(".sekmeler button").forEach(b => { if (b.dataset.git === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    document.querySelectorAll(".gorunum").forEach(s => s.classList.toggle("acik", s.id === "g-" + v));
    if (v === "raflar") raflar();
    if (v === "sarmal") sarmalAc();
    if (v === "sor") $("#soru").focus();
    history.replaceState(null, "", "#" + v);
  }
  document.querySelectorAll("[data-git]").forEach(b => b.addEventListener("click", ev => { ev.preventDefault(); git(b.dataset.git); }));

  function ozet() {
    $("#ozet").textContent = `${motor.kayitlar.length.toLocaleString("tr")} kayıt, ${new Set(motor.kayitlar.map(e => e.alan)).size} alan`;
    const opts = [...new Set(motor.kayitlar.map(e => e.alan))].sort((a, b) => a.localeCompare(b, "tr"));
    $("#soru-alan").innerHTML = `<option value="">Tüm raflar</option>` + opts.map(a => `<option>${esc(a)}</option>`).join("");
    $("#alan-listesi").innerHTML = opts.map(a => `<option value="${esc(a)}">`).join("");
  }

  // ------------------------------------------------------------ sor
  function ornekler() {
    const basliklar = motor.kayitlar.filter(e => !/\(\d+\)$/.test(e.baslik) && e.baslik.length < 28);
    const sec = []; const kalip = [b => `${b} nedir?`, b => `${b} nedir?`, b => `${b} ne zaman kuruldu?`];
    for (let i = 0; i < 3 && basliklar.length; i++) sec.push(basliklar[Math.floor(Math.random() * basliklar.length)].baslik);
    const sorular = [...new Set(sec)].map((b, i) => (i === 2 ? `${b} nedir?` : kalip[i % 2](b)));
    $("#ornekler").innerHTML = `<span>Dene:</span>` + sorular.map(q => `<button type="button">${esc(q)}</button>`).join("");
    $("#ornekler").querySelectorAll("button").forEach(b => b.onclick = () => { $("#soru").value = b.textContent; sor(); });
  }
  // son sorular: bu tarayıcıda saklanır, tıklayınca yeniden sorulur
  const GECMIS = "kutuphaneci-gecmis";
  const gecmisAl = () => { try { return JSON.parse(localStorage.getItem(GECMIS)) || []; } catch { return []; } };
  function gecmisEkle(q) {
    const l = [q, ...gecmisAl().filter(x => x !== q)].slice(0, 6);
    try { localStorage.setItem(GECMIS, JSON.stringify(l)); } catch {}
    gecmisCiz();
  }
  function gecmisCiz() {
    const l = gecmisAl();
    $("#gecmis").innerHTML = l.length ? `<span>Son sorular:</span>` + l.map(q => `<button type="button">${esc(q)}</button>`).join("") : "";
    $("#gecmis").querySelectorAll("button").forEach(b => b.onclick = () => { $("#soru").value = b.textContent; sor(); });
  }
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !e.target.closest("input,textarea,select")) { e.preventDefault(); git("sor"); $("#soru").select(); }
  });
  const sozler = {
    zaman: "Tarihi kayıtta buldum.", sayi: "Sayıyı kayıttan okudum.", kisi: "Adı kayıtta geçiyor.", yer: "Yeri kayıtta buldum.",
    tanim: "Tanım bu maddenin başında.", liste: "Listeyi çıkardım.", neden: "Nedeni anlatan cümleler bunlar.",
    nasil: "Önce tanım, sonra işleyiş.", karsilastir: "İkisini yan yana koydum.", genel: "İlgili cümleler bunlar.",
  };
  async function sor() {
    const soru = $("#soru").value.trim(); if (!soru) return;
    durum("dusunuyor", "Arşivi tarıyorum…", "");
    gecmisEkle(soru);
    $("#cevap").innerHTML = "";
    await new Promise(r => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 380)); // lamba yansın, sonra cevap
    const r = motor.sor(soru, $("#soru-alan").value || null);
    $("#sure").textContent = `${Math.max(1, Math.round(r.sure))} ms`;
    if (!r.bulundu) durum("bulamadi", "Bu raflarda bulamadım.", "Soruyu başka kelimelerle dene ya da bilgiyi ekle.");
    else { durum("buldu", sozler[r.tur] || sozler.genel, `${r.kaynaklar.length} kaynak, ${r.kaynaklar.map(e => e.alan).filter((x, i, a) => a.indexOf(x) === i).join(", ")}`); sirtSec(r.kaynaklar[0].alan); }
    cevapCiz(r);
  }
  function cevapCiz(r) {
    const satirlar = r.metin.split("\n");
    let kisa = "", maddeler = [];
    for (const s of satirlar) {
      if (s.startsWith("Cevap: ")) kisa = s.slice(7);
      else if (s.startsWith("- ")) { const m = s.match(/^- (.*) \[([A-Z0-9]+-\d{6})\]$/); maddeler.push(m ? [m[1], m[2]] : [s.slice(2), ""]); }
    }
    if (!r.bulundu) {
      $("#cevap").innerHTML = `<article class="fis yok"><p class="soru">${esc(r.soru)}</p><p class="kisa">${esc(Kutuphaneci.NOT_FOUND)}</p><span class="muhur">Rafta yok</span>
        <div class="alt"><button type="button" data-git-ekle>Bu bilgiyi ekle</button></div></article>`;
      $("[data-git-ekle]").onclick = () => git("ekle");
      return;
    }
    if (!kisa && maddeler.length) { kisa = ""; }
    const yer = kod => { const e = motor.kod.get(kod); return kod ? `<button class="yer" style="color:${renk(e && e.alan)}" data-kod="${esc(kod)}" title="${esc(e ? e.baslik : "")}">${esc(kod)}</button>` : ""; };
    let h = `<article class="fis"><p class="soru">${esc(r.soru)}</p>`;
    if (kisa) h += `<p class="kisa">${esc(kisa)}</p>`;
    h += `<ol>${maddeler.map(([t, k]) => `<li><span>${esc(t)}</span>${yer(k)}</li>`).join("")}</ol>`;
    h += `<div class="alt"><span>Her cümle kayıttan aynen alındı.</span><button type="button" id="indir">Fişi indir (.md)</button></div></article>`;
    if (r.kaynaklar.length) h += `<h2 class="raf-baslik">Kaynak kayıtlar</h2><div class="raf">${r.kaynaklar.map(kitap).join("")}</div>`;
    if (r.ilgili.length) h += `<h2 class="raf-baslik">Yanındaki raftan</h2><div class="raf">${r.ilgili.map(kitap).join("")}</div>`;
    $("#cevap").innerHTML = h;
    $("#indir").onclick = () => {
      const md = `# ${r.soru}\n\n${r.metin}\n\n## Kaynaklar\n\n${r.kaynaklar.map(e => `- \`${e.kod}\` ${e.baslik} (${e.alan})`).join("\n")}\n`;
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([md], {type: "text/markdown"}));
      a.download = "kutuphaneci-fis.md"; a.click(); URL.revokeObjectURL(a.href);
    };
  }
  $("#talep").addEventListener("submit", e => { e.preventDefault(); sor(); });

  // ------------------------------------------------------------ kayıt çekmecesi
  function kayitAc(kod) {
    const e = motor.kod.get(kod); if (!e) return;
    const dizi = (e.dizi || "").split("").map(b => `<span class="${b}">${b}</span>`).join("");
    const kom = motor.komsular(e).slice(0, 8).map(x => x.kayit);
    $("#cekmece").innerHTML = `<div class="ust-satir"><span>${esc(e.kod)}</span><button class="kapat" type="button">Kapat</button></div>
      <div style="display:flex;gap:16px;align-items:center;margin-top:12px">${simge(e, 86)}<div><h2>${esc(e.baslik)}</h2>
      <div style="color:${renk(e.alan)};font-weight:700">${esc(e.alan)}</div>${dizi ? `<div class="dizi">${dizi}</div>` : ""}</div></div>
      <div class="metin">${esc(e.icerik)}</div>
      ${e.kaynak ? `<p style="color:var(--soluk);font-size:14px;word-break:break-all">Kaynak: ${esc(e.kaynak)}</p>` : ""}
      ${kom.length ? `<h2 class="raf-baslik">Bağlı kayıtlar</h2><div class="raf">${kom.map(kitap).join("")}</div>` : ""}`;
    $("#cekmece").classList.add("acik");
    $("#cekmece .kapat").onclick = () => $("#cekmece").classList.remove("acik");
    $("#cekmece .kapat").focus();
  }
  document.addEventListener("click", ev => {
    const k = ev.target.closest("[data-kod]");
    if (k) { ev.preventDefault(); kayitAc(k.dataset.kod); return; }
    if ($("#cekmece").classList.contains("acik") && !ev.target.closest("#cekmece") && !ev.target.closest("#sarmal")) $("#cekmece").classList.remove("acik");
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("#cekmece").classList.remove("acik"); });

  // ------------------------------------------------------------ raflar
  let rafAlan = "";
  function raflar() {
    const say = new Map(); for (const e of motor.kayitlar) say.set(e.alan, (say.get(e.alan) || 0) + 1);
    const al = [...say].sort((a, b) => a[0].localeCompare(b[0], "tr"));
    $("#alanlar").innerHTML = `<button aria-pressed="${!rafAlan}" style="--r:var(--murekkep)" data-alan="">Tüm raflar <i>${motor.kayitlar.length}</i></button>` +
      al.map(([a, n]) => `<button aria-pressed="${rafAlan === a}" style="--r:${renk(a)}" data-alan="${esc(a)}">${esc(a)} <i>${n}</i></button>`).join("");
    $("#alanlar").querySelectorAll("button").forEach(b => b.onclick = () => { rafAlan = b.dataset.alan; $("#raf-q").value = ""; raflar(); });
    const q = $("#raf-q").value.trim();
    let list = q ? motor.ara(q, 60, rafAlan || null).map(h => h.kayit) : motor.kayitlar.filter(e => !rafAlan || e.alan === rafAlan);
    if (!q) list = list.filter(e => !/\(\d+\)$/.test(e.baslik) || rafAlan).slice(0, 300);
    $("#raf-liste").innerHTML = list.length ? list.map(kitap).join("") : `<p class="konusma">Bu rafta kayıt yok.</p>`;
  }
  $("#raf-arama").addEventListener("submit", e => { e.preventDefault(); raflar(); });

  // ------------------------------------------------------------ sarmal
  let odak = null, P = null, yaw = 0, kay = 0, surukle = null, fare = null, uzerinde = null, raf = 0, sayac = {};
  const cv = $("#sarmal"), ctx = cv.getContext("2d");
  function hr(s, k) { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10007) / 10007; }
  function sarmalAc() {
    if (!P) {
      const idx = {}; sayac = {};
      P = motor.kayitlar.map((e, n) => { idx[e.alan] = idx[e.alan] || 0; const i = idx[e.alan]++;
        return {e, n, i, r1: hr(e.kod, 1), r2: hr(e.kod, 2), r3: hr(e.kod, 3), yan: hr(e.kod, 4) < .5 ? 0 : Math.PI, th: 0, rad: 0, y: 0, a: 0, s: 2, ilk: true}; });
      sayac = idx;
    }
    lejant();
    if (!raf) dongu();
  }
  function lejant() {
    const al = Object.keys(sayac).sort((a, b) => a.localeCompare(b, "tr"));
    $("#lejant").innerHTML = `<button aria-pressed="${!odak}" style="--r:var(--murekkep)" data-o="">Tümü ${P.length}</button>` +
      al.map(a => `<button aria-pressed="${odak === a}" style="--r:${renk(a)}" data-o="${esc(a)}"><i></i>${esc(a)} ${sayac[a]}</button>`).join("");
    $("#lejant").querySelectorAll("button").forEach(b => b.onclick = () => odakla(b.dataset.o || null));
  }
  function odakla(a) {
    odak = a; kay = 0; lejant();
    $("#sarmal-ipucu").textContent = odak ? `${odak}: sürükleyerek döndür, tekerlekle sarmal boyunca kay, kayda tıkla. Esc ile geri dön.`
      : "Tüm kayıtlar dağınık bir sarmal halinde. Bir alana ya da noktaya tıkla, o alana yakınlaşır.";
  }
  function dongu() {
    raf = requestAnimationFrame(dongu);
    if (!$("#g-sarmal").classList.contains("acik")) return;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const az = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!surukle && !az) yaw += odak ? .004 : .002;
    const cx = W / 2, L = Math.max(1, P.length), TUR = 7, R = odak ? Math.min(150, W * .2) : Math.min(W * .32, 340), ADIM = 26;
    for (const p of P) {
      let th, rad, y, a, s;
      if (odak && p.e.alan === odak) { th = p.i * Math.PI / 5; rad = 1; y = 50 + p.i * ADIM - kay; a = 1; s = 6; }
      else { const t = p.n / L; th = t * TUR * 2 * Math.PI + p.yan + (p.r1 - .5) * 1.1; rad = .3 + .75 * p.r2; y = 30 + t * (H - 70) + (p.r3 - .5) * 18; a = odak ? .05 : .8; s = odak ? 1.5 : 2.4; }
      if (p.ilk || az) { Object.assign(p, {th, rad, y, a, s, ilk: false}); continue; }
      const k = .11; p.th += (th - p.th) * k; p.rad += (rad - p.rad) * k; p.y += (y - p.y) * k; p.a += (a - p.a) * k; p.s += (s - p.s) * k;
    }
    if (!odak) for (const off of [0, Math.PI]) {
      ctx.strokeStyle = off ? "#c39a4533" : "#e6e9e022"; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i <= 400; i++) { const t = i / 400, x = cx + .65 * R * Math.cos(t * TUR * 2 * Math.PI + off + yaw), y = 30 + t * (H - 70); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    } else {
      const n = sayac[odak] || 0, u0 = Math.max(0, (kay - 90) / ADIM), u1 = Math.min(n - 1, (kay + H) / ADIM);
      for (const [off, c] of [[0, "#e6e9e088"], [Math.PI, "#c39a4588"]]) {
        ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath();
        for (let u = u0, j = 0; u <= u1; u += .1, j++) { const x = cx + R * Math.cos(u * Math.PI / 5 + off + yaw), y = 50 + u * ADIM - kay; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
    }
    const pts = [];
    for (const p of P) { if (p.a < .02 || p.y < -40 || p.y > H + 40) continue; const ang = p.th + yaw; pts.push({p, x: cx + p.rad * R * Math.cos(ang), d: Math.sin(ang), ox: cx - p.rad * R * Math.cos(ang)}); }
    if (odak) for (const q of pts) if (q.p.e.alan === odak && q.p.a > .5) {
      ctx.strokeStyle = renk(odak); ctx.globalAlpha = .3 + .4 * (q.d + 1) / 2; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(q.x, q.p.y); ctx.lineTo(q.ox, q.p.y); ctx.stroke();
    }
    ctx.globalAlpha = 1; uzerinde = null;
    pts.sort((a, b) => a.d - b.d);
    for (const q of pts) {
      const der = (q.d + 1) / 2, r = q.p.s * (.6 + .6 * der);
      ctx.globalAlpha = q.p.a * (.45 + .55 * der); ctx.fillStyle = renk(q.p.e.alan);
      ctx.beginPath(); ctx.arc(q.x, q.p.y, r, 0, 7); ctx.fill();
      if (fare && q.p.a > .3 && Math.hypot(fare.x - q.x, fare.y - q.p.y) < Math.max(r + 3, 5)) uzerinde = q;
    }
    ctx.globalAlpha = 1;
    if (odak) { ctx.font = "13px 'IBM Plex Sans', sans-serif"; ctx.fillStyle = "#fbfbf6dd";
      for (const q of pts) if (q.p.e.alan === odak && q.p.a > .8 && q.d > .2) ctx.fillText(q.p.e.baslik.slice(0, 40), q.x + 12, q.p.y + 4); }
    const balon = $("#ipucu-balon");
    if (uzerinde) {
      ctx.strokeStyle = "#c39a45"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(uzerinde.x, uzerinde.p.y, odak ? 12 : 7, 0, 7); ctx.stroke();
      balon.style.display = "block"; balon.style.left = fare.cx + 14 + "px"; balon.style.top = fare.cy + 10 + "px";
      balon.textContent = `${uzerinde.p.e.baslik} (${uzerinde.p.e.alan})`;
    } else balon.style.display = "none";
  }
  cv.addEventListener("mousemove", e => { const r = cv.getBoundingClientRect(); fare = {x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY};
    if (surukle) { yaw += (e.clientX - surukle.x) * .01; if (odak) kay -= e.clientY - surukle.y; surukle = {x: e.clientX, y: e.clientY, oynadi: true}; } });
  cv.addEventListener("mouseleave", () => { fare = null; surukle = null; $("#ipucu-balon").style.display = "none"; });
  cv.addEventListener("mousedown", e => { surukle = {x: e.clientX, y: e.clientY, oynadi: false}; cv.style.cursor = "grabbing"; });
  cv.addEventListener("mouseup", () => { if (surukle && !surukle.oynadi && uzerinde) { if (odak && uzerinde.p.e.alan === odak) kayitAc(uzerinde.p.e.kod); else odakla(uzerinde.p.e.alan); } surukle = null; cv.style.cursor = "grab"; });
  cv.addEventListener("wheel", e => { if (!odak) return; e.preventDefault(); kay = Math.max(-200, Math.min(kay + e.deltaY, (sayac[odak] || 0) * 26)); }, {passive: false});
  document.addEventListener("keydown", e => { if (e.key === "Escape" && odak && $("#g-sarmal").classList.contains("acik")) odakla(null); });

  // ------------------------------------------------------------ bilgi ekle
  function parcala(metin, en = 1800) {
    const out = []; let buf = "";
    for (const p of metin.split(/\n\s*\n/)) { if ((buf + "\n\n" + p).length > en && buf) { out.push(buf); buf = p; } else buf = buf ? buf + "\n\n" + p : p; }
    if (buf.trim()) out.push(buf); return out;
  }
  async function rafaKoy(baslik, metin, alan) {
    const parcalar = parcala(metin); let n = 0;
    for (const [i, p] of parcalar.entries()) {
      const e = yerelKayit(parcalar.length > 1 ? `${baslik} (${i + 1})` : baslik, p, alan);
      motor.ekle({...e}); await DB.koy(e); n++;
    }
    P = null; ozet(); yerelListe(await DB.hepsi()); return n;
  }
  $("#ekle-form").addEventListener("submit", async e => {
    e.preventDefault();
    const metin = $("#ek-metin").value.trim(); if (!metin) return;
    const baslik = $("#ek-baslik").value.trim() || metin.split("\n")[0].slice(0, 60);
    const alan = $("#ek-alan").value.trim() || "Notlar";
    const n = await rafaKoy(baslik, metin, alan);
    $("#ek-durum").textContent = `"${baslik}" rafa kondu (${n} kayıt). Artık sorabilirsin.`;
    $("#ek-metin").value = ""; $("#ek-baslik").value = "";
  });
  const htmlMetin = h => new DOMParser().parseFromString(h, "text/html").body.textContent || "";
  async function dosyalar(files) {
    let toplam = 0;
    for (const f of files) {
      let t = await f.text();
      if (/\.html?$/i.test(f.name)) t = htmlMetin(t);
      if (/\.json$/i.test(f.name)) { try { t = JSON.stringify(JSON.parse(t), null, 1); } catch {} }
      toplam += await rafaKoy(f.name.replace(/\.[^.]+$/, ""), t, $("#ek-alan").value.trim() || "Belgeler");
    }
    $("#ek-durum").textContent = `${files.length} dosyadan ${toplam} kayıt eklendi.`;
  }
  const birak = $("#birak");
  ["dragenter", "dragover"].forEach(t => birak.addEventListener(t, e => { e.preventDefault(); birak.classList.add("uzerinde"); }));
  ["dragleave", "drop"].forEach(t => birak.addEventListener(t, e => { e.preventDefault(); birak.classList.remove("uzerinde"); }));
  birak.addEventListener("drop", e => dosyalar([...e.dataTransfer.files]));
  $("#dosyalar").addEventListener("change", e => dosyalar([...e.target.files]));
  $("#disa").addEventListener("click", async () => {
    const list = await DB.hepsi();
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(list, null, 1)], {type: "application/json"}));
    a.download = "kutuphaneci-eklemeler.json"; a.click(); URL.revokeObjectURL(a.href);
  });

  // ------------------------------------------------------------ başlat
  // ------------------------------------------------------------ boşta kalınca bilgi önerisi
  // Kullanıcı bir süre hiçbir şey yapmazsa kütüphaneci raflardan bir bilgi uzatır.
  const ILK_BEKLEME = 20000, SONRAKI = 35000;
  let bosZaman = null, sonOneri = null, oneriSayisi = 0;
  const EN_COK = 4;  // aynı boşlukta en fazla bu kadar öneri, sonra susar
  const oneriAdaylari = () => motor.kayitlar.filter(e => !/\(\d+\)$/.test(e.baslik) && e.icerik && e.baslik.length < 40);
  function bilgiSec() {
    const l = oneriAdaylari();
    for (let deneme = 0; deneme < 30 && l.length; deneme++) {
      const e = l[Math.floor(Math.random() * l.length)];
      if (sonOneri && e.kod === sonOneri.kod) continue;
      const c = Kutuphaneci.sentences(e.icerik).find(x => !/^(Kaynak:|#)/.test(x) && x.length >= 40 && x.length <= 240);
      if (c) return {e, cumle: c};
    }
    return null;
  }
  function oneriGoster() {
    if (document.hidden || !$("#g-sor").classList.contains("acik") || document.body.classList.contains("dusunuyor")) return zamanla(SONRAKI);
    if (oneriSayisi >= EN_COK) return;
    if (document.activeElement === $("#soru") && $("#soru").value.trim()) return zamanla(SONRAKI);
    const b = bilgiSec(); if (!b) return;
    // bir önceki öneriden farklı bir raftan seç
    if (sonOneri && b.e.alan === sonOneri.alan) { const b2 = bilgiSec(); if (b2 && b2.e.alan !== sonOneri.alan) Object.assign(b, b2); }
    sonOneri = b.e; oneriSayisi++;
    document.body.style.setProperty("--alan-renk", parlak(renk(b.e.alan)));
    durum("oneriyor", "Biliyor muydun?", "Raflarda gezinirken buna rastladım.");
    const o = $("#oneri");
    o.innerHTML = `<div class="raf-adi">${esc(b.e.alan)} rafı, ${esc(b.e.baslik)}</div><p>${esc(b.cumle)}</p>
      <div class="eylem"><button type="button" data-o="anlat">Daha fazlasını anlat</button><button type="button" data-o="baska">Başka bir bilgi</button></div>`;
    o.hidden = false;
    o.querySelector('[data-o="anlat"]').onclick = () => { $("#soru").value = `${b.e.baslik} nedir?`; sor(); };
    o.querySelector('[data-o="baska"]').onclick = () => { oneriSayisi = 0; oneriGoster(); };
    zamanla(SONRAKI);
  }
  function zamanla(ms) { clearTimeout(bosZaman); bosZaman = setTimeout(oneriGoster, ms); }
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach(t => document.addEventListener(t, ev => {
    if (ev.target.closest && ev.target.closest("#oneri")) return;
    oneriSayisi = 0;
    if (document.body.classList.contains("oneriyor") && !(ev.target.closest && ev.target.closest(".sahne"))) durum("bekliyor", "Ne arıyorsun? Rafları senin için tararım.", "");
    zamanla(ILK_BEKLEME);
  }, {passive: true}));
  zamanla(ILK_BEKLEME);

  ozet(); rafCiz(); etekCiz(); ornekler(); gecmisCiz(); yerelleriYukle();
  const ilk = location.hash.slice(1);
  if (["raflar", "sarmal", "ekle"].includes(ilk)) git(ilk);
})();
