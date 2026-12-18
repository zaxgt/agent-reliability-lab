"""Exercise cloud routing without service accounts, user tokens or billable calls."""
import os
import tempfile
import time
import unittest
from unittest.mock import patch
from cloud import Cloud, workspace
from service import api, setup, response

class MemoryFirestore(Cloud):
    def __init__(self, uid, documents):
        self.uid=uid
        self.docs=documents.setdefault(uid,{})
        self.pending={}

    def fetch(self,method,path,**options):
        if method=="PATCH":
            self.docs[path]=dict(name=path,**options["json"])
            return self.docs[path]
        if "/" not in path:
            return dict(documents=[v for k,v in self.docs.items() if k.startswith(path+"/")])
        if path not in self.docs:
            raise ValueError("Record not found")
        return self.docs[path]

class WorkspaceTests(unittest.TestCase):
    def test_scoped_run(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ,LAB_DB=tmp+"/example.sqlite"):
            setup()
            documents={}
            reset=workspace.set(MemoryFirestore("one",documents))
            try:
                payload=dict(name="Regression",tasks=[dict(prompt="2+2",expected="4",actual="3")])
                key=api("submit",payload)["id"]
                path=f"runs/{key}"
                for _ in range(100):
                    if api(path)["status"]=="Complete":
                        break
                    time.sleep(.02)
                workspace.set(MemoryFirestore("two",documents))
                self.assertEqual(len(api("state")["runs"]),9)
                self.assertEqual(response(path)[0],422)
                workspace.set(MemoryFirestore("one",documents))
                self.assertEqual(api(path)["results"][0]["error"],"Output mismatch")
                self.assertEqual(api(path)["status"],"Complete")
                self.assertEqual(len(api("state")["runs"]),10)
            finally:
                workspace.reset(reset)

    def test_invalid_submit(self):
        for raw in (b'{}', b'{"tasks":{}}', b'{"tasks":[{"expected":"x"}]}'):
            self.assertEqual(response("submit",raw)[0],422)
