# Gera o index.html do hub a partir de dados/ (pokedex.csv, times-top100.json, sprites.json)
# e do visual em docs/design.css + fonte/extra.css.
# Uso: python3 fonte/gerar.py   (rode de qualquer pasta)
import csv, json, pathlib, runpy

raiz = pathlib.Path(__file__).resolve().parent.parent
especies = {}
for r in csv.DictReader(open(raiz / "dados/pokedex.csv", encoding="utf-8-sig")):
    nome = r["especie"]
    p = especies.get(nome)
    if p is None:
        p = especies[nome] = {
            "d": int(r["dex"]), "n": nome,
            "t": [t for t in (r["tipo1"], r["tipo2"]) if t],
            "s": [int(r[k] or 0) for k in ("hp", "atk", "def", "spatk", "spdef", "spd")],
            "a": int(r["alcance_pvp_casas"] or 1),
            "p": r["passiva_pvp"], "c": r["como_captura"],
            "h": r["nivel_hunt"], "v": int(r["preco_npc"] or 0), "m": [],
            # tem Shiny no jogo quando a Pokedex traz chance de shiny (Outland, lendários e bosses não trazem)
            "sh": int(any(r[k] for k in r if k.startswith("shiny_"))),
        }
    if r["golpe"] and float(r["poder"] or 0) > 0:
        p["m"].append([r["golpe"], int(float(r["poder"])), float(r["cooldown_s"] or 0),
                       r["categoria"], r["tipo_golpe"]])

# Mega segue a espécie base (a mega herda o shiny de quem evoluiu)
for nome, p in especies.items():
    if p["c"] == "mega":
        base = nome.split(" ", 1)[1]
        base = base[:-2] if base[-2:] in (" X", " Y", " Z") else base
        p["sh"] = especies[base]["sh"] if base in especies else 0

times = json.load(open(raiz / "dados/times-top100.json", encoding="utf-8"))
faltando = {c["nome"] for t in times["times"] for c in t["time"]} - set(especies)
assert not faltando, f"especies do ranking fora da Pokedex: {faltando}"

sem = {c["nome"] for t in times["times"] for c in t["time"] if c["shiny"] and not especies[c["nome"]]["sh"]}
# se alguém jogou com o Shiny, ele existe: vale o que o jogo mostrou
for nome in sem:
    especies[nome]["sh"] = 1
    print("ATENÇÃO: Shiny visto em partida, mas a Pokedex não traz:", nome)

sprites = json.load(open(raiz / "dados/sprites.json", encoding="utf-8"))
runpy.run_path(str(raiz / "fonte/fotos.py"))["baixar"]()
for nome, p in especies.items():
    # foto guardada no próprio site (fonte/fotos.py); sem cópia, usa o endereço de origem
    url = sprites.get(nome, "")
    local = "dados/fotos/pokemon/" + url.split("/sprites/pokemon/")[-1]
    p["i"] = local if url and (raiz / local).is_file() else url

dados = {"coletado": times["coletado"], "especies": list(especies.values()),
         "times": [{"s": t["semanal"], "m": t["mensal"], "t": [c["nome"] for c in t["time"]],
                    "x": [[0, int(bool(c["shiny"]))] for c in t["time"]]}
                   for t in times["times"]],
         "meta": json.load(open(raiz / "dados/meta.json", encoding="utf-8")),
         "historico": json.load(open(raiz / "dados/historico.json", encoding="utf-8")),
         "faixas": json.loads((raiz / "dados/faixas.json").read_text(encoding="utf-8")) if (raiz / "dados/faixas.json").exists() else None,
         "desempenho": json.loads((raiz / "dados/desempenho.json").read_text(encoding="utf-8")) if (raiz / "dados/desempenho.json").exists() else None}
js = json.dumps(dados, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
html = (raiz / "fonte/modelo.html").read_text(encoding="utf-8")
css = "".join((raiz / a).read_text(encoding="utf-8") for a in ("docs/design.css", "fonte/extra.css"))
html = html.replace("/*__CSS__*/", css).replace("/*__DADOS__*/null", js).replace(
    "/*__APP__*/", (raiz / "fonte/app.js").read_text(encoding="utf-8"))
(raiz / "index.html").write_text(html, encoding="utf-8")
print(len(especies), "especies,", len(dados["times"]), "times,",
      round(len(html.encode()) / 1e6, 2), "MB")

# versão para hospedar: um arquivo só, com os ícones de tipo embutidos
import base64
icones = {a.stem: "data:image/svg+xml;base64," + base64.b64encode(a.read_bytes()).decode()
          for a in sorted((raiz / "assets/tipos").glob("*.svg"))}
alvo = "const urlTipo = t => `assets/tipos/${slug(t)}.svg`;"
assert alvo in html
(raiz / "publicar").mkdir(exist_ok=True)
(raiz / "publicar/index.html").write_text(html.replace(
    alvo, f"const ICONES_TIPO = {json.dumps(icones)};\nconst urlTipo = t => ICONES_TIPO[slug(t)];"), encoding="utf-8")
