from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from service import setup, response

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args):
        super().__init__(*args,directory="dist")

    def do_GET(self):
        if not self.path.startswith("/api/"):
            return super().do_GET()
        self.send_api()

    def do_POST(self):
        if self.headers.get_content_type()!="application/json" or int(self.headers.get("Content-Length",0))>5000000:
            return self.send_error(400)
        self.send_api(self.rfile.read(int(self.headers.get("Content-Length",0))))

    def send_api(self,raw=None):
        path = urlsplit(self.path).path[5:]
        code,mime,body = response(path,raw)
        self.send_response(code)
        self.send_header("Content-Type",mime)
        if path.endswith((".csv",".json")):
            self.send_header("Content-Disposition","attachment; filename=experiment-"+path.split("/")[-1])
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

class LocalServer(ThreadingHTTPServer):
    def server_bind(self):
        self.socket.bind(self.server_address)
        self.server_name, self.server_port = self.server_address

if __name__=="__main__":
    server=LocalServer(("127.0.0.1",8780),Handler)
    setup()
    print("http://127.0.0.1:8780", flush=True)
    import sys
    if "--open" in sys.argv:
        import webbrowser
        webbrowser.open("http://127.0.0.1:8780")
    server.serve_forever()


