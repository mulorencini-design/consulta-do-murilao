# Atualiza os dados do hub a partir do Tracker oficial e público (pokeidle.io/tracker).
# Só lê páginas de estatística, sem login: não entra no jogo nem no Mercado.
# Grava dados/times-top100.json, dados/meta.json e dados/historico.json. Uso: python3 fonte/coletar.py
import csv, json, pathlib, sys, time, datetime, urllib.parse, urllib.request

raiz = pathlib.Path(__file__).resolve().parent.parent
PAUSA = 0.5  # segundos entre pedidos, para não pesar no servidor
ESPECIES = {r["especie"] for r in csv.DictReader(open(raiz / "dados/pokedex.csv", encoding="utf-8-sig"))}
desconhecidas = set()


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
        partidas = api("partidas", nick=nick, temporada=temporada).get("partidas") or []
        if not partidas:
            continue
        pks = partidas[0]["eu"]["pks"]
        fora = {p["nome"] for p in pks} - ESPECIES
        desconhecidas.update(fora)
        if len(pks) != 5 or fora:
            continue
        saida.append({**pos, "time": [{"nome": p["nome"], "shiny": bool(p.get("shiny"))} for p in pks]})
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

    def grava(nome, obj):
        (raiz / "dados" / nome).write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")

    grava("times-top100.json", {"coletado": hoje, "temporada": atual,
                                "fonte": "Tracker oficial: time da última partida dos top 100 da semana e do mês",
                                "times": times})
    grava("meta.json", meta)
    grava("historico.json", hist[-60:])
    print(f"temporada {atual}: {len(times)} times, meta alto com {meta['alto']['amostra']} aparições")
    if desconhecidas:
        print("ATENÇÃO, fora da Pokedex (baixar dados/pokedex.csv novo):", sorted(desconhecidas))


if __name__ == "__main__":
    main()
