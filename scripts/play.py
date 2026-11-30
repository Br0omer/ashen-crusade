"""Serve a prototype from this checkout and open it in the default browser."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import webbrowser

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("prototype", nargs="?", default="combat-integration")
parser.add_argument("--no-open", action="store_true")
args = parser.parse_args()
if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", args.prototype):
    parser.error("Укажи имя каталога из prototypes/.")
route = f"prototypes/{args.prototype}/"
if not (root / route / "index.html").is_file():
    parser.error(f"В этой рабочей папке отсутствует {route}index.html")

handler = partial(SimpleHTTPRequestHandler, directory=str(root))
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
    url = f"http://127.0.0.1:{server.server_port}/{route}"
    print(f"{root}\n{url}\nCtrl+C — остановить сервер", flush=True)
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
