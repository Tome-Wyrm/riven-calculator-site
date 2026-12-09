"""Serve the site from the repo root for local viewing (npm run serve).

`python -m http.server` keeps only 5 waiting connections. A browser asks for the site's ~70
modules in parallel, and through a proxy such as `tailscale serve` the overflow comes back as
502s, so one missing module stops the whole page. This server keeps a long queue, and tells the
browser to re-check every file so an edit shows on reload.

Usage: python tools/serve.py [port] [bind]   (defaults: 8000, 127.0.0.1)
"""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


class Server(ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    bind = sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1'
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with Server((bind, port), partial(Handler, directory=root)) as httpd:
        print(f'Serving {root} at http://{bind}:{port}/')
        httpd.serve_forever()


if __name__ == '__main__':
    main()
