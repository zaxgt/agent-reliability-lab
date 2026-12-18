import csv
import io
import json
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from engine import Dataset, Model, Experiment, SCORERS, evaluate
from cloud import Repository, workspace
from contextvars import copy_context
store = Repository()

pool = ThreadPoolExecutor(2)
lock = Lock()

def metrics(rows):
    n = len(rows)
    if not n:
        return {}
    measured = [r for r in rows if r["latency"] is not None]
    return dict(count=n, passed=sum(r["passed"] for r in rows),
                accuracy=sum(r["score"] for r in rows)/n,
                latency=sum(r["latency"] for r in measured)/len(measured) if measured else None,
                cost=sum(r["cost"] for r in measured) if measured else None, measured=len(measured))

def execute(key, config, tasks, models, sample):
    rows = []
    try:
        for i,task in enumerate(tasks):
            for m in models:
                row = evaluate(task,m,config,i,sample)
                store.save(key,row)
                rows.append(row)

    except Exception:
        store.update(key,status="Failed",metrics=metrics(rows))
        raise
    store.update(key,status="Complete",metrics=metrics(rows))

def launch(data, sample=False, age=0):
    config = Experiment.model_validate(data).model_dump()
    dataset = store.get("datasets",config["dataset"])
    tasks = dataset["tasks"]
    models = [store.get("models",k) for k in dict.fromkeys(config["models"])]
    if len(models)!=len(config["models"]) or config["evaluator"] not in SCORERS:
        raise ValueError("Check model selection and evaluator")
    if any(m.get("replay") for m in models) and any(t.get("actual") is None for t in tasks):
        raise ValueError("Replay requires actual output on every task")
    if workspace.get():
        if dataset["id"]>=1000:
            tasks=Dataset.model_validate(dict(name=dataset["name"],tasks=tasks)).model_dump()["tasks"]
        for m in models:
            if m["id"]>=1000:
                Model.model_validate({k:v for k,v in m.items() if k not in ("id","sample")})
        if len(tasks)*len(models)>200 or len(json.dumps(tasks,ensure_ascii=False).encode())*len(models)>250000:
            raise ValueError("Cloud limit is 200 results and 250 KB of combined tasks per run")
    created = datetime.now(timezone.utc)-timedelta(days=age)
    key = store.insert("runs",dict(**config,sample=sample,created=created.isoformat(),
                       datasetName=dataset["name"],agents=models,total=len(tasks)*len(models),
                       status="Running",metrics={}))
    args = key,config,tasks,models,sample
    if sample:
        execute(*args)
    else:
        pool.submit(copy_context().run,execute,*args)
    return key

def setup():
    if not store.init():
        return
    for name,p,l,c in [("Atlas Pro",94,285,.003),("Nova Mini",78,105,.0005),("Orbit v2",87,180,.001)]:
        store.insert("models",dict(name=name,reliability=p,latency=l,cost=c))
    store.insert("models",dict(name="Replay outputs",replay=True))
    for name,tasks in [
        ("Arithmetic",[(f"{i} × 12 + 3",str(i*12+3)) for i in range(1,26)]),
        ("Structured output",[(f"Return id {i} as JSON",json.dumps({"id":i})) for i in range(20)]),
        ("Support routing",[(f"Ticket {i}: {q}",a) for i in range(1,5) for q,a in
          [("Refund my order","Billing"),("Forgot password","Account"),("Missing parcel","Shipping"),("App crashes","Technical")]])]:
        store.insert("datasets",dict(name=name,sample=True,tasks=[dict(prompt=q,expected=a) for q,a in tasks]))
    for i in range(9):
        launch(dict(name=["Math baseline","Schema compliance","Ticket classification"][i%3],
               models=[1,2,3],dataset=i%3+1,evaluator="Valid JSON" if i%3==1 else "Exact match",seed=i),True,9-i)

def api(path, body=None):
    if body is not None:
        if path=="submit":
            if not isinstance(body,dict) or not isinstance(body.get("tasks"),list):
                raise ValueError("Provide a dataset and results")
            evaluator=body.get("evaluator","Exact match")
            if evaluator not in SCORERS or any(not isinstance(t,dict) or not isinstance(t.get("actual"),str) for t in body.get("tasks") or []):
                raise ValueError("Check evaluator and actual outputs")
            data=api("datasets",dict(name=body.get("name"),tasks=body.get("tasks")))
            return api("runs",dict(name=body["name"],dataset=data["id"],models=[4],evaluator=evaluator))
        with lock:
            if path=="runs":
                if sum(r["status"]=="Running" for r in store.records("runs"))>=4:
                    raise ValueError("Queue full. Try again after a run finishes.")
                return dict(id=launch(body))
            if path in ("models","datasets"):
                data = (Model if path=="models" else Dataset).model_validate(body).model_dump()
                if any(x["name"].casefold()==data["name"].casefold() for x in store.records(path)):
                    raise ValueError("Name already in use")
                return dict(id=store.insert(path,data))
    elif path=="state":
        return dict(models=store.records("models"),datasets=store.records("datasets"),
                    runs=store.records("runs"),evaluators=list(SCORERS))
    elif path.startswith("runs/"):
        key,_,ext = path[5:].partition(".")
        run = store.get("runs",int(key))
        rows = store.results(run["id"])
        if ext=="csv":
            out = io.StringIO()
            if rows:
                writer = csv.DictWriter(out,fieldnames=list(rows[0]))
                writer.writeheader()
                for row in rows:
                    writer.writerow({k:("'"+v if isinstance(v,str) and v.lstrip().startswith(("=","+","-","@")) else v) for k,v in row.items()})
            return out.getvalue()
        return dict(**run,results=rows)
    raise ValueError("Unknown route")

def response(path, raw=None):
    try:
        data = api(path,json.loads(raw) if raw is not None else None)
        if isinstance(data,str):
            return 200,"text/csv",data.encode("utf-8-sig")
        return 200,"application/json",json.dumps(data).encode()
    except (ValueError,OverflowError,RecursionError,TypeError) as e:
        msg = str(e).splitlines()
        return 422,"application/json",json.dumps({"error":" ".join(msg[:3])[:240]}).encode()
