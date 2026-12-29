# Guarda em dados/fotos/ as fotos do repositório PokeAPI/sprites usadas pelo hub (só o que falta).
# Assim o site não depende de servidor de terceiros para mostrar as imagens.
import json, pathlib, shutil, subprocess, tempfile

raiz = pathlib.Path(__file__).resolve().parent.parent
destino = raiz / "dados/fotos"


def baixar():
    fotos = json.loads((raiz / "dados/sprites.json").read_text(encoding="utf-8"))
    quer = set()
    for url in fotos.values():
        if "/sprites/pokemon/" in url:
            nome = url.split("/sprites/pokemon/")[-1]
            quer |= {nome, "shiny/" + nome}
    falta = sorted(n for n in quer if not (destino / "pokemon" / n).exists())
    if not falta:
        return
    with tempfile.TemporaryDirectory() as tmp:
        def git(*args, entrada=None):
            subprocess.run(["git", "-C", tmp, *args], input=entrada, text=True, check=True, capture_output=True)
        subprocess.run(["git", "clone", "--depth", "1", "--filter=blob:none", "--no-checkout",
                        "https://github.com/PokeAPI/sprites.git", tmp], check=True, capture_output=True)
        git("sparse-checkout", "set", "--no-cone", "--stdin",
            entrada="".join(f"/sprites/pokemon/{n}\n" for n in falta))
        git("checkout")
        copiadas = 0
        for n in falta:
            origem = pathlib.Path(tmp, "sprites/pokemon", n)
            if origem.is_file() and not origem.is_symlink() and origem.read_bytes()[:4] == b"\x89PNG":
                (destino / "pokemon" / n).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(origem, destino / "pokemon" / n)
                copiadas += 1
    print(f"fotos: {copiadas} baixadas, {len(falta) - copiadas} não existem na origem")


if __name__ == "__main__":
    baixar()
