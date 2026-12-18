import unittest
import json
import os
import tempfile
import time
from unittest.mock import patch
from engine import SCORERS
from service import api, setup, response

class Scores(unittest.TestCase):
    def test_exact(self):
        self.assertFalse(SCORERS["Exact match"]("A","a"))

    def test_normalized(self):
        self.assertTrue(SCORERS["Normalized"]("A b"," a  B "))

    def test_keywords(self):
        self.assertEqual(SCORERS["Keyword coverage"]("red blue","red"),.5)

    def test_custom(self):
        self.assertTrue(SCORERS["Starts with"]("OK","OK: done"))

    def test_json(self):
        for text in ("NaN","{","undefined"):
            self.assertFalse(SCORERS["Valid JSON"]("",text))
        self.assertTrue(SCORERS["Valid JSON"]("",'{"x":true}'))

class Workflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp=tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        env=patch.dict(os.environ,LAB_DB=os.path.join(tmp.name,"lab.sqlite"))
        env.start()
        cls.addClassCleanup(env.stop)
        setup()

    def test_seed(self):
        self.assertEqual(sum(r["sample"] for r in api("state")["runs"]),9)

    def test_invalid(self):
        for path,body in [("datasets",dict(name="bad",tasks=[])),
                          ("runs",dict(name="bad",models=[4],dataset=1,evaluator="Exact match")),
                          ("models",dict(name="bad",cost=-1,latency=0,reliability=105))]:
            self.assertEqual(response(path,json.dumps(body))[0],422)

    def test_replay(self):
        dataset=api("datasets",dict(name="Replay QA",tasks=[
            dict(prompt="=1",expected="one two",actual="one"),
            dict(prompt="2",expected="two",actual="")]))["id"]
        key=api("runs",dict(name="Test",dataset=dataset,models=[4],
                            evaluator="Keyword coverage",threshold=50))["id"]
        path=f"runs/{key}"
        for _ in range(100):
            report=api(path)
            if report["status"]!="Running":
                break
            time.sleep(.02)
        self.assertEqual(report["metrics"]["passed"],1)
        self.assertEqual(report["metrics"]["accuracy"],25)
        self.assertEqual(report["results"][1]["error"],"Empty response")
        self.assertIn("'=1",api(path+".csv"))
        self.assertEqual(json.loads(response(path+".json")[2]),report)
        setup()
        self.assertEqual(api(path),report)

    def test_fastapi(self):
        try:
            from fastapi.testclient import TestClient
        except ImportError:
            self.skipTest("FastAPI dependencies unavailable")
        from main import app
        with TestClient(app) as client:
            self.assertEqual(client.get("/api/state").status_code,200)
            self.assertEqual(client.post("/api/runs",json={}).status_code,422)
            self.assertEqual(client.get("/api/runs/1.csv").status_code,200)
