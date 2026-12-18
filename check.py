import os
import subprocess
import tempfile
import threading
import local

with tempfile.TemporaryDirectory() as folder:
    os.environ["LAB_DB"]=os.path.join(folder,"test.sqlite")
    local.setup()
    with local.LocalServer(("127.0.0.1",8767),local.Handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        subprocess.run(["node","smoke.cjs"],check=True)
        server.shutdown()
