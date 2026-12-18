"""Firestore REST adapter. All requests use the caller's Firebase ID token."""
import json
import re
import time
import os
from contextvars import ContextVar
from threading import BoundedSemaphore
import storage

workspace = ContextVar("workspace", default=None)
slots = BoundedSemaphore(4)
live = {}
PROJECT = os.getenv("FIREBASE_PROJECT_ID")

class Repository:
    def __getattr__(self, name):
        return getattr(workspace.get() or storage, name)

class Cloud:
    def __init__(self, token):
        import httpx
        from google.oauth2.id_token import verify_firebase_token
        from google.auth.transport.requests import Request
        from cachecontrol import CacheControl
        import requests
        if not hasattr(Cloud,"certs"):
            Cloud.certs = Request(session=CacheControl(requests.Session()))
        claims = verify_firebase_token(token,Cloud.certs,audience=PROJECT)
        self.uid = claims["sub"]
        if claims["iss"] != "https://securetoken.google.com/"+PROJECT or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}",self.uid):
            raise ValueError("Invalid user")
        self.base = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents/users/{self.uid}/"
        self.headers = {"Authorization":"Bearer "+token}
        self.request = httpx.request
        self.pending = {}

    def fetch(self, method, path, **kwargs):
        res = self.request(method,self.base+path,headers=self.headers,timeout=12,**kwargs)
        if res.status_code==404:
            raise ValueError("Record not found")
        if res.status_code>=400:
            raise ValueError("Cloud storage unavailable. Check your session or quota.")
        return res.json()

    def write(self,path,data):
        value=json.dumps(data,ensure_ascii=False)
        if len(value.encode())>900000:
            raise ValueError("Split this dataset into smaller batches")
        self.fetch("PATCH",path,json={"fields":{"payload":{"stringValue":value}}})

    def decode(self,doc):
        data=json.loads(doc["fields"]["payload"]["stringValue"])
        key=int(doc["name"].split("/")[-1])
        if data.get("status")=="Running" and (self.uid,key) not in live:
            data["status"]="Interrupted"
        return dict(data,id=key,sample=False)

    def records(self,table):
        docs=[]
        page=""
        while True:
            result=self.fetch("GET",table,params={"pageSize":100,"pageToken":page})
            docs.extend(self.decode(d) for d in result.get("documents",[]))
            page=result.get("nextPageToken")
            if not page:
                break
        return sorted(docs,key=lambda d:d["id"],reverse=True)+storage.records(table)

    def get(self,table,key):
        if key<1000:
            return storage.get(table,key)
        return self.decode(self.fetch("GET",f"{table}/{key}"))

    def insert(self,table,data):
        key=time.time_ns()//1000
        if table=="runs":
            if not slots.acquire(False):
                raise ValueError("All workers busy. Try again shortly.")
            live[self.uid,key]=[]
            self.pending[key]=data
        try:
            self.write(f"{table}/{key}",data)
        except Exception:
            if table=="runs":
                live.pop((self.uid,key),None)
                slots.release()
            raise
        return key

    def save(self,key,row):
        live[self.uid,key].append(row)

    def update(self,key,**changes):
        rows=live[self.uid,key]
        try:
            self.write(f"results/{key}",rows)
            self.write(f"runs/{key}",dict(self.pending[key],**changes))
        finally:
            live.pop((self.uid,key),None)
            slots.release()

    def results(self,key):
        if key<1000:
            return storage.results(key)
        if (self.uid,key) in live:
            return list(live[self.uid,key])
        try:
            return json.loads(self.fetch("GET",f"results/{key}")["fields"]["payload"]["stringValue"])
        except ValueError as e:
            if str(e)=="Record not found":
                return []
            raise
