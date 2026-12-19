import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.concurrency import run_in_threadpool
from service import setup, response
from cloud import Cloud, workspace, PROJECT

hosted = bool(PROJECT or os.getenv("RENDER"))

@asynccontextmanager
async def lifespan(app):
    if hosted:
        if not PROJECT:
            raise RuntimeError("Missing FIREBASE_PROJECT_ID")
        # This database contains only generated public examples.
        import tempfile
        with tempfile.TemporaryDirectory() as root:
            os.environ["LAB_DB"]=os.path.join(root,"examples.sqlite")
            setup()
            yield
    else:
        setup()
        yield

app = FastAPI(lifespan=lifespan)
origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
origins = [origin]
if origin == "https://agent-reliability-lab-brown.vercel.app":
    origins.append("https://arl-hq.vercel.app")
app.add_middleware(CORSMiddleware,allow_origins=origins,
                   allow_methods=["GET","POST"],allow_headers=["Content-Type","Authorization"])

@app.get("/health")
def health():
    return {"ok":True,"mode":"firebase" if hosted else "local"}

@app.api_route("/api/{path:path}",methods=["GET","POST"])
async def route(path:str, request:Request):
    if hosted:
        bearer=request.headers.get("authorization","")
        if not bearer.startswith("Bearer "):
            raise HTTPException(401,"Sign in required")
        try:
            workspace.set(await run_in_threadpool(Cloud,bearer[7:]))
        except Exception:
            raise HTTPException(401,"Sign in again")
    raw=None
    if request.method=="POST":
        if request.headers.get("content-type","").split(";")[0]!="application/json":
            raise HTTPException(415)
        raw=bytearray()
        async for part in request.stream():
            raw.extend(part)
            if len(raw)>(300000 if hosted else 5000000):
                raise HTTPException(413,"Request too large")
    code,mime,body=await run_in_threadpool(response,path,raw)
    headers={"Cache-Control":"no-store"}
    if code==200 and path.endswith((".json",".csv")):
        headers["Content-Disposition"]="attachment; filename=experiment-"+path.split("/")[-1]
    return Response(body,code,headers,media_type=mime)

if os.path.isdir("dist"):
    app.mount("/",StaticFiles(directory="dist",html=True))
