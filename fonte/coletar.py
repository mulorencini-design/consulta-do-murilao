# Atualiza os dados do hub a partir do Tracker oficial e público (pokeidle.io/tracker).
# Só lê páginas de estatística, sem login: não entra no jogo nem no Mercado.
# Grava dados/times-top100.json, meta.json, historico.json e faixas.json (os 2000 primeiros, ~25 min no total). Uso: python3 fonte/coletar.py
import csv, json, pathlib, sys, time, datetime, urllib.parse, urllib.request

raiz = pathlib.Path(__file__).resolve().parent.parent
PAUSA = 0.5  # segundos entre pedidos, para não pesar no servidor
ESPECIES = {r["especie"] for r in csv.DictReader(open(raiz / "dados/pokedex.csv", encoding="utf-8-sig"))}
desconhecidas = set()
_partidas = {}  # nick -> time da última partida (evita pedir duas vezes)
# faixas de posição do ranking semanal: até 500 são os elos do jogo, dali para baixo é Diamante
FAIXAS = [("challenger", "Challenger", 1, 100), ("graomestre", "Grão Mestre", 101, 250), ("mestre", "Mestre", 251, 500),
          ("diamante1", "Diamante (até 1000)", 501, 1000), ("diamante2", "Diamante (até 2000)", 1001, 2000)]


def api(rota, **params):
    url = f"https://pokeidle.io/tracker/api/{rota}?{urllib.parse.urlencode(params)}"
    pedido = urllib.request.Request(url, headers={"User-Agent": "hub-consulta/1.0", "accept": "application/json"})
    for tentativa in range(3):
        try:
            time.sleep(PAUSA)
            with urllib.request.urlopen(pedido, timeout=30) as r:
                return json.load(r)
        except Exception as erro:
            if tentativa == 2:
                raise RuntimeError(f"falhou {url}: {erro}")
            time.sleep(5)


def time_de(nick, temporada):
    """Time de 5 da última partida do jogador na temporada, ou None."""
    chave = (nick, temporada)
    if chave not in _partidas:
        partidas = api("partidas", nick=nick, temporada=temporada).get("partidas") or []
        pks = partidas[0]["eu"]["pks"] if partidas else []
        fora = {p["nome"] for p in pks} - ESPECIES
        desconhecidas.update(fora)
        _partidas[chave] = None if len(pks) != 5 or fora else [{"nome": p["nome"], "shiny": bool(p.get("shiny"))} for p in pks]
    return _partidas[chave]


def por_faixa(temporada):
    """Uso por faixa de posição, até o 2000º. Só guarda somas: nenhum nick vai para o arquivo."""
    nicks = []
    for pagina in range(FAIXAS[-1][3] // 100):
        nicks += [(l["posicao"], l["nick"]) for l in api("ladder", pagina=pagina, limite=100, temporada=temporada)["linhas"]]
    times, falhas = [], 0
    for pos, nick in nicks:
        try:
            t = time_de(nick, temporada)
        except RuntimeError:
            falhas += 1
            if falhas > 100:
                raise
            continue
        if t:
            times.append((pos, t))
    saida = []
    for ident, nome, de, ate in FAIXAS:
        dentro = [{"time": t} for pos, t in times if de <= pos <= ate]
        if not dentro:
            continue
        vagas = [c for t in dentro for c in t["time"]]
        saida.append({"id": ident, "nome": nome, "de": de, "ate": ate, "times": len(dentro),
                      "mega": round(sum(c["nome"].startswith("Mega ") for c in vagas) / len(vagas) * 100, 1),
                      "shiny": round(sum(c["shiny"] for c in vagas) / len(vagas) * 100, 1),
                      "uso": {k: v for k, v in uso(dentro).items() if v >= 0.4}})
    return saida, len(times), falhas


def grava(nome, obj):
    (raiz / "dados" / nome).write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")


def grava_faixas(temporada, hoje):
    faixas, total, falhas = por_faixa(temporada)
    arq = raiz / "dados/faixas.json"
    velho = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else None
    if total < 600:
        print(f"só {total} times entre os 2000: faixas anteriores mantidas")
        return
    # a seta compara com a coleta anterior, de outro dia
    antes = velho and ({"data": velho["data"], "uso": {f["id"]: f["uso"] for f in velho["faixas"]}}
                       if velho["data"] != hoje else velho.get("antes"))
    grava("faixas.json", {"data": hoje, "temporada": temporada, "faixas": faixas, "antes": antes})
    print(f"faixas: {total} times até o {FAIXAS[-1][3]}º, {falhas} falhas")


def times_de(temporada, mes=None):
    """Time da última partida de cada um dos 100 primeiros da semana (e do mês, se pedido)."""
    jogadores = {}
    for l in api("ladder", pagina=0, limite=100, temporada=temporada)["linhas"]:
        jogadores[l["nick"]] = {"semanal": l["posicao"], "mensal": None}
    if mes is not None:
        for l in api("mensal", mes=mes)["linhas"][:100]:
            jogadores.setdefault(l["nick"], {"semanal": None, "mensal": None})["mensal"] = l["posicao"]
    saida = []
    for nick, pos in jogadores.items():
        time_ = time_de(nick, temporada)
        if not time_:
            continue
        saida.append({**pos, "time": time_})
    return saida


def uso(times):
    """Em quantas equipes cada (espécie, versão) aparece, em %."""
    conta = {}
    for t in times:
        for chave in {f'{c["nome"]}|{int(c["shiny"])}' for c in t["time"]}:
            conta[chave] = conta.get(chave, 0) + 1
    return {k: round(v / len(times) * 100, 1) for k, v in conta.items()}


def meta_alto(temporada):
    """Presença e vitória por espécie nas partidas de Diamante para cima."""
    m = api("meta", ordem="uso", limite=100, faixa="alto", temporada=temporada)
    return {"temporada": m["temporada"], "amostra": m["amostra"],
            "linhas": [[x["nome"], round(x["partidas"] / m["amostra"] * 100, 2), round(x["winrate"] * 100, 1)]
                       for x in m["linhas"]]}


def main():
    atual = api("ladder", pagina=0, limite=1)["temporada"]
    anterior = (datetime.date.fromisoformat(atual) - datetime.timedelta(days=7)).isoformat()
    hoje = datetime.date.today().isoformat()

    times = times_de(atual, mes="")
    if len(times) < 60:
        # virada de temporada: quase ninguém jogou ainda, fica a coleta anterior
        print(f"só {len(times)} times na temporada {atual}; nada foi gravado")
        sys.exit(0)
    meta = {"alto": meta_alto(atual), "alto_antes": meta_alto(anterior)}
    assert meta["alto"]["linhas"], "meta vazio"

    arq_hist = raiz / "dados/historico.json"
    hist = json.loads(arq_hist.read_text(encoding="utf-8")) if arq_hist.exists() else []
    if not hist:
        antes = times_de(anterior)
        if antes:
            hist = [{"data": anterior, "times": len(antes), "uso": uso(antes)}]
    hist = [h for h in hist if h["data"] != hoje] + [{"data": hoje, "times": len(times), "uso": uso(times)}]

    grava("times-top100.json", {"coletado": hoje, "temporada": atual,
                                "fonte": "Tracker oficial: time da última partida dos top 100 da semana e do mês",
                                "times": times})
    grava("meta.json", meta)
    grava("historico.json", hist[-60:])
    print(f"temporada {atual}: {len(times)} times, meta alto com {meta['alto']['amostra']} aparições")
    grava_faixas(atual, hoje)  # o mais demorado (uns 20 min): depois do resto já gravado
    if desconhecidas:
        print("ATENÇÃO, fora da Pokedex (baixar dados/pokedex.csv novo):", sorted(desconhecidas))


if __name__ == "__main__":
    main()
