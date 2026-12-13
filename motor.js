/* Kütüphaneci motoru — tarayıcıda, sunucusuz.
 *
 * Python sürümünün (dna/encoding.py, dna/store.py arama, dna/kutuphaneci.py) JavaScript karşılığı.
 * Model yok, ağ yok: veri sayfayla birlikte gelir (veri.js), arama ve cevap tamamen bu dosyada.
 *
 *   const m = new Motor(window.KUTUPHANE_VERI);
 *   m.sor("İstanbul ne zaman fethedildi?")  -> {metin, bulundu, kaynaklar, ilgili, sure}
 */
(function (root) {
  "use strict";

  // ------------------------------------------------------------ düzenli ifade yardımcısı
  // Python'un \w ve \b'si Unicode'u tanır, JavaScript'inki tanımaz. Kalıpları çevirir.
  const W = "\\p{L}\\p{N}_";
  function R(src, flags = "") {
    let out = "", inClass = false;
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (c === "\\" && i + 1 < src.length) {
        const n = src[i + 1];
        if (n === "w") { out += inClass ? W : `[${W}]`; i++; continue; }
        if (n === "b" && !inClass) { out += `(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))`; i++; continue; }
        out += c + n; i++; continue;
      }
      if (c === "[" && !inClass) inClass = true;
      else if (c === "]" && inClass) inClass = false;
      out += c;
    }
    return new RegExp(out, flags.includes("u") ? flags : flags + "u");
  }

  // ------------------------------------------------------------ kodlama (encoding.py)
  const TR = {"ı": "i", "İ": "i", "ş": "s", "Ş": "s", "ğ": "g", "Ğ": "g", "ü": "u", "Ü": "u", "ö": "o", "Ö": "o", "ç": "c", "Ç": "c"};
  const asciiFold = t => t.replace(/[ıİşŞğĞüÜöÖçÇ]/g, c => TR[c]).normalize("NFKD").replace(/[^\x00-\x7F]/g, "");
  const normalize = t => t.replace(/I/g, "ı").replace(/İ/g, "i").toLowerCase().replace(/\s+/g, " ").trim();
  function stem(w) {
    if (w.length <= 4) return w;
    const keep = w.length <= 7 ? Math.max(4, w.length - 3) : Math.max(5, w.length - 5);
    const st = w.slice(0, keep), last = st[st.length - 1];
    const soft = {"ğ": "k", "g": "k", "b": "p"};
    return soft[last] ? st.slice(0, -1) + soft[last] : st;
  }
  const WORDS = new RegExp(`[${W}]+`, "gu");
  const words = t => t.match(WORDS) || [];
  const keys = t => words(asciiFold(normalize(t))).map(stem);
  const STOPWORDS = new Set(`ne neden nedir nasıl nasil kaç kac hangi hangisi kim kime kimin nerede nereye niçin nicin
mi mı mu mü midir mıdır mudur müdür ve veya ile ya da de da ki bu şu o bir için icin gibi kadar daha en çok
işe yarar yarıyar olur olan oldu nelerdir neler zaman ama fakat hakkında hakkinda bana söyle anlat`.split(/\s+/));

  // ------------------------------------------------------------ kütüphaneci kuralları (kutuphaneci.py)
  const NOT_FOUND = "Depoda bu soruya karşılık gelen bilgi yok.";
  const AYLAR = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
  const AY = AYLAR.join("|");
  const DATE_RE = R(`\\b(?:\\d{1,2}\\s+(?:${AY})\\s+\\d{3,4}|(?:${AY})\\s+\\d{3,4}|(?:MÖ|M\\.Ö\\.|MS|M\\.S\\.)\\s*\\d{1,5}` +
    `|\\d{1,5}\\s*(?:yılında|yıllarında|yılı|yılları|yüzyılda|yüzyılın|yüzyıl)|\\d{3,4}(?:'[a-zçğıöşü]+)?)`, "gi");
  const NUM_RE = R("\\b(?:yaklaşık|ortalama|yaklaşık olarak|en az|en fazla|%)?\\s*\\d[\\d.,]*\\s*" +
    "(?:milyar|milyon|bin|yüz)?\\s*(?:ışık yılı|m/s|km/sa|km/h|km/s|km²|km2|kilometre|metre|santimetre|milimetre|km|cm|mm|kg|" +
    "gram|ton|°C|derece|yıl|gün|saat|dakika|saniye|kişi|tür|adet|kat|yüzde|litre|watt|volt|hertz|Hz|m|g)?" +
    "(?=[a-zçğıöşü'’]*(?![\\wçğıöşü]))", "gi");
  const NAME_RE = R("(?:\\b[IVX]+\\.\\s+)?\\b[A-ZÇĞİÖŞÜ][a-zçğıöşüâîû]+(?:\\s+(?:[A-ZÇĞİÖŞÜ][a-zçğıöşüâîû]+|[IVX]+\\.))*", "g");
  const CAUSE = ["çünkü", "nedeniyle", "nedeni", "sebebiyle", "sebebi", "dolayı", "yüzünden", "sonucunda",
    "sonucu", "yol açar", "yol açtı", "yol açan", "neden olur", "neden oldu", "neden olan", "etkisiyle",
    "kaynaklanır", "kaynaklanan", "tetikle", "sebep olur", "sebep olan", "bağlı olarak", "için"];
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const CAUSE_RE = R(`(?<![\\wçğıöşü])(${CAUSE.filter(m => m !== "için").map(reEsc).join("|")})(?![\\wçğıöşü])`);
  const isCause = n => CAUSE_RE.test(n);
  const VERB_NOUN = {"kur": "kuruluş", "bul": "keşif", "keşf": "keşif", "doğ": "doğum", "öl": "ölüm", "feth": "fetih",
    "başla": "başlangıç", "bit": "son", "yaz": "yazar", "icat": "icat"};
  const QUNITS = ["gün", "yıl", "saat", "dakika", "saniye", "ay", "hafta", "km", "metre", "kg", "ton", "derece", "kişi"];
  const PROCESS = ["önce", "ardından", "sonra", "daha sonra", "böylece", "sonunda", "son olarak", "ilk olarak",
    "aşamasında", "sürecinde", "oluşur", "dönüştürür", "üretir", "kullanarak", "sayesinde"];
  const DEFN_END = R("(d[ıiuü]r|t[ıiuü]r|d[ıiuü]rlar|t[ıiuü]rlar|denir|denilir|adı verilir|olarak bilinir|olarak tanımlanır|anlamına gelir)[.!]?$");
  const HEADING = /^(#|\||[-*•]\s*$|=+)/;
  const MEDIA = R("(?<![\\w])(film|dizi|yapımı|yapım|belgesel|roman|oyun|şarkı|albüm|senaryo|başrol|baş rol|netflix|vizyon)");
  const QTYPES = [
    ["karsilastir", R("\\b(farkı|farkları|farkı nedir|arasındaki fark|karşılaştır|kıyasla|mı yoksa|benzerlik)")],
    ["zaman", R("\\b(ne zaman|hangi yıl|hangi tarih|kaç yılında|hangi yüzyıl|tarihi ne|ne zamandan)")],
    ["sayi", R("\\b(kaç|ne kadar|yüzde kaç|kaçtır|nüfusu|uzunluğu|yüksekliği|hızı ne|ağırlığı|sıcaklığı)")],
    ["kisi", R("\\b(kim|kimdir|kimler|kimin|kime|kim tarafından|kurucusu|mucidi|yazarı|bestecisi)\\b")],
    ["yer", R("\\b(nerede|nereye|nereden|neresi|neresidir|neresiydi|hangi ülke|hangi şehir|hangi kıta|başkenti)")],
    ["neden", R("\\b(neden|niçin|niye|sebebi|nedeni|sebepleri|nedenleri|ne işe yarar)")],
    ["hangi", R("\\bhangisi(dir|ydi)?\\b")],
    ["liste", R("\\b(nelerdir|hangileri|türleri|çeşitleri|örnekleri|listele|say\\b|sırala|özellikleri)")],
    ["nasil", R("\\b(nasıl|ne şekilde|hangi yolla)")],
    ["tanim", R("\\b(nedir|ne demek|ne anlama|tanımı|tanımla|anlamı|açıkla|hakkında|kimdir)")],
  ];
  const QWORDS_SRC = "\\b(ne zaman|hangi yıl|hangi tarihte?|kaç yılında|hangi yüzyılda?|ne kadar|yüzde kaç|kim tarafından|" +
    "ne demek(tir)?|ne anlama gelir|ne işe yarar|hangi ülke(de|nin)?|hangi şehir(de)?|arasındaki farklar?|" +
    "farkı nedir|farkları nelerdir|nedir|nelerdir|kimdir|kimlerdir|nerede(dir)?|nereye|nereden|neresi(dir|ydi)?|" +
    "neden|niçin|niye|nasıl|kaçtır|kaç|kim|kimin|hangileri|hangisidir|hangisiydi|hangisi|hangi|mi|mı|mu|mü|midir|mıdır|" +
    "açıkla|anlat|tanımla|listele|sırala|söyle|bana|hakkında|bilgi ver|karşılaştır|ile|ve|veya|yoksa)\\b";
  const QWORDS = R(QWORDS_SRC, "g");
  const QWORDS_FULL = R("^(?:" + QWORDS_SRC + ")$");
  const VERB_SYN = [
    ["bul", "keşf", "icat", "geliştir", "tespit"], ["kur", "kurul", "kurucu", "tesis", "tarih sahnesine çık", "ortaya çık"],
    ["doğ", "doğum", "dünyaya gel"], ["öl", "ölüm", "vefat", "hayatını kaybet"],
    ["yaz", "yazar", "kaleme"], ["feth", "fetih", "ele geçir", "zapt"], ["yap", "inşa", "yaptır"],
    ["git", "gidil", "gider ", "ulaş", "varıl", "varış", "yolculuk"], ["keşf", "bul"], ["icat", "bul", "geliştir"],
    ["başla", "başlat", "çıktı"], ["bit", "sona er", "sonlan"], ["sür", "devam"],
  ];
  const VERB_END = R("(d[ıiuü]|t[ıiuü]|m[ıiuü]ş|[ıiuüae]r|l[ıiuü]r|n[ıiuü]r|[ıiuü]l[ıiuü]r|ecek|acak|yor)$");
  const NOUN_SYN = [new Set(["devl", "impa", "beyl", "kral", "sult", "hane", "cumh"]), new Set(["şehi", "kent"]), new Set(["savaş", "muha", "harp"])];
  const VERB_FALSE = new Set(["giderek", "kurum", "kurumu", "kurumsal", "kuramı", "kuram", "kurul", "kurulu"]);
  const APOS = /['’][a-zçğıöşüA-ZÇĞİÖŞÜ]+/g;

  const inter = (a, b) => { const o = new Set(); for (const x of a) if (b.has(x)) o.add(x); return o; };
  const union = (...ss) => { const o = new Set(); for (const s of ss) for (const x of s) o.add(x); return o; };
  const has = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };

  const stemCache = new Map();
  function stems(text) {
    let r = stemCache.get(text);
    if (r) return r;
    r = new Set();
    for (const w of words(normalize(text.replace(APOS, "")))) {
      if (w.length > 2 && !STOPWORDS.has(w)) { const k = keys(w); if (k.length) r.add(k[0]); }
    }
    if (stemCache.size > 50000) stemCache.clear();
    stemCache.set(text, r);
    return r;
  }
  function synExpand(st) {
    const out = new Set(st);
    for (const g of NOUN_SYN) if ([...st].some(x => g.has(x.slice(0, 4)))) for (const y of g) out.add(y);
    return out;
  }
  function verbKeys(verb) {
    const v = normalize(verb);
    const ks = [v.length >= 4 ? v.slice(0, 4) : v.slice(0, 3)];
    for (const g of VERB_SYN) if (g.some(x => v.startsWith(x))) ks.push(...g);
    return [...new Set(ks)];
  }
  function hasVerb(s, ks) {
    const n = normalize(s.replace(/['’][a-zçğıöşü]+/g, ""));
    const ws = n.split(" ");
    for (let i = 0; i < ws.length; i++) {
      if (VERB_FALSE.has(ws[i])) continue;
      if (ks.some(k => !k.includes(" ") && ws[i].startsWith(k))) return i;
    }
    for (const k of ks) if (k.includes(" ") && n.includes(k)) return n.slice(0, n.indexOf(k)).split(" ").filter(Boolean).length;
    return -1;
  }
  const SPLIT = /(?:(?<=[^A-ZÇĞİÖŞÜ\d.][a-zçğıöşü)\]"”’'][.!?…])|(?<=\d\d[.!?]))\s+(?=[A-ZÇĞİÖŞÜ0-9"“(])/u;
  function sentences(text) {
    const out = [];
    for (let block of text.split(/\n+/)) {
      block = block.trim(); if (!block) continue;
      for (let p of block.split(SPLIT)) { p = p.trim(); if (p.length > 3 && !p.startsWith("Kaynak:") && !p.startsWith("Kaynak :")) out.push(p); }
    }
    return out;
  }
  const stripChars = (s, chars) => { let a = 0, b = s.length; while (a < b && chars.includes(s[a])) a++; while (b > a && chars.includes(s[b - 1])) b--; return s.slice(a, b); };

  function analyze(question) {
    const q = stripChars(normalize(question), " ?!.");
    let kind = "genel";
    for (const [k, rx] of QTYPES) if (rx.test(q)) { kind = k; break; }
    const subject = stripChars(q.replace(QWORDS, " ").replace(/\s+/g, " "), " ,'’");
    const names = [...question.matchAll(NAME_RE)].map(m => m[0]).filter(n => !QWORDS_FULL.test(normalize(n.split(/\s+/)[0])));
    let parts = [];
    if (kind === "karsilastir") {
      const m = q.match(R("(.+?)\\s+(?:ile|ve|mı yoksa|mi yoksa)\\s+(.+?)(?:\\s+arasındaki|\\s+farkı|\\s+farkları|$)"));
      if (m) parts = [m[1], m[2]].map(p => p.replace(QWORDS, " ").trim()).filter(Boolean)
        .map(p => p.replace(/(nın|nin|nun|nün|ın|in|un|ün)$/u, "").trim());
    }
    let terms = stems(subject); if (!terms.size) terms = stems(q);
    const nameSt = union(...names.map(stems));
    const rel = new Set([...terms].filter(t => !nameSt.has(t)));
    const ws = subject.replace(/['’][a-zçğıöşü]+/g, "").split(" ").filter(w => w && !STOPWORDS.has(w));
    const verb = ws.length >= 2 && VERB_END.test(ws[ws.length - 1]) ? verbKeys(ws[ws.length - 1]) : [];
    const nounWords = (verb.length ? ws.slice(0, -1) : ws).filter(w => !["gün", "yıl", "saat", "dakika", "saniye", "hafta"].some(u => w.startsWith(u)));
    const nouns = stems(nounWords.join(" "));
    return {text: question, kind, subject, terms, names, parts, rel, verb, nouns};
  }

  const titleMatch = (subject, title) => {
    const a = stems(subject), b = stems(title);
    if (!a.size || !b.size) return 0;
    const n = inter(a, b).size; return n ? n / b.size : 0;
  };
  const same = (a, b) => { const x = stems(a), y = stems(b); return !!(x.size && y.size) && inter(x, y).size / Math.min(x.size, y.size) > 0.8; };
  const clean = t => t.replace(/\(\d+\)/g, "");

  function kindBonus(q, s) {
    const n = normalize(s), k = q.kind;
    if (k === "zaman") return DATE_ONE.test(s) ? 0.25 : -0.2;
    if (k === "sayi") return /\d/.test(s) ? 0.2 : -0.2;
    if (k === "kisi" || k === "yer") return [...s.matchAll(NAME_RE)].length > 1 ? 0.12 : 0;
    if (k === "neden") return isCause(n) ? 0.15 : 0;
    if (k === "nasil") return PROCESS.some(m => n.includes(m)) ? 0.1 : 0;
    if (k === "tanim" || k === "karsilastir") return DEFN_END.test(n) ? 0.15 : 0;
    if (k === "liste") return ((s.match(/,/g) || []).length >= 2 || s.includes(":")) ? 0.12 : 0;
    return 0;
  }
  const DATE_ONE = new RegExp(DATE_RE.source, "iu");
  const firstDate = s => { const m = s.match(DATE_ONE); return m ? m[0].trim() : null; };

  function qunit(q) {
    const m = normalize(q.text).match(R("\\bkaç\\s+(\\w+)"));
    if (m) for (const u of QUNITS) if (m[1].startsWith(u)) return u;
    return null;
  }
  function numberNear(s, terms, q) {
    const unit = q ? qunit(q) : null;
    let best = null, bd = 1e9;
    const ws = s.split(/\s+/);
    const pos = []; ws.forEach((w, i) => { if (has(stems(w), terms)) pos.push(i); });
    for (const m of s.matchAll(NUM_RE)) {
      const v = m[0].trim();
      if (!/\d/.test(v) || (/^\d{3,4}$/.test(v) && !pos.length)) continue;
      if (unit && !R(`\\b${unit}`).test(normalize(v))) continue;
      const i = s.slice(0, m.index).split(/\s+/).filter(Boolean).length;
      const d = pos.length ? Math.min(...pos.map(p => Math.abs(i - p))) : 50;
      if (d < bd) { best = v; bd = d; }
    }
    return best;
  }
  function inQuestion(name, q) {
    const qn = normalize(q.text), st = stems(name);
    return qn.includes(normalize(name)) || has(st, q.terms) || [...q.terms].some(t => [...st].some(x => t.slice(0, 4) === x.slice(0, 4)));
  }
  function personStrict(s, q) {
    const m = s.match(R("((?:[IVX]+\\.\\s+)?(?:[A-ZÇĞİÖŞÜ][a-zçğıöşüâî]+\\s+){0,3}[A-ZÇĞİÖŞÜ][a-zçğıöşüâî]+)(?:['’][a-zçğıöşü]+)?\\s+" +
      "(?:tarafından|komutasındaki|önderliğinde|liderliğinde|yönetimindeki)"));
    return m && !inQuestion(m[1], q) ? m[1] : null;
  }
  function personNear(s, q) {
    const p = personStrict(s, q); if (p) return p;
    const names = [];
    for (const m of s.matchAll(NAME_RE)) {
      const name = m[0], parts = name.split(/\s+/);
      if ((m.index === 0 && parts.length === 1) || inQuestion(name, q) || AYLAR.includes(normalize(parts[parts.length - 1]))) continue;
      names.push([s.slice(0, m.index).split(/\s+/).filter(Boolean).length, name]);
    }
    if (!names.length) return null;
    const vi = q.verb.length ? hasVerb(s, q.verb) : -1;
    if (vi < 0) return names[0][1];
    names.sort((a, b) => (Math.abs(vi - a[0]) + (a[0] > vi ? 3 : 0)) - (Math.abs(vi - b[0]) + (b[0] > vi ? 3 : 0)));
    return names[0][1];
  }
  function dateNear(s, q) {
    const ms = [...s.matchAll(DATE_RE)];
    if (!ms.length) return null;
    const vi = q.verb.length ? hasVerb(s, q.verb) : -1;
    if (vi < 0) return ms[0][0].trim();
    let best = ms[0], bd = 1e9;
    for (const m of ms) { const d = Math.abs(s.slice(0, m.index).split(/\s+/).filter(Boolean).length - vi); if (d < bd) { bd = d; best = m; } }
    return best[0].trim();
  }
  function nameNotIn(s, q) {
    for (const m of s.matchAll(NAME_RE)) {
      const name = m[0].replace(/['’][a-zçğıöşü]+$/u, "");
      if (m.index === 0 && name.split(/\s+/).length === 1) continue;
      if (inQuestion(name, q) || AYLAR.includes(normalize(name.split(/\s+/)[0]))) continue;
      return name;
    }
    return null;
  }
  function place(s, q) {
    const qn = normalize(q.text);
    if (qn.includes("başkent")) {
      const m = s.match(R("[Bb]aşkenti\\s+([A-ZÇĞİÖŞÜ][\\wçğıöşü]+)")) || s.match(R("^\\s*([A-ZÇĞİÖŞÜ][\\wçğıöşü]+(?:\\s+[A-ZÇĞİÖŞÜ][\\wçğıöşü]+)*),?\\s+.*başkent"));
      if (m && !inQuestion(m[1], q)) return m[1].replace(/['’].*$/u, "");
    }
    for (const m of s.matchAll(R("\\b([A-ZÇĞİÖŞÜ][\\wçğıöşüâî]+(?:\\s+[A-ZÇĞİÖŞÜ][\\wçğıöşüâî]+)*)['’](?:da|de|ta|te|ya|ye|a|e|dan|den)\\b", "g"))) {
      const name = m[1];
      if (!inQuestion(name, q) && !AYLAR.includes(normalize(name.split(/\s+/)[0]))) return name;
    }
    return nameNotIn(s, q);
  }
  const hasRel = (s, q) => { if (!q.rel.size) return true; const st = [...stems(s)]; return [...q.rel].some(t => st.some(x => x.slice(0, 4) === t.slice(0, 4))); };
  const relFirst = (cands, q) => cands.filter(c => hasRel(c.sent, q)).concat(cands.filter(c => !hasRel(c.sent, q)));
  function pick(cands, fn) { for (const c of cands.slice(0, 6)) { const v = fn(c.sent); if (v) return [v, [c]]; } return [null, []]; }
  function bestFact(cands, q, fn) {
    let best = null, bs = -9;
    const nq = q.nouns.size ? q.nouns : q.terms;
    for (const c of cands.slice(0, 10)) {
      const v = fn(c.sent); if (!v) continue;
      let sc = c.score;
      sc += has(stems(c.sent), nq) ? 0.3 : (has(stems(c.title), nq) ? 0.2 : 0);
      sc += q.kind === "kisi" && personStrict(c.sent, q) ? 0.25 : 0;
      sc += q.verb.length && hasVerb(c.sent, q.verb) >= 0 ? 0.2 : 0;
      sc += c.th >= 0.5 && c.pos <= 2 ? 0.15 : 0;
      if (q.kind === "zaman" && q.verb.length && c.sent.split(/\s+/).length <= 6 && hasVerb(c.sent, q.verb) >= 0) sc += 0.35;
      if (q.verb.length && isModifier(c.sent, q)) sc -= 0.5;
      if (MEDIA.test(normalize(c.sent)) && !MEDIA.test(normalize(q.text))) sc -= 0.3;
      if (sc > bs) { best = [v, c]; bs = sc; }
    }
    return best ? [best[0], [best[1]]] : [null, []];
  }
  function definition(cands, q) {
    const subj = q.subject;
    const own = cands.slice(0, 15).filter(c => c.th >= 0.99 && c.pos === 0 && c.sent.split(/\s+/).length >= 5);
    if (own.length) {
      const dfn = own.filter(c => DEFN_END.test(normalize(c.sent)));
      // "Kara delik, ... bölgesidir." gibi konunun adıyla başlayan tanım, "Dev kara delik adayları ...dır"dan önce
      const bas = normalize(subj).slice(0, Math.max(4, subj.length - 3));
      const ilk = c => (normalize(c.sent).startsWith(bas) ? 0 : 1);
      return (dfn.length ? dfn : own).reduce((a, b) => ((ilk(b) - ilk(a)) || (b.code < a.code ? -1 : 1)) < 0 ? b : a);
    }
    for (const c of cands.slice(0, 10)) {
      const n = normalize(c.sent);
      if (c.th >= 0.5 && c.pos <= 2 && c.sent.split(/\s+/).length >= 5) return c;
      if (subj && n.startsWith(subj.slice(0, Math.max(4, subj.length - 3))) && DEFN_END.test(n)) return c;
    }
    return null;
  }

  // ---------------------------------------------------------- ad, sayım, niteleyici
  const AD = "[A-ZÇĞİÖŞÜ][a-zçğıöşüâîû]+(?:\\s+[A-ZÇĞİÖŞÜ][a-zçğıöşüâîû]+)?";
  const COORD_NAMES = new RegExp(`(${AD}(?:\\s*,\\s*${AD})*\\s+(?:ve|ile)\\s+${AD})`, "gu");
  const COUNT_RE = R("(?<![\\w])(iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|\\d+)(?![\\w])");
  const HEAD_OK = new Set(["devl", "impa", "beyl", "kral", "sult", "hane", "cumh", "şehi", "kent", "ülke", "halk", "hükü"]);
  function head(q) {
    let ws = q.subject.replace(/['’][a-zçğıöşü]+/gu, "").split(/\s+/).filter(w => w && !STOPWORDS.has(w));
    if (q.verb.length && ws.length >= 2) ws = ws.slice(0, -1);
    for (const w of ws.reverse()) { const st = stems(w); if (st.size) return [...st][0]; }
    return null;
  }
  function wordIndex(s, s4) {
    const ws = s.split(/\s+/);
    for (let i = 0; i < ws.length; i++) if ([...stems(ws[i])].some(x => x.slice(0, 4) === s4)) return i;
    return -1;
  }
  function nameNear(s, q) {
    const h = head(q);
    if (!h) return nameNotIn(s, q);
    const hi = wordIndex(s, h.slice(0, 4)); if (hi < 0) return null;
    let best = null, bd = 1e9; const qn = normalize(q.text);
    for (const m of s.matchAll(NAME_RE)) {
      const name = m[0].replace(/['’][a-zçğıöşü]+$/u, ""), st = [...stems(name)];
      const tum = st.length && st.every(x => [...q.terms].some(t => t.slice(0, 4) === x.slice(0, 4)));
      if ((m.index === 0 && name.split(/\s+/).length === 1) || tum || qn.includes(normalize(name)) || AYLAR.includes(normalize(name.split(/\s+/)[0]))) continue;
      const i = s.slice(0, m.index).split(/\s+/).filter(Boolean).length;
      const d = Math.abs(i - hi) - (i > hi ? 0.5 : 0);
      if (d < bd) { best = name; bd = d; }
    }
    return best;
  }
  function isModifier(s, q) {
    const ws = normalize(s).split(/\s+/).map(w => w.replace(R("[^\\wâîû]", "g"), ""));
    for (let i = 0; i < ws.length - 1; i++) {
      if (![...stems(ws[i])].some(x => [...q.nouns].some(t => t.slice(0, 4) === x.slice(0, 4)))) continue;
      const nx = ws[i + 1];
      if (nx.length >= 5 && /(s[ıiuü]|[ıiuü])$/u.test(nx) && !HEAD_OK.has(nx.slice(0, 4)) && ![...q.terms].some(t => nx.startsWith(t.slice(0, 4)))) return true;
    }
    return false;
  }
  function countList(cands, ctx, q) {
    const h = head(q); if (!h) return [[], null];
    const byCode = new Map(ctx.map(e => [e.kod, e]));
    for (const c of cands.slice(0, 10)) {
      if (!COUNT_RE.test(normalize(c.sent)) || wordIndex(c.sent, h.slice(0, 4)) < 0) continue;
      const e = byCode.get(c.code), ss = e ? sentences(e.icerik) : [c.sent];
      const i = Math.max(0, ss.indexOf(c.sent));
      for (const [k, s2] of ss.slice(i, i + 3).entries()) {
        for (const m of s2.matchAll(COORD_NAMES)) {
          const names = m[1].split(R("\\s*,\\s*|\\s+ve\\s+|\\s+ile\\s+")).map(n => n.trim().replace(/['’][a-zçğıöşü]+$/u, "")).filter(n => n && !inQuestion(n, q));
          if (names.length >= 2) return [names, {...c, sent: s2, pos: c.pos + k}];
        }
      }
    }
    return [[], null];
  }

  function titleInQuestion(title, q) {
    const st = [...stems(clean(title))];
    return st.length > 0 && st.every(x => [...q.terms].some(t => t.slice(0, 4) === x.slice(0, 4)));
  }
  function causeOfSubject(n, q) {
    const nn = q.nouns.size ? q.nouns : q.terms;
    for (const m of n.matchAll(new RegExp(CAUSE_RE.source, "gu"))) {
      const aktif = ["neden", "yol", "sebep"].includes(m[1].split(" ")[0]);
      // "X neden olan" (özne önce) ya da "ölümüne neden olan ... depremi" (özne sonra)
      const prev = n.slice(0, m.index).split(/\s+/).filter(Boolean).slice(aktif ? -8 : -2)
        .concat(aktif ? n.slice(m.index + m[0].length).split(/\s+/).filter(Boolean).slice(0, 5) : []);
      if (prev.some(w => [...stems(w)].some(x => [...nn].some(t => t.slice(0, 4) === x.slice(0, 4))))) return true;
    }
    return false;
  }
  function ownDefinition(cands, q) {
    const ws = q.subject.split(" ");
    const sub = q.verb.length && ws.length >= 2 ? ws.slice(0, -1).join(" ") : q.subject;
    const own = cands.filter(c => titleMatch(sub, clean(c.title)) >= 0.99 && c.pos <= 1 && c.sent.split(/\s+/).length >= 5);
    const dfn = c => DEFN_END.test(normalize(c.sent)) ? 0 : 1;
    const bas = normalize(sub).slice(0, Math.max(4, sub.length - 3));
    const tam = c => normalize(c.sent).startsWith(bas) && !dfn(c) ? 0 : 1;   // "Kara delik, ... bölgesidir."
    const parca = c => /\(\d+\)$/.test(c.title) ? 1 : 0;
    own.sort((a, b) => (tam(a) - tam(b)) || (parca(a) - parca(b)) || (dfn(a) - dfn(b)) || a.pos - b.pos || b.score - a.score);
    return own[0] || null;
  }
  function listItems(cands, ctx, q) {
    const [adlar, ac] = countList(cands, ctx, q);
    if (adlar.length) return [adlar, ac];
    const BUL = /^\s*(?:\d+[.)]|[-*•])\s+/;
    for (const e of ctx.slice(0, 3)) {
      if (has(q.terms, stems(e.baslik))) {
        const items = e.icerik.split("\n").filter(l => BUL.test(l)).map(l => stripChars(l.replace(BUL, ""), " ."));
        if (items.length >= 2) return [items.map(i => i.slice(0, 80)), null];
      }
    }
    let best = null, bs = 0;
    for (const c of cands.slice(0, 10)) {
      const s = c.sent; let head, tail;
      if (s.includes(":")) { head = s.slice(0, s.indexOf(":")); tail = s.slice(s.indexOf(":") + 1); }
      else { const m = s.match(R("\\b(şunlardır|sırasıyla|şunlar|bunlar)\\b")); [head, tail] = m ? [s.slice(0, m.index), s.slice(m.index + m[0].length)] : ["", s]; }
      let parts = tail.split(R(",\\s*|\\s+ve\\s+|\\s+ile\\s+")).map(p => stripChars(p.trim(), " .")).filter(Boolean);
      parts = parts.filter(p => { const n = p.split(/\s+/).length; return n >= 1 && n <= 4; }).map(p => p.replace(/['’][a-zçğıöşü]+$/u, ""));
      if (parts.length < 3) continue;
      let sc = c.score + 0.05 * Math.min(parts.length, 10);
      if (head && has(stems(head.split(/\s+/).slice(-6).join(" ")), q.terms)) sc += 0.5; else if (head) sc += 0.1;
      if (parts.filter(p => p[0] && p[0] !== p[0].toLocaleLowerCase("tr")).length >= 0.7 * parts.length) sc += 0.1;
      if (sc > bs) { best = [parts, c]; bs = sc; }
    }
    return best || [[], null];
  }

  // ------------------------------------------------------------ motor

  class Motor {
    constructor(veri) {
      this.veri = veri;
      this.alanlar = veri.alanlar.map((a, i) => ({...a, i}));
      this.kayitlar = veri.kayitlar.map((r, i) => ({i, kod: r[0], alan: this.alanlar[r[1]].ad, baslik: r[2], icerik: r[3],
        kaynak: r[4] || "", konum: r[5] ?? i, dizi: r[6] || ""}));
      this.kod = new Map(this.kayitlar.map(e => [e.kod, e]));
      this.komsu = this.kayitlar.map(() => []);
      for (const [a, b, t] of veri.baglar || []) { this.komsu[a].push([b, t]); this.komsu[b].push([a, t]); }
      this._dizinle();
    }
    // BM25 dizini: anahtarların ilk 4 harfi (SQLite FTS5'teki önek aramasının karşılığı)
    _dizinle() {
      this.ix = new Map(); this.uz = new Float32Array(this.kayitlar.length);
      let top = 0;
      this.kayitlar.forEach((e, i) => {
        const ks = keys(`${e.baslik}\n${e.icerik}`);
        this.uz[i] = ks.length; top += ks.length;
        this._koy(i, ks);
        this._basligaKoy(e);
      });
      this.ort = top / Math.max(1, this.kayitlar.length);
    }
    // her anahtar iki kez dizinlenir: tam hâli ("=fotosentez") ve 4 harflik öneki ("foto").
    // tam eşleşme asıl puanı verir; önek yalnızca çekim eklerini yakalamak için, düşük ağırlıkla.
    _koy(i, ks) {
      const tf = new Map();
      for (const k of ks) { for (const p of [k.length >= 4 ? k.slice(0, 4) : k, "=" + k]) tf.set(p, (tf.get(p) || 0) + 1); }
      for (const [p, n] of tf) { let l = this.ix.get(p); if (!l) this.ix.set(p, l = []); l.push(i, n); }
    }
    // başlık dizini: başlığı soruda geçen madde, gövdesinde kelime çok geçen uzun maddeden önce gelsin
    _basligaKoy(e) {
      if (!this.tix) this.tix = new Map();
      const tam = new Set(keys(clean(e.baslik)));
      e._tk = tam.size;
      const ks = new Set([...tam].flatMap(k => ["=" + k, k.length >= 4 ? k.slice(0, 4) : k]));
      for (const p of ks) { let l = this.tix.get(p); if (!l) this.tix.set(p, l = []); l.push(e.i); }
    }
    ekle(e) {  // tarayıcıda eklenen kayıt
      e.i = this.kayitlar.length; this.kayitlar.push(e); this.kod.set(e.kod, e); this.komsu.push([]);
      const ks = keys(`${e.baslik}\n${e.icerik}`); this._koy(e.i, ks);
      const u = new Float32Array(this.kayitlar.length); u.set(this.uz); u[e.i] = ks.length; this.uz = u;
      this._basligaKoy(e);
    }
    ara(sorgu, k = 5, alan = null) {
      const plain = words(normalize(sorgu)).filter(w => !STOPWORDS.has(w));
      const tamlar = [...new Set(keys(plain.join(" ")).filter(x => x.length > 1))];
      const terimler = [...new Set(tamlar.flatMap(x => ["=" + x, x.length >= 4 ? x.slice(0, 4) : x]))];
      const N = this.kayitlar.length, k1 = 1.2, b = 0.75, puan = new Map();
      for (const t of terimler) {
        const l = this.ix.get(t); if (!l) continue;
        const agirlik = t[0] === "=" ? 1 : 0.35;
        const df = l.length / 2, idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        for (let j = 0; j < l.length; j += 2) {
          const i = l[j], tf = l[j + 1];
          if (alan && this.kayitlar[i].alan !== alan) continue;
          puan.set(i, (puan.get(i) || 0) + agirlik * idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * this.uz[i] / this.ort)));
        }
      }
      // başlık: sorgu terimleri başlığı ne kadar kapsıyor; maddenin ilk parçası "(n)"li parçalardan önde
      const bt = new Map();
      for (const t of terimler) for (const i of this.tix.get(t) || []) if (puan.has(i)) bt.set(i, (bt.get(i) || 0) + (t[0] === "=" ? 1 : 0.3));
      if (puan.size) {
        const tavan = Math.max(...puan.values());
        for (const [i, n] of bt) {
          const e = this.kayitlar[i], kapsam = n / Math.max(1, e._tk);
          let ek = tavan * (0.6 * Math.min(1, kapsam) + 0.2 * Math.min(1, n / Math.max(1, tamlar.length)));
          if (kapsam >= 0.99 && !/\(\d+\)$/.test(e.baslik)) ek += tavan * 0.15;
          puan.set(i, puan.get(i) + ek);
        }
      }
      if (!puan.size) return [];
      const enIyi = Math.max(...puan.values()) || 1;
      return [...puan].sort((x, y) => y[1] - x[1]).slice(0, k).map(([i, p]) => ({kayit: this.kayitlar[i], puan: p / enIyi}));
    }
    komsular(e) { return this.komsu[e.i].map(([j, t]) => ({kayit: this.kayitlar[j], tur: t})); }

    // Librarian._find karşılığı
    bul(soru, alan) {
      const h = this.ara(soru, 6, alan);
      return h.length ? h.filter(x => x.puan >= 0.4 * h[0].puan) : [];
    }
    _baglam(q, contexts) {
      const out = [], seen = new Set();
      const add = e => { if (e && !seen.has(e.kod)) { seen.add(e.kod); out.push(e); } };
      for (const t of (q.parts.length ? q.parts : [q.subject])) {
        if (!t) continue;
        // konunun kendi maddesi: önce "(n)"siz giriş parçası, sonra en iyi iki parça
        const own = this.ara(t, 12).filter(h => titleMatch(t, clean(h.kayit.baslik)) >= 0.99);
        own.sort((a, b) => /\(\d+\)$/.test(a.kayit.baslik) - /\(\d+\)$/.test(b.kayit.baslik));
        for (const h of own.slice(0, 3)) add(h.kayit);
      }
      if (q.subject) {
        // başlığının her kelimesi soruda geçen maddeler: başlık dizininden doğrudan
        const ids = new Set();
        for (const k of keys(q.subject)) for (const t of ["=" + k, k.length >= 4 ? k.slice(0, 4) : k]) for (const i of this.tix.get(t) || []) ids.add(i);
        const own = [...ids].map(i => this.kayitlar[i]).filter(e => titleInQuestion(e.baslik, q));
        const parca = e => /\(\d+\)$/.test(e.baslik) ? 1 : 0;
        own.sort((a, b) => (b._tk - a._tk) || (parca(a) - parca(b)) || a.i - b.i);
        for (const e of own.slice(0, 2)) add(e);
      }
      if (q.verb.length && q.nouns.size) {
        const vn = Object.entries(VERB_NOUN).find(([k]) => q.verb[0].startsWith(k) || q.verb.includes(k));
        const ws = q.subject.split(" ").filter(w => has(stems(w), q.nouns));
        for (const h of this.ara([...ws, vn ? vn[1] : ""].join(" ").trim(), 5)) if (has(stems(h.kayit.baslik), q.nouns)) add(h.kayit);
      }
      if (q.kind === "neden" && q.subject)
        for (const h of this.ara(`${q.subject} nedeni oluşur kaynaklanır sonucu hareketi`, 12)) if (has(stems(h.kayit.baslik), q.terms)) add(h.kayit);
      if (q.parts.length) for (const h of this.ara(q.parts.join(" "), 4)) add(h.kayit);
      for (const e of contexts) add(e);
      for (const e of out.slice(0, 2)) for (const {kayit: n} of this.komsular(e).slice(0, 3)) if (has(stems(n.baslik), q.terms)) add(n);
      return out.slice(0, 12);
    }
    _adaylar(q, ctx) {
      const per = ctx.map(e => {
        let ss = sentences(e.icerik).filter(s => !HEADING.test(s) && s.split(/\s+/).length >= 3);
        if (q.kind === "zaman") ss = ss.concat(e.icerik.split("\n").filter(h => h.trimStart().startsWith("#") && /\d{3,4}/.test(h)).map(h => stripChars(h, "# ").trim()));
        return [e, ss];
      });
      const df = new Map(); let nAll = 0;
      for (const [, ss] of per) for (const s of ss) { nAll++; for (const t of inter(stems(s), q.terms)) df.set(t, (df.get(t) || 0) + 1); }
      nAll = Math.max(1, nAll);
      const w = new Map([...q.terms].map(t => [t, 1 + Math.log(1 + nAll / (1 + (df.get(t) || 0)))]));
      const wsum = [...w.values()].reduce((a, b) => a + b, 0) || 1;
      const cands = [], mediaQ = MEDIA.test(normalize(q.text));
      per.forEach(([e, ss], rank) => {
        if (!ss.length) return;
        const th = Math.max(titleMatch(q.subject, clean(e.baslik)), ...q.parts.map(p => titleMatch(p, clean(e.baslik))));
        ss.forEach((s, pos) => {
          const st = stems(s);
          let cover = 0; for (const t of q.terms) if (st.has(t)) cover += w.get(t); cover /= wsum;
          if (cover === 0 && th < 0.5) return;
          let score = 0.55 * cover + 0.25 * th;
          score += th >= 0.5 ? 0.12 / (1 + pos) : 0;
          score += kindBonus(q, s);
          score -= 0.02 * rank;
          if (s.length > 400) score -= 0.05;
          if (!mediaQ && MEDIA.test(normalize(s))) score -= 0.15;
          cands.push({score, sent: s, code: e.kod, title: e.baslik, rank, pos, th});
        });
      });
      return cands.sort((a, b) => b.score - a.score);
    }
    cevapla(question, contexts, maxSupport = 3) {
      const q = analyze(question);
      const ctx = this._baglam(q, contexts);
      const allc = this._adaylar(q, ctx);
      let cands = allc.filter(c => c.score >= 0.2);
      if (!cands.length) return {metin: NOT_FOUND, q};
      let short = null, used = [];
      const nq = normalize(question);
      const factual = ["zaman", "sayi", "yer"].includes(q.kind) || (q.kind === "kisi" && !nq.includes("kimdir"));
      if (factual && q.verb.length) {
        const nounsOk = c => {
          const have = union(synExpand(stems(c.sent)), stems(clean(c.title)));
          const need = q.nouns;
          return !need.size || inter(need, have).size >= Math.max(1, need.size - (need.size >= 3 ? 1 : 0));
        };
        const vc = allc.filter(c => hasVerb(c.sent, q.verb) >= 0 && nounsOk(c));
        if (!vc.length) return {metin: NOT_FOUND, q};
        cands = vc;
      }
      if (q.kind === "zaman") {
        [short, used] = bestFact(cands, q, s => dateNear(s, q));
        // "Kuruluş (1299-1453)" gibi bölüm başlığı kanıt olarak zayıf: aynı tarihi taşıyan tam cümleyi göster
        if (short && used[0] && used[0].sent.split(/\s+/).length <= 6) {
          const yil = (short.match(/\d{3,4}/) || [""])[0];
          const tam = cands.find(c => c.sent.split(/\s+/).length > 6 && yil && c.sent.includes(yil) && hasVerb(c.sent, q.verb) >= 0)
            || allc.find(c => c.sent.split(/\s+/).length > 6 && yil && c.sent.includes(yil) && has(stems(c.sent), q.nouns.size ? q.nouns : q.terms));
          if (tam) used = [tam];
        }
      }
      else if (q.kind === "sayi") { [short, used] = bestFact(cands, q, s => numberNear(s, q.terms, q)); if (!short && qunit(q)) return {metin: NOT_FOUND, q}; }
      else if (q.kind === "kisi" && !R("\\bkimdir\\b").test(nq)) [short, used] = bestFact(cands, q, s => personNear(s, q));
      else if (q.kind === "hangi") [short, used] = bestFact(cands, q, s => nameNear(s, q));
      else if (q.kind === "yer") [short, used] = pick(relFirst(cands, q), s => place(s, q));
      else if (q.kind === "tanim" || q.kind === "kisi") { const d = definition(cands, q); if (d) used = [d]; }
      else if (q.kind === "liste") { const [items, c] = listItems(cands, ctx, q); if (items.length) { short = items.slice(0, 12).join(", "); used = c ? [c] : []; } }
      else if (q.kind === "neden") {
        const nn = q.nouns.size ? q.nouns : q.terms;
        const pool = allc.filter(c => has(stems(c.sent), nn) || c.th >= 0.5);
        const cs = c => {
          const n = normalize(c.sent);
          let sc = c.score + 0.4 * isCause(n);
          sc += 0.3 * R("(oluşur|oluşmaktadır|meydana gelir|kaynaklanır|kaynaklanmaktadır|sonucu\\b)").test(n);
          if (R("\\b\\w+(e|a|ye|ya)\\s+bağlı\\b|sırasında|ardından|sonrası|neden olabilir|yol açabilir|yol açar|çıkabilir").test(n)) sc -= 0.8;
          if (DEFN_END.test(n)) sc -= 0.6;
          if (causeOfSubject(n, q)) sc -= 1.0;
          return sc;
        };
        used = pool.filter(c => isCause(normalize(c.sent))).sort((a, b) => cs(b) - cs(a)).filter(c => cs(c) > c.score).slice(0, 2);
      } else if (q.kind === "nasil") {
        const sub = q.subject.split(" ").slice(0, -1).join(" ") || q.subject;
        const d = ownDefinition(allc, q) || definition(allc, {...q, kind: "tanim", subject: sub, terms: q.nouns.size ? q.nouns : q.terms});
        const proc = cands.slice(0, 12).filter(c => PROCESS.some(m => normalize(c.sent).includes(m)) && c !== d);
        used = (d ? [d] : []).concat(proc.slice(0, 2));
      } else if (q.kind === "karsilastir" && q.parts.length === 2) {
        const [a, b] = q.parts.map(stems);
        const both = allc.filter(c => { const st = stems(c.sent); return has(st, a) && has(st, b) &&
          R("\\b(aksine|farklı olarak|oysa|ise|farkı|karşın|buna karşılık|yerine)\\b").test(normalize(c.sent)); });
        const lead = c => has(stems(c.sent.split(/\s+/)[0]), union(a, b)) ? 1 : 0;
        used = both.sort((x, y) => lead(y) - lead(x) || y.score - x.score).slice(0, 1);
        for (const p of q.parts) {
          const own = cands.filter(c => titleMatch(p, clean(c.title)) >= 0.5);
          const d = definition(own.length ? own : cands, {...q, kind: "tanim", subject: p, terms: stems(p)});
          if (d && !used.includes(d)) used.push(d);
        }
      }
      const support = [...used];
      for (const c of (q.kind === "neden" && used.length ? [] : cands)) {
        if (support.length >= maxSupport) break;
        if (support.includes(c) || support.some(s => same(c.sent, s.sent))) continue;
        if (MEDIA.test(normalize(c.sent)) && !MEDIA.test(normalize(q.text))) continue;
        if (support.length && c.score < 0.6 * cands[0].score) break;
        support.push(c);
      }
      if (!used.length) support.sort((x, y) => x.rank - y.rank || x.pos - y.pos);
      const lines = [];
      if (short) lines.push(`Cevap: ${stripChars(short, " ,;:")}.`);
      for (const c of support) lines.push(`- ${c.sent} [${c.code}]`);
      return {metin: lines.join("\n") || NOT_FOUND, q};
    }
    sor(soru, alan = null) {
      const t0 = performance.now();
      const hits = this.bul(soru, alan);
      if (!hits.length) return {soru, metin: NOT_FOUND, bulundu: false, kaynaklar: [], ilgili: [], tur: analyze(soru).kind, sure: performance.now() - t0};
      const {metin, q} = this.cevapla(soru, hits.map(h => h.kayit));
      const bulundu = metin !== NOT_FOUND;
      const kullanilan = new Set([...metin.matchAll(/\[([A-Z0-9]+-\d{6})\]/g)].map(m => m[1]));
      const kaynaklar = [...kullanilan].map(k => this.kod.get(k)).filter(Boolean);
      const seen = new Set(kaynaklar.map(e => e.kod)), ilgili = [];
      for (const e of kaynaklar.slice(0, 2)) for (const {kayit: n} of this.komsular(e)) if (!seen.has(n.kod)) { seen.add(n.kod); ilgili.push(n); }
      return {soru, metin, bulundu, kaynaklar, ilgili: ilgili.slice(0, 5), tur: q.kind, sure: performance.now() - t0};
    }
  }

  const api = {Motor, analyze, keys, normalize, asciiFold, stem, sentences, NOT_FOUND};
  if (typeof module !== "undefined") module.exports = api; else root.Kutuphaneci = api;
})(typeof window !== "undefined" ? window : globalThis);
