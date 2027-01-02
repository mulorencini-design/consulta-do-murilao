'use strict';
const TIPOS = ['NORMAL','FIRE','WATER','GRASS','ELECTRIC','ICE','FIGHTING','POISON','GROUND','FLYING','PSYCHIC','BUG','ROCK','GHOST','DRAGON','DARK','STEEL','FAIRY'];
const PT = ['Normal','Fogo','Água','Planta','Elétrico','Gelo','Lutador','Veneno','Terra','Voador','Psíquico','Inseto','Pedra','Fantasma','Dragão','Sombrio','Aço','Fada'];
const COR = ['#8a8a63','#e4722b','#4a7de0','#5ca53a','#c9a200','#46a9b4','#b03028','#8e3b92','#b58a3c','#7d72d6','#e0487a','#8c9a1c','#9c862f','#62508a','#6231e0','#5f4b3d','#8585a3','#d5688d'];
// Tabela da Wiki do jogo: por tipo do golpe, [bate dobrado] [bate metade] [não pega]
const TABELA = {
  NORMAL:[[],['ROCK','STEEL'],['GHOST']],
  FIRE:[['GRASS','ICE','BUG','STEEL'],['FIRE','WATER','ROCK','DRAGON'],[]],
  WATER:[['FIRE','GROUND','ROCK'],['WATER','GRASS','DRAGON'],[]],
  GRASS:[['WATER','GROUND','ROCK'],['FIRE','GRASS','POISON','FLYING','BUG','DRAGON','STEEL'],[]],
  ELECTRIC:[['WATER','FLYING'],['ELECTRIC','GRASS','DRAGON'],['GROUND']],
  ICE:[['GRASS','GROUND','FLYING','DRAGON'],['FIRE','WATER','ICE','STEEL'],[]],
  FIGHTING:[['NORMAL','ICE','ROCK','DARK','STEEL'],['POISON','FLYING','PSYCHIC','BUG','FAIRY'],['GHOST']],
  POISON:[['GRASS','FAIRY'],['POISON','GROUND','ROCK','GHOST'],['STEEL']],
  GROUND:[['FIRE','ELECTRIC','POISON','ROCK','STEEL'],['GRASS','BUG'],['FLYING']],
  FLYING:[['GRASS','FIGHTING','BUG'],['ELECTRIC','ROCK','STEEL'],[]],
  PSYCHIC:[['FIGHTING','POISON'],['PSYCHIC','STEEL'],['DARK']],
  BUG:[['GRASS','PSYCHIC','DARK'],['FIRE','FIGHTING','POISON','FLYING','GHOST','STEEL','FAIRY'],[]],
  ROCK:[['FIRE','ICE','FLYING','BUG'],['FIGHTING','GROUND','STEEL'],[]],
  GHOST:[['PSYCHIC','GHOST'],['DARK'],['NORMAL']],
  DRAGON:[['DRAGON'],['STEEL'],['FAIRY']],
  DARK:[['PSYCHIC','GHOST'],['FIGHTING','DARK','FAIRY'],[]],
  STEEL:[['ICE','ROCK','FAIRY'],['FIRE','WATER','ELECTRIC','STEEL'],[]],
  FAIRY:[['FIGHTING','DRAGON','DARK'],['FIRE','POISON','STEEL'],[]],
};
// Amplificação do jogo: ×4→×5,5 · ×2→×2,5 · ×0,5→×0,33 · ×0,25→×0,17
const AMP = {4:5.5, 2:2.5, 1:1, 0.5:1/3, 0.25:1/6, 0:0};
function mult(tg, def) {
  let m = 1;
  for (const d of def) m *= TABELA[tg][2].includes(d) ? 0 : TABELA[tg][0].includes(d) ? 2 : TABELA[tg][1].includes(d) ? 0.5 : 1;
  return AMP[m];
}
const fmt = x => x === 0 ? '×0' : '×' + (Math.round(x * 100) / 100).toString().replace('.', ',');

const E = DADOS.especies;
const POR = new Map(E.map(p => [p.n, p]));
const TIMES = DADOS.times.map(t => t.t.map(n => POR.get(n)));
const USO = new Map();
TIMES.flat().forEach(p => USO.set(p, (USO.get(p) || 0) + 1));
const META = [...USO.keys()];
const SLOTS = TIMES.length * 5;
// uso nas equipes do topo, por versão ("nome|1" = Shiny), agora e na coleta anterior
const HIST = DADOS.historico, AGORA = HIST[HIST.length - 1], ANTES = HIST[HIST.length - 2];
const br = d => d.split('-').reverse().slice(0, 2).join('/');
const num = x => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
// seta com quantos pontos percentuais subiu ou caiu
function seta(agora, antes) {
  const d = Math.round((agora - antes) * 10) / 10;
  if (!antes && agora) return '<span class="var sobe">novo</span>';
  if (Math.abs(d) < (agora >= 10 ? 1 : 0.2)) return '<span class="var">=</span>';
  return `<span class="var ${d > 0 ? 'sobe' : 'cai'}">${d > 0 ? '▲' : '▼'} ${num(Math.abs(d))}</span>`;
}
const ALTO = new Map(DADOS.meta.alto.linhas.map(([n, pres, win]) => [n, { pres, win }]));
const ALTO_ANTES = new Map(DADOS.meta.alto_antes.linhas.map(([n, pres]) => [n, pres]));
// lendário, mítico e a mega deles têm três golpes de 600 (regra da Wiki)
const ehLendario = p => p.c === 'arena_mistica' || p.c === 'boss' || p.m.filter(g => g[1] === 600).length >= 3;
const bst = p => p.s.reduce((a, b) => a + b, 0);

// ---------- contas de combate (estimativa) ----------
const JANELA = 30, ACOES = 15; // segundos considerados e ataques possíveis neles (um a cada 2 s)
// nível 100, IV igual para todos; HP ×1,5 no tabuleiro
const hp = p => (2 * p.s[0] + 126) * 1.5 + 165;
const st = b => 2 * b + 21;
const cacheDano = new Map();
// fração do HP do alvo que o atacante tira em 30 s
function dano(a, d) {
  const chave = a.n + '|' + d.n;
  let v = cacheDano.get(chave);
  if (v !== undefined) return v;
  const um = (poder, cat, tipo) => {
    const atk = st(cat === 'F' ? a.s[1] : a.s[3]), def = st(cat === 'F' ? d.s[2] : d.s[4]);
    return ((42 * poder * atk / def) / 50 + 2) * (a.t.includes(tipo) ? 1.5 : 1) * mult(tipo, d.t) * 0.925;
  };
  const usos = [];
  for (const g of a.m) {
    const dn = um(g[1], g[3], g[4]);
    if (dn > 0) for (let k = 0; k <= Math.floor(JANELA / (g[2] || 10)); k++) usos.push(dn);
  }
  const basico = Math.max(...a.t.map(t => um(30, 'F', t)));
  usos.sort((x, y) => y - x);
  let total = 0;
  for (let i = 0; i < ACOES; i++) total += Math.max(usos[i] || 0, basico);
  v = total / hp(d);
  cacheDano.set(chave, v);
  return v;
}
// vantagem no 1 contra 1: 0 a 100 (50 = empate)
// Shiny = todos os status ×3. O meta é quase todo shiny, então ele é a base (×1).
// Um não-shiny contra shiny bate 1/3 (ataque ÷3) e apanha 9× (defesa ÷3 e HP ÷3).
const COMUM_BATE = 1 / 3, COMUM_AGUENTA = 1 / 9;
function duelo(a, b, comum = false) {
  const x = dano(a, b) * (a.a > 1 && b.a === 1 ? 1.08 : 1) * (comum ? COMUM_BATE : 1), y = dano(b, a) * (b.a > 1 && a.a === 1 ? 1.08 : 1) / (comum ? COMUM_AGUENTA : 1);
  return x + y === 0 ? 50 : 100 * x / (x + y);
}

// ---------- equipe contra equipe (desgaste, com as passivas aproximadas) ----------
function preparar(time, comuns, meus) {
  const dragoes = time.filter(p => p.t.includes('DRAGON')).length;
  const insetos = time.filter(p => p.t.includes('BUG')).length;
  const chuva = time.some(p => p.p === 'Rain Dance');
  const protege = time.some(p => p.p === 'Intimidate') && dragoes === 1 ? 0.9 : 1;
  return time.map(p => {
    let forca = 1, aguenta = 1 / protege;
    if (chuva && bst(p) <= 500 && !p.n.startsWith('Mega ')) forca *= 1.27; // +20% dano e recarga 10% menor
    if (p.p === 'Swarm') forca *= 1 + Math.min(0.5, 0.35 + 0.05 * (insetos - 1));
    if (p.p === 'Iron Defense') aguenta *= 1.35;
    if (comuns && comuns.has(p)) { forca *= COMUM_BATE; aguenta *= COMUM_AGUENTA; }
    // Pokémon salvo: entra com o IV, a qualidade, a potência e o Z-Move dele
    const meu = meus && meuDe(p);
    if (meu) { const k = fatores(p, meu); forca *= k.atk; aguenta *= k.aguenta; return { p: comZ(p, meu.z, meu.zc), forca, aguenta, vida: 1 }; }
    return { p, forca, aguenta, vida: 1 };
  });
}
// dano extra, em fração do HP do alvo a cada 30 s
const EXTRA = { 'Burn': 0.3, 'Poison': 0.27, 'Leech Seed': 0.22, 'Whirlwind': 0.2, 'Assurance': 0.4, 'Charm': 0.15 };
// quanto o alvo deixa de atacar ou apanha a mais
const CONTROLE = { 'Freeze': 0.12, 'Paralyze': 0.15, 'Fear': 0.12, 'Confusion': 0.1, 'Dig': 0.08 };
function batalha(ta, tb, ca, cb, meus) {
  const A = preparar(ta, ca, meus), B = preparar(tb, cb);
  // a ordem das vagas não pode mudar o resultado: ordem fixa e dano repartido entre os vivos
  // (corpo a corpo, que está na frente, recebe o dobro da atenção do atirador)
  for (const lado of [A, B]) lado.sort((x, y) => x.p.a - y.p.a || x.p.n.localeCompare(y.p.n));
  const semMega = u => bst(u.p) <= 500 && !u.p.n.startsWith('Mega ');
  for (let t = 0; t < 180; t += 2) {
    const golpes = [];
    const age = (meus, deles) => {
      const vivos = deles.filter(u => u.vida > 0);
      if (!vivos.length) return;
      const peso = u => (u.p.a === 1 ? 2 : 1);
      const total = vivos.reduce((s, u) => s + peso(u), 0);
      meus.forEach(u => {
        if (u.vida <= 0 || (u.p.a === 1 && t < 2)) return;
        for (const alvo of vivos) {
          const parte = peso(alvo) / total;
          let d = dano(u.p, alvo.p) * u.forca / alvo.aguenta;
          d += (EXTRA[u.p.p] || 0);
          d *= 1 + (CONTROLE[u.p.p] || 0);
          if (u.p.p === 'Rock Smash') d *= 1.2;
          golpes.push([alvo, parte * d * 2 / JANELA]);
          if (alvo.p.p === 'Rocky Helmet') golpes.push([u, parte * 0.2 * dano(u.p, alvo.p) * 2 / JANELA]);
        }
        // Recover: uma vez por luta, quando um aliado sem mega (total até 500) chega a 50%
        if (u.p.p === 'Recover' && !u.curou) {
          const f = meus.filter(x => x.vida > 0 && semMega(x)).sort((x, y) => x.vida - y.vida)[0];
          if (f && f.vida <= 0.5) { golpes.push([f, -0.2]); u.curou = true; }
        }
      });
    };
    age(A, B); age(B, A);
    for (const [u, d] of golpes) u.vida = Math.min(1, u.vida - d);
    if (!A.some(u => u.vida > 0) || !B.some(u => u.vida > 0)) break;
  }
  const soma = l => l.reduce((s, u) => s + Math.max(0, u.vida), 0) / l.length;
  return { eu: soma(A), ele: soma(B) };
}
// quem não é shiny em cada equipe do top 100
const COMUNS_META = DADOS.times.map((d, i) => new Set(TIMES[i].filter((p, k) => !d.x[k][1])));
function avaliar(time, comuns, igual = false, meus = false) {
  const r = TIMES.map((t, i) => {
    const b = batalha(time, t, igual ? null : comuns, igual ? null : COMUNS_META[i], meus && !igual);
    return { i, saldo: b.eu - b.ele };
  });
  // vitória apertada conta menos que vitória folgada: a conta não é precisa a ponto de cravar quem leva
  const v = r.reduce((s, x) => s + 1 / (1 + Math.exp(-x.saldo / 0.2)), 0);
  return { vit: v / TIMES.length * 100, r };
}
// régua: como cada equipe do top 100 se sai contra as outras
let _ref;
let _refIgual;
const referencia = (igual = false) => igual
  ? _refIgual || (_refIgual = TIMES.map(t => avaliar(t, null, true).vit).sort((a, b) => a - b))
  : _ref || (_ref = TIMES.map((t, i) => avaliar(t, COMUNS_META[i]).vit).sort((a, b) => a - b));

// ---------- nota por pokemon contra o meta ----------
const cacheNota = new Map();
function notaMeta(p) {
  let v = cacheNota.get(p);
  if (v === undefined) {
    let s = 0;
    for (const m of META) s += duelo(p, m) * USO.get(m);
    cacheNota.set(p, v = s / SLOTS);
  }
  return v;
}

// cada Pokémon tem versão Shiny e normal (ou só normal): a nota contra o meta real é de cada versão
const cacheNormal = new Map();
function notaNormal(p) {
  let v = cacheNormal.get(p);
  if (v === undefined) {
    let s = 0;
    for (const m of META) s += duelo(p, m, true) * USO.get(m);
    cacheNormal.set(p, v = s / SLOTS);
  }
  return v;
}
const notaV = (p, shiny) => shiny ? notaMeta(p) : notaNormal(p);

// ---------- interface ----------
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VAGAS = [0, 1, 2, 3, 4];
const rotulo = i => { const t = DADOS.times[i]; return t.s ? `${t.s}º da semana` : `${t.m}º do mês`; };
const eqs = n => n + (n === 1 ? ' equipe' : ' equipes');
// em quantas das equipes cada um aparece (USO conta vagas)
const EQUIPES = new Map();
TIMES.forEach(t => new Set(t).forEach(p => EQUIPES.set(p, (EQUIPES.get(p) || 0) + 1)));
const emTimes = p => EQUIPES.get(p) || 0;
const porUso = (a, b) => emTimes(b) - emTimes(a) || notaDe(b) - notaDe(a);
// sem versão informada, vale a melhor que existe no jogo
const notaDe = (p, shiny = !!p.sh) => p.m.length ? notaV(p, shiny) : -1;
const notaTxt = (p, shiny = !!p.sh) => p.m.length ? notaV(p, shiny).toFixed(0) : '—';
const SEM_SHINY = '<span class="sem-shiny">sem Shiny</span>';

// ---------- peças ----------
const slug = t => t.toLowerCase();
const nomeTipo = t => PT[TIPOS.indexOf(t)];
const urlTipo = t => `assets/tipos/${slug(t)}.svg`;
const ico = (t, cls = '') => `<span class="tipo-ico t-${slug(t)} ${cls}" title="${nomeTipo(t)}"><img src="${urlTipo(t)}" alt="${nomeTipo(t)}" loading="lazy"></span>`;
const chip = t => `<span class="tipo t-${slug(t)}"><span class="tipo-ico"><img src="${urlTipo(t)}" alt=""></span>${nomeTipo(t)}</span>`;
const icos = p => p.t.map(t => ico(t)).join('');
const iniciais = n => n.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase();
const semFoto = (p, cls) => `<span class="sprite sem-foto t-${slug(p.t[0])} ${cls}" aria-hidden="true">${iniciais(p.n)}</span>`;
const spr = (p, cls = '', shiny = false) => p.i
  ? `<img class="sprite ${cls}" src="${esc(shiny ? p.i.replace('/pokemon/', '/pokemon/shiny/') : p.i)}" alt="" loading="lazy" decoding="async" data-foto="${esc(p.n)}">`
  : semFoto(p, cls);
// foto que não carrega vira círculo com as iniciais (o evento error não borbulha: captura)
document.addEventListener('error', e => {
  const el = e.target;
  if (el.tagName !== 'IMG' || !el.dataset.foto) return;
  // algumas fotos o CDN não entrega: tenta uma vez direto na origem
  if (el.src.includes('cdn.jsdelivr.net/gh/')) { el.src = el.src.replace('cdn.jsdelivr.net/gh/PokeAPI/sprites@master/', 'raw.githubusercontent.com/PokeAPI/sprites/master/'); return; }
  const cls = [...el.classList].filter(c => c !== 'sprite').join(' ');
  el.outerHTML = semFoto(POR.get(el.dataset.foto), cls);
}, true);
// variante que usa a foto da forma base ganha selo
const FOTOS = new Map();
E.forEach(p => { if (p.i) FOTOS.set(p.i, (FOTOS.get(p.i) || 0) + 1); });
const BASE = new Map();
E.forEach(p => { const b = BASE.get(p.i); if (!b || p.n.length < b.n.length) BASE.set(p.i, p); });
const selo = p => FOTOS.get(p.i) > 1 && BASE.get(p.i) !== p
  ? `<span class="badge" title="Foto da forma base">${p.n.startsWith('Mega ') ? 'M' : p.n.startsWith('Brave ') ? 'B' : 'V'}</span>` : '';

const mini = (p, extra = '', shiny = !!p.sh) => `<button class="mini" data-p="${esc(p.n)}" data-s="${shiny ? 1 : 0}">${spr(p, 's32', shiny)}<span class="quem"><b>${shiny ? '✨ ' : ''}${esc(p.n)}</b><span class="tipos">${icos(p)}</span></span>${extra}</button>`;
const alcance = p => p.a === 1 ? 'Corpo a corpo' : `Atirador (${p.a} casas)`;
const BRILHO = '<span class="brilho" title="Shiny" aria-label="Shiny">✨</span>';
function card(p, { acao = 'p', extra = '', cls = '', shiny = !!p.sh, nota = notaTxt(p, shiny) } = {}) {
  const linha = emTimes(p) ? `em ${emTimes(p)} ${emTimes(p) === 1 ? 'time' : 'times'}` : '';
  const golpe = p.a > 1 ? `Alcance ${p.a}` : 'Corpo a corpo';
  return `<button class="poke-card t-${slug(p.t[0])} ${cls}" data-${acao}="${esc(p.n)}" data-s="${shiny ? 1 : 0}" title="${esc(p.n)}${shiny ? ' ✨ Shiny' : ''}">
    <span class="marcas">${icos(p)}</span><span class="cantos">${p.p ? `<span class="badge ac" title="Passiva: ${esc(p.p)}">P</span>` : ''}${selo(p)}</span>
    <span class="palco">${spr(p, '', shiny)}${shiny ? BRILHO : ''}</span><span class="nome">${esc(p.n)}</span>${shiny ? '<span class="versao sh">✨ Shiny</span>' : p.sh ? '<span class="versao">Normal</span>' : SEM_SHINY}<span class="nota" title="Nota estimada">${nota}</span><span class="meta alc">${golpe}</span><span class="meta">${extra || linha || '&nbsp;'}</span></button>`;
}
const vazio = (texto, acao = '') => `<div class="vazio">${texto}${acao ? `<div>${acao}</div>` : ''}</div>`;

// ---------- estado ----------
let time = [];
try { time = JSON.parse(localStorage.getItem('time') || '[]').map(n => n && POR.get(n)); } catch (e) {}
const novoFiltro = () => ({ tipos: [], papel: '', q: '' });
const F = {
  gal: { ...novoFiltro(), passiva: false, mega: false, lend: false, versao: 'juntos', ordem: 'nota', n: 60 },
  tier: { tipos: [], lend: false, passiva: false, papel: '', versao: 'real', abertos: {} },
  time: { ...novoFiltro(), n: 40 },
  meta: { todos: false, n: 20, elo: 'challenger', rank: 'alto', ordem: 'uso', todos100: false },
  passivas: { quem: '', abertas: {} },
  // sorteio: os mesmos filtros valem para as sugestões de troca
  sort: { tipos: [], mega: '', shiny: 'sim', nivel: 'forte', passiva: false, lend: false },
  regua: 'meta',
  aval: { texto: '', feito: false, como: {} },
};
try { F.aval.texto = localStorage.getItem('fichas') || ''; F.aval.feito = !!F.aval.texto; } catch (e) {}
const guardarFicha = () => { try { localStorage.setItem('fichas', F.aval.texto); } catch (e) {} };
// pokemon do seu time marcados como NÃO shiny
let comum = new Set();
try { comum = new Set(JSON.parse(localStorage.getItem('comuns') || '[]').map(n => POR.get(n)).filter(Boolean)); } catch (e) {}
// ---------- meus Pokémon salvos (vêm do Avaliador, ficam só neste navegador) ----------
let salvos = [], emUso = {}; // emUso: espécie -> id do salvo que está no time
try {
  salvos = JSON.parse(localStorage.getItem('salvos') || '[]').filter(x => POR.has(x.n));
  emUso = JSON.parse(localStorage.getItem('emUso') || '{}');
} catch (e) {}
const meuDe = p => salvos.find(x => x.id === emUso[p.n]);
const idSalvo = (p, x) => [p.n, x.ivs.join('.'), x.q, x.pot, x.shiny ? 1 : 0, x.z, x.zc, (x.ref || []).join('.')].join('|');
const guardarSalvos = () => { try { localStorage.setItem('salvos', JSON.stringify(salvos)); localStorage.setItem('emUso', JSON.stringify(emUso)); } catch (e) {} };
const salvar = () => {
  Object.keys(emUso).forEach(n => { if (!time.some(p => p && p.n === n)) delete emUso[n]; });
  guardarSalvos();
  time.forEach(p => { if (p && !p.sh) comum.add(p); });
  comum.forEach(p => { if (!time.includes(p)) comum.delete(p); });
  try {
    localStorage.setItem('time', JSON.stringify(VAGAS.map(i => time[i] ? time[i].n : null)));
    localStorage.setItem('comuns', JSON.stringify([...comum].map(p => p.n)));
  } catch (e) {}
};
const cheios = () => time.filter(Boolean);
time.forEach(p => { if (p && !p.sh) comum.add(p); });
function por(p) {
  const i = VAGAS.find(k => !time[k]);
  if (i === undefined) return false;
  time[i] = p; salvar(); return true;
}

// ---------- filtros em comum ----------
// papel: '' todos, 'frente', 'atirador' (qualquer alcance) ou o alcance em casas ('2', '3', '4')
const noPapel = (p, papel) => !papel || (papel === 'frente' ? p.a === 1 : papel === 'atirador' ? p.a > 1 : p.a === Number(papel));
function passa(p, f) {
  return f.tipos.every(t => p.t.includes(t))
    && noPapel(p, f.papel)
    && (!f.q || semAcento(p.n).includes(semAcento(f.q)) || String(p.d) === f.q.replace('#', ''));
}
const filtroTipos = tela => `<div class="tipo-filtros" role="group" aria-label="Filtrar por tipo (até 2)">${TIPOS.map(t =>
  `<button class="tipo-filtro t-${slug(t)} ${F[tela].tipos.includes(t) ? 'on' : ''}" data-tipo="${t}" data-tela="${tela}" aria-pressed="${F[tela].tipos.includes(t)}" aria-label="${nomeTipo(t)}" title="${nomeTipo(t)}">${ico(t, 'g')}</button>`).join('')}</div>`;
const seg = (nome, atual, ops) => `<div class="seg">${ops.map(([v, r]) => `<button class="${v === atual ? 'on' : ''}" data-seg="${nome}" data-v="${v}" aria-pressed="${v === atual}">${r}</button>`).join('')}</div>`;
const marca = (nome, ligado, r) => `<label class="marcar"><input type="checkbox" data-marca="${nome}" ${ligado ? 'checked' : ''}> ${r}</label>`;
const ALCANCES = [['2', 'Alcance 2'], ['3', 'Alcance 3'], ['4', 'Alcance 4']];
const POSICOES = [['', 'Todos'], ['frente', 'Linha de frente'], ['atirador', 'Atirador']];
// Menu de filtros: botão com contador, painel com grupos nomeados e etiquetas do que está ligado.
const filtrosLigados = tela => {
  const f = F[tela];
  return [
    ...f.tipos.map(t => [`tipo:${t}`, nomeTipo(t)]),
    ...(f.papel ? [['papel', f.papel === 'frente' ? 'Linha de frente' : f.papel === 'atirador' ? 'Atirador' : `Alcance ${f.papel}`]] : []),
    ...(f.passiva ? [['passiva', 'Com passiva']] : []),
    ...(f.mega ? [['mega', 'Só Mega']] : []),
    ...(f.lend && (tela !== 'tier' || f.versao !== 'real') ? [['lend', 'Com lendários e bosses']] : []),
  ];
};
const botaoMenu = tela => {
  const n = filtrosLigados(tela).length;
  return `<button class="btn menu-btn ${F[tela].menu ? 'aberto' : ''}" data-menu="${tela}" aria-expanded="${!!F[tela].menu}">Filtros${n ? `<span class="conta">${n}</span>` : ''}<span aria-hidden="true">${F[tela].menu ? '▴' : '▾'}</span></button>`;
};
const grupo = (rotulo, conteudo) => `<div class="grupo"><span class="rotulo">${rotulo}</span><div class="row">${conteudo}</div></div>`;
function painelMenu(tela, { posicao: comPosicao = true, extras = '' } = {}) {
  const f = F[tela], ligados = filtrosLigados(tela);
  const posicao = !f.papel || f.papel === 'frente' ? f.papel : 'atirador';
  const painel = !f.menu ? '' : `<div class="menu-filtros">
    ${grupo('Tipo <small>até 2</small>', filtroTipos(tela))}
    ${comPosicao ? grupo('Posição', seg(`${tela}.papel`, posicao, POSICOES)) : ''}
    ${grupo('Alcance <small>do atirador</small>', seg(`${tela}.papel`, f.papel, [['atirador', 'Qualquer'], ['2', '2 casas'], ['3', '3 casas'], ['4', '4 casas']]))}
    ${extras ? grupo('Mostrar', extras) : ''}
  </div>`;
  const etiquetas = !ligados.length ? '' : `<div class="row ligados">${ligados.map(([k, r]) => `<button class="ligado" data-tirafiltro="${tela}:${k}" aria-label="Tirar filtro ${r}">${r}<span aria-hidden="true">✕</span></button>`).join('')}<button class="btn peq" data-limpa="${tela}">Limpar tudo</button></div>`;
  return painel + etiquetas;
}
const temFiltro = f => f.tipos.length || f.papel || f.q || f.passiva || f.mega;
const limparBtn = tela => `<button class="btn peq" data-limpa="${tela}">Limpar filtros</button>`;

// ---------- Pokémon ----------
const ORDEM = {
  nota: (a, b) => notaDe(b) - notaDe(a),
  nome: (a, b) => a.n.localeCompare(b.n),
  numero: (a, b) => a.d - b.d || a.n.localeCompare(b.n),
  uso: porUso,
};
function galResultado() {
  const f = F.gal;
  const lista = E.filter(p => passa(p, f) && (!f.passiva || p.p) && (!f.mega || p.n.startsWith('Mega '))
    && (f.lend || f.q || !ehLendario(p)) && (f.versao !== 'shiny' || p.sh))
    .sort(f.versao === 'normal' && f.ordem === 'nota' ? (a, b) => (b.m.length ? notaMeta(b) : -1) - (a.m.length ? notaMeta(a) : -1) : ORDEM[f.ordem]);
  const cartoes = p => f.versao === 'normal' ? card(p, { shiny: false, nota: p.m.length ? notaMeta(p).toFixed(0) : '—' })
    : f.versao === 'shiny' || !p.sh ? card(p) : card(p, { shiny: true }) + card(p, { shiny: false });
  return `<div class="row entre linha-res"><span class="mut">${lista.length} Pokémon · ${f.versao === 'normal' ? 'nota em pé de igualdade, todos sem shiny' : 'nota estimada contra o meta real, que é quase todo shiny'} (50 = empate)</span></div>
    ${lista.length ? `<div class="pokes">${lista.slice(0, f.n).map(cartoes).join('')}</div>` : vazio('Nenhum Pokémon com esses filtros.', limparBtn('gal'))}
    ${lista.length > f.n ? `<div class="mais-linha"><button class="btn" data-mais="gal">Mostrar mais (${lista.length - f.n})</button></div>` : ''}`;
}
function abaPokemon() {
  const f = F.gal;
  return `<div class="card filtros-card">
    <div class="row barra-filtros"><input id="galq" class="input campo" placeholder="Nome ou número" aria-label="Nome ou número" value="${esc(f.q)}" autocomplete="off">
      <label class="row mut">Ordenar <select id="ordem" class="select">${[['nota', 'Nota'], ['nome', 'Nome'], ['numero', 'Número'], ['uso', 'Mais usado']].map(([v, r]) => `<option value="${v}" ${f.ordem === v ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      ${botaoMenu('gal')}</div>
    ${seg('gal.versao', f.versao, [['juntos', 'Shiny e normal'], ['shiny', '✨ Só Shiny'], ['normal', 'Sem shiny']])}
    ${painelMenu('gal', { extras: marca('gal.passiva', f.passiva, 'Com passiva') + marca('gal.mega', f.mega, 'Só Mega') + marca('gal.lend', f.lend, 'Lendários e bosses') })}
  </div><div id="res">${galResultado()}</div>`;
}

// ---------- tier list ----------
const FAIXAS = [['S', 0.03], ['A', 0.10], ['B', 0.22], ['C', 0.40]];
const _cortes = {};
// cortes por papel e por versão, sem lendários. 'shiny': só quem tem Shiny; 'normal': todos sem shiny
function cortes(frente, versao) {
  const k = versao + frente;
  if (!_cortes[k]) {
    const todos = E.filter(p => !ehLendario(p) && p.m.length && (p.a === 1) === frente && (versao === 'normal' || p.sh)).map(notaMeta).sort((a, b) => b - a);
    _cortes[k] = FAIXAS.map(([n, f]) => [n, todos[Math.floor(todos.length * f)] ?? 0]);
  }
  return _cortes[k];
}
const faixaDe = (p, versao) => p.m.length ? (cortes(p.a === 1, versao).find(([, min]) => notaMeta(p) >= min) || [''])[0] : '';
const letra = l => l ? `<span class="letra ${slug(l)}" title="Faixa ${l} da tier list">${l}</span>` : '';
// faixas do meta real: em quantas equipes do topo o Pokémon aparece (%)
const FAIXAS_REAIS = [['S', 25], ['A', 12], ['B', 6], ['C', 2], ['D', 0]];
function tierReal(f) {
  const lista = Object.entries(AGORA.uso).map(([k, v]) => {
    const [n, sh] = k.split('|');
    return { p: POR.get(n), shiny: sh === '1', v, antes: ANTES ? ANTES.uso[k] || 0 : null };
  }).filter(x => x.p && noPapel(x.p, f.papel) && (!f.passiva || x.p.p) && f.tipos.every(t => x.p.t.includes(t)))
    .sort((a, b) => b.v - a.v);
  let ant = Infinity;
  const html = FAIXAS_REAIS.map(([nome, min]) => {
    const dentro = lista.filter(x => x.v >= min && x.v < ant);
    ant = min;
    const aberta = nome === 'S' || nome === 'A' || nome === 'B' || f.passiva || f.abertos[nome];
    const corpo = !dentro.length ? `<div class="tier-vazio">Ninguém na faixa ${nome}.</div>`
      : !aberta ? `<div class="tier-vazio"><button class="btn" data-abre="${nome}">Mostrar faixa ${nome} (${dentro.length})</button></div>`
      : `<div class="pokes">${dentro.map(x => card(x.p, { shiny: x.shiny, nota: num(x.v) + '%', extra: [f.passiva ? esc(x.p.p) : '', x.antes === null ? '' : seta(x.v, x.antes)].filter(Boolean).join(' ') })).join('').replace(/title="Nota estimada"/g, 'title="% das equipes do topo"')}</div>`;
    return `<div class="tier ${slug(nome)}"><div class="tier-rot"><b>${nome}</b><span>${dentro.length} Pokémon</span></div>${corpo}</div>`;
  }).join('');
  return `<div class="card filtros-card">
    <div class="row barra-filtros">${seg('tier.versao', f.versao, VERSOES_TIER)}${botaoMenu('tier')}</div>
    ${painelMenu('tier', { extras: marca('tier.passiva', f.passiva, 'Com passiva') })}
    <p class="mut">O que o topo está usando de verdade: o número é em quantas das ${AGORA.times} equipes (top 100 da semana e do mês) o Pokémon aparece em ${br(AGORA.data)}.${ANTES ? ` A seta compara com ${br(ANTES.data)}, em pontos.` : ''} S = 25% ou mais, A = 12%, B = 6%, C = 2%.</p></div>
    <div class="tiers">${html}</div>`;
}
const VERSOES_TIER = [['real', '🔥 Meta agora'], ['shiny', '✨ Estimativa Shiny'], ['normal', 'Estimativa sem shiny']];
function abaTiers() {
  if (F.tier.versao === 'real') return tierReal(F.tier);
  const f = F.tier, frente = !f.papel || f.papel === 'frente';
  const shiny = f.versao === 'shiny';
  const ord = E.filter(p => (f.lend || !ehLendario(p)) && p.m.length && noPapel(p, f.papel || 'frente') && (!f.passiva || p.p) && (!shiny || p.sh) && f.tipos.every(t => p.t.includes(t)))
    .sort((a, b) => notaMeta(b) - notaMeta(a));
  let ant = Infinity, total = 0;
  const faixas = cortes(frente, f.versao).map(([nome, min]) => {
    const dentro = ord.filter(p => notaMeta(p) >= min && notaMeta(p) < ant);
    ant = min; total += dentro.length;
    return [nome, dentro];
  });
  const html = faixas.map(([nome, dentro]) => {
    const aberta = nome === 'S' || nome === 'A' || f.passiva || f.abertos[nome];
    const rot = `<div class="tier-rot"><b>${nome}</b><span>${dentro.length} Pokémon</span></div>`;
    let corpo;
    if (!dentro.length) corpo = `<div class="tier-vazio">Ninguém ${f.tipos.length ? 'deste tipo ' : ''}na faixa ${nome}.</div>`;
    else if (!aberta) corpo = `<div class="tier-vazio"><button class="btn" data-abre="${nome}">Mostrar faixa ${nome} (${dentro.length})</button></div>`;
    else corpo = `<div class="pokes">${dentro.slice(0, 80).map(p => card(p, { shiny, nota: notaMeta(p).toFixed(0), extra: f.passiva ? esc(p.p) : '' })).join('')}${dentro.length > 80 ? `<span class="mut">+${dentro.length - 80} (use o filtro de tipo)</span>` : ''}</div>`;
    return `<div class="tier ${slug(nome)}">${rot}${corpo}</div>`;
  }).join('');
  return `<div class="card filtros-card">
    <div class="row barra-filtros">${seg('tier.versao', f.versao, VERSOES_TIER)}${botaoMenu('tier')}</div>
    ${seg('tier.papel', frente ? 'frente' : 'atirador', [['frente', 'Linha de frente<small>corpo a corpo</small>'], ['atirador', 'Atirador<small>bate de longe</small>']])}
    ${painelMenu('tier', { posicao: false, extras: marca('tier.passiva', f.passiva, 'Com passiva') + marca('tier.lend', f.lend, 'Lendários e bosses') })}
    <p class="mut">${shiny ? 'Só quem tem Shiny no jogo, na versão Shiny, contra o meta.' : 'Todos sem shiny, comparados entre si. Serve para montar composição sem shiny: não quer dizer que aguenta o meta shiny.'} 50 = empate. É uma estimativa, veja o "?" no topo.</p></div>
    <div class="tiers">${html}</div>
    ${total ? '' : vazio('Só há Pokémon abaixo da faixa C.', '<button class="btn" data-vergaleria="">Ver na galeria</button>')}`;
}

// ---------- meu time ----------
function vaga(i) {
  const p = time[i];
  if (!p) return `<button class="vaga" data-escolher="1" aria-label="Vaga ${i + 1} vazia"><span class="num-vaga">${i + 1}</span><span class="mais">+</span></button>`;
  return `<div class="vaga cheia t-${slug(p.t[0])}"><span class="num-vaga">${i + 1}</span><button class="tirar" data-tira="${i}" aria-label="Tirar ${esc(p.n)}" title="Tirar">×</button>
    <button class="vaga-quem" data-p="${esc(p.n)}" data-s="${comum.has(p) ? 0 : 1}">${spr(p, 's96', !comum.has(p))}<b>${comum.has(p) ? '' : '✨ '}${esc(p.n)}</b></button>
    ${p.sh ? `<button class="btn peq shiny-troca ${comum.has(p) ? '' : 'on'}" data-shiny="${i}" aria-pressed="${!comum.has(p)}" title="Clique para alternar">${comum.has(p) ? 'Normal' : '✨ Shiny'}</button>` : '<button class="btn peq shiny-troca" disabled title="Não existe Shiny deste Pokémon no jogo">Sem Shiny</button>'}<div class="row centro">${icos(p)}</div>
    <span class="vaga-det">${alcance(p)} · ${meuDe(p) ? 'com os seus dados' : 'nota ' + notaTxt(p, !comum.has(p))}</span>${p.p ? `<span class="badge ac vaga-det">${esc(p.p)}</span>` : ''}</div>`;
}
let cacheTime = {};
function avaliacao() {
  const chave = cheios().map(p => p.n + (comum.has(p) ? '-' : '+')).join('|') + JSON.stringify([F.sort, F.regua, emUso]);
  if (cacheTime.chave !== chave) cacheTime = { chave, a: avaliar(cheios(), comum, F.regua === 'igual', true), trocas: null };
  return cacheTime;
}
const ehMega = p => p.n.startsWith('Mega ');
function poolSorteio() {
  const f = F.sort;
  return E.filter(p => p.m.length && (f.lend || !ehLendario(p)) && (!f.tipos.length || p.t.some(x => f.tipos.includes(x)))
    && (f.shiny !== 'sim' || p.sh) && (!f.passiva || p.p) && (f.mega !== 'sem' || !ehMega(p)) && (f.mega !== 'so' || ehMega(p)));
}
function sortearTime() {
  const f = F.sort;
  let pool = poolSorteio();
  // "só os fortes": o sorteio sai entre os melhores dentro dos filtros
  if (f.nivel === 'forte') pool = pool.sort((a, b) => notaMeta(b) - notaMeta(a)).slice(0, Math.max(25, Math.ceil(pool.length * 0.15)));
  const escolhidos = [], fotos = new Set();
  const tirar = filtro => {
    const op = pool.filter(p => !fotos.has(p.i || p.n) && filtro(p));
    if (!op.length || escolhidos.length === 5) return;
    const p = op[Math.floor(Math.random() * op.length)];
    escolhidos.push(p); fotos.add(p.i || p.n);
  };
  // com tipos marcados, tenta pôr pelo menos um de cada
  [...f.tipos].sort(() => Math.random() - 0.5).forEach(tipo => { if (!escolhidos.some(p => p.t.includes(tipo))) tirar(p => p.t.includes(tipo)); });
  while (escolhidos.length < 5) { const n = escolhidos.length; tirar(() => true); if (escolhidos.length === n) break; }
  return escolhidos;
}
function veredito(vit) {
  const ref = referencia(F.regua === 'igual');
  return vit >= ref[75] ? ['Nota alta', 'bom', 'está no quarto de cima das equipes do top 100 nesta conta']
    : vit >= ref[50] ? ['Acima da média', 'bom', 'está na metade de cima das equipes do top 100 nesta conta']
    : vit >= ref[15] ? ['Abaixo da média', 'medio', 'fica na metade de baixo das equipes do top 100 nesta conta']
    : ['Nota baixa', 'ruim', 'fica abaixo de quase todas as equipes do top 100 nesta conta'];
}
function blocoNota() {
  const c = cheios();
  if (!c.length) return vazio('Clique num Pokémon abaixo para começar.');
  // time incompleto não recebe nota: a conta é de 5 contra 5
  if (c.length < 5) return vazio(`${5 - c.length === 1 ? 'Falta 1 Pokémon' : 'Faltam ' + (5 - c.length) + ' Pokémon'} para a nota do time.`);
  const { a } = avaliacao();
  const [titulo, cls, frase] = veredito(a.vit);
  const pct = referencia(F.regua === 'igual').filter(x => x < a.vit).length;
  return `<div class="card nota-time"><div class="medidor ${cls}" style="--v:${a.vit.toFixed(0)}"><b>${a.vit.toFixed(0)}</b><span>de 100</span></div>
    <div class="stack" style="gap:6px"><div class="row"><h2>${titulo}</h2></div>
    <p>Aproveitamento estimado de <b>${a.vit.toFixed(0)}%</b> contra as 100 equipes do topo: ${frase}.</p>
    <p class="mut">Melhor que ${pct} das 100 nessa mesma conta. É uma estimativa para comparar equipes, não uma garantia de posição.</p>
    <div class="row">${seg('regua.v', F.regua, [['meta', 'Contra o meta real (shiny)'], ['igual', 'Todos iguais, sem shiny']])}</div></div></div>`;
}
function blocoAnalise() {
  const c = cheios();
  if (!c.length) return '';
  const { a } = avaliacao();
  const perde = a.r.filter(x => x.saldo < -0.02).sort((x, y) => x.saldo - y.saldo).slice(0, 8);
  const amea = META.map(m => [m, Math.max(...c.map(p => dueloDoTime(p, m)))]).filter(x => x[1] < 50)
    .sort((x, y) => (50 - y[1]) * USO.get(y[0]) - (50 - x[1]) * USO.get(x[0])).slice(0, 8);
  let html = `<div class="card"><h3>Ameaças que ninguém do time encara</h3><div class="minis">${amea.map(([m, v]) =>
      mini(m, `<span class="valor no" title="Melhor duelo do seu time contra ele (50 = empate)">${Math.round(v)}<small>${eqs(emTimes(m))}</small></span>`)).join('')
      || '<p class="ok">Você tem resposta para todo o meta.</p>'}</div></div>
    <div class="card" ${c.length < 5 ? 'hidden' : ''}><h3>Equipes do topo que mais te vencem</h3>${perde.map(x => `<div class="equipe-linha"><span class="pos">${rotulo(x.i)}</span>${fila(TIMES[x.i], x.i)}</div>`).join('') || '<p class="ok">Nenhuma.</p>'}</div>`;
  return html;
}
function blocoSorteio() {
  const f = F.sort, n = poolSorteio().length;
  return `<section class="card sorteio"><div class="row entre"><h3>🎲 Sortear um time</h3><button class="btn pri" id="sortear" ${n < 1 ? 'disabled' : ''}>Sortear time</button></div>
    <div class="row">${seg('sort.nivel', f.nivel, [['forte', 'Só os fortes'], ['todos', 'Qualquer um']])}${seg('sort.mega', f.mega, [['', 'Mega tanto faz'], ['so', 'Só Mega'], ['sem', 'Sem Mega']])}${seg('sort.shiny', f.shiny, [['sim', '✨ Shiny'], ['nao', 'Sem shiny']])}</div>
    <div class="row">${marca('sort.passiva', f.passiva, 'Os 5 com passiva')}${marca('sort.lend', f.lend, 'Incluir lendários')}</div>
    <p class="mut">Base de elementos (clique em quantos quiser):</p>${filtroTipos('sort')}
    <p class="mut">${f.passiva && f.mega === 'so' ? 'Mega não tem passiva: desmarque um dos dois.' : n < 5 ? `Só ${n} Pokémon cabem nesses filtros.` : `${n} Pokémon cabem nesses filtros.`}</p></section>`;
}
function blocoSugestoes() {
  if (cheios().length < 5) return '';
  const c = avaliacao();
  if (c.trocas === null) {
    setTimeout(() => { const atual = avaliacao(); if (atual.trocas === null) { atual.trocas = calcularTrocas(); if (aba === 'time') desenhar(); } }, 30);
    return '<div class="card"><h3>Para subir a nota</h3><p class="mut">Calculando sugestões…</p></div>';
  }
  return `<div class="card"><h3>Para subir a nota</h3>${c.trocas.map(g => `<div class="sugestao"><div class="row"><span class="mut">Tire</span>${mini(time[g.i], '', !comum.has(time[g.i]))}<span class="mut">e coloque um destes:</span></div>
      <div class="opcoes">${g.ops.map(([p, v]) => `<div class="opcao">${mini(p, '', !entraNormal(p, time[g.i]))}<span class="ok"><b>${v.toFixed(0)}</b> (+${(v - c.a.vit).toFixed(0)})</span><button class="btn peq" data-aplica="${g.i}" data-novo="${esc(p.n)}">Trocar</button></div>`).join('')}</div></div>`).join('')
    || '<p>Nenhuma troca simples melhora a nota dentro desses filtros.</p>'}
    <p class="mut">As sugestões respeitam os filtros do sorteio (elementos, Mega, passiva). ✨ marca quem entra como Shiny.</p></div>`;
}
const fila = (t, i) => `<div class="equipe">${t.map(p => { const sh = !COMUNS_META[i].has(p); return `<button data-p="${esc(p.n)}" data-s="${sh ? 1 : 0}" title="${esc(p.n)}${sh ? ' ✨ shiny' : ''}" aria-label="${esc(p.n)}${sh ? ' shiny' : ''}">${spr(p, 's32', sh)}${sh ? BRILHO : ''}</button>`; }).join('')}</div>`;
// quem entra numa troca: normal se não tem Shiny, ou se o time pede sem shiny, ou se saiu um normal por escolha
const entraNormal = (novo, sai) => !novo.sh || F.sort.shiny === 'nao' || (comum.has(sai) && !!sai.sh);
// para cada vaga, testa os melhores que cabem nos filtros; mostra as 2 vagas que mais rendem, com 3 opções
function calcularTrocas() {
  const igual = F.regua === 'igual', base = avaliar(time, comum, igual, true).vit;
  const fotos = new Set(cheios().map(p => p.i || p.n));
  const pool = poolSorteio().filter(p => !time.includes(p) && !fotos.has(p.i || p.n))
    .sort((a, b) => notaMeta(b) + 3 * (USO.get(b) || 0) - notaMeta(a) - 3 * (USO.get(a) || 0)).slice(0, 60);
  return VAGAS.map(i => {
    const ops = pool.map(p => {
      const t = time.slice(); t[i] = p;
      return [p, avaliar(t, entraNormal(p, time[i]) ? new Set([...comum, p]) : comum, igual, true).vit];
    }).filter(o => o[1] > base + 0.5).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return { i, ops };
  }).filter(g => g.ops.length).sort((a, b) => b.ops[0][1] - a.ops[0][1]).slice(0, 2);
}
function escolhaResultado() {
  const f = F.time, lista = E.filter(p => p.m.length && passa(p, f)).sort(porUso);
  const cheio = cheios().length === 5;
  return `<div class="row entre linha-res"><span class="mut">${lista.length} Pokémon, dos mais usados para os menos</span>${temFiltro(f) ? limparBtn('time') : ''}</div>
    ${lista.length ? `<div class="pokes compactos">${lista.slice(0, f.n).map(p => {
      const dentro = time.includes(p);
      return `<div class="escolha">${card(p, { acao: 'escolhe', cls: dentro ? 'no-time' : cheio ? 'esmaecido' : '', extra: dentro ? '✓ No time' : '' })}<button class="info" data-p="${esc(p.n)}" aria-label="Ver ficha de ${esc(p.n)}" title="Ver ficha">i</button></div>`;
    }).join('')}</div>` : vazio('Nenhum Pokémon com esses filtros.', limparBtn('time'))}
    ${lista.length > f.n ? `<div class="mais-linha"><button class="btn" data-mais="time">Mostrar mais (${lista.length - f.n})</button></div>` : ''}`;
}
function abaTime() {
  const f = F.time, c = cheios();
  return `<div id="tab-topo" class="stack"><div class="row entre"><h2>Meu time <span class="mut">${c.length}/5</span></h2>${c.length ? '<button class="btn" id="limpar">Limpar time</button>' : ''}</div>
      ${blocoSorteio()}
      ${blocoSalvos()}
      <div class="tabuleiro">${VAGAS.map(vaga).join('')}</div>${blocoNota()}${blocoSugestoes()}</div>
    <div class="time-cols ${c.length ? '' : 'so-escolha'}">
      <section class="card" id="escolher"><h3>Escolha os Pokémon</h3>
        <div class="filtros-card solto"><div class="row barra-filtros"><input id="timeq" class="input campo" placeholder="Nome ou número" aria-label="Nome ou número" value="${esc(f.q)}" autocomplete="off">
        ${botaoMenu('time')}</div>${painelMenu('time')}</div>
        <div id="res">${escolhaResultado()}</div></section>
      ${c.length ? `<aside class="stack" id="analise">${blocoAnalise()}</aside>` : ''}
    </div>`;
}
function barraTime() {
  const b = $('#barra');
  if (aba !== 'time' || !cheios().length) { b.hidden = true; return; }
  const { a } = avaliacao();
  b.innerHTML = `${VAGAS.map(i => time[i] ? `<button data-p="${esc(time[i].n)}" data-s="${comum.has(time[i]) ? 0 : 1}" title="${esc(time[i].n)}">${spr(time[i], 's48', !comum.has(time[i]))}</button>` : '<span class="oco">+</span>').join('')}
    ${cheios().length === 5 ? `<div class="medidor p ${veredito(a.vit)[1]}" style="--v:${a.vit.toFixed(0)}" title="Nota estimada do time"><b>${a.vit.toFixed(0)}</b></div>` : `<span class="mut">${cheios().length}/5</span>`}<button class="btn peq" data-topo="1">Ver time</button>`;
  verBarra();
}
function verBarra() {
  const t = document.querySelector('#m .tabuleiro');
  $('#barra').hidden = aba !== 'time' || !cheios().length || !t || t.getBoundingClientRect().bottom > 90;
}

// ---------- meta ----------
// uso nos 2000 primeiros da semana, por faixa de posição
const curto = nome => nome.replace('Diamante (até ', 'Diam. ').replace(')', '');
function blocoElos(f) {
  const FX = DADOS.faixas;
  if (!FX) return '';
  const atual = FX.faixas.find(x => x.id === f.elo) || FX.faixas[0];
  const antes = FX.antes && FX.antes.uso[atual.id];
  const linhas = Object.entries(atual.uso).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v], i) => {
    const [n, sh] = k.split('|'), p = POR.get(n);
    if (!p) return '';
    return `<tr><td class="pos">${i + 1}</td><th scope="row"><button data-p="${esc(n)}" data-s="${sh}">${spr(p, 's32', sh === '1')}<span>${sh === '1' ? '✨ ' : ''}${esc(n)}</span></button></th>${FX.faixas.map(x =>
      `<td class="${x.id === atual.id ? 'on' : 'outra'}">${x.uso[k] ? num(x.uso[k]) + '%' : '—'}</td>`).join('')}<td>${antes ? seta(v, antes[k] || 0) : ''}</td></tr>`;
  }).join('');
  return `<section class="card"><h3>Por elo: os 2.000 primeiros da semana</h3>
    <p class="mut">Os que pontuam no fim da temporada. Em cada faixa, a porcentagem das equipes que usa o Pokémon, em ${br(FX.data)}.${antes ? ` A seta compara a faixa escolhida com ${br(FX.antes.data)}, em pontos.` : ''}</p>
    ${seg('meta.elo', atual.id, FX.faixas.map(x => [x.id, `${x.nome}<small>${x.de}º a ${x.ate}º</small>`]))}
    <p><b>${atual.times}</b> equipes lidas · <b>${num(atual.mega)}%</b> das vagas são Mega · <b>${num(atual.shiny)}%</b> são Shiny</p>
    <div class="elos"><table><thead><tr><th class="pos"></th><th>Pokémon</th>${FX.faixas.map(x => `<th class="${x.id === atual.id ? 'on' : 'outra'}">${curto(x.nome)}</th>`).join('')}<th></th></tr></thead><tbody>${linhas}</tbody></table></div></section>`;
}
// ---------- resultado real nas partidas (Tracker) ----------
// DP[elo][nome] = [partidas, % vitória, dano, recebido, abates, % sobrevive]; a ordem das chaves é a de uso
const DP = DADOS.desempenho;
const RANKS = [['todos', 'Todos'], ['alto', 'Diamante para cima'], ['bronze', 'Bronze'], ['prata', 'Prata'], ['ouro', 'Ouro'], ['platina', 'Platina'], ['diamante', 'Diamante'], ['mestre', 'Mestre+']];
const ORDENS = [['uso', 'Mais usados', 0], ['vitoria', 'Vitórias', 1], ['dano', 'Dano', 2], ['tanque', 'Tanque', 3], ['abates', 'Abates', 4], ['vivo', 'Sobrevive', 5]];
const inteiro = x => x.toLocaleString('pt-BR');
const temporadaBr = () => br(DP.temporada);
function blocoDesempenho(p) {
  if (!DP) return '';
  const lados = [['Todos os elos', DP.todos[p.n]], ['Diamante para cima', DP.alto[p.n]]];
  if (!lados.some(l => l[1])) return `<div class="ficha-sec"><h3>No PvP de verdade</h3><p class="mut">Sem partidas registradas nesta temporada (desde ${temporadaBr()}).</p></div>`;
  const linhas = [['Vitórias', 1, v => `${num(v)}%`], ['Dano por entrada', 2, inteiro], ['Dano recebido', 3, inteiro], ['Abates por entrada', 4, v => v.toLocaleString('pt-BR')], ['Sobrevive', 5, v => `${v}%`], ['Partidas', 0, inteiro]];
  const poucas = lados.some(l => l[1] && l[1][0] < 1000);
  return `<div class="ficha-sec"><h3>No PvP de verdade</h3><table class="tabela desemp"><thead><tr><th></th>${lados.map(l => `<th class="dir">${l[0]}</th>`).join('')}</tr></thead><tbody>${linhas.map(([rot, i, f]) =>
    `<tr><th scope="row">${rot}</th>${lados.map(l => `<td class="dir">${l[1] ? f(l[1][i]) : '—'}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="mut">Partidas da temporada que começou em ${temporadaBr()} (Tracker oficial). O Tracker não separa Shiny de normal.${poucas ? ' Com menos de 1.000 partidas, a porcentagem engana fácil.' : ''}</p></div>`;
}
function blocoReal(f) {
  if (!DP) return '';
  const rank = DP[f.rank] ? f.rank : 'alto';
  const [, , col] = ORDENS.find(o => o[0] === f.ordem) || ORDENS[0];
  const amostra = DP.amostra[rank];
  // ordena só entre os 100 mais usados: quem quase não joga apareceria com 100% de vitória
  const lista = Object.entries(DP[rank]).slice(0, 100).filter(([n]) => POR.has(n)).sort((a, b) => b[1][col] - a[1][col]);
  // a coluna escolhida vem logo depois do nome, para aparecer também no celular
  const colunas = [['Presença', 0], ['Vitórias', 1], ['Dano', 2], ['Recebido', 3], ['Abates', 4], ['Sobrevive', 5]].sort((a, b) => (b[1] === col) - (a[1] === col));
  const linhas = lista.slice(0, f.todos100 ? 100 : 20).map(([n, d], i) => {
    const antes = rank === 'alto' && ALTO_ANTES.has(n) ? seta(d[0] / amostra * 100, ALTO_ANTES.get(n)) : '';
    return `<tr><td class="pos">${i + 1}</td><th scope="row"><button data-p="${esc(n)}">${spr(POR.get(n), 's32')}<span>${esc(n)}</span></button></th>
      ${colunas.map(([, c]) => `<td>${[`${num(d[0] / amostra * 100)}% ${antes}`, `${num(d[1])}%`, inteiro(d[2]), inteiro(d[3]), d[4].toLocaleString('pt-BR'), `${d[5]}%`][c]}</td>`).join('')}</tr>`;
  }).join('');
  const golpes = [...DP.golpes[rank]].sort((a, b) => b[3] - a[3]).slice(0, 10);
  const nomeGolpe = (n, t) => t && TIPOS.includes(t) ? n.replace(new RegExp(`( ${t})+$`), ` ${nomeTipo(t)}`) : n;
  return `<section class="card"><h3>Resultado real nas partidas</h3>
    <p class="mut">Temporada que começou em ${temporadaBr()}, sem separar Shiny de normal. A ordem vale entre os 100 mais usados do elo escolhido; no celular, arraste a tabela para o lado.${rank === 'alto' ? ' A seta compara a presença com a semana anterior.' : ''}</p>
    ${seg('meta.rank', rank, RANKS)}
    ${seg('meta.ordem', f.ordem, ORDENS.map(o => o.slice(0, 2)))}
    <div class="elos real"><table><thead><tr><th class="pos"></th><th>Pokémon</th>${colunas.map(([r]) => `<th>${r}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table></div>
    <div class="mais-linha"><button class="btn" id="ver100">${f.todos100 ? 'Ver só os 20 primeiros' : `Ver os ${lista.length}`}</button></div></section>
  <section class="card"><h3>Golpes que mais causam dano</h3><p class="mut">${RANKS.find(r => r[0] === rank)[1]}: soma do dano de todas as partidas da temporada.</p>
    <div class="elos"><table><thead><tr><th class="pos"></th><th>Golpe</th><th>Tipo</th><th>Usos</th><th>Dano médio</th></tr></thead><tbody>${golpes.map(([n, t, usos, , medio], i) =>
      `<tr><td class="pos">${i + 1}</td><th scope="row">${esc(nomeGolpe(n, t))}</th><td>${t && TIPOS.includes(t) ? chip(t) : '—'}</td><td>${inteiro(usos)}</td><td>${inteiro(medio)}</td></tr>`).join('')}</tbody></table></div></section>`;
}
function blocoPremio() {
  const pr = DP && DP.premio;
  if (!pr || !pr.faixas) return '';
  const [ano, mes] = pr.mes.split('-');
  const nomeMes = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return `<section class="card"><h3>Premiação do ranking mensal</h3><p class="mut">${nomeMes}${pr.situacao === 'pago' ? ', já paga' : ''}: ${inteiro(pr.premiados)} treinadores dividiram ${inteiro(pr.gemas)} Gemas.</p>
    <div class="elos"><table><thead><tr><th>Posição</th><th>Gemas para cada um</th><th>Valor aproximado</th></tr></thead><tbody>${pr.faixas.map(x =>
      `<tr><th scope="row">${inteiro(x.de)}º ao ${inteiro(x.ate)}º</th><td>${inteiro(x.gemas)}</td><td>${(x.gemas * pr.usdtPorGema).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} USDT</td></tr>`).join('')}</tbody></table></div>
    <p class="mut">O valor em USDT usa o preço de saque informado pelo jogo. O prêmio muda de um mês para o outro.</p></section>`;
}
function abaMeta() {
  const uso = [...EQUIPES].sort((a, b) => b[1] - a[1] || notaDe(b[0]) - notaDe(a[0]));
  const tipos = TIPOS.map(t => [t, TIMES.flat().filter(p => p.t.includes(t)).length]).sort((a, b) => b[1] - a[1]);
  const vagasPct = n => Math.round(n / SLOTS * 100) + '%';
  const nMega = TIMES.flat().filter(p => p.n.startsWith('Mega ')).length;
  const nPass = TIMES.flat().filter(p => p.p).length;
  const nShiny = DADOS.times.reduce((s, t) => s + t.x.filter(x => x[1]).length, 0);
  const f = F.meta;
  return `<p class="mut">Time da última partida de cada um dos top 100 da semana e do mês, lido do Tracker oficial em ${DADOS.coletado.split('-').reverse().join('/')}. A posição de cada Pokémon no tabuleiro é secreta.</p>
  <div class="stat-tiles">${[[TIMES.length, 'equipes'], [vagasPct(nMega), 'das vagas são Mega'], [vagasPct(nShiny), 'são shiny'], [vagasPct(nPass), 'têm passiva']].map(([n, r]) => `<div class="stat-tile"><b>${n}</b><span>${r}</span></div>`).join('')}</div>
  ${blocoElos(f)}
  ${blocoReal(f)}
  ${blocoPremio()}
  <div class="meta-cols"><section class="card"><h3>Mais usados no top 100</h3><div class="usos">${uso.slice(0, f.todos ? uso.length : 20).map(([p, n], i) =>
    `<button class="uso t-${slug(p.t[0])}" data-p="${esc(p.n)}" style="--v:${n / TIMES.length * 100}%"><span class="pos">${i + 1}</span>${spr(p, 's32')}<span class="quem">${esc(p.n)}<span class="row">${icos(p)}</span></span><i class="barra"></i><span class="pct">${Math.round(n / TIMES.length * 100)}%<small>nota ${notaTxt(p)}</small></span></button>`).join('')}</div>
    <div class="mais-linha"><button class="btn" id="vertodos">${f.todos ? 'Ver só os 20 primeiros' : `Ver todos (${uso.length})`}</button></div></section>
  <section class="card"><h3>Tipos no meta (de ${SLOTS} vagas)</h3>${tipos.map(([t, n]) => `<button class="tipo-barra t-${slug(t)}" data-vergaleria="${t}" title="Ver Pokémon ${nomeTipo(t)}">${ico(t)}<span>${nomeTipo(t)}</span><i class="barra" style="--v:${n / tipos[0][1] * 100}%"></i><b>${n}</b></button>`).join('')}</section></div>
  <section class="card"><h3>As ${TIMES.length} equipes</h3>${TIMES.slice(0, f.n).map((t, i) => `<div class="equipe-linha"><span class="pos">${rotulo(i)}</span>${fila(t, i)}<button class="btn peq" data-usa="${i}">Copiar para meu time</button></div>`).join('')}
    ${f.n < TIMES.length ? `<div class="mais-linha"><button class="btn" data-mais="meta">Mostrar mais (${TIMES.length - f.n})</button></div>` : ''}</section>`;
}

// ---------- passivas ----------
const PASSIVAS = [
  ['Rocky Helmet','ROCK','Reforço','Devolve 20% do dano de cada golpe recebido.'],
  ['Rain Dance','WATER','Reforço','+20% de dano e recarga 10% mais rápida para ele e aliados de total até 500 sem mega. Não soma com outra.'],
  ['Swarm','BUG','Reforço','+35% de dano, mais 5% por outro Inseto no time (até +50%).'],
  ['Intimidate','DRAGON','Reforço','O time toma 10% menos dano. Só vale se for o único Dragão do time (megas contam).'],
  ['Iron Defense','STEEL','Reforço','+35% de Defesa e Def. Especial.'],
  ['Burn','FIRE','De ciclo','Alvo perde 4% do HP máximo por segundo durante 5 s.'],
  ['Poison','POISON','De ciclo','O inimigo mais longe perde 1,5% do HP máximo por segundo durante 12 s.'],
  ['Freeze','ICE','De ciclo','Por 2,5 s o alvo não ataca nem anda e toma 20% a mais.'],
  ['Paralyze','ELECTRIC','De ciclo','Atrasa as recargas 3 s; por 12 s ficam 30% mais lentas e 25% de chance de o ataque falhar.'],
  ['Leech Seed','GRASS','De ciclo','Drena 1,5% do HP máximo por 10 s no inimigo mais longe e cura quem plantou (até 15%).'],
  ['Dig','GROUND','De ciclo','Desvia do próximo golpe de 600 que receber.'],
  ['Confusion','PSYCHIC','De ciclo','O próximo golpe do alvo (até 600) acerta um aliado dele.'],
  ['Fear','GHOST','De ciclo','Por 4 s o alvo recua sem atacar.'],
  ['Rock Smash','FIGHTING','De ciclo','Alvo perde 20% de Defesa e Def. Especial por 15 s.'],
  ['Whirlwind','FLYING','De ciclo','Empurra o alvo para o fundo e causa 15% do HP máximo.'],
  ['Assurance','DARK','De ciclo','25% do HP máximo do alvo mais 25% do HP que falta.'],
  ['Charm','FAIRY','De ciclo','Puxa o inimigo mais longe para a frente e causa 10% do HP máximo.'],
  ['Recover','NORMAL','Cura','Aos 50% de HP, cura 20% do aliado mais ferido (só total até 500 sem mega).'],
];
const efeito = n => PASSIVAS.find(x => x[0] === n);
function abaPassivas() {
  const f = F.passivas;
  return `<div class="row">${seg('passivas.quem', f.quem, [['', 'Todas'], ['Reforço', 'Reforço'], ['De ciclo', 'De ciclo'], ['Cura', 'Cura']])}</div>
  <div class="grid">${PASSIVAS.filter(x => !f.quem || x[2] === f.quem).map(([n, t, q, d]) => {
    const quem = E.filter(p => p.p === n).sort(ORDEM.nota);
    const tudo = f.abertas[n];
    return `<div class="card"><div class="row passiva-topo">${ico(t, 'g')}<h2>${n}</h2><span class="badge">${q}</span></div><p>${d}</p>
      <div class="minis">${quem.slice(0, tudo ? quem.length : 8).map(p => mini(p, `<span class="valor">${notaTxt(p)}</span>`)).join('')}</div>
      ${quem.length > 8 ? `<div class="mais-linha"><button class="btn peq" data-verpassiva="${n}">${tudo ? 'Ver menos' : `Ver mais (${quem.length - 8})`}</button></div>` : ''}</div>`;
  }).join('')}</div>
  <p class="mut rodape">Só têm passiva as últimas evoluções com total de status até 500, sem lendário e sem mega. "Reforço" liga no segundo 0; "De ciclo" sai no segundo 0 e de novo quando o Pokémon usa todos os golpes.</p>`;
}

// ---------- como funciona ----------
const textoComo = () => {
  return `
  <p><b>Dos dados do jogo:</b> status, tipos, golpes, recarga, alcance, passivas (Pokedex em CSV e Wiki) e a tabela de tipos amplificada (×5,5 · ×2,5 · ×0,33 · ×0,17).</p>
  <p><b>Nota do pokemon:</b> em 30 segundos, quanto do HP do adversário ele tira contra quanto perde, na média das equipes do top 100 (quem é mais usado pesa mais). Acima de 50, leva vantagem.</p>
  <p><b>Nota da equipe:</b> uma conta de desgaste contra cada uma das 100 equipes. A nota é o aproveitamento estimado nesses confrontos (vitória folgada pesa mais que apertada).</p>
  <h3>O que a conta não enxerga</h3>
  <ul><li><b>Meta agora</b> (tier list) é uso real: não é conta nossa. As outras duas são estimativa, explicada abaixo.</li><li>Nível, IV, qualidade e potência são iguais para todos. No jogo isso pesa muito. Shiny (status ×3) muda tudo: cada Pokémon tem a nota da versão Shiny e a da normal. Outland, lendários e bosses não têm Shiny (a Pokedex não traz chance de shiny deles); a Mega segue a espécie base.</li>
  <li>Posição exata no tabuleiro, escolha de alvo e Z-Move ficam de fora; as passivas entram aproximadas.</li>
  <li>Lendários têm um bônus de ×4 nos status que não está na conta.</li>
  <li>Testada contra o próprio top 100, a nota não acompanha a ordem do ranking: nível, qualidade e jogador pesam.</li>
  <li>A velocidade não entra, e a nota individual (tier list) não considera passivas nem o quanto o pokemon é usado.</li>
  <li>A nota não foi conferida contra lutas reais. Use para comparar opções e confirme no Amistoso ou no Treinamento.</li></ul>`;
};


// ---------- ficha ----------
const CAPTURA = { pokebola: 'Pokébola, na hunt', mega: 'Mega evolução', arena_mistica: 'Arena Mística', boss: 'Boss' };
function botaoTime(p) {
  if (time.includes(p)) return '<button class="btn" disabled>✓ No time</button>';
  if (cheios().length === 5) return '<button class="btn" disabled>Time cheio</button>';
  return `<button class="btn pri" data-poe="${esc(p.n)}">Pôr no meu time</button>`;
}
// ---------- rota de farm: cada espécie tem uma caça, e o nível dela diz a região do Mapa ----------
const REGIOES = [['Kanto', 1], ['Outland', 150], ['Johto', 200], ['Hoenn', 500], ['Sinnoh', 1000], ['Unova', 5000], ['Kalos', 10000], ['Alola', 25000], ['Galar', 40000], ['Paldea', 75000]];
const regiaoDe = x => x.d > 2000 && x.d < 3000 ? 'Outland' : [...REGIOES].reverse().find(([n, min]) => n !== 'Outland' && +x.h >= min)[0];
let _cacas;
function cacas() {
  if (!_cacas) {
    _cacas = new Map(REGIOES.map(([n]) => [n, []]));
    E.filter(x => +x.h && x.m.length && x.c !== 'boss' && x.c !== 'arena_mistica').forEach(x => _cacas.get(regiaoDe(x)).push(x));
  }
  return _cacas;
}
let regiaoFarm = 'Kanto';
function rotaFarm(p) {
  if (!p.m.length) return '';
  const meus = [...new Set(p.m.map(g => g[4]))];
  const lista = (cacas().get(regiaoFarm) || []).map(x => ({ x, v: dano(p, x), bate: Math.max(...meus.map(t => mult(t, x.t))), leva: Math.max(...x.t.map(t => mult(t, p.t))) }))
    .filter(a => a.v > 0).sort((a, b) => b.v - a.v);
  const topo = lista.length ? lista[0].v : 0;
  // melhor caça: a de nível mais alto entre as que ele mata quase tão rápido quanto a mais rápida, sem apanhar forte
  const boas = lista.filter(a => a.v >= topo * 0.6);
  const melhor = [...(boas.filter(a => a.leva <= 1).length ? boas.filter(a => a.leva <= 1) : boas)].sort((a, b) => +b.x.h - +a.x.h || b.v - a.v)[0];
  const linha = a => `<button class="caca${a === melhor ? ' melhor' : ''}" data-p="${esc(a.x.n)}" data-s="0">${spr(a.x, 's32')}<span class="quem"><b>${esc(a.x.n)}</b><span class="tipos">${icos(a.x)}</span></span>
    <span class="nv">Nv ${(+a.x.h).toLocaleString('pt-BR')}</span><span class="bt ${a.bate > 1 ? 'ok' : a.bate < 1 ? 'no' : 'mut'}">bate ${fmt(a.bate)}</span><span class="${a.leva < 1 ? 'ok' : a.leva > 1 ? 'no' : 'mut'}">leva ${fmt(a.leva)}</span>
    <span class="vel" title="Rapidez para derrubar, comparada com a caça mais rápida da região"><i style="--v:${a.v / topo * 100}%"></i></span></button>`;
  return `<div class="ficha-sec"><h3>Rota de farm</h3>
    <div class="seg regioes">${REGIOES.map(([n, min]) => `<button class="${n === regiaoFarm ? 'on' : ''}" data-regiao="${n}">${n}<small>nv ${min.toLocaleString('pt-BR')}</small></button>`).join('')}</div>
    ${melhor ? `<p>Melhor caça em ${regiaoFarm}: <b>${esc(melhor.x.n)}</b> (nível ${(+melhor.x.h).toLocaleString('pt-BR')}). Abaixo, as que ele derruba mais rápido.</p>
    <div class="cacas">${[...new Set([melhor, ...lista.slice(0, 10)])].map(linha).join('')}</div>` : '<p class="mut">Ele não consegue bater em nenhuma caça desta região.</p>'}
    <p class="mut">Estimativa pela força dos golpes e pelos tipos, contra o selvagem de status base. Não conta o seu nível, o TM AoE nem o Dia Sazonal; compare no Hunt Analyser do jogo.</p></div>`;
}
// ---------- famílias de evolução (nº da Pokedex; "a-b" é uma linha seguida, ">" é a fase seguinte) ----------
const FAMILIAS = '1-3 4-6 7-9 10-12 13-15 16-18 19-20 21-22 23-24 172>25>26 27-28 29-31 32-34 173>35>36 37-38 174>39>40 41>42>169 43>44>45,182 46-47 48-49 50-51 52>53 54-55 56>57>979 58-59 60>61>62,186 63-65 66-68 69-71 72-73 74-76 77-78 79>80,199 81>82>462 84-85 86-87 88-89 90-91 92-94 95>208 96-97 98-99 100-101 102-103 104-105 236>106,107,237 108>463 109-110 111>112>464 440>113>242 114>465 116>117>230 118-119 120-121 439>122>866 123>212,900 238>124 239>125>466 240>126>467 129-130 133>134,135,136,196,197,470,471,700 137>233>474 138-139 140-141 446>143 147-149 152-154 155-157 158-160 161-162 163-164 165-166 167-168 170-171 175>176>468 177-178 179-181 298>183>184 438>185 187-189 190>424 191-192 193>469 194>195 198>430 200>429 360>202 203>981 204-205 206>982 207>472 209-210 215>461 216>217>901 218-219 220>221>473 223-224 458>226 228-229 231-232 234>899 246-248 252-254 255-257 258-260 261-262 263>264>862 265>266,268>267,269 270-272 273-275 276-277 278-279 280>281>282,475 283-284 285-286 287-289 290>291,292 293-295 296-297 299>476 300-301 304-306 307-308 309-310 406>315>407 316-317 318-319 320-321 322-323 325-326 328-330 331-332 333-334 339-340 341-342 343-344 345-346 347-348 349-350 353-354 355>356>477 433>358 361>362,478 363-365 366>367,368 371-373 374-376 387-389 390-392 393-395 396-398 399-400 401-402 403-405 408-409 410-411 412>413,414 415>416 418-419 420-421 422-423 425-426 427-428 431-432 434-435 436-437 443-445 447-448 449-450 451-452 453-454 456-457 459-460 489>490 495-497 498-500 501-503 504-505 506-508 509-510 511-512 513-514 515-516 517-518 519-521 522-523 524-526 527-528 529-530 532-534 535-537 540-542 543-545 546-547 548-549 551-553 554-555 557-558 559-560 562>563 564-565 566-567 568-569 570-571 572-573 574-576 577-579 580-581 582-584 585-586 588>589 590-591 592-593 595-596 597-598 599-601 602-604 605-606 607-609 610-612 613-614 616>617 619-620 622-623 624>625>983 627-628 629-630 633-635 636-637 650-652 653-655 656-658 659-660 661-663 664-666 667-668 669-671 672-673 674-675 677-678 679-681 682-683 684-685 686-687 688-689 690-691 692-693 694-695 696-697 698-699 704-706 708-709 710-711 712-713 714-715 722-724 725-727 728-730 731-733 734-735 736-738 739-740 742-743 744-745 747-748 749-750 751-752 753-754 755-756 757-758 759-760 761-763 767-768 769-770 772-773 782-784 789>790>791,792 803>804 808-809 810-812 813-815 816-818 819-820 821-823 824-826 827-828 829-830 831-832 833-834 835-836 837-839 840>841,842,1011>1019 843-844 846-847 848-849 850-851 852-853 854-855 856-858 859-861 868-869 872-873 878-879 884>1018 885-887 891>892 906-908 909-911 912-914 915-916 917-918 919-920 921-923 924-925 926-927 928-930 932-934 935>936,937 938-939 940-941 942-943 944-945 946-947 948-949 951-952 953-954 955-956 957-959 960-961 963-964 965-966 969-970 971-972 974-975 996-998 999>1000 1012>1013 5052>863 5222>864 5083>865 5122>866 5562>867 5263>5264>862';
const POR_DEX = new Map(E.filter(x => !x.n.startsWith('Mega ')).map(x => [x.d, x]));
const FASES = new Map(); // nº -> fases da família
FAMILIAS.split(' ').forEach(f => {
  const fases = f.includes('>') ? f.split('>').map(x => x.split(',').map(Number)) : (([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => [a + i]))(f.split('-').map(Number));
  fases.flat().forEach(d => FASES.set(d, fases));
});
// fases de um Pokémon; a Mega segue a base e a forma regional usa a mesma linha quando existe
function fasesDe(p) {
  let x = p.n.startsWith('Mega ') ? POR.get(p.n.slice(5).replace(/ [XYZ]$/, '')) || p : p;
  if (FASES.has(x.d)) return FASES.get(x.d).map(f => f.map(d => POR_DEX.get(d)).filter(Boolean)).filter(f => f.length);
  const base = x.d % 1000, prefixo = x.d - base;
  if (x.d >= 4000 && x.d < 6000 && FASES.has(base)) return FASES.get(base).map(f => f.map(d => POR_DEX.get(prefixo + d) || null).filter(Boolean)).filter(f => f.length);
  return [[x]];
}
// linha evolutiva clicável no alto da ficha; as megas entram como último passo
function blocoEvolucoes(p, shiny) {
  const fases = fasesDe(p);
  const nomes = new Set(fases.flat().map(f => f.n));
  const megas = E.filter(m => m.n.startsWith('Mega ') && nomes.has(m.n.slice(5).replace(/ [XYZ]$/, '')));
  const passos = [...fases.map((f, i) => [fases.length > 1 ? `Evo ${i + 1}` : 'Base', f]), ...(megas.length ? [['Mega', megas]] : [])];
  if (passos.length < 2 && passos[0][1].length < 2) return '';
  const item = x => `<button class="evo ${x === p ? 'on' : ''}" ${x === p ? 'aria-current="true"' : `data-p="${esc(x.n)}" data-s="${shiny ? 1 : 0}"`}>${spr(x, 's48', shiny && !!x.sh)}<span>${esc(x.n)}</span></button>`;
  return `<nav class="evolucoes" aria-label="Evoluções">${passos.map(([rotulo, lista]) => `<div class="passo"><small>${rotulo}</small><div class="opcoes">${lista.map(item).join('')}</div></div>`).join('<span class="seta" aria-hidden="true">›</span>')}</nav>`;
}
// quem derruba o alvo mais rápido (apanhar forte pesa contra)
function farmadores(alvo, semMega) {
  return E.filter(f => f.m.length && !ehLendario(f) && !(semMega && f.n.startsWith('Mega '))).map(f => {
    const leva = Math.max(...alvo.t.map(t => mult(t, f.t)));
    return { f, v: dano(f, alvo), leva, bate: Math.max(...[...new Set(f.m.map(g => g[4]))].map(t => mult(t, alvo.t))) };
  }).filter(a => a.v > 0).sort((a, b) => b.v * (b.leva > 1 ? 0.7 : 1) - a.v * (a.leva > 1 ? 0.7 : 1)).slice(0, 6);
}
let quemFarma = false, semMega = false;
function blocoQuemFarma(p) {
  if (!quemFarma) return '';
  const fases = fasesDe(p).flat().filter(x => +x.h && x.m.length && x.c !== 'boss' && x.c !== 'arena_mistica');
  const corpo = fases.map(alvo => {
    const lista = farmadores(alvo, semMega), topo = lista.length ? lista[0].v : 1;
    return `<div class="fase"><h4>${spr(alvo, 's32')} Para caçar <b>${esc(alvo.n)}</b> <span class="mut">${regiaoDe(alvo)} · nível ${(+alvo.h).toLocaleString('pt-BR')}</span></h4>
      <div class="cacas">${lista.map((a, i) => `<button class="caca${i ? '' : ' melhor'}" data-p="${esc(a.f.n)}" data-s="0">${spr(a.f, 's32')}<span class="quem"><b>${esc(a.f.n)}</b><span class="tipos">${icos(a.f)}</span></span>
        <span class="nv">${i + 1}º</span><span class="bt ${a.bate > 1 ? 'ok' : a.bate < 1 ? 'no' : 'mut'}">bate ${fmt(a.bate)}</span><span class="${a.leva < 1 ? 'ok' : a.leva > 1 ? 'no' : 'mut'}">leva ${fmt(a.leva)}</span>
        <span class="vel"><i style="--v:${Math.min(100, a.v / topo * 100)}%"></i></span></button>`).join('')}</div></div>`;
  }).join('');
  return `<div class="ficha-sec" id="quemfarma"><h3>Quem farma ${esc(p.n)}</h3>
    ${fases.length ? `${seg('farm.mega', semMega ? 'sem' : 'com', [['com', 'Com Mega'], ['sem', 'Sem Mega']])}${corpo}
    <p class="mut">Os que derrubam mais rápido pela força dos golpes e pelos tipos, sem lendários. Não conta nível, IV nem TM AoE.</p>` : '<p class="mut">Nenhuma fase dele aparece em caça: vem de chefe, da Arena Mística ou de evento.</p>'}</div>`;
}
function ficha(p) {
  const sh = verShiny && !!p.sh;
  const duelos = META.filter(m => m !== p).map(m => [m, duelo(p, m)]).sort((a, b) => b[1] - a[1]);
  const lado = (titulo, lista, cls) => `<div class="ficha-sec"><h3>${titulo}</h3><div class="minis">${lista.map(([m, v]) => mini(m, `<span class="valor ${cls}" title="Duelo estimado (50 = empate)">${Math.round(v)}</span>`)).join('') || '<p class="mut">Ninguém do meta.</p>'}</div></div>`;
  const grupos = {};
  for (const t of TIPOS) { const m = mult(t, p.t); if (m !== 1) (grupos[m] = grupos[m] || []).push(t); }
  const classe = m => m > 3 ? 'x55' : m > 1 ? 'x25' : m === 0 ? 'x0' : m > 0.2 ? 'x033' : 'x017';
  const linhas = sinal => Object.keys(grupos).map(Number).filter(m => sinal ? m > 1 : m < 1).sort((a, b) => b - a)
    .map(m => `<div class="fraq-linha ${classe(m)}"><b>${fmt(m)}</b><div>${grupos[m].map(chip).join('')}</div></div>`).join('') || '<p class="mut">Nenhum.</p>';
  const meus = [...new Set(p.m.map(g => g[4]))];
  // quanto ele bate: o melhor golpe dele contra cada tipo
  const bate = def => Math.max(...meus.map(a => mult(a, def)));
  const causa = {};
  if (meus.length) for (const t of TIPOS) { const m = bate([t]); if (m !== 1) (causa[m] = causa[m] || []).push(t); }
  const linhasBate = sinal => Object.keys(causa).map(Number).filter(m => sinal ? m > 1 : m < 1).sort((a, b) => b - a)
    .map(m => `<div class="fraq-linha ${classe(m)}"><b>${fmt(m)}</b><div>${causa[m].map(chip).join('')}</div></div>`).join('');
  // ×5,5 só existe contra dois tipos: lista as duplas que há no jogo
  const duplas = meus.length ? [...new Map(E.filter(x => x.t.length === 2 && bate(x.t) > 3).map(x => [[...x.t].sort().join(), x.t])).values()] : [];
  const linha55 = duplas.length ? `<div class="fraq-linha x55"><b>×5,5</b><div>${duplas.map(d => `<span class="dupla">${d.map(t => ico(t, 'g')).join('')}</span>`).join('')}</div></div>` : '';
  const rot = ['HP', 'Ataque', 'Defesa', 'Atq. Esp.', 'Def. Esp.', 'Veloc.'];
  const usos = [];
  DADOS.times.forEach(t => t.t.forEach((n, i) => { if (n === p.n) usos.push(t.x[i]); }));
  const golpes = [...p.m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return `<div class="ficha-topo t-${slug(p.t[0])}">${spr(p, 's128', sh)}
    <div class="stack" style="gap:8px"><span class="ficha-id">#${p.d} · ${alcance(p)}</span><h2 id="ficha-nome">${sh ? '✨ ' : ''}${esc(p.n)} ${sh ? letra(faixaDe(p, 'shiny')) : ''}${selo(p)}</h2><div class="tipos">${p.t.map(chip).join('')}</div>
      <div class="ficha-nota"><b class="num">${notaTxt(p, sh)}</b><span class="mut">${p.m.length ? '/100 contra o meta (estimativa)' : 'Sem golpes cadastrados, sem nota'}</span></div>
      ${!sh && p.m.length ? `<p class="mut">Só contra outros sem shiny: nota ${notaMeta(p).toFixed(0)} ${letra(faixaDe(p, 'normal'))}</p>` : ''}
      ${p.sh ? `<div class="seg"><button class="${sh ? '' : 'on'}" data-vershiny="0">Normal</button><button class="${sh ? 'on' : ''}" data-vershiny="1">✨ Shiny</button></div>` : '<p>' + SEM_SHINY + ' Este Pokémon não tem versão Shiny no jogo.</p>'}</div>
    <div class="ficha-acoes"><button class="btn${quemFarma ? ' pri' : ''}" data-quemfarma="1" aria-expanded="${quemFarma}">Quem farma ele</button>${botaoTime(p)}<button class="btn" data-fechar="1" aria-label="Fechar">×</button></div></div>
  ${blocoEvolucoes(p, sh)}
  ${blocoQuemFarma(p)}
  ${blocoDesempenho(p)}
  ${p.m.length ? `<div class="ficha-lados">${lado('Bom contra', duelos.filter(x => x[1] >= 50).slice(0, 8), 'ok')}${lado('Fraco contra', duelos.filter(x => x[1] < 50).slice(-8).reverse(), 'no')}</div>
  <p class="ficha-aviso mut">Duelo 1 contra 1 estimado com os Pokémon do top 100: 50 = empate, acima leva vantagem.${sh ? '' : ' Aqui os dois lados sem shiny.'}</p>` : ''}
  <div class="ficha-duo"><div class="ficha-sec"><h3>Toma mais de</h3><div class="fraq">${linhas(true)}</div><h3 class="sub">Resiste a</h3><div class="fraq">${linhas(false)}</div>
      <h3 class="sub">Bate mais forte em</h3><div class="fraq">${linha55 + linhasBate(true) || '<p class="mut">Nenhum.</p>'}</div>
      <h3 class="sub">Bate fraco em</h3><div class="fraq">${linhasBate(false) || '<p class="mut">Nenhum.</p>'}</div>
      <p class="mut">Vale o melhor golpe dele contra cada tipo.${duplas.length ? ' A linha ×5,5 mostra duplas de tipos.' : ''}</p></div>
    <div class="ficha-sec"><h3>Status base</h3>${sh ? '<p><b>✨ Shiny:</b> no jogo, todos os status valem ×3 em cima destes.</p>' : ''}${p.s.map((v, i) => `<div class="stat ${v >= 110 ? 'alto' : v < 60 ? 'baixo' : ''}" style="--v:${Math.min(100, v / 1.8)}%"><span>${rot[i]}</span><b>${v}</b><i></i></div>`).join('')}<p class="mut">Total ${bst(p)}</p>
      <h3 class="sub">Passiva</h3><p>${p.p ? `<b>${esc(p.p)}</b>: ${efeito(p.p) ? efeito(p.p)[3] : ''}` : 'Sem passiva'}</p>
      <h3 class="sub">No meta</h3><p>Usado em <b>${emTimes(p)}</b> das ${TIMES.length} equipes.${usos.length ? ` ${usos.filter(x => x[1]).length} de ${usos.length} são shiny.` : ''}${ALTO.has(p.n) ? ` De Diamante para cima: ${num(ALTO.get(p.n).pres)}% de presença e ${num(ALTO.get(p.n).win)}% de vitória nesta semana.` : ''}</p>
      <h3 class="sub">Como conseguir</h3><p>${esc(CAPTURA[p.c] || p.c.replace('_', ' '))}${p.h ? ` · hunt nível ${Number(p.h).toLocaleString('pt-BR')}` : ''}</p></div></div>
  ${rotaFarm(p)}
  <div class="ficha-sec">${golpes.length ? `<details><summary class="btn">Ver os ${golpes.length} golpes</summary><div class="wrap"><table class="tabela"><thead><tr><th>Golpe</th><th>Tipo</th><th class="dir">Poder</th><th class="dir">Recarga</th><th>Categoria</th></tr></thead><tbody>${golpes.map(g => `<tr><td>${esc(g[0])}</td><td>${ico(g[4])}</td><td class="dir">${g[1]}</td><td class="dir">${String(g[2]).replace('.', ',')} s</td><td>${g[3] === 'F' ? 'Físico' : 'Especial'}</td></tr>`).join('')}</tbody></table></div></details>` : '<p class="mut">Sem golpes cadastrados.</p>'}</div>`;
}

// ---------- avaliador: a pessoa cola a ficha ("Copiar p/ ChatGPT") e vê onde ela fica no meta ----------
// nascimento de referência para os dois lados da conta (suposição: um bom nascimento, sem Potência)
const REF = { iv: 24, q: 1.5, p: 1 };
const MEDIO = { iv: 16.5, q: 1.15, p: 1 };
const MAXIMO = { iv: 32, q: 1.8, p: 1 };
const POT = [1, 1, 1.05, 1.1, 1.25, 2];
const EXPQ = [0.95, 0.8, 0.8, 0.8, 0.8, 0.95]; // HP e SPD usam 0,95
const STATS = ['HP', 'Ataque', 'Defesa', 'Atq. Esp.', 'Def. Esp.', 'Veloc.'];
const POR_NOME = new Map(E.map(p => [semAcento(p.n), p]));
const EXEMPLO = `# Mega Garchomp — ficha do PokeIdle (exemplo inventado)

## O pokemon
- Espécie: Mega Garchomp (#445) — DRAGON/GROUND
- Shiny: sim
- Nível: 900
- Potência: P2
- Qualidade: 1.42
- IV somado: 120 de 192
- Nota da Calculadora: 6.20 de 10 (Poderoso)

## Stats
| Stat | Base da espécie | IV (1–32) | Stat atual |
|---|---|---|---|
| HP | 108 | 24 | 0 |
| ATK | 170 | 28 | 0 |
| DEF | 115 | 17 | 0 |
| SP.ATK | 120 | 12 | 0 |
| SP.DEF | 95 | 9 | 0 |
| SPD | 92 | 30 | 0 |

## TMs e Z-Move
- Z-Move: nenhum (sem TM elemental)
- TM AoE: não`;

const decimal = s => parseFloat(String(s).replace(',', '.'));
function lerFicha(t) {
  t = t.replace(/\*\*/g, '');
  const pega = re => (t.match(re) || [])[1];
  const nome = (pega(/Esp[eé]cie\s*:\s*([^\n(—]+)/i) || '').trim().replace(/^(✨\s*)?(Shiny\s+)?/i, '');
  const p = POR_NOME.get(semAcento(nome));
  const linhasTab = t.split('\n').filter(l => /^\s*\|/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
  const cab = linhasTab.find(c => c.some(x => /^IV\b/i.test(x))) || [];
  const colIv = cab.findIndex(x => /^IV\b/i.test(x)), colRef = cab.findIndex(x => /^Refino/i.test(x));
  const linhaDe = nomeStat => linhasTab.find(c => (c[0] || '').toUpperCase().replace(/[.\s]/g, '') === nomeStat) || [];
  const tabela = ['HP', 'ATK', 'DEF', 'SPATK', 'SPDEF', 'SPD'].map(linhaDe);
  const ivs = tabela.map(c => +c[colIv]);
  const ref = tabela.map(c => +c[colRef] || 0);
  const q = decimal(pega(/Qualidade\s*:\s*([\d.,]+)/i));
  const pot = +pega(/Pot[eê]ncia\s*:\s*P?\s*([1-5])/i);
  const nivel = +(pega(/N[ií]vel\s*:\s*([\d.,]+)/i) || '').replace(/[.,]/g, ''); // separador de milhar
  const faltam = [];
  if (!nome) faltam.push('espécie');
  if (ivs.some(v => !(v >= 1 && v <= 32))) faltam.push('IV dos 6 stats');
  if (!(q >= 0.8 && q <= 1.8)) faltam.push('qualidade');
  if (!pot) faltam.push('potência');
  if (!nivel) faltam.push('nível');
  const z = (pega(/Z-Move\s*:\s*([^\n]+)/i) || '').toUpperCase();
  return {
    nome, p, ivs, ref, q, pot, nivel, faltam,
    // categoria do Z-Move escolhida na ficha (sem ela, vale o maior ataque)
    aoe: /TM AoE\s*:\s*sim/i.test(t),
    zc: /Categoria\s*:\s*Especial/i.test(t) ? 'E' : /Categoria\s*:\s*F[ií]sico/i.test(t) ? 'F' : '',
    shiny: /Shiny\s*:\s*sim/i.test(t),
    nota: decimal(pega(/Nota[^:\n]*:\s*([\d.,]+)\s*de\s*10/i)),
    z: /^\s*NENHUM/.test(z) ? '' : TIPOS.find(x => z.includes(x)) || '',
  };
}
const lerFichas = texto => texto.split(/(?=^#[^\n#]*ficha do PokeIdle)/im).filter(t => /Esp[eé]cie\s*:/i.test(t)).slice(0, 10).map(lerFicha);

// força de um stat (sem o nível): (base + 2×IV) × qualidade^expoente × potência
const forcaStat = (p, i, n) => (p.s[i] + (n.r || 0) + 2 * n.iv) * Math.pow(n.q, EXPQ[i]) * POT[n.p];
// quanto de cada ataque a espécie usa (0 = só especial, 1 = só físico)
const fisico = p => { const soma = c => p.m.filter(g => g[3] === c).reduce((s, g) => s + g[1], 0); const f = soma('F'), e = soma('E'); return f + e ? f / (f + e) : 0.5; };
// pesos dos stats que a conta de luta enxerga
const pesos = p => { const f = fisico(p); return [0.34, 0.33 * f, 0.165, 0.33 * (1 - f), 0.165, 0]; };
const media = (p, n) => { const w = pesos(p); return w.reduce((s, x, i) => s + (x ? x * forcaStat(p, i, typeof n === 'function' ? n(i) : n) : 0), 0); };
// quanto um nascimento bate e aguenta em relação ao de referência
function fatoresDe(p, nasc) {
  const k = i => forcaStat(p, i, nasc(i)) / forcaStat(p, i, REF), f = fisico(p);
  return { atk: f * k(1) + (1 - f) * k(3), aguenta: k(0) * (k(2) + k(4)) / 2 };
}
// nascimento de um exemplar (ficha lida ou salvo), com o refino
const nascDe = x => i => ({ iv: x.ivs[i], q: x.q, p: x.pot, r: x.ref ? x.ref[i] : 0 });
const fatores = (p, x) => fatoresDe(p, nascDe(x));
// Z-Move vale 1800 de poder no PvP, recarga de 60 s
const comZcache = new Map();
function comZ(p, z, cat) {
  if (!z) return p;
  cat = cat || (p.s[1] >= p.s[3] ? 'F' : 'E');
  const chave = p.n + '#Z' + z + cat;
  if (!comZcache.has(chave)) comZcache.set(chave, { ...p, n: chave, m: [...p.m, ['Z-Move', 1800, 60, cat, z]] });
  return comZcache.get(chave);
}
// melhor duelo de alguém do time contra um Pokémon do meta, já com os dados do salvo
function dueloDoTime(p, m) {
  const meu = F.regua !== 'igual' && meuDe(p);
  if (!meu) return duelo(p, m, F.regua !== 'igual' && comum.has(p));
  const k = fatores(p, meu), sh = !comum.has(p), eu = comZ(p, meu.z, meu.zc);
  const x = dano(eu, m) * k.atk * (sh ? 1 : COMUM_BATE) * (p.a > 1 && m.a === 1 ? 1.08 : 1);
  const y = dano(m, eu) * (m.a > 1 && p.a === 1 ? 1.08 : 1) / (k.aguenta * (sh ? 1 : COMUM_AGUENTA));
  return x + y ? 100 * x / (x + y) : 50;
}
// põe um salvo no time (ou troca o mesmo Pokémon pelos dados dele)
function usarSalvo(x) {
  const p = POR.get(x.n);
  if (!time.includes(p) && !por(p)) return false;
  emUso[p.n] = x.id;
  if (x.shiny) comum.delete(p); else comum.add(p);
  salvar(); return true;
}
function blocoSalvos() {
  if (!salvos.length) return `<section class="card"><h3>Meus Pokémon salvos</h3><p class="mut">Nenhum ainda. No <button class="btn peq" data-aba="avaliador">Avaliador</button>, cole a ficha e clique em "Salvar este Pokémon". Aí a nota do time usa o IV, a qualidade e a potência dos seus.</p></section>`;
  return `<section class="card"><div class="row entre"><h3>Meus Pokémon salvos (${salvos.length})</h3><button class="btn pri" id="usar-salvos">Utilizar Pokémon salvos</button></div>
    <div class="salvos">${salvos.map((x, i) => { const p = POR.get(x.n), dentro = time.includes(p) && emUso[p.n] === x.id;
      return `<div class="salvo ${dentro ? 'on' : ''}">${mini(p, '', x.shiny)}<span class="mut">P${x.pot} · Q ${num3(x.q)} · IV ${x.ivs.reduce((a, b) => a + b)}${x.z ? ' · Z ' + nomeTipo(x.z) : ''}</span>
        <div class="row"><button class="btn peq" data-salvo="${i}" aria-pressed="${dentro}">${dentro ? '✓ No time' : 'Usar no time'}</button><button class="btn peq" data-esquece="${i}" aria-label="Apagar ${esc(p.n)} dos salvos">Apagar</button></div></div>`; }).join('')}</div>
    <p class="mut">Ficam guardados só neste navegador. A conta considera todos no mesmo nível.</p></section>`;
}
// nota de um exemplar contra o meta (mesma escala da nota do site: 50 = empate)
function notaExemplar(p, nasc, shiny, z, zc) {
  const b = fatoresDe(p, nasc);
  const lend = ehLendario(p) ? 4 : 1;
  const atk = b.atk * lend * (shiny ? 1 : COMUM_BATE);
  const aguenta = b.aguenta * lend * lend * (shiny ? 1 : COMUM_AGUENTA);
  const eu = comZ(p, z, zc);
  const duelos = META.map(m => {
    const x = dano(eu, m) * atk * (p.a > 1 && m.a === 1 ? 1.08 : 1);
    const y = dano(m, eu) * (m.a > 1 && p.a === 1 ? 1.08 : 1) / aguenta;
    return [m, x + y ? 100 * x / (x + y) : 50];
  });
  return { nota: duelos.reduce((s, [m, v]) => s + v * USO.get(m), 0) / SLOTS, duelos };
}
const usoDe = (p, shiny) => AGORA.uso[p.n + '|' + (shiny ? 1 : 0)] || 0;
const faixaReal = v => v ? FAIXAS_REAIS.find(([, min]) => v >= min)[0] : '';
const nivelPvp = n => n <= 150 ? n : Math.round(150 * Math.pow(n / 150, 0.45));
// formas Mega da mesma espécie
const megasDe = p => E.filter(m => m.n === 'Mega ' + p.n || m.n === `Mega ${p.n} X` || m.n === `Mega ${p.n} Y` || m.n === `Mega ${p.n} Z`);

// ---------- o que fazer com ele: caça, venda e descarte (regras da Wiki do jogo) ----------
// força de caça: dano por segundo dos golpes contra um alvo neutro, sem contar o nível
function forcaCaca(p, nasc, shiny, z, zc) {
  const golpes = comZ(p, z, zc).m;
  const dps = golpes.reduce((s, g) => s + forcaStat(p, g[3] === 'F' ? 1 : 3, nasc(g[3] === 'F' ? 1 : 3)) * (g[0] === 'Z-Move' ? 2800 : g[1]) / Math.max(g[2] || 10, 2) * (p.t.includes(g[4]) ? 1.5 : 1), 0);
  return dps * (shiny ? 3 : 1) * (ehLendario(p) ? 4 : 1);
}
let _caca;
const reguaCaca = () => _caca || (_caca = E.filter(p => p.m.length && !ehLendario(p)).map(p => forcaCaca(p, () => MEDIO, false, '')));
function destinos(x, p, notaPvp, uso, outra) {
  const dono = x.p; // o que a pessoa tem hoje (venda e descarte são sobre ele, não sobre a evolução simulada)
  const lend = ehLendario(dono), mega = ehMega(dono), refinado = x.ref.some(v => v), temNota = x.nota >= 0;
  const forte = Math.round(reguaCaca().filter(v => v < forcaCaca(p, nascDe(x), x.shiny, x.z, x.zc)).length / reguaCaca().length * 100);
  const teto = Math.min(99, forte); // "100%" incluiria ele mesmo

  const pvp = uso >= 2 && notaPvp >= 45 ? ['Use', 'bom', 'A espécie é usada no topo e o seu aguenta o meta.']
    : notaPvp >= 50 ? ['Vale testar', 'medio', 'Vai bem nos duelos, mas o topo usa pouco.']
    : uso >= 6 || notaPvp >= 40 ? ['Só se faltar opção', 'medio', 'Fica abaixo do empate contra o meta.']
    : ['Não use', 'ruim', 'Perde a maioria dos duelos do meta.'];

  const bate = `Bate mais forte que ${teto}% das espécies`;
  const farm = forte >= 80 && x.aoe ? ['Ótimo farmer', 'bom', `${bate} e tem TM AoE, que acerta em área na hunt.`]
    : forte >= 80 ? ['Bom farmer', 'bom', `${bate}. Com TM AoE rende muito mais.`]
    : forte >= 50 ? [x.aoe ? 'Bom farmer' : 'Farmer razoável', x.aoe ? 'bom' : 'medio', `${bate}${x.aoe ? ' e tem TM AoE' : '; sem TM AoE pega um alvo por vez'}.`]
    : ['Farmer fraco', 'ruim', `${bate}.`];

  const entra = x.shiny || x.pot === 5 || lend || (x.nivel >= 50 && x.nota >= 3.5);
  const moeda = x.shiny ? ' Shiny só se vende por Gemas.' : '';
  const falta = [x.nivel < 50 ? `nível 50 (está no ${x.nivel})` : '', !(x.nota >= 3.5) ? `nota 3,5 (${temNota ? 'está em ' + num(x.nota) : 'a ficha não trouxe'})` : ''].filter(Boolean).join(' e ');
  const venda = !entra ? ['Não entra no Mercado', 'ruim', `Falta ${falta}.`]
    : x.shiny || x.pot >= 4 || lend || x.nota >= 6 || usoDe(dono, x.shiny) >= 6 ? ['Vale anunciar', 'bom', `Tem o que o comprador procura.${moeda}`]
    : ['Pode anunciar', 'medio', `Entra no Mercado, mas a procura é incerta.${moeda}`];

  const motivos = [x.shiny && 'é Shiny', x.pot >= 4 && 'é P' + x.pot, lend && 'é lendário ou mítico', mega && 'é Mega', x.nivel > 100 && 'passou do nível 100', x.z && 'tem Z-Move', x.aoe && 'tem TM AoE', refinado && 'tem refino', x.nota >= 6 && 'tem nota alta'].filter(Boolean);
  const inicial = x.q === 1.6 && x.ivs.every(v => v === 27);
  const npc = dono.v && !mega ? Math.round(dono.v * (1 + Math.min(x.nivel, 100) / 50) * x.q * (x.shiny ? 10 : 1)) : 0;
  const vale = npc ? ` No NPC sai por cerca de ${npc.toLocaleString('pt-BR')} Coins (se foi capturado já como ${esc(dono.n)}).` : '';
  const fora = inicial ? ['Não jogue fora', 'bom', 'Parece o seu inicial (qualidade 1,6 e IV 27 em tudo).']
    : motivos.length ? ['Não jogue fora', 'bom', `Ele ${motivos.join(', ')}.`]
    : pvp[1] === 'bom' || farm[1] === 'bom' ? ['Guarde', 'bom', 'Ainda é útil para você.']
    : x.nota >= 3.5 ? ['Sacrifício', 'medio', `Mediano: rende Boost de XP no Sacrifício, se não vender.${vale}`]
    : ['Pode descartar', 'ruim', `NPC ou Oferenda.${vale}`];

  const resumo = pvp[1] === 'bom' ? ['Use no PvP', 'bom']
    : farm[1] === 'bom' ? ['Use para farmar', 'bom']
    : venda[0] === 'Vale anunciar' ? ['Venda no Mercado', 'medio']
    : fora[1] === 'bom' ? ['Guarde por enquanto', 'medio']
    : venda[1] === 'medio' ? ['Tente vender ou sacrifique', 'medio']
    : fora[0] === 'Sacrifício' ? ['Sacrifique', 'medio'] : ['Pode descartar', 'ruim'];
  return { resumo, cartas: [['PvP', pvp], [outra ? 'Farm (evoluído)' : 'Farm', farm], ['Venda', venda], ['Jogar fora?', fora]] };
}
function blocoExemplar(x, i) {
  if (x.nome && !x.p) return `<div class="card"><h3>${esc(x.nome)}</h3><p class="no">Não achei essa espécie na Pokedex do hub.</p></div>`;
  if (x.faltam.length) return `<div class="card"><h3>${esc(x.nome || 'Ficha ' + (i + 1))}</h3><p class="no">A ficha veio incompleta, falta: ${x.faltam.join(', ')}. Copie de novo pelo botão "Copiar p/ ChatGPT".</p></div>`;
  const p = POR.get(F.aval.como[i]) || x.p, outra = p !== x.p;
  if (!p.m.length) return `<div class="card"><h3>${esc(p.n)}</h3><p class="no">Sem golpes cadastrados, não dá para avaliar.</p></div>`;
  const shiny = x.shiny, seu = nascDe(x);
  const meu = notaExemplar(p, seu, shiny, x.z, x.zc);
  const med = notaExemplar(p, () => MEDIO, shiny, '').nota, max = notaExemplar(p, () => MAXIMO, shiny, '').nota;
  const vsMedio = Math.round((media(p, seu) / media(p, MEDIO) - 1) * 100);
  const uso = usoDe(p, shiny), antes = ANTES ? ANTES.uso[p.n + '|' + (shiny ? 1 : 0)] || 0 : 0;
  const usoShiny = !shiny && p.sh ? usoDe(p, true) : 0;
  const faixa = faixaReal(uso), alto = ALTO.get(p.n);
  const exemplar = x.pot >= 4 || vsMedio >= 30 ? 'um exemplar excelente' : vsMedio >= 15 ? 'um exemplar bom' : vsMedio >= -5 ? 'um exemplar comum' : 'um exemplar fraco';
  const d = destinos(x, p, meu.nota, uso, outra);
  const [titulo, cls] = d.resumo;
  const clsNota = meu.nota >= 45 ? 'bom' : meu.nota >= 40 ? 'medio' : 'ruim';
  const esp = uso ? `está em <b>${num(uso)}%</b> das equipes do topo (faixa ${faixa})`
    : usoShiny ? `só aparece no topo na versão Shiny (${num(usoShiny)}%), não na normal`
    : 'não aparece nas equipes do topo nesta coleta';
  const w = pesos(p);
  const dicas = [];
  if (bst(p) < 420) dicas.push('Parece uma forma que ainda evolui. Escreva o nome da evolução no campo abaixo para ver como fica.');
  megasDe(p).forEach(m => dicas.push(`Tem <b>${esc(m.n)}</b>: ${usoDe(m, shiny) ? num(usoDe(m, shiny)) + '% das equipes do topo' : 'pouco ou nada usada no topo'}. <button class="btn peq" data-como="${i}" data-para="${esc(m.n)}">Avaliar como ${esc(m.n)}</button>`));
  if (!shiny && p.sh) dicas.push('O topo é quase todo Shiny (status ×3). Contra eles, a versão normal sofre muito.');
  if (!x.z) dicas.push('Sem Z-Move. No PvP ele bate com 1800 de poder: vale aplicar se for usar este Pokémon.');
  if (x.nivel < 1000) dicas.push(`Subir de nível ajuda, com retorno menor acima de 150: cada vez que dobra, ele conta cerca de 37% a mais.`);
  const fraco = [1, 3, 0, 2, 4].filter(j => w[j] >= 0.16 && x.ivs[j] <= 10).map(j => `${STATS[j]} (${x.ivs[j]})`);
  if (fraco.length) dicas.push(`IV baixo em stat que importa: ${fraco.join(', ')}. IV não muda; se capturar outro melhor, troque.`);
  const duelos = meu.duelos.filter(d => d[0] !== p).sort((a, b) => b[1] - a[1]);
  const lado = (t, l, c) => `<div><h3>${t}</h3><div class="minis">${l.map(([m, v]) => mini(m, `<span class="valor ${c}">${Math.round(v)}</span>`)).join('') || '<p class="mut">Ninguém do meta.</p>'}</div></div>`;
  return `<article class="card exemplar">
    <div class="ex-topo t-${slug(p.t[0])}">${spr(p, 's96', shiny)}<div class="stack" style="gap:6px">
      <h2>${shiny ? '✨ ' : ''}${esc(p.n)}</h2><div class="tipos">${p.t.map(chip).join('')}</div>
      <p><span class="mut">O que eu faria:</span> <span class="veredito ${cls}">${titulo}</span></p>
      <p>A espécie ${esp}, e o seu é ${exemplar}.${outra ? ` <b>Simulando a evolução</b> do seu ${esc(x.p.n)}. <button class="btn peq" data-como="${i}" data-para="">Voltar</button>` : ''}</p></div>
      <div class="medidor ${clsNota}" style="--v:${meu.nota.toFixed(0)}" title="Nota de PvP estimada (50 = empate)"><b>${meu.nota.toFixed(0)}</b><span>de 100</span></div></div>
    <div class="destinos">${d.cartas.map(([nome, [rotulo, c, porque]]) => `<div class="destino ${c}"><span>${nome}</span><b>${rotulo}</b><p>${porque}</p></div>`).join('')}</div>
    <div class="stat-tiles">${[[x.nota >= 0 ? x.nota.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—', 'nota do jogo (0 a 10)'], [(vsMedio > 0 ? '+' : '') + vsMedio + '%', 'força contra uma captura média'], [med.toFixed(0) + ' → ' + max.toFixed(0), 'nota de um médio → nascimento máximo'], [nivelPvp(x.nivel), `nível que conta no PvP (é ${x.nivel.toLocaleString('pt-BR')})`]].map(([n, r]) => `<div class="stat-tile"><b>${n}</b><span>${r}</span></div>`).join('')}</div>
    <div class="ex-cols"><div><h3>Nascimento</h3><p>Qualidade <b>${num3(x.q)}</b> de 1,8 · Potência <b>P${x.pot}</b> · IV <b>${x.ivs.reduce((a, b) => a + b)}</b> de 192${x.z ? ' · Z-Move ' + nomeTipo(x.z) + (x.zc ? (x.zc === 'E' ? ' (especial)' : ' (físico)') : '') : ''}${x.ref.some(v => v) ? ' · Refino +' + x.ref.reduce((a, b) => a + b) : ''}</p>
        ${x.ivs.map((v, j) => `<div class="stat ${v >= 24 ? 'alto' : v <= 10 ? 'baixo' : ''}" style="--v:${v / 32 * 100}%"><span>${STATS[j]}${w[j] >= 0.16 ? ' ★' : ''}</span><b>${v}</b><i></i></div>`).join('')}
        <p class="mut">IV de cada stat (máximo 32). ★ = pesa na luta para esta espécie.</p></div>
      <div><h3>No meta</h3><p>${uso ? `Uso no topo: <b>${num(uso)}%</b> ${ANTES ? seta(uso, antes) : ''}` : 'Sem uso no topo nesta versão.'}</p>
        <p>${alto ? `De Diamante para cima: ${num(alto.pres)}% de presença e ${num(alto.win)}% de vitória (Shiny e normal juntos).` : 'Fora dos 100 mais usados de Diamante para cima.'}</p>
        ${DADOS.faixas ? `<p>Por elo: ${DADOS.faixas.faixas.map(x => `${curto(x.nome)} <b>${num(x.uso[p.n + '|' + (shiny ? 1 : 0)] || 0)}%</b>`).join(' · ')}</p>` : ''}
        <h3>O que fazer</h3>${dicas.length ? `<ul>${dicas.map(d => `<li>${d}</li>`).join('')}</ul>` : '<p>Está pronto: nada óbvio para melhorar.</p>'}
        <p><button class="btn pri" data-guarda="${i}" ${salvos.some(y => y.id === idSalvo(p, x)) ? 'disabled' : ''}>${salvos.some(y => y.id === idSalvo(p, x)) ? '✓ Salvo' : 'Salvar este Pokémon'}</button> <button class="btn" data-aba="time">Ir para Meu time</button></p></div></div>
    <div class="ex-cols">${lado('Bom contra', duelos.filter(d => d[1] >= 50).slice(0, 6), 'ok')}${lado('Fraco contra', duelos.filter(d => d[1] < 50).slice(-6).reverse(), 'no')}</div>
    <label class="row mut">Ainda vai evoluir? Avaliar o mesmo nascimento como <input class="input campo" list="especies" data-como-campo="${i}" placeholder="nome da evolução" autocomplete="off"></label>
  </article>`;
}
const num3 = x => x.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
function resultadoAval() {
  if (!F.aval.texto.trim()) return vazio('Cole a ficha acima e clique em Avaliar.');
  const fichas = lerFichas(F.aval.texto);
  if (!fichas.length) return vazio('Não reconheci a ficha. No jogo, abra o Pokémon e use o botão "Copiar p/ ChatGPT".');
  return fichas.map(blocoExemplar).join('');
}
function abaAvaliador() {
  return `<div class="card"><h2>Avaliar meu Pokémon</h2>
    <p class="mut">No jogo, abra o Pokémon (na Coleção, o botão "i"), clique em <b>Copiar p/ ChatGPT</b> e cole aqui. Eu digo se serve para PvP, para farmar, para vender ou se pode ir embora. Pode colar várias fichas, uma embaixo da outra. Nada é enviado: a conta roda no seu navegador.</p>
    <textarea id="fichatxt" class="input ficha-txt" rows="8" placeholder="Cole a ficha aqui" aria-label="Ficha do Pokémon">${esc(F.aval.texto)}</textarea>
    <div class="row"><button class="btn pri" id="avaliar">Avaliar</button><button class="btn" id="exemplo">Ver um exemplo</button>${F.aval.texto ? '<button class="btn" id="apagar">Limpar</button>' : ''}</div></div>
    <datalist id="especies">${E.map(p => `<option value="${esc(p.n)}">`).join('')}</datalist>
    <div id="avalres" class="stack">${F.aval.feito ? resultadoAval() : ''}</div>
    <p class="mut rodape">A nota é uma estimativa (50 = empate contra o top 100), comparando com adversários de bom nascimento (IV 24, qualidade 1,5, P1) no mesmo nível. O uso no topo é dado real do Tracker. Farm compara o dano dos golpes entre espécies, sem contar nível nem o tipo da hunt. Venda e descarte seguem a Wiki do jogo de 12/12/2026; preço, confira na Tabela de preços do Mercado.</p>`;
}

// ---------- navegação (hash), modais e desenho ----------
const ICONES = {
  pokemon: ['Pokémon', '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'],
  tiers: ['Tier list', '<path d="M4 6h16M4 12h11M4 18h6"/>'],
  meta: ['Meta', '<path d="M5 20v-8M12 20V4M19 20v-5"/>'],
  time: ['Meu time', '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7"/>'],
  avaliador: ['Avaliador', '<path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M8.5 14l2.5 2.5 4.5-5"/>'],
  passivas: ['Passivas', '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'],
};
const ABAS = { pokemon: abaPokemon, tiers: abaTiers, meta: abaMeta, time: abaTime, avaliador: abaAvaliador, passivas: abaPassivas };
let aba = 'pokemon', aberta = null, empilhada = false, verShiny = true;

function desenharAbas() {
  $('#abas').innerHTML = Object.entries(ICONES).map(([k, [n, d]]) =>
    `<button class="aba ${k === aba ? 'on' : ''}" data-aba="${k}" ${k === aba ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>${n}${k === 'time' ? `<span class="badge">${cheios().length}/5</span>` : ''}</button>`).join('');
}
function desenhar(topo) {
  desenharAbas();
  const ativo = document.activeElement;
  const foco = ativo && $('#m').contains(ativo) ? seletorDe(ativo) : null;
  const y = scrollY;
  $('#m').innerHTML = ABAS[aba]();
  scrollTo(0, topo ? 0 : y);
  if (foco) { const el = $('#m ' + foco); if (el) el.focus({ preventScroll: true }); }
  barraTime();
}
function seletorDe(el) {
  if (el.id) return '#' + el.id;
  const a = [...el.attributes].filter(x => x.name.startsWith('data-'));
  return a.length ? el.tagName.toLowerCase() + a.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join('') : null;
}
const resultado = () => { $('#res').innerHTML = aba === 'time' ? escolhaResultado() : galResultado(); };

const dlg = $('#ficha'), ajuda = $('#ajuda');
// o aviso não pode ficar dentro do modal quando o conteúdo dele é trocado ou fechado
const soltarAviso = () => document.body.appendChild($('#aviso'));
function mostrarFicha(p) {
  aberta = p;
  soltarAviso();
  dlg.innerHTML = ficha(p);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  document.body.classList.add('travado');
  dlg.focus();
}
const hist = (metodo, hash, estado) => { try { history[metodo](estado || null, '', '#' + hash); } catch (e) {} };
function abrirFicha(p) {
  quemFarma = false;
  // um clique dentro da ficha troca o conteúdo; Voltar continua fechando
  if (dlg.open) hist('replaceState', 'p=' + encodeURIComponent(p.n), history.state);
  else { hist('pushState', 'p=' + encodeURIComponent(p.n), { ficha: 1 }); empilhada = true; }
  mostrarFicha(p);
}
function soltarFicha() {
  aberta = null; empilhada = false;
  soltarAviso();
  if (dlg.open) dlg.close();
  document.body.classList.remove('travado');
}
function fecharFicha() {
  if (empilhada && history.state && history.state.ficha) { soltarFicha(); history.back(); }
  else { soltarFicha(); hist('replaceState', aba); }
}
function irPara(nova) {
  soltarFicha();
  if (nova !== aba) hist('pushState', nova);
  aba = nova; desenhar(true);
}
function lerHash() {
  const h = location.hash.slice(1);
  if (h.startsWith('p=')) {
    let p; try { p = POR.get(decodeURIComponent(h.slice(2))); } catch (e) {}
    if (p) { empilhada = !!(history.state && history.state.ficha); mostrarFicha(p); return; }
  }
  soltarFicha();
  const nova = ABAS[h] ? h : 'pokemon';
  if (nova !== aba) { aba = nova; desenhar(true); }
}
addEventListener('popstate', lerHash);
addEventListener('hashchange', lerHash);
dlg.addEventListener('cancel', e => { e.preventDefault(); fecharFicha(); });
dlg.addEventListener('close', () => { if (aberta) fecharFicha(); });

let relogio;
function aviso(html) {
  const t = $('#aviso');
  (dlg.open ? dlg : document.body).appendChild(t);
  t.innerHTML = html; t.hidden = false;
  clearTimeout(relogio);
  relogio = setTimeout(() => { t.hidden = true; }, 3500);
}
function mudouTime() {
  desenhar();
  if (aberta) { const y = dlg.scrollTop; soltarAviso(); dlg.innerHTML = ficha(aberta); dlg.scrollTop = y; }
}

// ---------- busca global com sugestões ----------
const busca = $('#busca'), sug = $('#sug');
let achados = [], sel = 0;
function procurar(texto) {
  const q = semAcento(texto.trim()).replace(/^#/, '');
  if (!q) return [];
  const peso = p => /^\d+$/.test(q) ? (String(p.d) === q ? 0 : 9)
    : semAcento(p.n) === q ? 0 : semAcento(p.n).startsWith(q) ? 1 : semAcento(p.n).includes(q) ? 2 : 9;
  return E.map(p => [p, peso(p)]).filter(x => x[1] < 9)
    .sort((a, b) => a[1] - b[1] || emTimes(b[0]) - emTimes(a[0]) || a[0].d - b[0].d || a[0].n.length - b[0].n.length).slice(0, 8).map(x => x[0]);
}
function sugerir() {
  if (!busca.value.trim()) { sug.hidden = true; return; }
  sug.innerHTML = achados.map((p, i) => `<button role="option" aria-selected="${i === sel}" class="mini ${i === sel ? 'sel' : ''}" data-sug="${esc(p.n)}">${spr(p, 's32')}<span class="quem"><b>${esc(p.n)}</b><span class="tipos">${icos(p)}</span></span><span class="valor mut">#${p.d}</span></button>`).join('')
    || '<p class="mut">Nada com esse nome.</p>';
  sug.hidden = false;
}
function escolherSugestao(p) {
  verShiny = true;
  sug.hidden = true; busca.value = ''; busca.blur();
  const g = $('#galq');
  F.gal.q = ''; if (g) { g.value = ''; resultado(); }
  abrirFicha(p);
}
busca.addEventListener('input', () => {
  achados = procurar(busca.value); sel = 0; sugerir();
  // o mesmo valor filtra a galeria
  if (aba === 'pokemon') { F.gal.q = busca.value.trim(); F.gal.n = 60; $('#galq').value = busca.value; resultado(); }
});
busca.addEventListener('focus', () => { achados = procurar(busca.value); sel = 0; sugerir(); });
busca.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (achados.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + achados.length) % achados.length; sugerir(); }
  } else if (e.key === 'Enter' && achados[sel]) { e.preventDefault(); escolherSugestao(achados[sel]); }
  else if (e.key === 'Escape') { e.preventDefault(); sug.hidden = true; busca.blur(); }
});
document.addEventListener('keydown', e => {
  if (e.key === '/' && !dlg.open && !ajuda.open && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); busca.focus(); }
});

// ---------- cliques e mudanças ----------
document.addEventListener('click', e => {
  if (!e.target.closest('.busca-caixa')) sug.hidden = true;
  if (e.target === dlg) return fecharFicha();
  if (e.target === ajuda) return ajuda.close();
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;
  if (d.sug !== undefined) escolherSugestao(POR.get(d.sug));
  else if (d.aba) irPara(d.aba);
  else if (d.p !== undefined) { verShiny = d.s !== '0'; abrirFicha(POR.get(d.p)); }
  else if (d.fechar) fecharFicha();
  else if (el.id === 'abre-ajuda') { $('#ajuda-texto').innerHTML = textoComo(); ajuda.showModal(); }
  else if (el.id === 'fecha-ajuda') ajuda.close();
  else if (d.tipo) {
    const l = F[d.tela].tipos, i = l.indexOf(d.tipo);
    if (i >= 0) l.splice(i, 1); else { l.push(d.tipo); if (d.tela !== 'sort' && l.length > 2) l.shift(); }
    if (F[d.tela].n) F[d.tela].n = d.tela === 'gal' ? 60 : 40;
    desenhar();
  }
  else if (d.seg) { const [a, k] = d.seg.split('.'); if (a === 'farm') { semMega = d.v === 'sem'; const y = dlg.scrollTop; dlg.innerHTML = ficha(aberta); dlg.scrollTop = y; return; } if (a === 'regua') F.regua = d.v; else F[a][k] = d.v; desenhar(); }
  else if (el.id === 'ver100') { F.meta.todos100 = !F.meta.todos100; desenhar(); }
  else if (el.id === 'sortear') {
    const novo = sortearTime();
    emUso = {}; time = novo.slice(); comum = new Set(novo.filter(p => F.sort.shiny === 'nao' || !p.sh));
    // contra shiny, time sem shiny dá quase zero: compara em pé de igualdade
    F.regua = F.sort.shiny === 'nao' ? 'igual' : 'meta';
    salvar(); desenhar();
    $('.tabuleiro').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  else if (d.limpa) { const f = F[d.limpa]; f.tipos = []; f.papel = ''; if (d.limpa !== 'tier') f.q = ''; if (d.limpa !== 'time') f.lend = false; if (d.limpa === 'tier') f.passiva = false; if (d.limpa === 'gal') { f.passiva = f.mega = false; busca.value = ''; } desenhar(); }
  else if (d.menu) { F[d.menu].menu = !F[d.menu].menu; desenhar(); }
  else if (d.tirafiltro) {
    const [tela, chave, tipo] = d.tirafiltro.split(':'), f = F[tela];
    if (chave === 'tipo') f.tipos = f.tipos.filter(t => t !== tipo); else f[chave] = chave === 'papel' ? '' : false;
    desenhar();
  }
  else if (d.mais) { F[d.mais].n += d.mais === 'gal' ? 60 : d.mais === 'time' ? 40 : 20; desenhar(); }
  else if (d.abre) { F.tier.abertos[d.abre] = true; desenhar(); }
  else if (d.vergaleria !== undefined) { Object.assign(F.gal, novoFiltro(), { tipos: d.vergaleria ? [d.vergaleria] : F.tier.tipos.slice(), passiva: F.tier.passiva, mega: false, n: 60 }); irPara('pokemon'); }
  else if (d.verpassiva) { F.passivas.abertas[d.verpassiva] = !F.passivas.abertas[d.verpassiva]; desenhar(); }
  else if (d.guarda !== undefined) {
    const x = lerFichas(F.aval.texto)[+d.guarda], p = POR.get(F.aval.como[d.guarda]) || x.p;
    salvos.push({ id: idSalvo(p, x), n: p.n, ivs: x.ivs, q: x.q, pot: x.pot, shiny: x.shiny && !!p.sh, z: x.z, zc: x.zc, ref: x.ref }); guardarSalvos(); desenhar();
    aviso(`${esc(p.n)} salvo (${salvos.length}). <button class="btn peq" data-aba="time">Ver meu time</button>`);
  }
  else if (d.salvo !== undefined) {
    const x = salvos[+d.salvo], p = POR.get(x.n);
    if (time.includes(p) && emUso[p.n] === x.id) { time[time.indexOf(p)] = null; salvar(); desenhar(); }
    else if (usarSalvo(x)) desenhar();
    else aviso('Time cheio: remova alguém.');
  }
  else if (d.esquece !== undefined) { const x = salvos[+d.esquece]; salvos.splice(+d.esquece, 1); if (emUso[x.n] === x.id) delete emUso[x.n]; guardarSalvos(); desenhar(); }
  else if (el.id === 'usar-salvos') {
    if (cheios().length && !confirm('Substituir o seu time pelos salvos?')) return;
    // um por espécie; com mais de 5, entram os de melhor nota
    const nota = x => notaExemplar(POR.get(x.n), nascDe(x), x.shiny, x.z, x.zc).nota;
    const vistos = new Set(), melhores = salvos.map(x => [x, nota(x)]).sort((a, b) => b[1] - a[1]).map(a => a[0]).filter(x => !vistos.has(x.n) && vistos.add(x.n)).slice(0, 5);
    time = []; emUso = {}; comum = new Set(); F.regua = 'meta'; melhores.forEach(usarSalvo); salvar(); desenhar();
    aviso(`${melhores.length} salvos no time.${melhores.length < 5 ? ` Faltam ${5 - melhores.length} para a nota.` : ''}`);
  }
  else if (el.id === 'avaliar') { F.aval.feito = true; F.aval.como = {}; guardarFicha(); desenhar(); }
  else if (el.id === 'exemplo') { Object.assign(F.aval, { texto: EXEMPLO, feito: true, como: {} }); desenhar(); }
  else if (el.id === 'apagar') { Object.assign(F.aval, { texto: '', feito: false, como: {} }); guardarFicha(); desenhar(); }
  else if (d.como !== undefined) { F.aval.como[d.como] = d.para; desenhar(); }
  else if (el.id === 'vertodos') { F.meta.todos = !F.meta.todos; desenhar(); }
  else if (d.escolhe) {
    const p = POR.get(d.escolhe), i = time.indexOf(p);
    if (i >= 0) { time[i] = null; salvar(); desenharMantendo(el); }
    else if (por(p)) desenharMantendo(el);
    else aviso('Time cheio: remova alguém.');
  }
  else if (d.poe) { if (por(POR.get(d.poe))) { mudouTime(); aviso(`Adicionado (${cheios().length}/5). <button class="btn peq" data-aba="time">Ver meu time</button>`); } }
  else if (d.tira !== undefined) { time[+d.tira] = null; salvar(); desenhar(); }
  else if (d.usa !== undefined) {
    if (cheios().length && !confirm('Substituir o seu time por essa equipe?')) return;
    emUso = {}; time = TIMES[+d.usa].slice(); comum = new Set(COMUNS_META[+d.usa]); salvar(); irPara('time');
  }
  else if (el.id === 'limpar') { if (confirm('Limpar o time?')) { time = []; salvar(); desenhar(); } }
  else if (d.escolher) $('#escolher').scrollIntoView({ behavior: 'smooth' });
  else if (d.topo) scrollTo({ top: 0, behavior: 'smooth' });
  else if (d.aplica !== undefined) { const novo = POR.get(d.novo); if (entraNormal(novo, time[+d.aplica])) comum.add(novo); else comum.delete(novo); time[+d.aplica] = novo; salvar(); desenhar(); }
  else if (d.shiny !== undefined) { const q = time[+d.shiny]; if (!comum.delete(q)) comum.add(q); salvar(); desenhar(); }
  else if (d.quemfarma) { quemFarma = !quemFarma; soltarAviso(); dlg.innerHTML = ficha(aberta); if (quemFarma) $('#quemfarma').scrollIntoView({ block: 'start' }); }
  else if (d.regiao) { regiaoFarm = d.regiao; const y = dlg.scrollTop; soltarAviso(); dlg.innerHTML = ficha(aberta); dlg.scrollTop = y; }
  else if (d.vershiny !== undefined) { verShiny = d.vershiny === '1'; const y = dlg.scrollTop; soltarAviso(); dlg.innerHTML = ficha(aberta); dlg.scrollTop = y; }
  else if (el.id === 'trocas') {
    el.textContent = 'Calculando…'; el.disabled = true;
    setTimeout(() => { avaliacao().trocas = calcularTrocas(); if (aba === 'time') desenhar(); }, 30);
  }
});
// mantém o cartão clicado no mesmo lugar da tela quando o topo muda de altura
function desenharMantendo(el) {
  const s = seletorDe(el), antes = el.getBoundingClientRect().top;
  desenhar();
  const novo = $('#m ' + s);
  if (novo) { scrollBy(0, novo.getBoundingClientRect().top - antes); novo.focus({ preventScroll: true }); barraTime(); }
}
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'fichatxt') { F.aval.texto = el.value; F.aval.feito = false; guardarFicha(); $('#avalres').innerHTML = ''; }
  else if (el.id === 'galq') { F.gal.q = el.value.trim(); F.gal.n = 60; busca.value = el.value; resultado(); }
  else if (el.id === 'timeq') { F.time.q = el.value.trim(); F.time.n = 40; resultado(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.comoCampo !== undefined) { const p = POR_NOME.get(semAcento(el.value.trim())); if (p) { F.aval.como[el.dataset.comoCampo] = p.n; desenhar(); } }
  else if (el.id === 'ordem') { F.gal.ordem = el.value; F.gal.n = 60; resultado(); }
  else if (el.dataset.marca) { const [a, k] = el.dataset.marca.split('.'); F[a][k] = el.checked; desenhar(); }
});
addEventListener('scroll', verBarra, { passive: true });
desenharAbas();
$('#m').innerHTML = ABAS[aba]();
lerHash();
