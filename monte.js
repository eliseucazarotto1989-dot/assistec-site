/* Assistec — "Monte a sua cadeira": a tela da página de cada modelo, com as cores por parte, as peças com foto e os acessórios.
   Lê monte/m/<modelo>.json e monte/cores.json, gerados do catálogo oficial (ferramentas/gerar_monte.py). Nunca mostra preços.
   Quem chama é o showroom.js (telaProduto). Se os dados do modelo não abrirem, o showroom.js fica com a tela antiga. */
window.Monte = (() => {
    'use strict';
    const PASTA = 'monte/';
    const pega = f => fetch(PASTA + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
    const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
    const bot = (c, f, txt) => { const b = el('button', c, txt); b.type = 'button'; if (f) b.addEventListener('click', f); return b; };
    const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
    const minus = s => s.charAt(0).toLowerCase() + s.slice(1);
    const maius = s => s.charAt(0).toUpperCase() + s.slice(1);

    // ---------- conta da cor: a luz da foto × o tom da cor nova (só o tom muda; a textura é a da foto) ----------
    const LIN = new Float32Array(256), SR = new Uint8Array(16385);
    for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
    for (let i = 0; i <= 16384; i++) { const c = i / 16384; SR[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055)); }
    const ombro = x => x <= .7 ? x : .7 + .29 * (1 - Math.exp(-(x - .7) / .29));      // o claro não estoura
    const lin = h => [1, 3, 5].map(k => LIN[parseInt(h.substr(k, 2), 16)]);
    const abreImagem = src => new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error(src)); m.src = src; });
    function pontos(m, w, h, x, y, lw, lh, fundo) {
        const t = document.createElement('canvas'); t.width = w; t.height = h;
        const q = t.getContext('2d', { willReadFrequently: true }); if (fundo !== 'nada') { q.fillStyle = fundo || '#000'; q.fillRect(0, 0, w, h); } q.imageSmoothingEnabled = false;
        q.drawImage(m, x, y, lw, lh); return q.getImageData(0, 0, w, h).data;
    }
    const canal = (d, n) => { const u = new Uint8Array(n); for (let k = 0; k < n; k++) u[k] = d[k * 4]; return u; };
    function camadas(v, f) {
        const w = f.w, h = f.h, n = w * h, b = pontos(v[0], w, h, f.px || 0, f.py || 0, f.iw || w, f.ih || h, '#fff'), E = new Float32Array(n * 3);
        for (let i = 0, a = 0; i < n * 4; i += 4) { E[a++] = LIN[b[i]]; E[a++] = LIN[b[i + 1]]; E[a++] = LIN[b[i + 2]]; }
        const caixa = (m, q) => canal(pontos(m, w, h, q[0], q[1], q[2] - q[0], q[3] - q[1]), n);
        const t = f.p.find(x => x.k === 't');
        return { w, h, E, W: f.p.map((x, j) => caixa(v[j + 1], x.b)), S: f.enc ? caixa(v[f.p.length + 1], t.b) : null };
    }
    const cofre = new Map(); let guarda = 4;                                            // as últimas fotos abertas
    function carrega(f) {
        const id = f.u ?? f.i;
        if (!cofre.has(id)) {
            cofre.set(id, Promise.all(['base', ...f.p.map(x => x.k), ...(f.enc ? ['enc'] : [])].map(k => abreImagem(`${PASTA}${f.cena ? 'braco' : 'foto'}/${id}_${k}.webp`))).then(v => camadas(v, f)));
            cofre.get(id).catch(() => cofre.delete(id));
            if (cofre.size > guarda) cofre.delete(cofre.keys().next().value);
        }
        return cofre.get(id);
    }
    // ---------- outra base, outro braço, e o apoio de cabeça posto ou tirado: só os pontos da foto que mudam, por cima das camadas dela ----------
    // r = { id: base/<foto>_<base>, outro/<foto>_<braço> ou cab/<foto>, b: o lugar na foto, m: a força de cada máscara que vem junto (<id>_<parte>.webp) }. h é o plástico do apoio; enc, a metade de cima nas cadeiras de duas cores.
    const cofreB = new Map(); let vestida = null;                                       // vestida: a última foto montada
    function remendo(r) {
        if (!cofreB.has(r.id)) {
            const [x0, y0, x1, y1] = r.b, w = x1 - x0, h = y1 - y0, ks = Object.keys(r.m);
            cofreB.set(r.id, Promise.all(['', ...ks.map(k => '_' + k)].map(k => abreImagem(PASTA + r.id + k + '.webp'))).then(([d, ...v]) => ({ d: pontos(d, w, h, 0, 0, w, h, 'nada'), m: Object.fromEntries(ks.map((k, i) => [k, canal(pontos(v[i], w, h, 0, 0, w, h), w * h)])) })));
            cofreB.get(r.id).catch(() => cofreB.delete(r.id));
            if (cofreB.size > 32) cofreB.delete(cofreB.keys().next().value);
        }
        return cofreB.get(r.id);
    }
    // f: 1 = o pedaço tem a sua versão com o tecido da foto oficial, para quando o cliente não escolheu cor. O mapa de cores deixa alguns tecidos mais claros, ou sem o pontilhado, e o lugar do braço antigo aparecia
    function comTecido(r) {
        if (!r.f) return null; const id = r.id + '_foto', w = r.b[2] - r.b[0], h = r.b[3] - r.b[1];
        if (!cofreB.has(id)) { cofreB.set(id, abreImagem(PASTA + id + '.webp').then(m => pontos(m, w, h, 0, 0, w, h)).catch(() => { cofreB.delete(id); return null; })); if (cofreB.size > 32) cofreB.delete(cofreB.keys().next().value); }
        return cofreB.get(id);
    }
    function veste(f, rs) {
        const id = [f.u ?? f.i, ...rs.map(r => r.id)].join('+'); if (vestida && vestida.id === id) return Promise.resolve(vestida.C);
        return Promise.all([carrega(f), ...rs.map(remendo)]).then(([C, ...R]) => {
            const E = new Float32Array(C.E), W = C.W.map(v => new Uint8Array(v)), je = f.p.findIndex(P => P.k === 'e'), V = { ...C, E, W, R: rs.map((r, n) => ({ b: r.b, d: R[n].d })) };
            rs.forEach((r, n) => {
                const [x0, y0, x1, y1] = r.b, { d, m } = R[n], M = f.p.flatMap((P, j) => m[P.k] ? [{ v: m[P.k], w: W[j], k: Math.sqrt(r.m[P.k] / P.mx) }] : []), S = m.enc && C.S ? V.S === C.S ? V.S = new Uint8Array(C.S) : V.S : null, H = m.h ? V.H = new Uint8Array(C.w * C.h) : null; if (H) V.hx = r.m.h;
                for (let y = y0, s = 0; y < y1; y++) for (let x = x0; x < x1; x++, s++) {
                    const a = d[s * 4 + 3]; if (a < 128) continue; const t = y * C.w + x; for (let c = 0; c < 3; c++) E[t * 3 + c] = LIN[d[s * 4 + c]];
                    if (a > 247) W.forEach(v => { v[t] = 0; }); else if (je >= 0) W[je][t] = 0;      // só base e chão: o reflexo do assento na base antiga não pode ficar na nova
                    for (const q of M) q.w[t] = Math.min(255, q.v[s] * q.k + .5 | 0);
                    if (S) S[t] = m.enc[s]; if (H) H[t] = m.h[s];
                }
            });
            vestida = { id, C: V }; return V;
        });
    }
    // Se alguma base ou algum braço passa da beirada da foto (fl: esquerda, direita, embaixo), ou o apoio de cabeça passa do alto dela (t), a foto ganha uma borda branca, e tudo o que aponta para ela anda junto.
    function alarga(D) {
        const B = D.bases ? D.bases.f : {}, A = D.cab ? D.cab.f : {}, O = D.outro ? D.outro.f : {}, anda = (d, l, t) => d.replace(/M(-?\d+) (-?\d+)/g, (_, x, y) => `M${+x + l} ${+y + t}`), feitas = new Set(), esquerda = c => { let m = 1e4; (c || '').split('z').forEach(t => { const n = (t.match(/-?\d+/g) || []).map(Number); let x = n[0] ?? 1e4; m = Math.min(m, x); for (let k = 2; k < n.length; k += 2) m = Math.min(m, x += n[k]); }); return m; };
        D.fotos.concat(D.braco ? D.braco.cenas : []).forEach(f => {
            if (!f.p) return;
            const i = f.u ?? f.i, z = B[i] || B[f.de], q = A[i] || A[f.de], w = O[i] || O[f.de], fb = z && z.fl || [0, 0, 0], fo = w && w.fl || [0, 0, 0], [l, r, b] = fb.map((v, n) => Math.max(v, fo[n])), t = q && q.t || 0, vai = a => a.forEach(p => { p[0] += l; p[1] += t; }), caixa = c => [c[0] + l, c[1] + t, c[2] + l, c[3] + t], risco = c => c && anda(c, l, t);
            if (q) f.cb = { k: !!q.k, id: 'cab/' + (A[i] ? i : f.de), b: q.b && caixa(q.b), m: q.m, a: [q.a[0] + l, q.a[1] + t], x: (q.x ?? Math.min(esquerda(q.c), esquerda(q.g))) + l, c: risco(q.c), g: risco(q.g), p: Object.fromEntries(Object.entries(q.p || {}).map(([k, c]) => [k, risco(c)])), enc: q.enc && q.enc.map(risco) };
            if (!t && !(z && z.fl) && !(w && w.fl)) return;
            Object.assign(f, { px: l, py: t, iw: f.w, ih: f.h, x0: f.x0 - l, y0: f.y0 - t, w: f.w + l + r, h: f.h + t + b }); f.p.forEach(P => { P.b = caixa(P.b); if (P.a) vai(P.a); P.c = risco(P.c); });
            if (f.enc) { f.enc.a.forEach(vai); f.enc.c = f.enc.c.map(risco); } ['p', 'v'].forEach(k => { if (f.b && f.b[k]) f.b[k] = [f.b[k][0] + l, f.b[k][1] + t]; }); f.br = risco(f.br);
            if (!f.cena && D.braco && D.braco.br[f.i]) D.braco.br[f.i] = risco(D.braco.br[f.i]);
            const alto = Array(t / 16).fill(0); if (f.bd) f.bd = alto.concat(f.bd.map(v => v && v + l)); if (f.bd && q && q.bd) q.bd.forEach((v, n) => { f.bd[n] = Math.max(f.bd[n] || 0, v && v + l); });
            const dl = l - fb[0]; if ((t || dl) && z && !feitas.has(z)) { feitas.add(z); [z, ...Object.values(z.o || {})].forEach(o => { if (o.a) o.a = [o.a[0] + dl, o.a[1] + t]; if (o.b) o.b = [o.b[0] + dl, o.b[1] + t, o.b[2] + dl, o.b[3] + t]; if (o.c) o.c = anda(o.c, dl, t); if (o.bd) o.bd = alto.concat(o.bd.map(v => v && v + dl)); }); }      // o contorno das bases já vem na foto alargada para os lados por elas
            if (O[i] && !feitas.has(w)) {
                feitas.add(w); Object.values(w.r).forEach(o => { o.b = caixa(o.b); o.c = risco(o.c); }); w.br = risco(w.br); if (w.bd) w.bd = alto.concat(w.bd.map(v => v && v + l));
                Object.values(w.o).forEach(o => { o.c = risco(o.c); if (o.a) o.a = [o.a[0] + l, o.a[1] + t]; [o.p, o.pc].forEach(x => { for (const k in x || {}) x[k] = risco(x[k]); }); ['enc', 'ec'].forEach(k => { if (o[k]) o[k] = o[k].map(risco); }); });
            }
        });
    }

    async function abre(ctx) {
        let D, G;
        try { [D, G] = await Promise.all([pega('m/' + encodeURIComponent(ctx.p.id) + '.json'), pega('cores.json')]); } catch { return null; }
        const junto = (tem, pasta) => tem ? pega(`${pasta}/${ctx.p.id}.json`).catch(() => null) : null, [br, ba, ca, ou] = await Promise.all([junto(D.mb, 'braco'), junto(D.bb, 'base'), junto(D.cb, 'cab'), junto(D.ot, 'outro')]);      // o que não abrir fica de fora, e a página segue como era
        if (br) { D.braco = br; guarda = Math.max(guarda, Math.min(9, br.cenas.length + 3)); D.fotos.forEach(f => { const x = (br.a || {})[f.i]; if (x) { f.p.forEach(P => { P.a = x[P.k] || P.a; }); if (x.enc) f.enc.a = x.enc; } }); }
        if (ou) {                                                                       // outros braços: as bolinhas das cores que precisam ficar longe deles (d) e, na foto sem braço, o lugar onde ele entra (v)
            D.outro = ou; D.fotos.concat(br ? br.cenas : []).forEach(f => {
                const z = ou.f[f.u ?? f.i], d = (z || ou.f[f.de] || {}).d, copia = a => a.map(x => [...x]); if (!f.p) return;
                if (d) { f.p.forEach(P => { if (d[P.k]) P.a = copia(d[P.k]); }); if (d.enc) f.enc.a = d.enc.map(copia); }
                if (z && !f.b) f.b = { k: 'sem' }; if (z && z.v && !f.b.p && !(br && br.cenas.some(c => c.de === f.i))) f.b.v = z.v;
            });
        }
        if (ba) D.bases = ba; if (ca) D.cab = ca; if (ba || ca || ou) alarga(D);
        return tela(ctx, D, G);
    }

    function tela(ctx, D, G) {
        const p = ctx.p, PT = D.pt, FAC = D.fac, FOTOS = D.fotos.concat(D.braco ? D.braco.cenas : []), celular = matchMedia('(max-width: 860px)'), largo = matchMedia('(min-width: 1101px)');
        const S = { cor: {}, aba: {}, esc: FAC.map(() => null), hora: FAC.map(() => 0), aces: new Map(), foto: 0, foco: PT.length ? PT[0].k : null, orig: false, dois: false, meia: 0, aberto: new Set(), msg: null, relogio: 0, br: false, brDiz: '', ba: false, baDiz: '', ca: false, caDiz: '', caMao: false, bp: false, fala: 'braco', quer: null, tom: null, vi: null, sai: 0 };      // br, ba e ca: a última troca foi no braço, na base ou no apoio de cabeça; caMao: a cor do plástico dele foi escolhida à mão; bp: o cliente já mexeu no braço, e a foto mostra o que vem na cadeira mesmo quando ela foi fotografada com outro; tom: a cor que estava na foto, guardada quando o braço troca para outra foto
        const parte = k => PT.find(x => x.k === k), num = k => PT.findIndex(x => x.k === k) + 1, EST = parte('e');
        const foto = () => FOTOS[S.foto] || null;
        const pinta1 = k => { const f = foto(); return f && f.p ? f.p.find(x => x.k === k) : null; };   // a parte k, se a foto de agora muda de cor nela

        // ---------- nomes das cores ----------
        const nomeCor = v => { const [g, c] = v.split('|'), n = G[g].n[c]; return n + (c !== n && !G[g].s ? ' ' + c : ''); };
        const nomeVal = v => { const g = v.split('|')[0]; return (G[g].t || g.startsWith('PP') ? g + ' ' : '') + nomeCor(v); };
        const codigos = (P, g) => (P.g.find(x => x[0] === g) || [])[1] || G[g].o;
        const daFoto = k => { const f = foto(); return f && f.fk && f.fk[k] || null; };
        const tomDe = (k, v) => { const [g, c] = v.split('|'), f = foto(); return f && f.tm && f.tm[k] && f.tm[k][c] || G[g].h[c]; };
        const bola = h => { const i = el('i', 'mt-cor' + (h === 'cromo' || h === 'aluminio' ? ' ' + h : h ? '' : ' vazia')); if (h && h[0] === '#') i.style.background = h; return i; };
        const numero = n => { const b = el('b', 'mt-num', n); b.setAttribute('aria-hidden', 'true'); return b; };

        // ---------- versões oficiais: cada combinação de peças é uma só ----------
        let ver = D.ver, val = [], V = null;
        const vale = (v, esc) => esc.every((x, f) => x == null || v[2][f] === x);
        function calcula() {
            ver = D.ver.filter(v => vale(v, S.esc));
            val = FAC.map((_, f) => { const a = ver[0][2][f]; return ver.every(v => v[2][f] === a) ? a : null; });
            V = ver.length === 1 ? ver[0] : null;
        }
        const facDe = c => FAC.findIndex(f => f.k === c);
        // a estrutura em uso: a que o cliente escolheu ou a única que as outras peças deixam
        function estrutura() {
            if (!EST) return null;
            if (S.cor.e != null) return S.cor.e;
            if (val[EST.f] == null) return null;
            const q = EST.o.flatMap((o, i) => o.v === val[EST.f] ? [i] : []);
            return q.length === 1 ? q[0] : null;
        }
        // segunda cor na mesma parte: o encosto em outra cor (o cliente liga) ou a concha da versão "duas cores" (a versão liga)
        const semDois = P => !!P.dois.nao && P.dois.nao.o.includes(val[P.dois.nao.f]);   // versão sem encosto (banco): não tem segunda cor
        const temDuas = P => !!(P && P.dois && (P.dois.se ? P.dois.se.o.includes(val[P.dois.se.f]) : S.dois && !semDois(P)));
        const usaParte = P => !P.se || P.se.o.includes(val[P.se.f]);                    // Viva: tecido só na versão com assento estofado
        function paraPintar() {
            const s = {}; ['t', 'c', 'p', 'm'].forEach(k => { if (S.cor[k]) s[k] = S.cor[k]; });
            const e = estrutura(); if (e != null && EST.o[e].c) s.e = EST.o[e].c;
            if (temDuas(parte('t')) && S.cor.t2) s.t2 = S.cor.t2;
            return s;
        }

        // ---------- a foto: tela que pinta, nomes e números de cada parte ----------
        const gal = ctx.galeria, fixo = el('div', 'mt-fixo'), palco = el('div', 'palco mt-palco'), quadro = el('div', 'mt-quadro'), cv = el('canvas'), inteira = el('img', 'mt-inteira'), etqs = el('div', 'mt-etqs'), balao = el('div', 'mt-balao'), prova = el('div', 'mt-balao na-foto prova'), mudei = el('p', 'mt-mudei'), faixa = el('div', 'mt-faixa'); balao.hidden = mudei.hidden = faixa.hidden = true; mudei.setAttribute('role', 'status'); prova.setAttribute('aria-hidden', 'true');
        const NS = 'http://www.w3.org/2000/svg';
        const sv = (t, c, o) => { const e = document.createElementNS(NS, t); if (c) e.setAttribute('class', c); for (const k in o || {}) e.setAttribute(k, o[k]); return e; };
        const marca = sv('svg', 'mt-marca', { 'aria-hidden': 'true' });
        const estado = el('div', 'mt-estado'), legenda = el('p', 'legenda-foto'), acoes = el('div', 'mt-acoes'), minis = el('div', 'miniaturas'), junto = el('div', 'mt-junto');
        const original = bot('mt-bt', () => { S.orig = !S.orig; desenha(); barra(); });
        const igual = bot('mt-bt', igualAFoto, 'Quero igual à foto');
        cv.setAttribute('role', 'img'); inteira.alt = ''; inteira.hidden = true; junto.hidden = true;
        const semFoto = !FOTOS.length;
        if (semFoto) { const q = gal.querySelector('.sem-foto'); palco.classList.add('sem'); if (q) palco.append(q); } else { quadro.append(cv, marca, etqs, inteira, prova); palco.append(quadro); }
        fixo.append(palco, estado); acoes.append(original, igual);
        gal.classList.add('mt-gal'); gal.parentNode.classList.add('mt-produto'); gal.textContent = '';
        gal.append(fixo, faixa, balao, mudei, junto, legenda, acoes, minis);
        if (semFoto) { acoes.hidden = legenda.hidden = true; }
        D.fotos.forEach((_, i) => {
            const b = bot('', () => { S.quer = null; mostraFoto(i); }), im = el('img'); im.src = p.fotos[i].src; im.alt = ''; im.loading = 'lazy';
            b.setAttribute('aria-label', `Foto ${i + 1}`); b.append(im); minis.append(b);
        });
        minis.hidden = D.fotos.length < 2;

        const reais = new Map();
        const real = i => { const f = FOTOS[i]; if (f.cena && !f.r) return null; if (!reais.has(i)) reais.set(i, abreImagem(f.cena ? `${PASTA}braco/${f.i}_foto.webp` : p.fotos[i].src).catch(() => null)); return reais.get(i); };      // r: a montagem tem a sua versão com o tecido da foto
        const mesma = (f, k, v) => !!(v && f.fk && f.fk[k] === v);
        function pinta(C, f, sel) {
            const n = C.w * C.h, img = new ImageData(C.w, C.h), d = img.data, R = new Float32Array(C.E);
            f.p.forEach((P, j) => {
                const tabela = (v, x) => {
                    const h = x || !v && outroTom(P); if (mesma(f, P.k, v)) v = null;
                    const T = v ? lin(tomDe(P.k, v)) : x ? lin(x) : h ? tomDeAntes(P, f) : lin(P.t0), t = [0, 1, 2].map(() => new Float32Array(256));
                    for (let x = 0; x < 256; x++) { let q = x / 255; q = q * q * P.mx; if (!v && !h) q = Math.pow(q * P.n1, 1 / P.g); for (let c = 0; c < 3; c++) t[c][x] = P.k === 'm' ? q * T[c] : ombro(q * T[c]); }
                    return t;
                };
                const W = C.W[j], x2 = P.k === 't' && C.S ? tom2(f, sel) : null, a = tabela(sel[P.k]), b = P.k === 't' && C.S && sel.t2 ? tabela(sel.t2) : x2 ? tabela(null, x2) : null;
                for (let i = 0, q = 0; i < n; i++, q += 3) {
                    const v = W[i]; if (!v) continue;
                    const s = b ? C.S[i] / 255 : 0;
                    if (s) for (let c = 0; c < 3; c++) R[q + c] += a[c][v] * (1 - s) + b[c][v] * s;
                    else { R[q] += a[0][v]; R[q + 1] += a[1][v]; R[q + 2] += a[2][v]; }
                }
            });
            if (C.H) {                                                                  // o plástico do apoio de cabeça, na cor do acessório
                const T = lin(CB.h[acCab() ? +acCab().split('|')[1] : certaCab()]), t = [0, 1, 2].map(c => Float32Array.from({ length: 256 }, (_, x) => ombro(x * x / 65025 * C.hx * T[c])));
                for (let i = 0, q = 0; i < n; i++, q += 3) { const v = C.H[i]; if (v) { R[q] += t[0][v]; R[q + 1] += t[1][v]; R[q + 2] += t[2][v]; } }
            }
            for (let i = 0, q = 0; i < n * 4; i += 4) { for (let c = 0; c < 3; c++) d[i + c] = SR[Math.min(16384, R[q++] * 16384 + .5 | 0)]; d[i + 3] = 255; }
            return img;
        }
        let vez = 0, pronta = null;                                                     // pronta: as camadas da foto que está na tela
        // S.tom: a cor da foto de antes, quando a foto muda e o cliente não escolheu cor. Passa a cor média da parte como ela aparece (t, o tom de base, vezes l, a luz média), e não só o tom de base:
        // cada foto tem a sua luz, e a cadeira clareava ou escurecia na troca. A luz vem medida na foto oficial (P.lm: no tom de base, e em outra cor); nas montagens vale a da foto de onde elas saíram,
        // para o tom não mudar quando entra um braço, uma base ou o apoio de cabeça.
        const outroTom = P => !!(S.tom && S.tom[P.k] && S.tom[P.k].t !== P.t0);
        function luz(f, k) { const de = origem(FOTOS.indexOf(f)), x = FOTOS.find((y, i) => !y.cena && y.p && origem(i) === de), P = x && x.p.find(P => P.k === k); return P && P.lm || [1, 1]; }
        function tomDeAntes(P, f) { const a = S.tom[P.k], k = a.l / luz(f, P.k)[1]; return lin(a.t).map(c => c * k); }
        // A concha de fora quando ninguém escolheu a cor dela. A Duo com prancheta foi fotografada em duas cores (f.t2 = a cor de fora): a concha fica como na foto, a não ser que a versão seja de uma cor só
        // ou que a cor do estofado já esteja escolhida. null: a concha acompanha o lado de dentro.
        function tom2(f, sel) { const P = parte('t'), se = f.enc && P.dois.se; return !se || sel.t2 || (se.u || []).includes(val[se.f]) || sel.t && !temDuas(P) ? null : (S.tom ? S.tom.t2 : f.t2) || null; }
        function mudou(f, sel) { return f.p.some(x => sel[x.k] ? !mesma(f, x.k, sel[x.k]) : outroTom(x)) || !!(sel.t2 && f.enc && !mesma(f, 't', sel.t2)) || !sel.t2 && tom2(f, sel) !== (f.t2 || null); }
        function desenha() {
            const f = foto(), meu = ++vez; if (!f) return;
            quadro.classList.toggle('limpa', S.orig);
            const sel = f.p ? paraPintar() : {}, limpo = !f.p || S.orig || !mudou(f, sel), tem = remendos(f), rs = S.orig ? [] : tem;
            original.hidden = !f.p || !!f.cena || !(mudou(f, sel) || tem.length); original.textContent = S.orig ? tem.length ? 'Voltar à minha cadeira' : 'Voltar às minhas cores' : 'Ver foto original'; original.setAttribute('aria-pressed', S.orig);
            if (!f.p) return;
            const i = S.foto;
            Promise.all([rs.length ? veste(f, rs) : carrega(f), limpo ? real(i) : null, limpo ? Promise.all(rs.map(comTecido)) : []]).then(([C, m, F]) => {
                if (meu !== vez) return;
                pronta = { i, C };
                cv.width = C.w; cv.height = C.h; const q = cv.getContext('2d');
                if (limpo && m) {
                    q.fillStyle = '#fff'; q.fillRect(0, 0, C.w, C.h); q.drawImage(m, ...(f.cena ? [f.px || 0, f.py || 0] : [f.x0, f.y0, f.w, f.h, 0, 0, C.w, C.h]));
                    if (rs.length) {                                                        // a cadeira fica como na foto oficial, e só a base, o braço ou o apoio de cabeça entra por cima
                        if (f.iw && outraBase(f)) { q.fillRect(0, 0, f.px, C.h); q.fillRect(f.px + f.iw, 0, C.w, C.h); q.fillRect(0, f.py + f.ih, C.w, C.h); }      // na borda que a foto ganhou, o chão da foto antiga sai
                        const T = F.every(Boolean) ? null : pinta(C, f, {}).data;
                        C.R.forEach(({ b: [x0, y0, x1, y1], d }, n) => {
                            const X = F[n], J = q.getImageData(x0, y0, x1 - x0, y1 - y0);
                            for (let y = y0, s = 0; y < y1; y++) for (let x = x0; x < x1; x++, s += 4) if (d[s + 3] >= 128) for (let c = 0, t = X ? s : (y * C.w + x) * 4; c < 3; c++) J.data[s + c] = (X || T)[t + c];
                            q.putImageData(J, x0, y0);
                        });
                    }
                } else q.putImageData(pinta(C, f, limpo ? {} : sel), 0, 0);
                cv.setAttribute('aria-label', `${p.name}. ${limpo ? f.cena || rs.length ? 'Montagem com fotos oficiais' : 'Foto original' : f.p.map(x => x.n + ': ' + (sel[x.k] ? nomeVal(sel[x.k]) : 'cor da foto')).join('; ') + (sel.t2 && f.enc ? `; ${minus(parte('t').dois.b)}: ${nomeVal(sel.t2)}` : '')}`);
                cv.dataset.braco = bracoEm(f) || ''; cv.dataset.base = baseEm(f) || ''; cv.dataset.cab = cabEm(f) == null ? '' : +cabEm(f); cv.dataset.pronto = i + (limpo ? '' : '*'); arruma();
            }).catch(() => {
                if (meu !== vez) return; const ruins = rs.filter(r => !cofreB.has(r.id)); if (ruins.length) { ruins.forEach(r => r.tira()); tudo(); return; }      // o pedaço que não abriu sai da conta
                if (f.cena) { S.br = false; mostraFoto(0); return; } inteira.src = p.fotos[S.foto].src; inteira.hidden = false; cv.hidden = true; quadro.classList.add('limpa'); poeNoLugar(false); balao.style.visibility = '';
            });
        }
        function mostraFoto(i) { if (FOTOS[i]) { S.br = S.ba = S.ca = S.bp = false; S.tom = S.vi = null; trocaFoto(i); tudo(); } }
        // o braço mudou e a foto que o mostra é outra: assento e encosto continuam na cor que estava na tela
        function guardaTom(i) { const f = foto(); if ((trocas.length || trocasB.length || CB || GCP || OT) && !S.tom && f && f.p && FOTOS[i].p && origem(i) !== origem(S.foto)) S.tom = Object.fromEntries(f.p.filter(P => P.k !== 'e').map(P => [P.k, { t: P.t0, l: luz(f, P.k)[0] }]).concat(f.t2 ? [['t2', f.t2]] : [])); }
        function trocaFoto(i) {
            S.foto = i; S.orig = false; const f = FOTOS[i], tem = !!f.p;
            cv.hidden = !tem; inteira.hidden = tem; if (!tem) { inteira.onerror = f.ct ? () => { inteira.onerror = null; inteira.src = p.fotos[i].src; } : null; inteira.src = f.ct ? `${PASTA}foto/${f.ct}_foto.webp` : p.fotos[i].src; inteira.alt = p.name; }      // ct: a foto oficial cortada rente, para a cadeira ficar do tamanho das outras
            nomes(tem ? f : null); [...minis.children].forEach((b, j) => { b.classList.toggle('ativo', j === i); b.setAttribute('aria-pressed', j === i); });
            poeLegenda();
        }
        function poeLegenda() { const f = foto(); if (!f) return; legenda.textContent = f.cena || remendos(f).length ? 'Montagem com fotos oficiais da Cavaletti.' : p.fotos[S.foto].legenda || ''; if (f.nt || !f.p) legenda.append(el('span', 'mt-nt', f.nt || 'Nesta foto as cores não mudam.')); }
        // cada parte que troca de cor tem um número na foto, igual ao da lista. Com assento de uma cor e encosto de outra, cada metade ganha o seu nome.
        const metades = f => !!(f && f.enc && temDuas(parte('t')));
        const rotulos = f => { const ca = outraCab(f) ? cz(f) : null, eb = vejoB(f).e || {}, pp = ca ? eb.pc || ca.p : eb.p, o = { p: pp, enc: ca ? eb.ec || ca.enc : eb.enc }; return f.p.flatMap(P => P.k === 't' && metades(f) ? [0, 1].map(d => ({ k: 't', q: 't' + d, d, n: maius(d ? parte('t').dois.b : parte('t').dois.a), l: f.enc.l[d], a: f.enc.a[d], c: (o.enc || f.enc.c)[d] })) : [{ ...P, c: (o.p || {})[P.k] ?? P.c, q: P.k }]).concat(naFoto(f) ? [{ k: 'braco', q: 'braco', n: PB ? 'Prancheta' : 'Braço', l: 'R', a: [pontoB(f)], c: contornoB(f), vazio: !comPonto(f) }] : [], temBase(f) ? [{ k: 'base', q: 'base', n: 'Base', l: 'R', a: [desenhoBase(f).a], c: desenhoBase(f).c }] : [], temCab(f) ? [{ k: 'cab', q: 'cab', n: 'Apoio de cabeça', l: 'L', a: [cz(f).a], c: cabEm(f) ? cz(f).c : cz(f).g, vazio: !cabEm(f) }] : []); };      // vazio: a foto está sem braço, e não há o que apontar; ou sem o apoio, e o contorno (g) é de onde ele entra
        const ativo = k => k === 't' && rotMeias ? 't' + S.meia : k;
        let tb, ate = 0, rot = [], rotMeias = false, rotBase = null, rotCab = null, rotBraco = null, foco = null;
        function nomes(f) {
            marca.textContent = ''; etqs.textContent = ''; marca.setAttribute('class', 'mt-marca'); quadro.className = 'mt-quadro' + (S.orig ? ' limpa' : '');
            marca.style.visibility = etqs.style.visibility = 'hidden'; rot = f ? rotulos(f) : []; rotMeias = metades(f); rotBase = f ? baseEm(f) : null; rotCab = f ? cabEm(f) : null; rotBraco = f ? bracoEm(f) : null; if (!f) return;
            marca.setAttribute('viewBox', `0 0 ${f.w} ${f.h}`); marca.append(sv('path', 'veu'), sv('path', 'bb'), sv('path', 'ba'));
            const andar = k => k === 'cab' ? rotCab ? 4 : -1 : k === 'e' ? 0 : k === 'braco' ? 3 : k === 'base' ? 2 : 1;      // sem o apoio, o lugar dele fica por baixo das partes que mudam de cor
            [...rot].sort((a, b) => andar(a.k) - andar(b.k)).forEach(P => {
                if (!P.c) return; const br = P.k === 'braco', ba = P.k === 'base', ca = P.k === 'cab', c = sv('path', 'pt' + (P.k === 'e' ? ' fino' : br ? ' braco' : ba ? ' base' : ca ? ' apoio' + (P.vazio ? ' vazio' : '') : ''), { d: P.c, 'fill-rule': 'evenodd', 'data-k': P.k }), t = sv('title'); t.textContent = ca ? fazCab(f) : ba ? 'Trocar a base' : !br ? 'Trocar a cor: ' + P.n : fazB(f); c.append(t);
                c.addEventListener('click', () => ca ? trocaCab() : ba ? trocaBase() : !br ? foca(P.k, true, P.d) : voltas.length ? trocaBraco() : piscaBalao());
                c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !(ate > performance.now())) acende([P.q], false, 0); });
                c.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !(ate > performance.now())) apaga(); });
                marca.append(c);
            });
            quadro.classList.toggle('uma', PT.length === 1 && !rotMeias); quadro.classList.toggle('meias', rotMeias); quadro.classList.toggle('so', rotMeias && PT.length === 1);
            rot.forEach(P => {
                if (P.k === 'braco') { etqs.append(nomeBraco(f)); quadro.classList.add('lR', 'combr'); if (P.vazio) return; const l = sv('g', 'ln', { 'data-k': 'braco', 'data-nome': 'braco' }); l.append(sv('path', 'fb'), sv('path', 'fa'), sv('circle')); marca.append(l); return; }
                if (P.k === 'base') { etqs.append(nomeBase()); quadro.classList.add('lR', 'combr'); const l = sv('g', 'ln', { 'data-k': 'base', 'data-nome': 'base' }); l.append(sv('path', 'fb'), sv('path', 'fa'), sv('circle')); marca.append(l); return; }
                if (P.k === 'cab') { etqs.append(nomeCab(f)); quadro.classList.add('comca'); if (!P.c) return; const l = sv('g', 'ln', { 'data-k': 'cab', 'data-nome': 'cab' }); l.append(sv('path', 'fb'), sv('path', 'fa'), sv('circle')); marca.append(l); return; }
                quadro.classList.add('l' + P.l); const b = bot('mt-etq ' + P.l + (P.d != null ? ' meia' : ''), () => foca(P.k, true, P.d));
                if (PT.length > 1) b.append(numero(num(P.k))); b.append(el('span', '', P.n)); b.setAttribute('aria-label', 'Trocar a cor: ' + P.n); b.dataset.k = P.k; b.dataset.nome = P.q;
                if (PT.length > 1 && P.n.length > 19 && 'LR'.includes(P.l)) b.classList.add('alto');
                etqs.append(b); const l = sv('g', 'ln', { 'data-k': P.k, 'data-nome': P.q });
                P.a.forEach(() => l.append(sv('path', 'fb'), sv('path', 'fa'))); P.a.forEach(() => l.append(sv('circle'))); marca.append(l);
            });
        }
        function marcaAtiva() {
            const sim = n => n === (S.ca ? 'cab' : S.ba ? 'base' : ativo(S.foco)); [...etqs.children].forEach(b => { const n = b.dataset.nome; if (n === 'base' || n === 'cab') b.classList.toggle('sim', n === 'base' ? S.ba : S.ca); else if (n !== 'braco') b.setAttribute('aria-pressed', sim(n)); });
            marca.querySelectorAll('.ln').forEach(l => l.setAttribute('class', 'ln' + (sim(l.getAttribute('data-nome')) ? ' sim' : '')));
        }
        // põe cada nome ao lado da parte dele, sem um cobrir o outro
        function arruma() {
            const f = foto(), deQue = assunto(), outro = deQue === 'base' || deQue === 'cab', dentro = !balao.hidden && largo.matches && (naFoto(f) || outro && !!(f && f.p && beiras(f).length)) && !S.orig; poeNoLugar(dentro);      // outro: o balão não fala do braço
            document.documentElement.style.setProperty('--mt-alt', Math.ceil(fixo.offsetHeight) + 'px');
            if (!f || !f.p || cv.width !== f.w || !cv.clientWidth) { balao.style.visibility = dentro && !balao.style.width ? 'hidden' : ''; return; }
            balao.style.visibility = '';
            const folga = celular.matches ? 8 : 20, sobe = celular.matches ? 6 : 10, Q = [quadro.clientWidth, quadro.clientHeight], E = [...etqs.children];
            cv.style.left = cv.style.top = cv.style.maxWidth = cv.style.maxHeight = ''; const canto = celular.matches || !quadro.classList.contains('comca') || quadro.classList.contains('lL') ? null : cz(f).x;      // canto: só o apoio de cabeça tem nome à esquerda, e o nome entra no vazio ao lado dele
            if (canto != null) quadro.style.setProperty('--ca', pedeCa(canto, Math.min(Q[1] / f.h, (Q[0] - 258) / (f.w - canto))) + 'px'); if (dentro) cabe(f, Q, canto);
            const cx = cv.offsetLeft, cy = cv.offsetTop, e = cv.clientWidth / f.w, tapa = balao.parentNode === quadro ? balao.offsetHeight + 8 : 0;      // o balão do braço fica no canto de cima, à direita
            Object.assign(marca.style, { left: cx + 'px', top: cy + 'px', width: cv.clientWidth + 'px', height: cv.clientHeight + 'px' });
            ['L', 'R', 'T', 'B'].forEach(l => {
                const deita = l === 'T' || l === 'B', g = rot.map((P, j) => ({ P, b: E[j] })).filter(o => o.P.l === l && !(o.P.k === 'braco' && largo.matches)), z = deita ? Q[0] : Q[1]; if (!g.length) return;
                g.forEach(o => {
                    const m = o.P.a.reduce((s, a) => [s[0] + a[0], s[1] + a[1]], [0, 0]).map(v => v / o.P.a.length * e);
                    o.b.style.maxWidth = (deita ? Math.floor(Q[0] / g.length - 12) : Math.max(44, Math.min(150, (l === 'L' ? cx + (canto || 0) * e : Q[0] - cx - cv.clientWidth) - folga))) + 'px';
                    o.t = deita ? o.b.offsetWidth : o.b.offsetHeight; o.v = deita ? cx + m[0] : cy + m[1];
                });
                g.sort((a, b) => a.v - b.v); g.forEach(o => { o.quer = o.v; }); const braco = l === 'R' && !(outro && largo.matches) && (tapa || !largo.matches) ? rot.find(P => P.k === 'braco' && !P.vazio) : null;
                const poe = mais => {
                    g.forEach((o, i) => { o.v = Math.max(o.quer + (o.desce || 0), o.t / 2 + (i ? g[i - 1].v + g[i - 1].t / 2 + 6 : l === 'R' ? tapa + mais : 0)); });
                    for (let i = g.length - 1; i >= 0; i--) g[i].v = Math.min(g[i].v, (i < g.length - 1 ? g[i + 1].v - g[i + 1].t / 2 - 6 : z) - g[i].t / 2);
                };
                // com o balão em cima, o nome desce até a linha dele não passar colada no ponto do braço
                const livre = () => { const [bx, by] = braco.a[0]; return Math.min(...g.filter(o => o.P !== braco).flatMap(o => o.P.a.map(a => { const x = (cv.clientWidth + folga) / e, y = (o.v - (o.t > 44 ? o.t / 2 - 14 : 0) - cy) / e, dx = x - a[0], dy = y - a[1], t = Math.max(0, Math.min(1, ((bx - a[0]) * dx + (by - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + t * dx - bx, a[1] + t * dy - by) * e; }))); };
                // quantas linhas das cores cruzam a linha do braço: se cruzar, só aquele nome desce mais um pouco (no computador) ou troca de lugar com o do braço (no celular)
                let perto = folga; const sai = o => [cx + cv.clientWidth + perto, o.v - (o.t > 44 ? o.t / 2 - 14 : 0)], naTela = a => [cx + a[0] * e, cy + a[1] * e], lado = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
                const corta = o => { if (o.P === braco || !o.b.offsetWidth) return 0; const p = naTela(braco.a[0]), q = tapa ? doBalao(p) : sai(g.find(o => o.P === braco)), b = sai(o); return o.P.a.filter(x => { const a = naTela(x); return lado(a, b, p) * lado(a, b, q) < 0 && lado(p, q, a) * lado(p, q, b) < 0; }).length; }, cruza = () => g.reduce((n, o) => n + corta(o), 0);
                const atras = () => { const L = balao.offsetLeft, H = balao.offsetHeight + 4; return Math.max(0, ...g.filter(o => o.P !== braco && o.b.offsetWidth).flatMap(o => o.P.a.map(x => { const a = naTela(x), s = sai(o); return a[0] < L && s[0] > L ? H - a[1] - (s[1] - a[1]) * (L - a[0]) / (s[0] - a[0]) : 0; }))); };      // quanto falta para as linhas das cores passarem por baixo do balão, e não por trás dele
                const desceAte = (de, serve) => { let falta = atras(), fica = de; for (let k = de + 8; falta && k <= de + 160; k += 8) { poe(k); const q = serve() ? atras() : 1e9; if (q < falta - .5) { falta = q; fica = k; } } return fica; };      // o nome desce até livrar as linhas; se não der de todo, fica onde menos some
                // duas linhas de cor não se cruzam, nem uma passa por cima do ponto da outra: se o balão obrigar, os nomes trocam de ordem (o assento em cima e o encosto embaixo, por exemplo)
                const longe = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]); };
                const xis = () => { const c = g.filter(o => o.P !== braco && o.b.offsetWidth); let n = 0; c.forEach((o, i) => c.slice(i + 1).forEach(q => o.P.a.forEach(x => q.P.a.forEach(y => { const a = naTela(x), b = sai(o), p = naTela(y), r = sai(q); if (lado(a, b, p) * lado(a, b, r) < 0 && lado(p, r, a) * lado(p, r, b) < 0 || ACB.length && Math.min(longe(p, a, b), longe(a, p, r)) < 8) n++; })))); return n; };
                const destroca = (mais, serve) => {
                    let n = xis(), m = null; if (!n) return; const antes = [...g], dava = serve(), poem = o => g.splice(0, g.length, ...o);
                    for (let i = 0; i < antes.length - 1; i++) { const o = [...antes]; [o[i], o[i + 1]] = [o[i + 1], o[i]]; poem(o); poe(mais); const k = desceAte(mais, serve); poe(k); const x = xis(); if (x < n && (serve() || !dava)) { n = x; m = [o, k]; } }
                    poem(m ? m[0] : antes); poe(m ? m[1] : mais);
                };
                poe(0); if (!braco && tapa && l === 'R') { const k = desceAte(0, () => true); poe(k); destroca(k, () => true); }
                if (braco && tapa) {
                    let m = livre(), mm = 0; for (let k = 8; k <= 96 && m < 17; k += 8) { poe(k); const d = livre(); if (d > m + .5) { m = d; mm = k; } } poe(mm);
                    const c = g.filter(corta), desce = k => { c.forEach(o => { o.desce = k; }); poe(mm); };
                    if (c.length) { let k = 8; for (; k <= 240; k += 8) { desce(k); if (livre() >= 14 && !cruza()) break; } if (k > 240) desce(0); }
                    const serve = () => livre() >= 14 && !cruza(); mm = desceAte(mm, serve); poe(mm);
                    for (const k of [12, 4]) if (ACB.length && atras()) perto = k;
                    destroca(mm, serve);
                } else if (braco && cruza()) {
                    const b = g.find(o => o.P === braco), resto = g.filter(o => o !== b), jeitos = resto.concat(0).map((_, j) => [...resto.slice(0, j), b, ...resto.slice(j)]); let m = null;
                    // se em nenhuma ordem as linhas se livram, o nome que cruza ainda desce um pouco
                    const tenta = (o, c, k) => { g.splice(0, g.length, ...o); g.forEach(x => { x.desce = c.includes(x) ? k : 0; }); poe(0); return cruza(); };
                    [[...g], ...jeitos].forEach(o => {
                        let n = tenta(o, [], 0), c = [], k = 0; if (n) { const x = g.filter(corta); for (let d = 8; d <= 160; d += 8) if (!tenta(o, x, d) && livre() >= 8) { n = d / 1000; c = x; k = d; break; } }
                        if (!m || n < m.n) m = { n, o, c, k };
                    });
                    tenta(m.o, m.c, m.k);
                }
                g.forEach(({ P, b, v }) => {
                    const w = b.offsetWidth, h = b.offsetHeight, X = deita ? v - w / 2 : l === 'L' ? cx + (canto || 0) * e - folga - w : cx + cv.clientWidth + perto, Y = deita ? (l === 'T' ? cy - sobe - h : cy + cv.clientHeight + sobe) : v - h / 2;
                    b.style.left = Math.max(0, X) + 'px'; b.style.top = Math.max(0, Y) + 'px';
                    const n = b.querySelector('.mt-num'), u = n || b.firstChild, r = u.offsetWidth > 2 && u.offsetHeight > 2 ? u : b, rx = b.offsetLeft + (r === b ? 0 : r.offsetLeft), ry = b.offsetTop + (r === b ? 0 : r.offsetTop);
                    const ini = deita ? [rx + Math.min(r.offsetWidth / 2, 40), l === 'T' ? ry + r.offsetHeight : ry] : [l === 'L' ? rx + r.offsetWidth : rx, ry + r.offsetHeight / 2];
                    if (r !== n) { if (l === 'L') ini[0] += 5; if (l === 'R') ini[0] -= 5; }
                    linha(P, ini);
                });
            });
            const B = rot.find(P => P.k === 'braco');
            if (outro) {                                                                // o balão fala da base ou do apoio de cabeça: o braço fica sem linha, e no celular o bico aponta para o botão dela ou dele
                const n = etqs.querySelector(deQue === 'base' ? '.base .mt-num' : '.apoio .mt-num'); balao.classList.remove('lado'); if (n && !largo.matches) balao.style.setProperty('--bico', Math.max(20, n.getBoundingClientRect().left + n.offsetWidth / 2 - balao.getBoundingClientRect().left) + 'px');
                if (largo.matches) marca.querySelectorAll('.ln[data-nome="braco"] > *').forEach(l => { l.removeAttribute('d'); l.removeAttribute('r'); });
            } else if (B && B.vazio && largo.matches) balao.classList.remove('lado'); else if (B && dentro && balao.parentNode === quadro) {                             // do balão sai um bico e a linha até o braço
                const [x, y, baixo, q] = doBalao([cx + B.a[0][0] * e, cy + B.a[0][1] * e]); balao.classList.toggle('lado', !baixo); balao.style.setProperty('--bico', q + 'px'); linha(B, [x, y]);
            } else if (B && !largo.matches) { const n = etqs.querySelector('.braco .mt-num'); balao.style.setProperty('--bico', n.getBoundingClientRect().left + n.offsetWidth / 2 - balao.getBoundingClientRect().left + 'px'); } else if (B) marca.querySelectorAll('.ln[data-nome="braco"] path').forEach(l => l.removeAttribute('d'));
            marca.style.visibility = etqs.style.visibility = 'visible'; if (foco) { const v = foco; foco = null; if (!document.activeElement || document.activeElement === document.body) v(); }      // a foto nova já está na tela: o teclado volta para onde estava
            function doBalao([x, y]) {                                                  // de onde a linha sai do balão para chegar no ponto (x, y) do braço: por baixo ou pelo lado
                const L = balao.offsetLeft, W = balao.offsetWidth, H = balao.offsetHeight, baixo = y > H + 14, q = baixo ? Math.max(18, Math.min(W - 18, x - L)) : Math.max(18, Math.min(H - 18, y)); return baixo ? [L + q, H + 8, true, q] : [L - 8, q, false, q];
            }
            function linha(P, ini) {
                const ln = marca.querySelector(`.ln[data-nome="${P.q}"]`), q = P.a.length; if (!ln) return;
                P.a.forEach((a, j) => {
                    const d = `M${(ini[0] - cx) / e} ${(ini[1] - cy) / e}L${a[0]} ${a[1]}`; ln.children[j * 2].setAttribute('d', d); ln.children[j * 2 + 1].setAttribute('d', d);
                    const k = ln.children[q * 2 + j]; k.setAttribute('cx', a[0]); k.setAttribute('cy', a[1]); k.setAttribute('r', 5 / e);
                });
            }
        }
        // O balão fica no canto de cima, à direita, sem cobrir a cadeira. Para caber, a foto pode andar um pouco para a esquerda ou para baixo e, em último caso, ficar um pouco menor.
        // linhas: as opções do braço nas cadeiras que aceitam outros como acessório (filasB). Com o balão na foto, ficam na faixa embaixo dela; com o balão embaixo da foto, dentro dele
        let linhas = null;
        function poeNoLugar(dentro) {
            const a = document.activeElement, dele = a && (balao.contains(a) || linhas && linhas.contains(a)), onde = dentro ? quadro : gal; if (balao.parentNode !== onde) { if (dentro) quadro.append(balao); else fixo.after(balao); } if (!dentro) balao.style.width = ''; balao.classList.toggle('na-foto', dentro);
            if (linhas) { const aqui = dentro || balao.hidden || assunto() !== 'braco' ? faixa : balao; if (linhas.parentNode !== aqui) aqui.append(linhas); } faixa.hidden = !linhas || linhas.parentNode !== faixa;
            if (dele && document.activeElement !== a) a.focus({ preventScroll: true });          // ao mudar o balão ou as opções de lugar, o navegador solta o teclado
        }
        const pedeCa = (x, e) => Math.max(0, Math.ceil(126 - x * e));                   // o nome do apoio de cabeça em duas linhas, com a folga, menos o vazio que já existe ao lado dele na foto
        // O lugar é um só para todos os braços da mesma foto: a conta usa o maior balão e a montagem mais larga, e a cadeira não se mexe quando o braço troca.
        // Quando a troca muda também a foto oficial (a prancheta da Duo, por exemplo), a conta vale para as duas fotos (irmas), se elas têm o mesmo formato: sem isto a cadeira pulava.
        function irmas(f) {
            const L = [S.foto], forma = x => Math.log(x.w / x.h);
            trocas.forEach(j => { if (FOTOS.some((x, i) => noBraco(x) === j && L.some(q => origem(q) === origem(i)))) return; const i = FOTOS.findIndex(x => noBraco(x) === j && naFoto(x) && Math.abs(forma(x) - forma(f)) < .05); if (i >= 0) L.push(i); });
            return L;
        }
        // a altura de cada texto do balão, em cada largura, fica guardada: medir é o que mais demora na troca. Se a janela ou o zoom mudar, mede de novo; enquanto a letra do site não chega, não guarda
        const medidas = new Map(), textos = new WeakMap(); addEventListener('resize', () => medidas.clear());
        function mede(t, w) {
            if (!textos.has(t)) textos.set(t, t.innerHTML); const k = w + textos.get(t), guarda = !document.fonts || document.fonts.status === 'loaded'; if (guarda && medidas.has(k)) return medidas.get(k);
            prova.style.width = w + 'px'; prova.textContent = ''; prova.append(...[...t.childNodes].map(x => x.cloneNode(true))); const h = prova.offsetHeight; if (medidas.size > 2000) medidas.clear(); if (guarda) medidas.set(k, h); return h;
        }
        function cabe(f, Q, canto) {
            const cw = cv.clientWidth, ch = cv.clientHeight, esq = e => canto != null ? pedeCa(canto, e) : quadro.classList.contains('lL') ? 112 : 0, [pl, pt, pr, pb] = ['Left', 'Top', 'Right', 'Bottom'].map(l => parseFloat(getComputedStyle(quadro)['padding' + l])), alt = {};
            const G = irmas(f).map(i => {                                                // o tamanho e o lugar de cada foto antes de andar: no meio do quadro, sem passar do próprio tamanho (igual ao monte.css); a primeira é a que está na tela
                const x = FOTOS[i], z = Math.min(1, (Q[0] - pl - pr) / x.w, (Q[1] - pt - pb) / x.h), w = x.w * z, h = x.h * z, bd = [];
                FOTOS.forEach((y, q) => { if (origem(q) === origem(i)) beiras(y).forEach((v, k) => { bd[k] = Math.max(bd[k] || 0, v); }); }); return { z, w, h, x0: pl + (Q[0] - pl - pr - w) / 2, y0: pt + (Q[1] - pt - pb - h) / 2, bd };
            });
            let teste = [balao.cloneNode(true)].concat(bracoDaVez() ? corpo(bracoDaVez()) : [], trocas.map(j => corpo(explica({ ...OB[j], f: figura(OB[j]) }, mostraria(j)))), temBase(f) ? trocasB.map(e => corpoBase(contaBase(e, true))) : [], temCab(f) ? [corpoCab(true), corpoCab(false)] : []);
            const pe = rot.reduce((s, P, j) => { const b = etqs.children[j]; if (P.l !== 'R' || P.k === 'braco' || !b) return s; b.style.maxWidth = '140px'; return s + b.offsetHeight + 6; }, 8);      // os nomes da direita ficam embaixo do balão
            const altura = w => { if (!alt[w]) alt[w] = Math.max(...teste.map(t => mede(t, w))) + 10; return alt[w]; };
            // os textos dos acessórios também contam, para a cadeira não andar na troca. Se não couberem, vale o lugar dos braços da cadeira, e o balão só desce com o acessório que não couber ali
            const daqui = teste, outros = ACB.length ? [...(NB < 0 ? [corpo(explica(vemCom(), f.b))] : []), ...ACB.map(e => corpo(explica({ ...e.o, ac: 1 }, { k: e.o.b }, true)))] : []; teste = daqui.concat(outros);
            const oficial = FOTOS.find((x, i) => !x.cena && origem(i) === origem(S.foto)) || f, alturaDe = q => { const b = etqs.children[rot.findIndex(P => P.q === q)]; return b ? b.offsetHeight : 0; }, nomesR = ACB.length ? rotulos(oficial).filter(P => P.l === 'R' && P.k !== 'braco').map(P => ({ a: P.a, h: alturaDe(P.q) })).filter(x => x.h).sort((x, y) => x.a.reduce((s, q) => s + q[1], 0) / x.a.length - y.a.reduce((s, q) => s + q[1], 0) / y.a.length) : [];
            const some = (g, sc, w, H, dy, anda) => {
                const e = g.z * sc, x0 = g.x0 + g.w * (1 - sc) / 2 - anda, alto = g.y0 + g.h * (1 - sc) / 2, y0 = alto + Math.max(0, Q[1] - pb - g.h * sc - alto) * dy, L = Q[0] - w, sx = x0 + g.w * sc + 20; let falta = 0, z = Q[1];
                for (let i = nomesR.length - 1; i >= 0; i--) { const t = nomesR[i], sy = z - t.h / 2 - (t.h > 44 ? t.h / 2 - 14 : 0); nomesR[i].a.forEach(q => { const ax = x0 + q[0] * e, ay = y0 + q[1] * e; if (ax < L && sx > L) falta = Math.max(falta, H - 6 - ay - (sy - ay) * (L - ax) / (sx - ax)); }); z -= t.h + 6; }
                return falta;
            };
            let m = null, nota = 1e9;
            const procura = (SC, LA, DY) => { m = null; nota = 1e9; for (const w in alt) delete alt[w]; for (const sc of SC || [1, .95, .9, .85]) for (const w of LA || [250, 230, 212, 196, 180, 270, 290, 310]) for (const dy of DY || [0, .5, 1]) {
                const H = altura(w); if (H + pe > Q[1]) continue; let anda = 0, pode = 1e9, desce = null;      // anda: quanto a foto precisa ir para a esquerda; pode: quanto há de espaço ali
                G.forEach(g => {
                    const e = g.z * sc, cx = g.x0 + g.w * (1 - sc) / 2, alto = g.y0 + g.h * (1 - sc) / 2, baixa = Math.max(0, Q[1] - pb - g.h * sc - alto) * dy, cy = alto + baixa; let d = 0;
                    for (let y = Math.max(0, Math.floor(-cy / e / 16)); y < Math.min(g.bd.length, (H - cy) / e / 16); y++) d = Math.max(d, g.bd[y]);
                    if (d) anda = Math.max(anda, cx + d * e + 12 - (Q[0] - w)); pode = Math.min(pode, Math.max(0, cx - esq(e))); if (desce == null) desce = baixa;
                });
                if (anda > pode) continue;
                const n = anda + Math.abs(250 - w) / 2 + (1 - sc) * 700 + desce * .4 + (ACB.length ? Math.max(0, H - 220) * .6 + some(G[0], sc, w, H, dy, anda) * .8 : 0); if (n < nota) { nota = n; m = { sc, w, dy, desce, anda }; }
            } };
            procura();
            if (!m && outros.length) {
                const agora = daqui[0], ac = !!acBraco(); teste = ac ? daqui.slice(bracoDaVez() ? 2 : 1).concat(NB < 0 ? outros[0] : []) : daqui; procura();
                if (m && ac) { const c = m; teste = [agora]; procura([c.sc], [c.w], [c.dy]); m = m && m.anda <= c.anda + 1 ? c : null; }
            }
            prova.textContent = ''; if (!m) { poeNoLugar(false); return; }
            balao.style.width = m.w + 'px'; if (m.sc < 1) { cv.style.maxWidth = cw * m.sc + 'px'; cv.style.maxHeight = ch * m.sc + 'px'; } if (m.anda) cv.style.left = -m.anda + 'px'; if (m.desce) cv.style.top = m.desce + 'px';
        }
        // a parte escolhida acende: o resto da cadeira clareia por um instante
        function acende(ks, veu, ms) {
            const f = foto(); if (!f || !f.p || !marca.firstChild || S.orig) return;
            const q = ks.map(ativo), d = rot.filter(x => q.includes(x.q)).map(x => x.c).join(''); if (!d) return;
            marca.querySelector('.veu').setAttribute('d', `M-2 -2H${f.w + 2}V${f.h + 2}H-2z${d}`); marca.querySelector('.bb').setAttribute('d', d); marca.querySelector('.ba').setAttribute('d', d);
            marca.classList.add('borda'); marca.classList.toggle('veo', !!veu); clearTimeout(tb); ate = ms ? performance.now() + ms : 0; if (ms) tb = setTimeout(apaga, ms);
        }
        function apaga() { clearTimeout(tb); marca.classList.remove('borda', 'veo'); }
        function foca(k, rola, d) {                                                     // d: 0 ou 1, a metade da parte com duas cores
            if (!parte(k)) return; S.foco = k; S.br = S.ba = S.ca = false; if (d != null) S.meia = d; S.msg = null; if (S.orig) { S.orig = false; desenha(); }
            segura('p:' + k, () => { listaCores(); barra(); }); marcaAtiva(); poeBalao(); acende([k], true, 1300);
            if (rola) mostra(document.getElementById(d != null ? 'mt_meia_' + d : 'mt_p_' + k));
        }
        const mostra = (e, bloco) => { if (e) e.scrollIntoView({ block: bloco || 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); };

        // ---------- redesenhar sem a página pular nem perder o foco do teclado ----------
        const acha = q => [...ctx.conf.querySelectorAll('[data-q]')].find(e => e.dataset.q === q);
        function refaz(cx, monta) {
            const a = document.activeElement, k = a && cx.contains(a) ? a.dataset.q : null; cx.textContent = ''; monta(cx);
            if (k) { const n = [...cx.querySelectorAll('[data-q]')].find(e => e.dataset.q === k); if (n) n.focus({ preventScroll: true }); }
        }
        function segura(q, fn) {
            const a = acha(q), y = a ? a.getBoundingClientRect().top : null; fn(); const b = acha(q);
            if (y != null && b) { const d = b.getBoundingClientRect().top - y; if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' }); }
        }

        // ---------- escolher ----------
        function escolheCor(k, v) {
            const q = `c:${k}:${v}`; S.orig = false; S.br = S.ba = S.ca = false; if (k === 'e') S.quer = null; S.msg = null; S.foco = k === 't2' ? 't' : k; if (S.foco === 't') S.meia = k === 't2' ? 1 : 0;
            const P = parte(S.foco), av = [];
            if (v == null) { delete S.cor[k]; if (k === 'e') { S.be = false; S.esc[EST.f] = null; } } else {
                S.cor[k] = v;
                if (k === 'e') { S.be = true; av.push(...poePeca(EST.f, EST.o[v].v)); S.cor.e = v; }
                if (k === 't' && S.cor.t2 && !P.dois.se && S.cor.t2.split('|')[0] !== v.split('|')[0]) delete S.cor.t2;   // assento e encosto são do mesmo revestimento
                if (k === 't' && v.startsWith('PP')) S.dois = false;                        // a tabela só traz duas cores nos tecidos, não no plástico
                if (P.se && !P.se.o.includes(val[P.se.f])) av.push(...poePeca(P.se.f, P.se.o[0]));
                if (k === 'p' && D.par) {                                                // Joy: a base acompanha o plástico, a não ser que o cliente tenha escolhido outra que combina
                    const c = v.split('|')[1], o = D.par[c], e = S.be && S.cor.e != null ? EST.o[S.cor.e] : null;
                    if (!e || e.c && !o.includes(e.c.split('|')[1])) { const n = 'Pintura|' + (o.length > 2 ? o[2] : c === '41' ? '13' : '101'), i = EST.o.findIndex(x => x.c === n); S.cor.e = i; S.esc[EST.f] = EST.o[i].v; S.be = false; }
                }
            }
            if (D.regra === 'artis' && parte('p')) {
                const e = S.cor.e != null ? EST.o[S.cor.e].n : '', L = 'Lâmina do encosto Artis|127';
                if (e === 'Mocca' && S.cor.p !== L) { if (k === 'p') { delete S.cor.e; S.esc[EST.f] = null; S.be = false; av.push('A base Mocca só vem com o encosto Latte Macchiato. Escolha de novo a cor da base.'); } else { S.cor.p = L; av.push('A base Mocca só vem com o encosto Latte Macchiato, então já marquei essa cor.'); } }
            }
            depois([k === 'e' ? EST.f : 'c:' + S.foco, ...(D.par && k === 'p' ? [EST.f] : []), ...(P.se ? [P.se.f] : [])], av, 'p:' + S.foco, q);
            acende(D.par && k === 'p' ? ['p', 'e'] : [S.foco], false, 900);
        }
        // Põe a peça j na pergunta f. Se ela não existe junto com o que já estava escolhido, fica a versão que mantém mais escolhas, e a tela diz o que saiu.
        function poePeca(f, j) {
            S.esc[f] = j; S.hora[f] = ++S.relogio;
            if (D.ver.some(v => vale(v, S.esc))) return [];
            let m = null, mp = -1;
            D.ver.forEach(v => { if (v[2][f] !== j) return; const n = S.esc.reduce((s, x, g) => s + (g !== f && x != null && v[2][g] === x ? 1 + S.hora[g] / 1e4 : 0), 0); if (n > mp) { mp = n; m = v; } });
            const fora = []; S.esc = S.esc.map((x, g) => { if (x == null || g === f || m[2][g] === x) return x; fora.push([g, x]); return null; });
            if (fora.some(([g]) => EST && g === EST.f)) { delete S.cor.e; S.be = false; }
            for (let n = fora.length; n--;) if (acBase() && fora[n][0] === NBA || acBraco() && fora[n][0] === NB) fora.splice(n, 1); if (!fora.length) return [];         // com um acessório no lugar da base ou do braço, o de origem é a página que escolhe
            const nome = (g, x) => { if (!EST || g !== EST.f) return FAC[g].o[x].t; const o = EST.o.find(y => y.v === x); return minus(EST.n) + (o && o.c ? ' na cor ' : ' ') + FAC[g].o[x].t; };
            return [`${maius(nome(f, j))} não vem com ${lista(fora.map(([g, x]) => nome(g, x)))}. Escolha de novo: ${lista(fora.map(([g]) => minus(EST && g === EST.f ? EST.n : FAC[g].n)))}.`];
        }
        function escolhePeca(f, j) {
            S.msg = null; S.br = S.ba = S.ca = false; let av = []; const de = BS && f === NBA ? acBase() : f === NB ? acBraco() : null, ac = de && !(f === NB && eDele(de, j)) ? de : null, era = corDaVez(), sem = ac && f === NB ? devolve() : null; S.quer = null;
            if (S.esc[f] === j && !ac) S.esc[f] = null; else av = poePeca(f, j);
            if (ac) { av.push(`Tirei ${S.aces.get(ac).x.t}. ${f === NB ? 'O braço agora é outro.' : 'A base agora é outra.'}`); S.aces.delete(ac); calcula(); av.push(...voltouCor(era, sem)); }
            if (BS && f === NBA) S.fala = 'base'; else if (f === NB) S.fala = 'braco'; else if (f === NCA) S.fala = 'cab';
            depois([f], av, 'f:' + f, `o:${f}:${j}`); if (BS && f === NBA || f === NCA) acende([f === NCA ? 'cab' : 'base'], false, 900);
        }
        function depois(fs, av, onde, q) {
            calcula();
            if (EST && S.cor.e != null && val[EST.f] != null && EST.o[S.cor.e].v !== val[EST.f]) delete S.cor.e;
            if (S.cor.t2 && !temDuas(parte('t'))) { if (parte('t').dois.se && val[parte('t').dois.se.f] != null) delete S.cor.t2; }
            PT.forEach(P => { if (P.se && S.cor[P.k] && val[P.se.f] != null && !usaParte(P)) { av.push(`${P.n}: tirei a cor ${nomeVal(S.cor[P.k])}. ${P.se.t}`); delete S.cor[P.k]; } });
            const tira = () => S.aces.forEach((a, k) => { const m = naoServe(a.x); if (m) { S.aces.delete(k); av.push(`Tirei ${a.x.t}. ${m}`); } }); tira();
            if (baseDeOrigem()) { const k = acBase(); tira(); if (!S.aces.has(k)) { S.esc[NBA] = null; calcula(); } }      // a base que entrou sozinha pode não aceitar o acessório
            if (bracoDeOrigem()) { const k = acBraco(); tira(); if (!S.aces.has(k)) { S.esc[NB] = null; calcula(); } }
            const sg = segueCab(); if (sg) av.push(sg); if (av.length) S.msg = { onde, t: av.join(' ') };
            melhorFoto(D.braco || BS || CB || OT ? [...new Set([...fs, NB, NBA < 0 ? 'b' : NBA, NCA])] : fs); segura(q, tudo);
        }
        function igualAFoto() {
            const f = foto(); if (!f) return; const de = val.slice(), kc = NCA >= 0 ? cabEm(f) : null, kb = BS && bz(f) ? baseEm(f) : null, kr = GBR && f.p ? bracoEm(f) : null, eb = kb ? [baseAgora(), ...trocasB].find(e => e && olhares(e).includes(kb)) : null, mesmaB = eb && olhar(eb, f) === kb;
            S.br = S.ba = S.ca = false; S.quer = S.tom = S.vi = null; S.esc = FAC.map((x, g) => g === NCA && kc != null ? CB.s[kc ? 0 : 1] : f.tag[x.k] ?? null); S.dois = false; S.meia = 0; S.cor = {}; S.be = false; S.bp = true; if (BS && acBase()) S.aces.delete(acBase()); if (acBraco()) S.aces.delete(acBraco());
            if (eb && eb.j != null) {                                                       // a base que está na foto, mesmo quando é montagem; a estrutura acompanha
                S.esc[NBA] = eb.j; const c = EST ? [olhares(eb).length > 1 ? mesmaB ? de[EST.f] : olhares(eb).indexOf(kb) : null, S.esc[EST.f], de[EST.f], null].filter((x, n) => x != null || n === 3) : [];
                if (EST) S.esc[EST.f] = c.find(x => D.ver.some(v => vale(v, S.esc.map((y, g) => g === EST.f ? x : y)))) ?? null;
            }
            if (!D.ver.some(v => vale(v, S.esc)) && kc != null) S.esc[NCA] = f.tag[FAC[NCA].k] ?? null;      // nenhuma versão tem o apoio deste jeito com o resto da foto: vale o da foto oficial
            if (!D.ver.some(v => vale(v, S.esc))) S.esc = FAC.map(() => null);
            calcula(); const ab = eb && eb.a != null && !impede(eb) ? eb : null; if (ab) poeAcessorio(GBA, ab.a); const nr = kr && !DELA.includes(kr) ? GBR.i.findIndex(x => x.b === kr) : -1, abr = nr >= 0 && !impede({ o: GBR.i[nr] }) ? GBR.i[nr] : null; if (abr) poeAcessorio(GBR, nr); const am = capasDe(f), ka = acCapa(), cp = GCP && am.length ? am.includes(ka) ? ka : am[0] : null; if (GCP && ka !== cp) { if (ka) S.aces.delete(ka); if (cp) S.aces.set(cp, { x: capa(cp), q: 1 }); }
            calcula(); padrao();
            for (const k in f.fk || {}) {
                const P = parte(k), v = f.fk[k]; if (!P) continue;
                if (k === 'e') { const i = EST.o.findIndex(o => o.c === v && (val[EST.f] == null || o.v === val[EST.f])); if (i >= 0) { S.cor.e = i; S.esc[EST.f] = EST.o[i].v; S.be = true; } } else if (P.g.some(x => x[0] === v.split('|')[0]) && usaParte(P)) { S.cor[k] = v; S.aba[k] = v.split('|')[0]; }
            }
            calcula(); const n = falta(); S.msg = { onde: 'topo', t: 'Pronto: peças e cores como na foto.' + (ab ? ` A ${ab.o.t} é um acessório, e já ficou marcada.` : '') + (abr ? ` O ${abr.t} é um acessório, e já ficou marcado.` : '') + (cp ? ` ${capa(cp).t}: é um acessório, e já ficou no pedido.` : '') + (n.length ? ` Falta escolher: ${lista(n.map(x => minus(x.n)))}.` : '') };
            tudo();
        }
        // parte com uma cor só já vem escolhida
        function padrao() {
            PT.forEach(P => {
                if (P.k === 'e') { if (P.o.length === 1) { S.cor.e = 0; S.esc[P.f] = P.o[0].v; } return; }
                if (P.g.length === 1 && codigos(P, P.g[0][0]).length === 1) S.cor[P.k] = P.g[0][0] + '|' + codigos(P, P.g[0][0])[0];
            });
        }

        // ---------- a foto acompanha as peças ----------
        // o que a foto i mostra diferente do escolhido: peças (número da pergunta) e cores que ela não consegue pintar ('c:' + parte)
        function difere(i) {
            const x = FOTOS[i], t = x.tag || {}, r = PT.flatMap(P => P.k === 'e' || !S.cor[P.k] || (x.p || []).some(y => y.k === P.k) || x.fk && x.fk[P.k] === S.cor[P.k] ? [] : ['c:' + P.k]);
            const z = bz(x), qb = z && querBase(x), mb = z ? !qb || qb === z.k || !!z.o[qb] : null; if (mb === false && NBA < 0) r.push('b');      // mb: a foto mostra a base escolhida (a dela ou a montagem)
            return r.concat(FAC.flatMap((F, f) => {
                if (f === NBA && mb != null) return mb ? [] : [f];
                if (pinta2(x, f)) return comDuas(x) === temDuas(parte('t')) ? [] : [f];
                if (f === NB) { const q = querBraco(); if (q) return pedacosB(x, q) ? [] : [f]; }      // o acessório no lugar do braço, ou a opção que só existe montada
                if (EST && f === EST.f && qb && mb && BS.s) return [];                    // nesta cadeira a estrutura é só a base e a coluna
                const a = f === NCA && cz(x) ? cz(x).b ? null : CB.s[cz(x).k ? 0 : 1] : f === NB && noBraco(x) >= 0 ? noBraco(x) : t[F.k]; if (x.pr && f === NB && val[f] != null && !PRAN.includes(F.o[val[f]].b)) return [f]; if (a == null || val[f] == null || a === val[f]) return [];      // o apoio de cabeça: a foto mostra dos dois jeitos
                if (EST && f === EST.f) { const e = estrutura(); if (e != null && EST.o[e].c && (FOTOS[i].p || []).some(x => x.k === 'e')) return []; }
                return [f];
            }));
        }
        // a foto x serve para a versão de uma cor e para a de duas (Duo): quem decide são as cores, e não a foto
        function pinta2(x, f) { const se = x.enc && parte('t').dois.se; return !!se && f === se.f && val[f] != null && (se.o.includes(val[f]) || (se.u || []).includes(val[f])); }
        function comDuas(x) { const s = paraPintar(); return !!(s.t2 || tom2(x, s)); }                // a foto x aparece agora em duas cores
        const pesa = d => d.reduce((s, q) => s + (typeof q === 'string' ? 12 : FAC[q].k === 'mec' ? 6 : 10), 0);      // o mecanismo quase não aparece na foto: a base e a cor pesam mais
        // troca de foto só quando a de agora não mostra o que acabou de ser escolhido e outra mostra
        function melhorFoto(fs) {
            const erra = i => { const d = difere(i); return fs.filter(f => d.includes(f) && !pinta2(FOTOS[i], f)).length; };
            if (!FOTOS.length || !erra(S.foto)) return;
            const pts = FOTOS.map((x, i) => { const d = difere(i), t = x.tag || {}; return erra(i) * 100 + pesa(d) - FAC.filter((F, g) => t[F.k] != null && t[F.k] === val[g]).length + (x.p ? 0 : 3) + (origem(i) === origem(S.foto) ? 0 : D.braco ? 2 : 0) + pesaCapa(i) + (GCP ? mudaria(x) : 0) + Math.abs(i - S.foto) / 100; });
            const m = pts.indexOf(Math.min(...pts)); if (m !== S.foto && erra(m) < erra(S.foto)) { if (GCP) lembra(); guardaTom(m); trocaFoto(m); }
        }
        const figura = (o) => { if (!o) return null; if (o.fe && EST && val[EST.f] != null) return o.fe[val[EST.f]] || null; return o.f || null; };
        const img = (f, c) => { const i = el('img', c); i.src = PASTA + f + '.webp'; i.alt = ''; i.loading = 'lazy'; i.width = f.startsWith('cad/') ? 240 : 300; i.height = f.startsWith('cad/') ? 240 : 225; return i; };
        // o que foi escolhido e a foto grande não mostra
        function vaiJunto() {
            const it = [], t = foto() && foto().tag || {}, am = capasDe(foto());
            const d = FOTOS.length ? difere(S.foto) : []; d.forEach(f => {
                if (f === 'b' || f === NB && acBraco()) return; if (typeof f === 'string') { const k = f.slice(2); it.push({ n: `${parte(k).n}: ${nomeVal(S.cor[k])}`, h: tomDe(k, S.cor[k]) }); return; }
                if (EST && f === EST.f) { const e = estrutura(); it.push({ n: `${EST.n}: ${e != null ? EST.o[e].n : FAC[f].o[val[f]].t}`, h: e != null ? EST.o[e].h : null }); } else it.push({ n: FAC[f].o[val[f]].t, f: figura(FAC[f].o[val[f]]) });
            });
            const vejo = mostraEscolhida(); FAC.forEach((F, f) => { if (FOTOS.length && ['braco', 'base', 'ac', 'pran'].includes(F.k) && t[F.k] == null && !d.includes(f) && !(f === NBA && vejo) && !(f === NCA && cz(foto())) && !(f === NB && acBraco()) && S.esc[f] != null && !(foto().pr && PRAN.includes(F.o[S.esc[f]].b)) && figura(F.o[S.esc[f]])) it.push({ n: F.o[S.esc[f]].t, f: figura(F.o[S.esc[f]]) }); });
            if (acBraco() && val[NB] != null && PRAN.includes(OB[val[NB]].b)) it.push({ n: OB[val[NB]].t, f: figura(OB[val[NB]]) });      // o acessório troca o braço, e a prancheta que vem na cadeira continua no pedido
            S.aces.forEach((a, k) => k.startsWith('Outra base|') && vejo || k === acCab() && cabEm(foto()) || k === acBraco() && bracoEm(foto()) === a.x.b || am.includes(k) ? 0 : it.push({ n: a.x.t + (a.x.av && a.q > 1 ? ` (${a.q})` : ''), f: a.x.f, h: a.x.h }));
            junto.hidden = !it.length && !am.length;
            refaz(junto, cx => {
                if (am.length) cx.append(falaCapa(am)); if (!it.length) return;
                cx.append(el('p', '', FOTOS.length ? 'Também vai na sua cadeira, e a foto grande não mostra:' : 'Vai na sua cadeira:')); const u = el('ul');
                it.forEach(x => { const l = el('li'); if (x.f) l.append(img(x.f)); else if (x.h) l.append(bola(x.h)); l.append(el('span', '', x.n)); u.append(l); }); cx.append(u);
                if (GCP && !am.length && comFoto(acCapa())) cx.append(linkCapa('Ver com a capa', 'comcapa', () => { fotoDaCapa(); tudo(); }));      // a capa escolhida saiu da foto: a cor da tela, por exemplo, só aparece sem ela
            });
        }

        // ---------- capa estofada: é um acessório, e a Cavaletti fotografou algumas cadeiras com e sem. A escolha troca a foto grande ----------
        // f.am: as capas que a foto mostra; f.at: onde ela está. Montagem de braço vale o que vale a foto de origem
        const deOrigem = f => f && f.cena ? D.fotos.find(x => x.i === f.de) : f, capasDe = f => (deOrigem(f) || {}).am || [], GCP = FOTOS.some(f => f.am) ? D.aces.find(g => g.g === 'Capa estofada') : null;
        const acCapa = () => [...S.aces.keys()].find(k => k.startsWith('Capa estofada|')), capa = k => GCP.i[+k.split('|')[1]];
        const comFoto = k => !!k && FOTOS.some(f => capasDe(f).includes(k));
        // ao escolher outra peça, entre as fotos que servem: a capa escolhida que a foto não mostra pesa quase como uma peça (e uma foto com outra capa confunde mais que uma sem nenhuma), e a que aparece sem ter sido escolhida só desempata
        const pesaCapa = i => { if (!GCP) return 0; const k = acCapa(), c = capasDe(FOTOS[i]); return comFoto(k) ? c.includes(k) ? 0 : c.length ? 8.5 : 8 : c.length ? .5 : 0; };
        // peças que ninguém escolheu ainda e que mudariam junto com a foto (o formato dos pés, por exemplo): entre as que servem, ganha a que muda menos
        const mudaria = f => { const a = foto(), t = a.tag || {}, u = f.tag || {}; return FAC.filter((F, g) => val[g] == null && t[F.k] != null && u[F.k] != null && u[F.k] !== t[F.k]).length + (NB >= 0 && val[NB] == null && !f.pr !== !a.pr ? 1 : 0); };
        // nestas cadeiras, a foto troca e o resto fica: a base e o apoio que estavam na tela continuam, mesmo sem terem sido escolhidos
        const lembra = () => { const a = foto(); S.vi = { ba: baseEm(a), ca: cabEm(a), de: S.foto }; };
        function fotoDaCapa() {
            if (!GCP) return; calcula(); const k = acCapa(), tem = comFoto(k), serve = f => tem ? capasDe(f).includes(k) : !capasDe(f).length; if (serve(foto())) return;      // capa sem foto: a cadeira aparece sem ela, e o aviso diz que vai
            const de = S.vi ? S.vi.de : -1; lembra();          // quem tira a capa volta para a foto de antes
            const c = FOTOS.map((f, i) => serve(f) ? [pesa(difere(i)) + pesaCapa(i) + mudaria(f) + (f.p ? 0 : 3) - (i === de ? 4 : 0) + i / 100, i] : null).filter(Boolean).sort((a, b) => a[0] - b[0])[0]; if (c) { guardaTom(c[1]); trocaFoto(c[1]); }
        }
        function poeCapa(k) { const a = acCapa(); if (a) S.aces.delete(a); if (k) S.aces.set(k, { x: capa(k), q: 1 }); S.msg = null; S.br = S.ba = S.ca = false; fotoDaCapa(); tudo(); }
        const linkCapa = (t, d, f) => { const x = bot('mt-link', () => { f(); if (document.activeElement === document.body) { const n = minis.querySelector('.ativo') || minis.querySelector('button'); if (n) n.focus({ preventScroll: true }); } }, t); x.dataset.q = d; return x; };      // o aviso some depois do toque: quem usa o teclado continua nas fotos
        function falaCapa(am) {
            const k = acCapa(), on = am.includes(k), at = deOrigem(foto()).at, q = el('p', 'capa', on ? `A capa estofada desta foto é um acessório e vai na sua cadeira. ${/CEC-Stilo/.test(capa(k).t) ? 'Ela é de CEC-Stilo, e a Assistec combina a cor com você.' : 'A Assistec combina o tecido e a cor com você.'} ` : `Nesta foto ${at} com ${k ? 'outra capa' : 'a capa estofada, que é um acessório'}. `);
            if (on) q.append(linkCapa('Tirar a capa', 'capa', () => poeCapa())); else { if (!k) q.append(linkCapa('Pôr a capa', 'capa', () => poeCapa(am[0])), ' '); q.append(linkCapa(comFoto(k) ? 'Ver a escolhida' : 'Ver sem a capa', 'semcapa', () => { fotoDaCapa(); tudo(); })); } return q;
        }

        // ---------- braços: o balão que explica cada um, e a troca do tipo ----------
        // As explicações vêm em D.bx (ferramentas/textos.py). A foto troca de braço quando há foto ou montagem (monte/braco/) daquele tipo; quando não há, o balão mostra a foto da peça e diz qual braço aparece na foto grande.
        // PB: na Duo a prancheta faz o papel do braço (D.pb): a cadeira não tem braço, e é a prancheta que entra e sai da foto.
        const PB = !!D.pb, NB = facDe(PB ? 'pran' : 'braco'), OB = NB >= 0 ? FAC[NB].o : [], BX = D.bx || {}, auB = (D.au || []).findIndex(a => a.k === 'braco'), FXB = (D.fixo || []).find(x => x.k === 'braco');
        const MOV = { sobe: ['Sobe e desce', 'M12 3v18M7.5 7.5 12 3l4.5 4.5M7.5 16.5 12 21l4.5-4.5'], frente: ['Vai para frente e para trás', 'M3 12h18M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5'], gira: ['Gira', 'M19.5 13a7.5 7.5 0 1 1-2.3-6.2M17.5 2.5V7H13'], lados: ['Vai para os lados', 'M12 4v16M9 12H2M5 9l-3 3 3 3M15 12h7M19 9l3 3-3 3'], fixo: ['Fixo', 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9h-13z'], reg: ['Regulável', 'M4 8h8M18 8h2M4 16h2M12 16h8M15 5v6M9 13v6'], apoia: ['Apoia o pescoço', 'M14 8a4 4 0 1 1-8 0a4 4 0 0 1 8 0zM19 3.5v10M3.5 21c0-3.6 2.4-5.5 6.5-5.5s6.5 1.9 6.5 5.5'] };
        const ORDEM_B = ['pp', 'pu', 'sl', 'pp_rl', 'pu_rl', 'sl_rl', 'mc', 'tc', 'd3', 'd3_c4', 'd4', 'd4ca', 'id', 'inc', 'fixo', 'z', 'z_i', 'loop', 'loop_i', 'am', 'integ', 'go', 'ue', 'p360', 'fixa', 'remov', 'escam', 'sem', 'sp'], PRAN = ['ue', 'p360', 'fixa', 'remov', 'escam'];
        // ---------- outros braços: os que são acessório, na mesma foto ----------
        // monte/outro/<modelo>.json (ferramentas/outros/grava.py): f = em cada foto (na Yon, em cada montagem), os pedaços que mudam (r) e, para cada braço (o), o contorno (c), o ponto (a) e o contorno das cores com ele (p, enc; pc e ec, com o apoio de cabeça do outro jeito);
        // r.rl = o manípulo da regulagem lateral, que entra por cima do mesmo braço sem regulagem (rl = o aparado para aquele braço); sr = nesta foto o manípulo não aparece; br = o contorno do braço da própria foto.
        const OT = FOTOS.length && D.outro || null, GBR = OT ? (D.aces || []).find(g => g.g === 'Outros braços') || null : null, semRL = b => b.replace(/_rl$/, '');
        function ot(f) { return OT && f && f.p ? OT.f[f.u ?? f.i] || null : null; }
        const deFabrica = f => f && f.b ? f.b.k : null, DELA = NB >= 0 ? OB.map(o => o.b) : auB >= 0 ? D.au[auB].o.map(o => o.b) : [FXB ? FXB.b : 'sem'];      // DELA: os braços que a tabela dá para esta cadeira
        // os pedaços que põem o braço b na foto f; null: esta foto não sabe mostrar
        function pedacosB(f, b) {
            const z = ot(f), tem = deFabrica(f), s = semRL(b); if (tem === b) return []; if (!z) return null; if (z.r[b]) return [b];
            return s === b || !z.sr && !z.r.rl || tem !== s && !z.r[s] ? null : [...(tem === s ? [] : [s]), ...(z.sr ? [] : [z.rl && z.rl[s] || 'rl'])];
        }
        const sabe = b => FOTOS.some(f => pedacosB(f, b)), soPedaco = b => !!OT && !FOTOS.some(f => deFabrica(f) === b) && sabe(b);      // soPedaco: opção da pergunta que nenhuma foto nem montagem mostra, só os pedaços
        const ACB = GBR ? GBR.i.map((o, a) => ({ a, o })).filter(e => sabe(e.o.b)) : [];                        // os acessórios que aparecem na foto
        function acBraco() { return GBR && [...S.aces.keys()].find(k => k.startsWith('Outros braços|')) || null; }
        const deAc = () => { const k = acBraco(); return k ? GBR.i[+k.split('|')[1]] : null; }, eDele = (k, j) => (S.aces.get(k).x.se && S.aces.get(k).x.se.braco || []).includes(OB[j].t);      // eDele: acessório que é do próprio braço j (o couro do Braço ID)
        // o braço que vem na cadeira, quando não há pergunta: o da versão, o único da ficha ou nenhum
        function vemCom() { const v = foto() && foto().b; if (auB >= 0) { const o = D.au[auB].o; return V ? o[V[3][auB]] : o.find(y => v && y.b === v.k) || o.find(y => y.b !== 'sem'); } return FXB || { t: 'Sem braço', b: 'sem' }; }
        // o braço que as escolhas pedem: o acessório; a opção marcada nas peças, quando só existe montada; ou o que vem na cadeira, se o cliente já mexeu no braço ou se a versão dele vem sem. null: vale o da foto
        function querBraco() {
            if (!OT) return null; const x = deAc(); if (x && sabe(x.b)) return x.b; if (NB >= 0) { const o = val[NB] != null ? OB[val[NB]] : null; return o && soPedaco(o.b) ? o.b : null; }
            const o = vemCom(); return o && (S.bp || V && o.b === 'sem') ? o.b : null;
        }
        function bracoEm(f) { const q = ot(f) ? querBraco() : null; return q && pedacosB(f, q) ? q : deFabrica(f); }                       // o braço que a foto f está mostrando
        const fichaB = (f, k) => { const z = ot(f), r = z.r[k]; return { b: r.b, m: r.m, f: r.f, id: `outro/${f.u ?? f.i}_${k}`, tira: () => { delete z.r[k]; for (const q in z.rl || {}) if (z.rl[q] === k) delete z.rl[q]; } }; };
        function outroBraco(f) { return ot(f) ? pedacosB(f, bracoEm(f)).map(k => fichaB(f, k)) : []; }
        // o que está na foto agora: a = o ponto que o balão aponta (null: sem braço), c = o contorno que recebe o toque, e = a ficha do braço montado
        function vejoB(f) {
            const z = ot(f), tem = deFabrica(f), dela = { a: f.b && f.b.p || null, c: f.br || D.braco && D.braco.br[f.i] || z && z.br || '' }, k = bracoEm(f); if (!z || k === tem) return dela;
            const s = z.o[k] ? k : semRL(k), e = z.o[s], x = e || dela; return { a: x.a || null, c: (x.c || '') + (s !== k && !z.sr && z.r.rl ? z.r.rl.c || '' : ''), e };
        }
        const TIPOA = ACB.filter(({ o: { b } }) => !DELA.includes(b) && !DELA.includes(semRL(b)) && (semRL(b) === b || !ACB.some(e => e.o.b === semRL(b))));      // os tipos que não estão na tabela da cadeira; a regulagem lateral é uma escolha à parte, no próprio braço
        const trocas = OB.map((_, j) => j).filter(j => !PRAN.includes(OB[j].b) || FOTOS.some(f => f.b && f.b.k === OB[j].b)).sort((a, b) => ORDEM_B.indexOf(OB[a].b) - ORDEM_B.indexOf(OB[b].b)); if (trocas.length < (ACB.length ? 1 : 2)) trocas.length = 0;
        // o que o toque no braço percorre: as opções da tabela (o número delas) ou o que vem na cadeira ('p') e, depois, os acessórios ('a' e o número)
        const voltas = [...(trocas.length || !ACB.length ? trocas : ['p']), ...TIPOA.map(e => 'a' + e.a)], qualB = c => c == null ? null : typeof c === 'number' ? OB[c] : c === 'p' ? vemCom() : GBR.i[+c.slice(1)];
        const agoraB = () => { const k = acBraco(); return k ? 'a' + k.split('|')[1] : NB >= 0 ? bracoAgora() : ACB.length ? 'p' : null; };
        const comPonto = f => !!(f && f.p && f.b && f.w < f.h * .95 && vejoB(f).a), contornoB = f => vejoB(f).c, noBraco = f => f && f.b ? OB.findIndex(o => o.b === f.b.k) : -1, origem = i => FOTOS[i].cena ? FOTOS[i].de : FOTOS[i].u ?? FOTOS[i].i ?? 'f' + i;     // montagens e fotos repetidas em outra cor são da mesma foto de origem
        // sem braço na foto, vale o lugar do braço das outras montagens dela (ou o lugar marcado nela, v): o balão, o botão e a cadeira ficam onde estavam
        const pontoB = f => { if (!f || !f.p || !f.b || f.w >= f.h * .95) return null; const a = vejoB(f).a || f.b.p || f.b.v; if (a || !D.braco || !D.braco.cenas.length) return a || null; const de = origem(FOTOS.indexOf(f)), x = FOTOS.find((x, i) => x.b && x.b.p && origem(i) === de); return x ? x.b.p : null; }, naFoto = f => !!pontoB(f);
        const curtoB = o => BX[o.b] && BX[o.b].n || o.t.replace(/^(Conjunto )?Braço /, '').replace(/ \(par\)$/, '');
        const fazB = f => PB ? (comPonto(f) ? 'Tirar' : 'Pôr') + ' a prancheta' : voltas.length ? 'Trocar o tipo de braço' : 'Ver como é o braço', riscoB = f => !PB ? voltas.length ? 'M4 9h13l-4-4M20 15H7l4 4' : 'M12 11v6M12 7v.5' : comPonto(f) ? 'M5 12h14' : 'M12 5v14M5 12h14';
        const desenho = d => { const g = sv('svg', '', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }); g.append(sv('path', '', { d })); return g; };
        const movimentos = (b, curto) => { const u = el('ul', 'mt-mov' + (curto ? ' curto' : '')); (BX[b] ? BX[b].f : []).forEach(([m, t, c]) => { const l = el('li'); l.append(desenho(MOV[m][1]), el('span', '', curto ? c || MOV[m][0] : t)); u.append(l); }); return u; };
        const bracoAgora = () => val[NB] ?? (noBraco(foto()) >= 0 ? noBraco(foto()) : null);
        const tiposDeBraco = q => { const a = qualB(agoraB()), t = a && a.b; return voltas.filter(c => !q || (typeof c === 'string' && c !== 'p') === (q === 'ac')).map(c => { const o = qualB(c), ac = typeof c === 'string' && c !== 'p', b = bot('mt-tipo', () => trocaBraco(c), curtoB(o)), m = ac ? impede({ o }) : ''; b.setAttribute('aria-label', o.t + (ac ? ' (acessório)' : '')); b.setAttribute('aria-pressed', !!t && (o.b === t || o.b === semRL(t))); b.dataset.b = c; if (m) { b.classList.add('fora'); b.title = m; } return b; }); };
        // a regulagem lateral do braço b, quando existe com e sem: os dois botões
        function regulagem(b) {
            const s = semRL(b), acha = k => { const j = NB >= 0 ? trocas.find(j => OB[j].b === k) : ACB.length && vemCom().b === k ? 'p' : null, e = ACB.find(e => e.o.b === k); return j ?? (e ? 'a' + e.a : null); }, op = [acha(s), acha(s + '_rl')]; if (!ACB.length || op.some(c => c == null)) return [];
            return op.map((c, n) => { const o = qualB(c), x = bot('mt-tipo', () => trocaBraco(c, n), n ? 'Com' : 'Sem'); x.setAttribute('aria-label', (n ? 'Com' : 'Sem') + ' regulagem lateral'); x.setAttribute('aria-pressed', (b !== s) === !!n); x.dataset.r = n; return x; });
        }
        const fileiraR = b => { const r = regulagem(b); if (!r.length) return null; const u = el('div', 'ops reg'), j = el('span', 'par'); j.append(...r); u.append(el('span', 'rot', 'Regulagem lateral:'), j); return u; };
        // no computador: o que vem na cadeira, os acessórios e a regulagem lateral, cada grupo com o seu nome
        function filasB(b) {
            const cx = el('div', 'mt-filas'), a = tiposDeBraco('ac'), r = fileiraR(b), fila = (n, bs) => { const u = el('div', 'ops'); if (n) u.append(el('span', 'rot', n)); u.append(...bs); cx.append(u); };
            cx.setAttribute('role', 'group'); cx.setAttribute('aria-label', 'Opções de braço'); cx.append(el('b', 'tit', 'Braço')); fila(NB >= 0 || vemCom().b !== 'sem' ? 'Vem com:' : '', tiposDeBraco('peca')); if (a.length) fila('Como acessório:', a);
            if (r) cx.append(r); return cx;
        }
        // de que braço o balão fala: o acessório escolhido, o da configuração, o único da ficha ou, sem ficha, o da foto
        function bracoDaVez() {
            const f = foto(), v = vistoB(f), ac = [...S.aces.entries()].find(([k]) => k.startsWith('Outros braços|')); let x = null;
            if (ac) x = { ...ac[1].x, ac: 1 };
            else if (NB >= 0) { const j = bracoAgora(); if (j != null) x = { ...OB[j], f: figura(OB[j]) }; }
            else if (ACB.length) x = vemCom();
            else if (auB >= 0) { const o = D.au[auB].o; x = V ? o[V[3][auB]] : o.find(y => v && y.b === v.k) || o.find(y => y.b !== 'sem'); }
            else if (FXB && FXB.b !== 'sem') x = FXB;
            else if (v && v.k !== 'sem') x = { t: v.n, b: v.k };
            return x && BX[x.b] ? explica(x, v) : null;
        }
        const vistoB = f => { const k = f ? bracoEm(f) : null; return f && f.b && f.b.k !== k ? { k } : f && f.b; };
        // junta o aviso de quando a foto mostra outro braço (v: o que ela mostra); aí a foto da peça entra no balão
        function explica(x, v, maior) {
            const oficial = v && (v.n || (OB.concat(auB >= 0 ? D.au[auB].o : [], FXB ? [FXB] : [], GBR ? GBR.i : []).find(o => o.b === v.k) || {}).t), outro = v && v.k !== x.b, dele = x.se && x.se.braco, limpa = !maior && (NB >= 0 ? val[NB] != null && OB[val[NB]].b : ACB.length && vemCom().b) === 'sem', fora = v && v.fora && !(GBR && GBR.i.some(o => o.b === v.k));      // limpa: a cadeira vem sem braço, e o acessório não entra no lugar de outro; maior: o texto mais comprido, para a conta do lugar do balão não mudar
            return { ...x, f: !v || outro ? x.f : null, nota: fora && !outro ? 'Ele aparece na foto, mas não está na descrição oficial desta cadeira. A Assistec confirma.' : fora && !x.ac ? `Nesta foto aparece o ${oficial.replace(/^Braço i/, 'braço i')}, que não está na descrição oficial desta cadeira. A Assistec confirma.` : (x.ac ? dele || limpa ? 'É um acessório. ' : 'Acessório, no lugar do braço da cadeira. ' : '') + (x.ac && dele && !outro ? 'Na foto ele aparece sem o couro. ' : '') + (!outro && /_rl$/.test(x.b) && ot(foto()) && ot(foto()).sr ? 'O manípulo da regulagem lateral não aparece nesta foto. ' : '') + (!outro ? '' : v.k === 'sem' ? 'Nesta foto a cadeira está sem braço.' : v.k === 'sp' ? 'Nesta foto a cadeira está sem a prancheta.' : /^(c\/|Com )/.test(oficial) ? 'Nesta foto a cadeira está com braço.' : PRAN.includes(v.k) ? 'Nesta foto aparece a prancheta.' : `Nesta foto aparece o ${oficial.replace(/^Braço i/, 'braço i')}${ACB.length && !DELA.includes(v.k) && GBR.i.some(o => o.b === v.k) ? ', que é um acessório' : ''}.`) };
        }
        const oficial = i => FOTOS[i].cena ? D.fotos.findIndex(x => x.i === FOTOS[i].de) : i;     // a foto da Cavaletti de onde a montagem saiu
        const mostraria = j => { if (soPedaco(OB[j].b)) return { k: OB[j].b }; const de = origem(S.foto), x = FOTOS.find((x, i) => origem(i) === de && noBraco(x) === j) || FOTOS.find(x => x.p && noBraco(x) === j); return (x || FOTOS[oficial(S.foto)]).b; };      // o braço que a foto vai mostrar se este for o escolhido: nesta foto ou na outra foto oficial que aparece no lugar dela
        function nomeBraco(f) {                                                          // no celular e no tablet: a bolinha ao lado do braço
            const vazio = !comPonto(f), cx = el('div', 'mt-etq braco R' + (vazio ? ' sembr' : '')), b = bot('cab', () => voltas.length ? trocaBraco() : piscaBalao()), n = el('b', 'mt-num'), t = el('span', '', PB ? vazio ? 'Pôr prancheta' : 'Prancheta' : vazio ? 'Pôr braço' : 'Braço'); cx.dataset.nome = 'braco';
            n.append(desenho(riscoB(f))); b.append(n, t); b.setAttribute('aria-label', fazB(f)); cx.append(b); return cx;
        }
        const piscaBalao = () => { mostra(balao); balao.classList.remove('pisca'); void balao.offsetWidth; balao.classList.add('pisca'); };
        // o texto do balão: o nome, como é, o que faz e a observação
        function conta(x) {
            const q = BX[x.b], t = el('div', 'tx'), p1 = el('p'); t.setAttribute('aria-live', 'polite'); t.append(el('b', 'nm', x.t)); if (x.f) t.append(img(x.f));
            p1.append(el('b', '', 'Como é: '), minus(q.c)); t.append(p1);
            if (q.f.length === 1) { const p2 = el('p'); p2.append(el('b', '', 'O que faz: '), minus(q.f[0][1])); t.append(p2); } else if (q.f.length) t.append(el('p', 'oq', 'O que faz:'), movimentos(x.b));
            if (x.nota) t.append(el('p', 'nf', x.nota.trim())); return t;
        }
        function corpo(x) {
            const cx = el('div'); cx.append(conta(x));
            if (voltas.length && !(largo.matches && ACB.length)) {
                const u = el('div', 'ops'); cx.append(u);
                if (largo.matches) u.append(...tiposDeBraco());
                else { const b = bot('mt-bt', () => trocaBraco()); b.append(desenho(riscoB(foto())), PB ? fazB(foto()) : comPonto(foto()) ? 'Trocar o braço' : 'Pôr braço'); u.append(b); }
            }
            return cx;
        }
        function poeBalao() {
            const q = semFoto ? '' : assunto(), b = q === 'base', c = q === 'cab', x = b ? baseAgora() || true : c || (semFoto ? null : bracoDaVez()), dz = S.br ? S.brDiz : S.ba ? S.baDiz : S.ca ? S.caDiz : ''; balao.hidden = !x || S.orig; balao.textContent = ''; mudei.textContent = dz; mudei.hidden = !dz || !largo.matches;
            if (x) balao.append(...(c ? corpoCab(cabEm(foto())) : b ? corpoBase(x === true ? null : contaBase(x)) : corpo(x)).childNodes); balao.classList.toggle('sem-bico', b || c ? largo.matches : largo.matches ? !comPonto(foto()) : !naFoto(foto()));
            const dv = ACB.length && largo.matches ? bracoDaVez() : null; faixa.textContent = ''; linhas = dv ? filasB(dv.b) : null; arruma();
        }
        // como a cadeira está antes de a pergunta G mudar: o que foi marcado (esc), o que está à vista, com as montagens (ve), e a cor da estrutura
        function comoEsta(G) {
            const f = foto(), naTela = (F, g) => { const t = EST && g === EST.f && val[g] != null ? val[g] : f && f.tag[F.k] != null ? f.tag[F.k] : null, b = g === NBA && temBase(f) && !acBase() ? baseAgora() : null; return g === NCA && cabEm(f) != null ? CB.s[cabEm(f) ? 0 : 1] : b && b.j != null ? b.j : t; };      // a estrutura que as outras peças obrigam já sai pintada, mesmo sem o cliente marcar
            return { g: G, esc: S.esc.slice(), ve: FAC.map((F, g) => S.esc[g] ?? (VISTA.includes(F.k) && g !== G ? naTela(F, g) : null)), e: S.cor.e, be: S.be };
        }
        // Põe a peça j na pergunta G (braço, base ou apoio de cabeça) e segue a grade: fica a versão oficial mais parecida com a que estava. O que ela não permite muda junto, e a página avisa.
        function encaixa(G, j, sem) {                                                    // sem: como a cadeira estava antes do braço acessório, que acabou de sair
            const C = EST ? EST.f : -1, aVista = g => VISTA.includes(FAC[g].k) && g !== G, agora = comoEsta(G), antes = agora.ve, q = S.quer && S.quer.g === G ? S.quer : agora;
            const nota = ({ 2: o }) => FAC.reduce((s, _, g) => s + (g === G ? 0 : !aVista(g) ? q.esc[g] != null && o[g] === q.esc[g] ? 3 : 0 : (o[g] === q.ve[g] ? 4 : o[g] === (sem ? sem.ve : antes)[g] ? 2 : g === C && o[g] === 0 ? 1 : 0) * (g === C ? 10 : 1)), 0);
            const R = D.ver.filter(v => v[2][G] === j), v = R.reduce((a, b) => nota(b) > nota(a) ? b : a)[2];
            const esc = q.esc.map((x, g) => g === G ? j : x != null ? x === v[g] ? x : aVista(g) ? v[g] : null : q.ve[g] != null && v[g] !== q.ve[g] ? v[g] : null), fica = FAC.map((_, g) => esc[g] ?? q.ve[g]);
            S.quer = q; S.msg = null; S.orig = false; S.esc = esc; S.hora[G] = ++S.relogio;
            if (EST) { if (esc[C] == null) { delete S.cor.e; S.be = false; } else if (esc[C] === q.esc[C] && q.e != null) { S.cor.e = q.e; S.be = q.be; } else if (S.cor.e == null || EST.o[S.cor.e].v !== esc[C]) { S.cor.e = EST.o.findIndex(o => o.v === esc[C]); S.be = true; } }
            // o que mudou junto, e por quê
            const O = { braco: 'o braço', base: 'a base', cor: 'a cor', est: 'a estrutura', ac: 'o apoio de cabeça', L: 'o formato do encosto' }, apoio = g => g === NCA, ha = (g, i) => i === CB.s[0], tem = g => [...new Set(R.map(r => r[2][g]))], op = (g, i) => FAC[g].o[i].t, nm = (g, i) => apoio(g) ? (ha(g, i) ? '' : 'sem ') + 'apoio de cabeça' : FAC[g].k === 'L' ? 'o encosto ' + minus(op(g, i)).replace(/^l$/, 'L') : FAC[g].k === 'braco' ? /^Braço/.test(op(g, i)) ? 'o ' + op(g, i) : minus(op(g, i)) : FAC[g].k === 'base' ? 'a ' + op(g, i) : FAC[g].k === 'cor' ? 'na cor ' + op(g, i) : 'a estrutura ' + op(g, i), com = (g, i) => (FAC[g].k === 'cor' || FAC[g].k === 'braco' && !/^Braço/.test(op(g, i)) || apoio(g) && !ha(g, i) ? '' : 'com ') + nm(g, i);
            const calado = g => g === NBA && !!acBase() || g === NB && (entra || !!acBraco()), mud = FAC.flatMap((_, g) => aVista(g) && !calado(g) && antes[g] != null && fica[g] != null && fica[g] !== antes[g] ? [g] : []), diz = [];      // calado: a base (ou o braço) não aparece, há um acessório no lugar
            if (mud.length > 1 && mud.every(g => tem(g).length === 1)) diz.push(`Só vem ${lista(mud.map(g => com(g, fica[g])))}. Mudei ${mud.length > 2 ? 'tudo' : mud.some(g => ['braco', 'ac', 'L'].includes(FAC[g].k)) ? 'os dois' : 'as duas'}.`);
            else mud.forEach(g => { const o = tem(g), oq = O[FAC[g].k]; diz.push(apoio(g) ? o.length === 1 ? `Só vem ${com(g, fica[g])}, então ${ha(g, fica[g]) ? 'pus' : 'tirei'} o apoio.` : `O apoio de cabeça ${ha(g, fica[g]) ? 'voltou' : 'saiu de novo'}.` : o.length === 1 ? `Só vem ${com(g, fica[g])}, então mudei ${oq}.` : o.includes(antes[g]) ? `${maius(oq)} voltou para ${FAC[g].k === 'braco' ? nm(g, fica[g]) : op(g, fica[g])}.` : `Não vem ${com(g, antes[g])}. Pus ${FAC[g].k === 'cor' ? op(g, fica[g]) : nm(g, fica[g])}${o.length > 1 ? `, e também tem ${lista(o.filter(x => x !== fica[g]).map(x => op(g, x)))}` : ''}.`); });
            FAC.forEach((F, g) => { if (g !== G && !calado(g) && q.esc[g] != null && esc[g] == null) diz.push(`Não vem com ${F.o[q.esc[g]].t}. Escolha de novo: ${minus(F.n)}.`); });
            return diz;
        }
        // depois da troca: as contas, as cores e os acessórios que não servem mais
        function ajeita(diz, tira) {
            calcula(); PT.forEach(P => { if (P.se && S.cor[P.k] && val[P.se.f] != null && !usaParte(P)) { diz.push(`${P.n}: tirei a cor ${nomeVal(S.cor[P.k])}. ${P.se.t}`); delete S.cor[P.k]; } }); S.aces.forEach((a, k) => { const m = naoServe(a.x) || tira(k); if (m) { S.aces.delete(k); diz.push(`Tirei ${a.x.t}. ${m}`); } });
            const sg = segueCab(); if (sg) diz.push(sg); return diz.join(' ');
        }
        // peça que o cliente não marcou, mas que o aviso diz que voltou (S.quer.ve): entre as fotos possíveis, ganha a que mostra essa peça
        const naFotoI = (x, g) => g === NCA && cz(x) ? cz(x).b ? null : CB.s[cz(x).k ? 0 : 1] : g === NB && noBraco(x) >= 0 ? noBraco(x) : (x.tag || {})[FAC[g].k];
        const volta = i => !S.quer ? 0 : FAC.reduce((s, F, g) => { const q = S.quer.ve[g], a = naFotoI(FOTOS[i], g); return s + (g !== S.quer.g && val[g] == null && q != null && a != null && a !== q && VISTA.includes(F.k) ? 4 : 0); }, 0);
        const ondeEstava = () => { const a = document.activeElement; return !a ? null : linhas && linhas.contains(a) ? { querySelector: q => linhas && linhas.querySelector(q) } : balao.contains(a) ? balao : estado.contains(a) ? estado : etqs.contains(a) ? etqs : null; };
        // redesenha sem a foto pular na tela, acende a peça trocada e devolve o foco do teclado
        function mostraTroca(i, k, acendeu, onde, q) {
            const y = quadro.getBoundingClientRect().top; if (i !== S.foto) { guardaTom(i); trocaFoto(i); } tudo(); const d = quadro.getBoundingClientRect().top - y; if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' }); if (acendeu) acende([k], false, 900); prepara();
            if (onde) { const vai = () => { const n = onde.querySelector(q) || onde.querySelector(`.${k === 'cab' ? 'apoio' : k} .cab, .mt-bt`); if (n) n.focus({ preventScroll: true }); }; vai(); foco = vai; }
        }
        // c: a opção da tabela (o número dela), o que vem na cadeira ('p') ou um acessório ('a' e o número); sem c, o próximo da volta. r: veio dos botões da regulagem lateral
        function trocaBraco(c, r) {
            if (!voltas.length || !FOTOS.length) return;
            const f = foto(), onde = ondeEstava(), t = (qualB(agoraB()) || {}).b, eAc = q => typeof q === 'string' && q !== 'p', antes = voltas.findIndex(q => t && [t, semRL(t)].includes(qualB(q).b));
            if (c == null) { let k = (antes + 1) % voltas.length; while (eAc(voltas[k]) && impede({ o: qualB(voltas[k]) })) k = (k + 1) % voltas.length; c = voltas[k]; }
            const ac = eAc(c) ? +c.slice(1) : -1, m = ac >= 0 ? impede({ o: GBR.i[ac] }) : '', de = origem(S.foto), kv = acBraco();
            S.br = true; S.ba = S.ca = false; S.fala = 'braco'; S.orig = false; if (!m) S.bp = true;
            if (m) S.brDiz = m;
            else if (ac >= 0) S.brDiz = ajeita(poeBraco(ac), () => '');
            else if (c === 'p') { const era = corDaVez(); if (kv) S.aces.delete(kv); S.brDiz = ajeita(voltouCor(era, devolve()), () => ''); }
            else { if (kv && !eDele(kv, c)) S.aces.delete(kv); const q = lembrado(), sem = q && q.sem; if (sem) delete q.sem; S.brDiz = ajeita(encaixa(NB, c, sem), k => k.startsWith('Outros braços|') && !eDele(k, c) ? 'O braço agora é outro.' : ''); }
            baseDeOrigem();
            // a foto que mostra este braço: de preferência a mesma cadeira, com as mesmas peças. Sem nenhuma, volta a foto oficial e o balão avisa.
            const mostra = x => ac >= 0 ? pedacosB(x, GBR.i[ac].b) : noBraco(x) === c || soPedaco(OB[c].b) && pedacosB(x, OB[c].b);
            const k = m || c === 'p' ? [0, S.foto] : FOTOS.map((x, i) => mostra(x) ? [pesa(difere(i)) + volta(i) + pesaCapa(i) + (origem(i) === de ? 0 : 3) + (x.p ? 0 : 5) + (ac >= 0 && i !== S.foto ? .5 : 0) + i / 100, i] : null).filter(Boolean).sort((a, b) => a[0] - b[0])[0], i = k ? k[1] : f ? oficial(S.foto) : S.foto;
            mostraTroca(i, 'braco', !m && !!k, onde, r != null ? `[data-r="${r}"]` : `[data-b="${c}"]`);
        }
        // Alguns braços só servem com a estrutura preta ou cinza. Quando um deles entra como acessório, a página troca a cor e guarda como a cadeira estava (S.quer.sem). Ao sair, ou ao dar lugar a outro, a cor de antes volta, a não ser que alguém tenha mexido nela (fim: como o acessório deixou).
        const corDaVez = () => { const g = facDe('cor'), f = foto(); return g < 0 ? null : val[g] ?? (f && f.tag.cor != null ? f.tag.cor : null); };
        const lembrado = () => { const s = S.quer && S.quer.sem; if (s && (S.esc[facDe('cor')] !== s.fim[0] || S.cor.e !== s.fim[1])) S.quer = null; return S.quer && S.quer.g === NB ? S.quer : null; };
        const voltouCor = (era, sem) => { const g = facDe('cor'), fica = sem && g >= 0 ? val[g] ?? sem.ve[g] : null; return era != null && fica != null && fica !== era && fica === sem.ve[g] ? [`A cor voltou para ${FAC[g].o[fica].t}.`] : []; };
        function poeDeVolta({ esc, e, be }) { S.esc = esc.slice(); if (e == null) delete S.cor.e; else S.cor.e = e; S.be = be; calcula(); }
        function devolve() { const q = lembrado(), sem = q && q.sem; if (!sem) return null; poeDeVolta(sem); delete q.sem; return sem; }
        const fotoDeAntes = sem => { if (sem && sem.foto !== S.foto) { guardaTom(sem.foto); trocaFoto(sem.foto); } };      // tirado pela lista ou pelo resumo, a foto que estava na tela volta junto
        function poeBraco(a) {
            const era = corDaVez(), marcado = NB >= 0 && acBraco() ? S.esc[NB] : null, q = lembrado() || comoEsta(NB), sem = q.sem || { ...comoEsta(NB), b: NB >= 0 ? bracoAgora() : null, foto: S.foto }, i = S.foto; if (q.sem) { S.foto = sem.foto; poeDeVolta(sem); }      // a conta parte da cadeira e da foto de antes: passar por vários acessórios dá o mesmo que ir direto
            S.quer = S.msg = null; const diz = poeAcessorio(GBR, a, { era, marcado, b: sem.b, ve: sem.ve }); sem.fim = [S.esc[facDe('cor')], S.cor.e]; S.quer = { ...q, sem }; S.foto = i; return [...voltouCor(era, sem), ...diz];
        }
        // com um acessório no lugar do braço, o que vem na cadeira (o do código oficial) fica marcado sozinho: o que estava nela (dono) ou o da foto, se servir, ou o primeiro da tabela
        function bracoDeOrigem(dono) {
            const x = deAc(); if (NB < 0 || !x || val[NB] != null) return ''; const t = dono ?? noBraco(foto()), so = x.se && x.se.braco, c = [...new Set(ver.map(v => v[2][NB]))].filter(j => !so || so.includes(OB[j].t)).sort((a, b) => a - b); if (!c.length) return '';
            S.esc[NB] = c.includes(t) ? t : c[0]; S.hora[NB] = ++S.relogio; calcula(); return falaOrigem(OB[S.esc[NB]], so);
        }
        const falaOrigem = (o, so) => o.b === 'sem' ? `Nas peças ficou marcado ${o.t}, e ele entra como acessório.` : so ? `Nas peças ficou marcado ${o.t}.` : /^Braço/.test(o.t) ? `Ele entra no lugar do ${o.t}, que ficou marcado nas peças.` : `Nas peças ficou marcado ${o.t}.`;
        const prepara = () => { if (D.braco && FOTOS.length) { const de = origem(S.foto); FOTOS.forEach((f, i) => { if (f.cena ? origem(i) === de : !D.braco.cenas.length && f.p && f.b) carrega(f).catch(() => {}); if (f.r && origem(i) === de) real(i); }); } const f = foto(), z = bz(f), c = cz(f); if (z) for (const k in z.o) if (z.o[k].b) remendo(ficha(f, k)).catch(() => {}); if (c && c.b) remendo(pedacoCab(c)).catch(() => {}); if (ot(f)) for (const k in ot(f).r) { const r = fichaB(f, k); remendo(r).catch(() => {}); comTecido(r); } };    // deixa as montagens abertas, para a troca ser na hora

        // ---------- bases: a troca do tipo, como nos braços ----------
        // monte/base/<modelo>.json (ferramentas/bases/): f = que base cada foto mostra (k), quais ela sabe mostrar (o) e o contorno dela (c); v = a base de cada opção da pergunta (lista = uma para cada estrutura);
        // a = a base de cada acessório "Outra base"; p = a base que já vem na cadeira, quando não há pergunta; s = nesta cadeira a estrutura é só a base e a coluna.
        const BS = FOTOS.length && D.bases || null, NBA = facDe('base'), GBA = (D.aces || []).find(g => g.g === 'Outra base'), FXA = (D.fixo || []).find(x => x.k === 'base');
        const ORDEM_A = ['po', 'se', 'ny', 'nc', 'up', 'vi', 'tw', 'ep', 'ec', 'al'], acBase = () => [...S.aces.keys()].find(k => k.startsWith('Outra base|')) || null;
        const olhares = e => { const v = e.a != null ? BS.a[e.a] : e.j != null ? BS.v[e.j] : BS.p; return v == null ? [] : [].concat(v); };      // o que a foto precisa mostrar para esta opção
        const trocasB = !BS ? [] : [...(NBA >= 0 ? FAC[NBA].o.map((o, j) => ({ j, o })) : FXA ? [{ o: FXA }] : []).sort((a, b) => ORDEM_A.indexOf(olhares(a)[0]) - ORDEM_A.indexOf(olhares(b)[0])), ...(GBA ? GBA.i.map((o, a) => ({ a, o })) : [])]; if (trocasB.length < 2) trocasB.length = 0;
        function bz(f) { return BS && f ? BS.f[f.u ?? f.i] || BS.f[f.de] || null : null; }
        const olhar = (e, f) => {
            const o = olhares(e), z = bz(f), s = EST && val[EST.f] != null ? val[EST.f] : null, dela = k => z && z.t && z.t.includes(k) ? z.k : k || null;      // t: a base da foto é pintada e serve também para estas
            return dela(o.length < 2 ? o[0] : s != null && o[s] || (S.vi && o.includes(S.vi.ba) ? S.vi.ba : z && o.includes(z.k) ? z.k : o[f && f.tag && EST && f.tag[FAC[EST.f].k] || 0] || o.find(Boolean)));
        };
        // a base que as escolhas pedem. Sem escolha, vale a da foto, a não ser que a estrutura marcada não venha com ela.
        function querBase(f) {
            if (!trocasB.length) return null; const ac = acBase(); if (ac) return olhar({ a: +ac.split('|')[1] }, f);
            if (NBA < 0) return BS.p || null; if (val[NBA] != null) return olhar({ j: val[NBA] }, f);
            const z = bz(f); if (!z) return null; const o = S.vi && z.o[S.vi.ba] ? S.vi.ba : null, k0 = o || z.k; if (!S.esc.some(x => x != null)) return o;
            const c = [...new Set(ver.map(v => v[2][NBA]))].map(j => olhar({ j }, f)); return c.includes(k0) || Object.values(BS.a || {}).includes(k0) ? o : c.find(k => z.o[k]) || null;
        }
        function baseEm(f) { const z = bz(f); if (!z) return null; const q = querBase(f); return q && z.o[q] ? q : z.k; }                       // a base que a foto f está mostrando
        const ficha = (f, k) => { const z = bz(f), r = z.o[k]; return { b: r.b, m: r.e ? { e: r.mx } : {}, id: `base/${BS.f[f.u ?? f.i] ? f.u ?? f.i : f.de}_${k}`, tira: () => { delete z.o[k]; } }; };
        function outraBase(f) { const z = bz(f), k = z && f.p ? baseEm(f) : null; return k && k !== z.k ? ficha(f, k) : null; }
        const desenhoBase = f => { const z = bz(f), k = baseEm(f); return k === z.k ? z : z.o[k]; };
        function temBase(f) { return !!(trocasB.length && f && f.p && bz(f) && bz(f).c); }
        const mostraEscolhida = () => { const f = foto(), z = bz(f), q = z && querBase(f); return !!(q && baseEm(f) === q); };
        function beiras(f) { const a = f.bd || bz(f) && bz(f).bd || [], b = (ot(f) || {}).bd; return b ? Array.from({ length: Math.max(a.length, b.length) }, (_, n) => Math.max(a[n] || 0, b[n] || 0)) : a; }
        // de que opção a tela fala: o acessório marcado, a base escolhida ou a que aparece na foto
        function baseAgora() {
            const ac = acBase(); if (ac) return trocasB.find(e => e.a === +ac.split('|')[1]); if (NBA >= 0 && val[NBA] != null) return trocasB.find(e => e.j === val[NBA]);
            const k = baseEm(foto()); return trocasB.find(e => olhares(e).includes(k)) || (NBA < 0 ? trocasB[0] : null);
        }
        const curtoA = e => e.o.t.replace(/^(Aranha|Base) /, '').replace(/^c\//, 'Com').replace('Secretária c/', 'Secretária com');
        // as rodinhas que vêm com ela, quando a ficha diz e a escolha já define
        function rodinhas(e) {
            if (e.a != null) return ''; const x = (D.fixo || []).find(x => x.k === 'rod'), a = (D.au || []).findIndex(x => x.k === 'rod'), R = D.ver.filter(v => e.j == null || v[2][NBA] === e.j); if (x) return x.e || '';
            const o = a >= 0 ? [...new Set(R.map(v => v[3][a]))] : []; return o.length === 1 ? D.au[a].o[o[0]].e || '' : '';
        }
        // junta o que o balão diz; prova: conta como se a foto já mostrasse esta base (para medir o tamanho do balão)
        function contaBase(e, prova) {
            const f = foto(), ve = olhares(e).includes(baseEm(f)) || prova && bz(f) && olhares(e).some(k => k === bz(f).k || bz(f).o[k]), na = trocasB.find(x => olhares(x).includes(baseEm(f)));
            return { e, t: e.o.t, c: e.o.e, r: rodinhas(e), f: ve ? null : figura(e.o), nota: (e.a != null ? 'Acessório, no lugar da base que vem na cadeira. ' : '') + (ve ? '' : na ? `Nesta foto aparece a ${na.o.t}.` : 'A base desta foto não está na tabela desta cadeira. A Assistec confirma.') };
        }
        // de que peça o balão fala: a última tocada; sem toque, o braço e, se a cadeira não tem o que dizer dele, a base ou o apoio de cabeça
        const assunto = () => { const f = foto(), ba = temBase(f), ca = temCab(f); return S.fala === 'cab' && ca ? 'cab' : S.fala === 'base' && ba ? 'base' : bracoDaVez() ? 'braco' : ba ? 'base' : ca ? 'cab' : ''; };
        const tiposDeBase = q => trocasB.flatMap((e, n) => q && (e.a != null) !== (q === 'ac') ? [] : [e]).map(e => { const n = trocasB.indexOf(e), b = bot('mt-tipo', () => trocaBase(n), curtoA(e)), m = e.a != null ? impede(e) : ''; b.setAttribute('aria-label', e.o.t + (e.a != null ? ' (acessório)' : '')); b.setAttribute('aria-pressed', baseAgora() === e); b.dataset.a = n; if (m) { b.classList.add('fora'); b.title = m; } return b; });
        function nomeBase() {
            const cx = el('div', 'mt-etq base R'), b = bot('cab', () => trocaBase()), n = el('b', 'mt-num'); cx.dataset.nome = 'base'; n.append(desenho('M4 9h13l-4-4M20 15H7l4 4')); b.append(n, el('span', '', 'Base')); b.setAttribute('aria-label', 'Trocar a base'); cx.append(b); return cx;
        }
        function corpoBase(x) {
            const cx = el('div'), t = el('div', 'tx'); t.setAttribute('aria-live', 'polite');
            if (x) {
                t.append(el('b', 'nm', x.t)); if (x.f) t.append(img(x.f)); const linha = (a, b) => { const q = el('p'); q.append(el('b', '', a + ': '), b); t.append(q); };
                if (x.c) linha('Como é', minus(x.c)); if (x.r) linha('Rodinhas', x.r.replace(/^Rodinhas /, '')); if (x.nota) t.append(el('p', 'nf', x.nota.trim()));
            } else t.append(el('b', 'nm', 'Base'), el('p', '', 'Escolha uma para ver na foto.'));
            cx.append(t);
            if (largo.matches) { const u = el('div', 'ops'), a = tiposDeBase('ac'); u.append(...tiposDeBase('peca')); cx.append(u); if (a.length) { const w = el('div', 'ops'); w.append(el('span', 'rot', 'Como acessório:'), ...a); cx.append(w); } }
            else { const u = el('div', 'ops'), b = bot('mt-bt', () => trocaBase()); b.append(desenho('M4 9h13l-4-4M20 15H7l4 4'), 'Trocar a base'); u.append(b); cx.append(u); }
            voltaAoBraco(cx); return cx;
        }
        // o caminho de volta para o balão do braço (ou da base, quando a cadeira não tem o que dizer do braço)
        function voltaAoBraco(cx) { const b = bracoDaVez() ? 'braco' : S.fala === 'cab' && temBase(foto()) ? 'base' : ''; if (b) cx.append(bot('mt-link volta', () => { S.fala = b; S.ba = S.ca = false; barra(); marcaAtiva(); poeBalao(); }, b === 'base' ? 'Ver a base' : PB ? 'Ver a prancheta' : 'Ver o braço')); }
        // por que este acessório não entra: só quando nem trocando a base ou a cor dá certo
        function impede(e) { for (const c in e.o.nao || {}) { const v = valorDe(c); if (v != null && e.o.nao[c].includes(v)) return e.o.ob || 'Não serve nesta configuração.'; } for (const c in e.o.se || {}) if (facDe(c) < 0) { const v = valorDe(c); if (v != null && !e.o.se[c].includes(v)) return e.o.ob || 'Não serve nesta configuração.'; } return ''; }
        // o acessório só serve em algumas bases ou cores: se a de agora não é uma delas, a página põe uma que serve e avisa
        let entra = false;                                                               // um braço acessório está entrando: o que muda no braço da cadeira não se vê, e a página só diz qual ficou marcado
        function poeAcessorio(gr, a, de = {}) {                                          // gr: o grupo (outra base ou outros braços); a: o número do acessório nele; de: o que se via antes do acessório (ve e b), a cor que já estava na tela (era) e o braço que já estava marcado, para a página só contar o que mudou
            const x = gr.i[a], f = foto(), diz = [], ba = gr === GBA, minha = ba ? NBA : NB, velho = ba ? acBase() : acBraco(), tinha = NB >= 0 ? S.esc[NB] : null; if (velho) S.aces.delete(velho); entra = !ba;
            for (const c in x.se || {}) {
                const g = facDe(c); if (g < 0) continue; const serve = j => x.se[c].includes(FAC[g].o[j].t), t = de.ve ? g === NB ? de.b : de.ve[g] : f && f.tag[c], agora = val[g] ?? (t != null && ver.some(v => v[2][g] === t) ? t : null); if (agora != null && serve(agora)) { if (val[g] == null && g === minha) S.esc[g] = agora; continue; }
                const j = [...new Set(D.ver.map(v => v[2][g]))].filter(serve).sort((p, q) => D.ver.some(v => vale(v, S.esc.map((y, h) => h === g ? q : y))) - D.ver.some(v => vale(v, S.esc.map((y, h) => h === g ? p : y))))[0]; if (j == null) continue;
                const d = encaixa(g, j); diz.push(ba && g === NBA ? `Ela entra no lugar da ${FAC[g].o[j].t}, que ficou marcada nas peças.` : !ba && g === NB ? de.marcado === j ? '' : falaOrigem(OB[j], true) : c === 'cor' && de.era === j ? '' : `${x.ob || 'Não serve na cor de antes.'} Pus ${FAC[g].o[j].t}.`, ...d); calcula();
            }
            entra = false; S.aces.set(gr.g + '|' + a, { x, q: 1 }); calcula(); const b = ba ? baseDeOrigem() : bracoDeOrigem(de.b) || (NB >= 0 && !(x.se && x.se.braco) && S.esc[NB] != null && S.esc[NB] !== tinha ? falaOrigem(OB[S.esc[NB]]) : ''); if (b && (ba || de.marcado == null || de.marcado !== S.esc[NB])) diz.push(b); return diz.filter(Boolean);
        }
        // com um acessório no lugar da base, a base que vem na cadeira (a do código oficial) fica marcada sozinha: a da foto, se servir, ou a primeira da grade
        function baseDeOrigem() {
            if (NBA < 0 || !acBase() || val[NBA] != null) return ''; const t = foto() && foto().tag.base, c = [...new Set(ver.map(v => v[2][NBA]))].sort((a, b) => a - b); if (!c.length) return '';
            S.esc[NBA] = c.includes(t) ? t : c[0]; S.hora[NBA] = ++S.relogio; calcula(); return `Ela entra no lugar da ${FAC[NBA].o[S.esc[NBA]].t}, que ficou marcada nas peças.`;
        }
        function trocaBase(n) {
            if (!trocasB.length) return; const onde = ondeEstava(), agora = trocasB.indexOf(baseAgora());
            if (n == null) for (n = (agora + 1) % trocasB.length; trocasB[n].a != null && impede(trocasB[n]);) n = (n + 1) % trocasB.length;
            const e = trocasB[n], m = e.a != null ? impede(e) : ''; S.br = S.ca = false; S.ba = true; S.fala = 'base'; S.orig = false;
            if (m) S.baDiz = m; else { const ac = acBase(); if (ac) S.aces.delete(ac); S.msg = null; if (e.a != null) S.quer = null; const diz = e.a != null ? poeAcessorio(GBA, e.a) : e.j != null ? encaixa(NBA, e.j) : []; S.baDiz = ajeita(diz, () => ''); bracoDeOrigem(); }
            const de = origem(S.foto), i = m ? S.foto : FOTOS.map((x, i) => [pesa(difere(i)) + volta(i) + (i === S.foto ? 0 : origem(i) === de ? 1 : 3) + (x.p ? 0 : 5) + i / 100, i]).sort((a, b) => a[0] - b[0])[0][1];          // base que não serve nesta cadeira: a foto fica como está
            mostraTroca(i, 'base', !m && mostraEscolhida(), onde, `[data-a="${n}"]`);
        }

        // ---------- apoio de cabeça: o toque põe ou tira, na mesma foto ----------
        // monte/cab/<modelo>.json (ferramentas/cabeceira/): q = a pergunta em que ele entra, e s = a resposta com e sem ele; ou g = o grupo de acessórios dele, e h = a cor do plástico de cada um.
        // f = em cada foto: se ela já mostra o apoio (k), o pedaço que muda (b, m), o contorno e o ponto dele (c, a), de onde ele entra quando não está (g) e o contorno das cores do outro jeito (p, enc).
        const CB = FOTOS.length && D.cab || null, NCA = CB && CB.q ? facDe(CB.q) : -1, GCA = CB && CB.g ? D.aces.find(g => g.g === CB.g) : null, VISTA = ['braco', 'base', 'cor', 'est', ...(CB ? ['ac', 'L'] : [])];      // VISTA: as peças que a foto mostra
        function cz(f) { return CB && f && f.cb || null; }
        function acCab() { return GCA && [...S.aces.keys()].find(k => k.startsWith(CB.g + '|')) || null; }
        // a foto f está com o apoio? Sem escolha, vale a foto. null: esta cadeira não tem apoio de cabeça
        function cabEm(f) { const z = cz(f); if (!z) return null; const q = NCA < 0 ? !!acCab() : val[NCA] == null ? S.vi && S.vi.ca != null ? S.vi.ca : z.k : val[NCA] === CB.s[0]; return z.b ? q : z.k; }
        const pedacoCab = z => ({ b: z.b, m: z.m, id: z.id, tira: () => { delete z.b; } });
        function outraCab(f) { const z = cz(f); return z && z.b && f.p && cabEm(f) !== z.k ? pedacoCab(z) : null; }
        function remendos(f) { return f && f.p ? [outraBase(f), outraCab(f), ...outroBraco(f)].filter(Boolean) : []; }
        function temCab(f) { const z = cz(f); return !!(z && f.p && (z.b || NCA >= 0)); }
        const fazCab = f => cabEm(f) ? 'Tirar o apoio de cabeça' : 'Pôr apoio de cabeça';
        // acessório (Yon): o plástico acompanha a cor da estrutura, como a Cavaletti informa, a não ser que o cliente tenha escolhido outra
        function certaCab() { const e = estrutura(), t = foto() && foto().tag[FAC[EST.f].k], n = (e != null ? EST.o[e] : EST.o.find(o => o.v === t) || EST.o[0]).n.replace(/^Preta$/, 'Preto'); return Math.max(0, GCA.i.findIndex(x => x.t.endsWith(' ' + n))); }
        function segueCab() { const k = acCab(); if (!k || S.caMao) return ''; const i = certaCab(), q = CB.g + '|' + i; if (q === k) return ''; S.aces.delete(k); S.aces.set(q, { x: GCA.i[i], q: 1 }); return `O plástico do apoio de cabeça acompanha: ${GCA.i[i].t}.`; }
        const botoesCab = () => ['Sem apoio', 'Com apoio'].map((t, n) => { const b = bot('mt-tipo', () => trocaCab(n), t); b.setAttribute('aria-pressed', cabEm(foto()) === !!n); b.dataset.c = n; return b; });
        function nomeCab(f) {
            const tem = cabEm(f), cx = el('div', 'mt-etq apoio L' + (tem ? '' : ' sembr')), b = bot('cab', () => trocaCab()), n = el('b', 'mt-num'), t = el('span', '', tem ? 'Apoio de cabeça' : 'Pôr apoio'); cx.dataset.nome = 'cab';
            if (!tem) t.append(el('i', '', ' de cabeça')); n.append(desenho(tem ? 'M5 12h14' : 'M12 5v14M5 12h14')); b.append(n, t); b.setAttribute('aria-label', fazCab(f)); cx.append(b); return cx;
        }
        function corpoCab(tem) {                                                        // tem: o balão de quando a foto está com o apoio
            const cx = el('div'), k = acCab(), x = GCA && GCA.i[k ? +k.split('|')[1] : certaCab()], u = el('div', 'ops');
            cx.append(conta({ b: 'ac', t: x ? x.t : `Apoio de cabeça (${CB.q === 'L' ? 'encosto L' : 'AC'})`, nota: (tem ? '' : 'Nesta foto a cadeira está sem ele. ') + (x ? 'É um acessório. ' : '') + (BX.ac.n || '') + (x && BX.ac.p ? ' ' + (tem && x !== GCA.i[certaCab()] ? 'O plástico está em outra cor, diferente da base e dos braços: a Assistec confirma.' : BX.ac.p) : '') })); cx.append(u);
            if (!largo.matches) { const b = bot('mt-bt', () => trocaCab()); b.append(desenho(tem ? 'M5 12h14' : 'M12 5v14M5 12h14'), tem ? 'Tirar o apoio' : 'Pôr o apoio'); u.append(b); } else u.append(...botoesCab());
            if (largo.matches && x && tem) { const w = el('div', 'ops'); w.append(el('span', 'rot', 'Cor do plástico:'), ...GCA.i.map((y, i) => { const b = bot('mt-tipo', () => trocaCab(i + 2), y.t.replace(/^.* Yon /, '')); b.setAttribute('aria-label', y.t); b.setAttribute('aria-pressed', !!k && y === x); b.dataset.c = i + 2; return b; })); cx.append(w); }
            voltaAoBraco(cx); return cx;
        }
        function trocaCab(n) {                                                          // n: 0 tira, 1 põe; no acessório, 2 em diante é a cor do plástico. Sem n, faz o contrário do que está na foto
            const f = foto(); if (!CB || !f) return; const onde = ondeEstava(), quer = n == null ? !cabEm(f) : n > 0, erra = pesa(difere(S.foto)), k = acCab(); let diz = [];
            S.br = S.ba = false; S.ca = true; S.fala = 'cab'; S.orig = false; S.msg = null;
            if (NCA >= 0) diz = encaixa(NCA, CB.s[quer ? 0 : 1]);
            else if (!quer || n > 1 || !k) { if (k) S.aces.delete(k); S.caMao = n > 1; if (quer) { const i = n > 1 ? n - 2 : certaCab(); S.aces.set(CB.g + '|' + i, { x: GCA.i[i], q: 1 }); } }
            S.caDiz = ajeita(diz, () => ''); baseDeOrigem(); bracoDeOrigem();
            // a mesma foto, se ela mostra; senão, a que mostra o apoio deste jeito com as peças mais parecidas
            const de = origem(S.foto), i = cabEm(f) === quer && pesa(difere(S.foto)) <= erra ? S.foto : FOTOS.map((x, i) => [pesa(difere(i)) + volta(i) + (i === S.foto ? 0 : origem(i) === de ? 1 : 3) + (x.p ? 0 : 5) + i / 100, i]).sort((a, b) => a[0] - b[0])[0][1];
            mostraTroca(i, 'cab', true, onde, `[data-c="${n ?? +quer}"]`);
        }

        // ---------- lista de cores ----------
        const secao = (id, n) => { const s = el('section', 'mt-sec'); s.id = id; s.setAttribute('aria-label', n); ctx.conf.append(s); return s; };
        ctx.conf.textContent = ''; ctx.conf.classList.add('mt-conf');
        const secTopo = secao('mt_topo', 'Aviso'), secCores = secao('mt_cores', 'Cores'), secPecas = secao('mt_pecas', 'Peças'), secAces = secao('mt_aces', 'Acessórios'), secFim = secao('mt_fim', 'Sua cadeira');
        const recado = (cx, onde) => { if (S.msg && S.msg.onde === onde) { const m = el('p', 'mt-msg', S.msg.t); m.setAttribute('role', 'status'); cx.append(m); } };
        const pressionado = (b, s, q) => { b.setAttribute('aria-pressed', !!s); b.dataset.q = q; return b; };
        function dePerto(g, c, ft) {
            const f = el('figure', 'mt-perto'), i = el('img'), t = el('figcaption'), v = g + '|' + c; i.src = `${PASTA}amostra/${G[g].a[c]}.jpg`; i.alt = `${g} de perto, na cor ${nomeCor(v)}`; i.width = i.height = 256;
            t.append(el('b', '', g + ' de perto'), el('span', '', G[g].tx), el('small', '', 'Amostra: ' + nomeCor(v) + (ft === v ? ', a cor da foto' : ''))); f.append(i, t); return f;
        }
        function paleta(P, k, g, atual) {
            const o = codigos(P, g), cx = el('div', 'mt-paleta');
            o.forEach(c => { const v = g + '|' + c, n = G[g].n[c], b = bot('mt-ch', () => escolheCor(k, v)); b.append(bola(tomDe(P.k, v)), el('span', '', n)); if (c !== n && !G[g].s) b.append(el('small', '', c)); b.setAttribute('aria-label', nomeVal(v)); cx.append(pressionado(b, atual === v, `c:${k}:${v}`)); });
            return cx;
        }
        function listaCores() {
            refaz(secCores, cx => {
                secCores.hidden = !PT.length; if (!PT.length) return;
                const varias = PT.length > 1, tocaB = !PB && FOTOS.some(f => contornoB(f));      // tocaB: o braço aceita toque na foto (nas longarinas largas, só pelos botões)
                cx.append(el('h2', '', 'Cores'), el('p', 'mt-dica', semFoto ? 'Este modelo ainda não tem foto. Escolha pela amostra do material.' : !FOTOS.some(f => f.p) ? FOTOS.some(f => f.fk) ? 'Escolha a cor de cada parte. A foto troca sozinha quando existe foto daquela cor.' : 'As fotos deste modelo não mudam de cor. Escolha pela amostra do material.' : (varias ? 'Toque na parte da cadeira que você quer trocar, na foto ou aqui na lista.' + (tocaB && trocasB.length ? ' No braço e na base, o toque troca o tipo.' : tocaB ? ' No braço, o toque troca o tipo.' : trocasB.length ? ' Na base, o toque troca o tipo.' : '') : 'Toque numa cor para ver na foto.') + (PB ? ' Na prancheta, o toque põe ou tira.' : '') + (FOTOS.some(temCab) ? ' No apoio de cabeça, o toque põe ou tira.' : '')));
                PT.forEach((P, j) => {
                    const ab = !varias || P.k === S.foco, s = el('section', 'mt-parte ' + (ab ? 'aberta' : 'fechada')), h = el('h3'), cab = varias ? bot('mt-cab', () => foca(P.k, false, 0)) : el('div', 'mt-cab so'); s.id = 'mt_p_' + P.k;
                    const nm = el('span', 'nm', P.n), cr = el('span', 'cr'), ft = daFoto(P.k);
                    if (varias) { cab.dataset.q = 'p:' + P.k; cab.setAttribute('aria-expanded', ab); if (!semFoto) cab.append(numero(j + 1)); else cab.classList.add('sem-n'); }
                    if (P.k === 'e') {
                        const e = estrutura(), o = opcoesE(); nm.append(el('small', '', o.length + (o.length > 1 ? ' opções' : ' opção'))); cr.append(bola(e != null ? EST.o[e].h : null), el('span', '', e != null ? nomeE(e) : 'Escolha' + (ft ? ` (na foto: ${nomeCor(ft)})` : '')));
                    } else {
                        const tot = P.g.reduce((a, x) => a + codigos(P, x[0]).length, 0), v = S.cor[P.k], duas = temDuas(P), v2 = duas ? S.cor.t2 : null;
                        nm.append(el('small', '', tot + (tot > 1 ? ' cores' : ' cor') + (P.g.length > 1 ? ` em ${P.g.length} ${P.k === 'p' ? 'materiais' : 'revestimentos'}` : '')));
                        cr.append(bola(v ? tomDe(P.k, v) : null)); if (v2) cr.append(bola(tomDe('t', v2)));
                        cr.append(el('span', '', (v ? nomeVal(v) : 'Escolha a cor' + (ft ? ` (na foto: ${nomeVal(ft)})` : '')) + (duas ? `; ${minus(P.dois.b)}: ${v2 ? nomeVal(v2) : 'a escolher'}` : '')));
                    }
                    cab.append(nm, cr); if (varias) cab.append(el('span', 'tr', ab ? 'Trocando agora' : 'Trocar')); h.append(cab); s.append(h); cx.append(s); if (!ab) return;
                    recado(s, 'p:' + P.k); (P.k === 'e' ? corpoE : corpoCor)(s, P, ft);
                });
                cx.append(el('p', 'nota', 'Cor ilustrativa. ' + (FOTOS.some(f => f.p) ? 'Na foto só o tom muda, e a textura continua a da foto original. ' : '') + 'Confirme na amostra antes de fechar o pedido.'));
            });
        }
        function corpoCor(s, P, ft) {
            const k = P.k, atual = S.cor[k], g = S.aba[k] && P.g.some(x => x[0] === S.aba[k]) ? S.aba[k] : (atual || ft && P.g.some(x => x[0] === ft.split('|')[0]) && ft || P.g[0][0] + '|').split('|')[0];
            if (P.se) s.append(el('p', 'mt-dica', P.se.t));
            if (P.g.length > 1) { const F = el('div', 'mt-fichas'); P.g.forEach(x => { const b = bot('mt-fi', () => { S.aba[k] = x[0]; segura('g:' + k + x[0], listaCores); }, x[0] + ' '); b.append(el('small', '', codigos(P, x[0]).length)); F.append(pressionado(b, x[0] === g, 'g:' + k + x[0])); }); s.append(F); }
            const o = codigos(P, g), noGrupo = v => v && v.split('|')[0] === g ? v.split('|')[1] : null;
            const duas = temDuas(P), aqui = duas && S.meia && S.cor.t2 || atual;
            if (G[g].a) s.append(dePerto(g, noGrupo(aqui) || noGrupo(ft) || (o.includes(G[g].am) ? G[g].am : o[0]), ft));
            if (P.dois && !P.dois.se && !semDois(P) && (S.dois || !g.startsWith('PP'))) {
                const d = el('div', 'mt-dois'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Cor do encosto');
                d.append(pressionado(bot('', () => { S.dois = false; S.meia = 0; delete S.cor.t2; segura('d0', () => { listaCores(); resto(); }); }, 'Encosto da mesma cor'), !S.dois, 'd0'), pressionado(bot('', () => { S.dois = true; S.meia = 1; segura('d1', () => { listaCores(); resto(); }); acende(['t'], true, 1300); }, 'Encosto em outra cor'), S.dois, 'd1')); s.append(d);
            }
            if (!duas) s.append(paleta(P, k, g, atual));
            else {
                const g2 = P.dois.se ? g : (atual || g + '|').split('|')[0], naoMostra = foto() && foto().p && !foto().enc;
                [[P.dois.a, k, g, atual], [P.dois.b, 't2', g2, S.cor.t2]].forEach(([n, q, x, c], d) => {
                    const m = el('div', 'mt-meia' + (S.meia === d ? ' sim' : '')); m.id = 'mt_meia_' + d; m.append(el('h4', '', 'Cor: ' + minus(n)));
                    if (d) m.append(el('p', 'mt-dica', (P.dois.se ? 'Pode ser de outro revestimento: troque nos botões acima.' : `As duas cores são do mesmo revestimento: ${g2}.`) + (naoMostra ? ' Esta foto não mostra a segunda cor. Ela vai anotada no pedido.' : '')));
                    m.append(paleta(P, q, x, c)); s.append(m);
                });
            }
            const v = el('div', 'mt-volta');
            if (ft && atual !== ft && P.g.some(x => x[0] === ft.split('|')[0])) v.append(bot('mt-link', () => { S.aba[k] = ft.split('|')[0]; escolheCor(k, ft); }, `Quero a cor da foto: ${nomeVal(ft)}`));
            if (atual && P.g.reduce((a, x) => a + codigos(P, x[0]).length, 0) > 1) v.append(bot('mt-link', () => escolheCor(k, null), 'Desmarcar a cor'));
            if (v.firstChild) s.append(v);
            if (D.par && k === 'p') s.append(el('p', 'nota', 'A base muda junto, porque cada plástico só aceita algumas cores de base.'));
            if (P.ob) s.append(el('p', 'nota', P.ob));
        }
        // estrutura: pintura, cor da linha ou acabamento (cromada, alumínio)
        const nomeE = i => { const o = EST.o[i]; return o.n + (o.cod ? ' ' + o.cod : ''); };
        function opcoesE() { const c = D.par && S.cor.p ? S.cor.p.split('|')[1] : null; return EST.o.flatMap((o, i) => !c || !o.c || D.par[c].includes(o.c.split('|')[1]) ? [i] : []); }
        function corpoE(s, P) {
            const cx = el('div', 'mt-paleta largo'), e = estrutura();
            opcoesE().forEach(i => { const o = EST.o[i], b = bot('mt-ch', () => escolheCor('e', S.cor.e === i ? null : i)); b.append(bola(o.h), el('span', '', o.n)); if (o.cod) b.append(el('small', '', o.cod)); if (!combinaCom(EST.f, o.v)) b.classList.add('fora'); cx.append(pressionado(b, e === i, 'c:e:' + i)); });
            s.append(cx);
            if (D.par && S.cor.p) s.append(el('p', 'nota', 'Só aparecem as cores de base que combinam com o plástico escolhido.'));
            if (D.regra === 'artis') s.append(el('p', 'nota', 'Na base cinza a coluna é preta.' + (parte('p') ? ' A base Mocca só vem com o encosto Latte Macchiato.' : '')));
            if (EST.o.some(o => !o.c) && !(BS && BS.s)) s.append(el('p', 'nota', BS ? 'Na foto, o cromado e o alumínio aparecem na base. No resto da estrutura eles não mudam, e a sua escolha vai anotada no pedido.' : 'Cromado e alumínio não mudam na foto. A sua escolha vai anotada no pedido.'));
        }

        // ---------- peças ----------
        const combinaCom = (f, j) => D.ver.some(v => v[2][f] === j && S.esc.every((x, g) => g === f || x == null || v[2][g] === x));
        const ORDEM = ['tipo', 'mais', 'compo', 'lug', 'pe', 'alt', 'enc', 'ac', 'L', 'braco', 'base', 'rod', 'mec', 'pran', 'acab', 'esp'];
        const perguntas = FAC.map((_, f) => f).filter(f => !EST || f !== EST.f).sort((a, b) => ORDEM.indexOf(FAC[a].k) - ORDEM.indexOf(FAC[b].k));
        function opcao(o, sel, c, q, clica, extra) {
            const f = figura(o), b = bot('mt-op' + (c || ''), clica);
            if (extra && extra.cartao) { const m = el('span', 'im'); if (f) m.append(img(f)); else if (o.h) m.append(bola(o.h)); else m.classList.add('nada'); b.append(m); }
            const t = el('span', 'tx'); t.append(el('b', '', o.t)); if (o.b && BX[o.b]) t.append(el('small', '', o.e || BX[o.b].c), movimentos(o.b, true)); else if (o.e) t.append(el('small', '', o.e)); if (f && o.fo) t.append(el('small', 'fo', 'Foto em outra cadeira.'));
            if (extra && extra.sinal) t.append(el('em', '', extra.sinal)); b.append(t); return pressionado(b, sel, q);
        }
        function listaPecas() {
            refaz(secPecas, cx => {
                const fixo = [...(D.fixo || []), ...(D.au || []).flatMap((a, j) => { const x = V && a.o[V[3][j]]; return x && x.t && a.k !== 'est' && a.k !== 'cor' ? [{ n: a.n, ...x }] : []; })];
                secPecas.hidden = !perguntas.length && !fixo.length; if (secPecas.hidden) return;
                cx.append(el('h2', '', 'Peças')); if (perguntas.length) cx.append(el('p', 'mt-dica', 'O nome é o da Cavaletti. Quando dá, a explicação vai embaixo.'));
                const tag = foto() && foto().tag || {}, kb = bz(foto()) ? baseEm(foto()) : null, se = parte('t') && parte('t').dois && parte('t').dois.se, naFt = (F, f, j) => f === NB && ot(foto()) ? bracoEm(foto()) === F.o[j].b : f === NCA && cz(foto()) ? CB.s[cabEm(foto()) ? 0 : 1] === j : f === NBA && kb ? !acBase() && (val[f] == null || val[f] === j) && olhares({ j }).includes(kb) : foto() && foto().enc && se && f === se.f && [...se.o, ...(se.u || [])].includes(tag[F.k]) ? (comDuas(foto()) ? se.o : se.u || []).includes(j) : tag[F.k] === j; let avisou = false;
                perguntas.forEach(f => {
                    const F = FAC[f], s = el('section', 'mt-passo'), h = el('h3', '', F.n), cartao = F.o.some(o => figura(o)), texto = !cartao && F.o.some(o => o.e || o.b), cxo = el('div', 'mt-ops' + (cartao ? ' cartoes' : texto ? ' linhas' : ' curtas')); s.id = 'mt_f_' + f; s.dataset.q = 'f:' + f;
                    h.append(el('span', '', val[f] == null ? 'Escolha uma opção' : S.esc[f] == null ? 'Só esta combina com o resto' : '')); s.append(h); recado(s, 'f:' + f);
                    F.o.forEach((o, j) => { const pode = combinaCom(f, j); cxo.append(opcao(o, val[f] === j, pode ? '' : ' fora', `o:${f}:${j}`, () => escolhePeca(f, j), { cartao, sinal: naFt(F, f, j) ? 'Na foto' : '' })); });
                    s.append(cxo); if (!avisou && F.o.some((o, j) => !combinaCom(f, j))) { avisou = true; s.append(el('p', 'nota', 'As opções apagadas não vêm com o que você já marcou. Se tocar numa delas, a página troca o que for preciso e avisa.')); } cx.append(s);
                });
                if (fixo.length) { const s = el('section', 'mt-passo'), u = el('ul', 'mt-vem'); s.append(el('h3', '', 'Já vem com')); fixo.forEach(x => { const l = el('li'); if (x.f) l.append(img(x.f)); const t = el('span', 'tx'); t.append(el('b', '', x.t)); if (x.b && BX[x.b]) t.append(el('small', '', x.e || BX[x.b].c), movimentos(x.b, true)); else if (x.e) t.append(el('small', '', x.e)); l.append(t); u.append(l); }); s.append(u); cx.append(s); }
            });
        }

        // ---------- acessórios ----------
        const DIZ = { 'Outros braços': 'Escolha um. Se a cadeira já tem braço, este vai no lugar dele.', 'Outra base': 'Escolha uma. Ela vai no lugar da base da cadeira.', 'Rodízio': 'Outro material de rodinha, no mesmo tamanho.', 'Prancheta': 'Apoio para escrever. Escolha uma.', 'Cor da prancheta': 'Escolha uma cor.', 'Capa estofada': 'Escolha uma. A Assistec combina o tecido com você.', 'Apoio de cabeça': 'Escolha um.', 'Conectividade': 'Tomada e USB. Diga quantas unidades quer.', 'Carrinho para transporte': 'Para levar as cadeiras empilhadas.' };
        function valorDe(c) {                                                            // o que a cadeira tem hoje na classe c, ou null se ainda não dá para saber
            const f = facDe(c); if (f >= 0) return val[f] == null ? null : FAC[f].o[val[f]].t;
            const a = (D.au || []).findIndex(x => x.k === c); if (a >= 0) return V ? D.au[a].o[V[3][a]].t : null;
            const x = (D.fixo || []).find(y => y.k === c); return x ? x.t : null;
        }
        function naoServe(x) {
            for (const c in x.se || {}) { const v = valorDe(c); if (v != null && !x.se[c].includes(v)) return x.ob || 'Não serve nesta configuração.'; }
            for (const c in x.nao || {}) { const v = valorDe(c); if (v != null && x.nao[c].includes(v)) return x.ob || 'Não serve nesta configuração.'; }
            return '';
        }
        function marcaAcessorio(g, i) {
            const k = g.g + '|' + i, x = g.i[i], b = BS && g === GBA, c = GCA && g === GCA, r = GBR && g === GBR; S.msg = null; S.br = S.ba = S.ca = false; if (b) S.quer = null; if (b || r) S.fala = b ? 'base' : 'braco'; if (r) S.bp = true; if (c) { S.fala = 'cab'; S.caMao = !S.aces.has(k); }
            const diz = d => { if (d) S.msg = { onde: 'a:' + g.g, t: d }; };
            if (S.aces.has(k)) { S.aces.delete(k); if (r) { const era = corDaVez(), sem = devolve(); diz(ajeita(voltouCor(era, sem), () => '')); fotoDeAntes(sem); } } else if (b || r) diz(ajeita(r ? poeBraco(i) : poeAcessorio(g, i), () => '')); else { if (g.u) [...S.aces.keys()].forEach(q => { if (q.startsWith(g.g + '|')) S.aces.delete(q); }); S.aces.set(k, { x, q: 1 }); }
            if (b || r) { calcula(); melhorFoto([r ? NB : NBA < 0 ? 'b' : NBA]); } if (g === GCP) fotoDaCapa();
            segura('a:' + k, tudo); if (b || c || r) acende([b ? 'base' : c ? 'cab' : 'braco'], false, 900);
        }
        function listaAcessorios() {
            refaz(secAces, cx => {
                const A = D.aces || []; secAces.hidden = !A.length; if (!A.length) return;
                cx.append(el('h2', '', 'Acessórios e trocas'), el('p', 'mt-dica', 'Opcionais, por fora da configuração. A Assistec confirma se a peça serve no modelo escolhido.'));
                A.forEach(g => {
                    const ab = S.aberto.has(g.g), s = el('section', 'mt-grupo ' + (ab ? 'aberto' : '')), h = el('h3'), tem = [...S.aces.entries()].filter(([k]) => k.startsWith(g.g + '|')).map(([, a]) => a.x.t);
                    const b = bot('mt-cab', () => { ab ? S.aberto.delete(g.g) : S.aberto.add(g.g); segura('g:' + g.g, listaAcessorios); }); b.dataset.q = 'g:' + g.g; b.setAttribute('aria-expanded', ab);
                    const pv = el('span', 'pv'); [...new Set(g.i.map(x => x.f).filter(Boolean))].slice(0, 3).forEach(f => pv.append(img(f))); if (!pv.firstChild) pv.classList.add('nada');
                    const nm = el('span', 'nm', g.g); nm.append(el('small', '', g.i.length + (g.i.length > 1 ? ' opções' : ' opção'))); b.append(pv, nm, el('span', 'cr', tem.length ? lista(tem) : ''), el('span', 'tr', ab ? 'Fechar' : 'Ver')); h.append(b); s.append(h); cx.append(s); if (!ab) return;
                    if (DIZ[g.g]) s.append(el('p', 'mt-dica', DIZ[g.g])); recado(s, 'a:' + g.g);
                    const cartao = g.i.some(x => x.f || x.h), cxo = el('div', 'mt-ops ' + (cartao ? 'cartoes' : 'linhas'));
                    g.i.forEach((x, i) => {
                        const k = g.g + '|' + i, br = GBR && g === GBR, bb = BS && g === GBA || br, m = bb ? impede({ a: i, o: x }) : naoServe(x), on = S.aces.has(k), o = opcao(x, on, m ? ' fora' : '', 'a:' + k, () => { if (!(bb ? impede({ a: i, o: x }) : naoServe(x)) || S.aces.has(k)) marcaAcessorio(g, i); }, { cartao, sinal: on ? 'No pedido' : br ? bracoEm(foto()) === x.b && !DELA.includes(x.b) ? 'Na foto' : '' : bb && baseAgora() && baseAgora().a === i ? 'Na foto' : '' }), t = o.querySelector('.tx');
                        if (x.ob) t.append(el('small', 'ob', x.ob)); if (x.c) t.append(el('small', 'cd', 'Cód. ' + x.c)); if (m) o.setAttribute('aria-disabled', 'true');
                        if (on && x.av) { const d = el('div', 'mt-qt'), a = S.aces.get(k), muda = n => { a.q = Math.max(1, a.q + n); segura('a:' + k, tudo); }; d.append(el('span', '', 'Quantas no pedido?'), pressionado(bot('', () => muda(-1), '−'), false, 'q-:' + k), el('b', '', a.q), pressionado(bot('', () => muda(1), '+'), false, 'q+:' + k)); d.children[1].setAttribute('aria-label', 'Menos'); d.children[3].setAttribute('aria-label', 'Mais'); [1, 3].forEach(n => d.children[n].removeAttribute('aria-pressed')); const w = el('div', 'mt-opq'); w.append(o, d); cxo.append(w); } else cxo.append(o);
                    });
                    s.append(cxo);
                });
            });
        }

        // ---------- resumo ----------
        function falta() {
            const n = [];
            PT.forEach(P => { if (P.k === 'e') { if (estrutura() == null) n.push({ n: P.n, id: 'mt_p_e', k: 'e' }); } else if (usaParte(P)) { if (!S.cor[P.k]) n.push({ n: 'Cor: ' + minus(P.n), id: 'mt_p_' + P.k, k: P.k }); if (temDuas(P) && !S.cor.t2) n.push({ n: 'Cor: ' + minus(P.dois.b), id: 'mt_meia_1', k: 't', d: 1 }); } });
            perguntas.forEach(f => { if (val[f] == null) n.push({ n: FAC[f].n, id: 'mt_f_' + f }); });
            return n;
        }
        const vaiPara = x => { if (x.k) foca(x.k, false, x.d); mostra(document.getElementById(x.id), 'start'); };
        function resumo() {
            const cxf = ctx.falta, n = falta(); cxf.textContent = '';
            if (n.length) { cxf.append('Falta escolher: '); n.forEach((x, i) => { cxf.append(bot('mt-link', () => vaiPara(x), x.n)); cxf.append(i < n.length - 1 ? ', ' : '. '); }); cxf.append('Se preferir, adicione assim mesmo e a gente ajuda a definir.'); } else cxf.textContent = 'Tudo escolhido.';
            refaz(secFim, cx => {
                const v = V ? p.variacoes[V[0]] : null, u = el('dl', 'mt-lista'), poe = (a, b, h) => { const d = el('dd'); if (h !== undefined) d.append(bola(h)); d.append(el('span', '', b)); u.append(el('dt', '', a), d); };
                cx.append(el('h2', '', 'Sua cadeira'));
                if (v) { cx.append(el('p', 'mt-oficial', v.descricao)); cx.append(el('p', 'codigo', v.codigo ? 'Código Cavaletti: ' + v.codigo : 'A Assistec confirma o código desta configuração.')); } else cx.append(el('p', 'mt-dica', 'O nome e o código da Cavaletti aparecem aqui quando as peças estiverem escolhidas.'));
                PT.forEach(P => {
                    if (P.k === 'e') { const e = estrutura(); if (e != null) poe(P.n, nomeE(e), EST.o[e].h); return; }
                    const c = S.cor[P.k], d = temDuas(P); if (c) poe(d ? P.dois.a : P.n, nomeVal(c), tomDe(P.k, c)); if (d && S.cor.t2) poe(P.dois.b, nomeVal(S.cor.t2), tomDe('t', S.cor.t2));
                });
                if (!v) perguntas.forEach(f => { if (val[f] != null) poe(FAC[f].n, FAC[f].o[val[f]].t); });
                S.aces.forEach((a, k) => { const d = el('dd', 'ac'); d.append(el('span', '', a.x.t + (a.x.av ? ` (${a.q} no pedido)` : '')), bot('mt-link', () => { S.aces.delete(k); S.msg = null; if (k.startsWith('Capa estofada|')) fotoDaCapa(); if (GBR && k.startsWith('Outros braços|')) { S.bp = true; fotoDeAntes(devolve()); calcula(); melhorFoto([NB]); } tudo(); }, 'Tirar')); u.append(el('dt', '', 'Acessório'), d); });
                if (u.firstChild) cx.append(u);
            });
        }
        function topo() { refaz(secTopo, cx => { recado(cx, 'topo'); secTopo.hidden = !cx.firstChild; }); }
        // faixa embaixo da foto, só no celular: que parte está trocando e com que cor
        const correu = { base: 0, braco: 0 };
        function corre(u, k) { const a = u.querySelector('[aria-pressed=true]'), q = correu[k]; u.scrollLeft = a ? Math.max(a.offsetLeft + a.offsetWidth + 64 - u.clientWidth, Math.min(a.offsetLeft - 40, q)) : q; correu[k] = u.scrollLeft; u.addEventListener('scroll', () => { correu[k] = u.scrollLeft; }, { passive: true }); }      // a fileira continua onde estava, com o escolhido à vista
        function barra() {
            estado.textContent = ''; estado.hidden = semFoto || !PT.length && !S.br && !S.ba && !S.ca; if (estado.hidden) return;
            estado.classList.toggle('braco', S.br || S.ba || S.ca); estado.classList.toggle('base', S.ba); estado.classList.toggle('corre', S.ba || S.br && ACB.length > 0);
            if (S.ca) { const u = el('div', 'ops'); u.append(...botoesCab()); estado.append(el('b', '', 'Apoio de cabeça'), u); if (cabEm(foto()) && !S.caDiz) estado.append(movimentos('ac', true)); if (S.caDiz) estado.append(el('p', '', S.caDiz)); return; }
            if (S.ba) {                                                                 // no celular as bases ficam numa fileira só, que corre para o lado; a escolhida fica sempre à vista
                const u = el('div', 'ops'); u.append(...tiposDeBase()); estado.append(el('b', '', 'Base'), u); if (S.baDiz) estado.append(el('p', '', S.baDiz)); corre(u, 'base'); return;
            } if (S.br) {
                const u = el('div', 'ops'), o = qualB(agoraB()), r = o && fileiraR(o.b); u.append(...tiposDeBraco()); estado.append(el('b', '', PB ? 'Prancheta' : 'Braço'), u); if (r) estado.append(r); if (o) estado.append(movimentos(o.b, true)); if (S.brDiz) estado.append(el('p', '', S.brDiz)); if (ACB.length) corre(u, 'braco'); return;
            }
            const P = parte(S.foco) || PT[0], d = temDuas(P), v = P.k === 'e' ? null : d && S.meia ? S.cor.t2 : S.cor[P.k], e = P.k === 'e' ? estrutura() : null;
            if (v && G[v.split('|')[0]].a) { const i = el('img'); i.src = `${PASTA}amostra/${G[v.split('|')[0]].a[v.split('|')[1]]}.jpg`; i.alt = ''; estado.append(i); } else estado.append(bola(v ? tomDe(P.k, v) : e != null ? EST.o[e].h : null));
            const t = el('p'), b = el('b'); if (PT.length > 1) b.append(numero(num(P.k))); b.append(d ? S.meia ? P.dois.b : P.dois.a : P.n); t.append(b, el('span', '', v ? nomeVal(v) : e != null ? nomeE(e) : 'Escolha a cor aqui embaixo')); estado.append(t);
            const f = foto(); if (f && f.p && !f.cena && (mudou(f, paraPintar()) || remendos(f).length)) estado.append(bot('mt-bt', () => { S.orig = !S.orig; desenha(); barra(); }, S.orig ? remendos(f).length ? 'Minha cadeira' : 'Minhas cores' : 'Foto original'));
        }
        function resto() { const f = foto(); segueCab(); if (S.orig && !(f && f.p && (mudou(f, paraPintar()) || remendos(f).length))) S.orig = false; if (f && f.p && (metades(f) !== rotMeias || baseEm(f) !== rotBase || cabEm(f) !== rotCab || bracoEm(f) !== rotBraco)) nomes(f); if (f) poeLegenda(); topo(); listaPecas(); listaAcessorios(); resumo(); vaiJunto(); barra(); marcaAtiva(); poeBalao(); desenha(); if (ctx.aoMudar) ctx.aoMudar(); }
        function tudo() { listaCores(); resto(); }

        // ---------- o que vai para o pedido ----------
        function escolha() {
            const v = V ? p.variacoes[V[0]] : null, e = estrutura(), oE = e != null ? EST.o[e] : null, fe = EST ? FAC[EST.f] : null;
            const nomeC = c => { if (!c) return ''; const [g, k] = c.split('|'), n = G[g].n[k]; return n + (k !== n ? ` (${k})` : ''); };
            const rev = S.cor.t ? 't' : S.cor.p && !parte('t') ? 'p' : S.cor.p && !(parte('t') && usaParte(parte('t'))) ? 'p' : null;
            const con = S.cor.c ? 'c' : S.cor.p && rev !== 'p' && !S.cor.p.startsWith('Lâmina') ? 'p' : null, enc = S.cor.m || (S.cor.p && S.cor.p.startsWith('Lâmina') ? S.cor.p : null);
            const lam = rev === 'p' && S.cor.p.startsWith('Lâmina'), r1 = rev && !lam ? S.cor[rev] : null, sep = c => c ? c.split('|') : ['', ''], curto = g => g.replace(/^Lâmina do encosto .*/, 'Lâmina');
            const r = {
                descricao: v ? v.descricao : '', codigo: v ? v.codigo : '', estrutura: V ? V[1] : fe && fe.k === 'est' && val[EST.f] != null ? fe.o[val[EST.f]].t : '',
                revest: curto(sep(r1)[0]), cor: nomeC(r1), encosto: curto(sep(enc)[0]), encostoCor: nomeC(enc),
                revK: sep(r1)[0], corC: sep(r1)[1], encK: sep(enc)[0], encCorC: sep(enc)[1],
            };
            if (oE && oE.cod) { r.tinta = `${oE.n} (${oE.cod})`; r.tintaC = oE.cod; } else if (oE && oE.n !== r.estrutura) r.corEst = oE.n;
            if (con) { r.concha = `${sep(S.cor[con])[0]} ${nomeC(S.cor[con])}`; r.conchaK = sep(S.cor[con])[0]; r.conchaC = sep(S.cor[con])[1]; }
            if (temDuas(parte('t')) && S.cor.t2) { r.dois = `${parte('t').dois.b} em ${curto(sep(S.cor.t2)[0])} ${nomeC(S.cor.t2)}`; r.doisK = sep(S.cor.t2)[0]; r.doisC = sep(S.cor.t2)[1]; r.doisA = parte('t').dois.a; }
            if (!V) { const q = perguntas.filter(f => val[f] != null).map(f => `${FAC[f].n}: ${FAC[f].o[val[f]].t}`); if (oE && fe.k === 'cor') q.push(`${EST.n}: ${oE.n}`); if (q.length) r.pecas = q.join('; '); }
            if (S.aces.size) r.extras = [...S.aces.values()].map(({ x, q }) => ({ c: x.c || '', d: x.de && x.de[valorDe('base')] || x.d, ...(x.av ? { q } : {}) }));
            if (V && V[4]) r.obs = 'O catálogo tem mais de um código com este nome: ' + V[4].join(', ');
            return r;
        }
        // retrato pequeno da cadeira nas cores escolhidas, para a página do pedido
        function mini() {
            const f = foto(), sel = paraPintar(); if (!f) return '';
            if (!f.cena && !remendos(f).length && (!f.p || !mudou(f, sel))) return S.foto ? p.fotos[S.foto].src : '';
            if (!pronta || pronta.i !== S.foto) return '';
            try {
                const g = document.createElement('canvas'), t = document.createElement('canvas'), alto = cabEm(f) ? 0 : f.py || 0, w = pronta.C.w, h = pronta.C.h - alto, e = 200 / Math.max(w, h);      // alto: a borda que só serve com o apoio de cabeça
                g.width = w; g.height = h; const gq = g.getContext('2d'); if (S.orig || mudou(f, sel)) gq.putImageData(pinta(pronta.C, f, sel), 0, -alto); else gq.drawImage(cv, 0, -alto); t.width = Math.round(w * e); t.height = Math.round(h * e);
                const q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(g, 0, 0, t.width, t.height);
                let u = t.toDataURL('image/webp', .82);
                if (!u.startsWith('data:image/webp')) {   // o iPhone não grava WebP: vai em JPEG, com fundo branco
                    q.globalCompositeOperation = 'destination-over'; q.fillStyle = '#fff'; q.fillRect(0, 0, t.width, t.height); u = t.toDataURL('image/jpeg', .82);
                }
                return u.length < 24000 ? u : '';
            } catch { return ''; }
        }

        calcula(); padrao(); calcula();
        if (FOTOS.length) mostraFoto(0); else tudo();
        if (D.braco || BS || CB || OT) setTimeout(prepara, 1500);
        largo.addEventListener('change', () => { poeBalao(); barra(); });
        if (window.ResizeObserver) { const ro = new ResizeObserver(arruma); ro.observe(quadro); ro.observe(cv); ro.observe(fixo); } else addEventListener('resize', arruma);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(arruma);
        return { escolha, mini, S, D, G, foca, escolheCor, escolhePeca, mostraFoto, falta, igualAFoto, versao: () => V, rotulos: () => rot, calcula, trocaBraco, trocas, voltas, qualB, agoraB, bracoDaVez, bracoEm, pedacosB, acBraco, ACB, vemCom, regulagem, trocaBase, trocasB, baseAgora, baseEm, querBase, trocaCab, cabEm, acCab, assunto, fotos: FOTOS, capasDe, acCapa, difere };
    }
    return { abre };
})();
