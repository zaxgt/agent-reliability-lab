import sqlite3
import os
import json
from contextlib import contextmanager

@contextmanager
def db():
    conn = sqlite3.connect(os.getenv("LAB_DB", "lab.sqlite"), timeout=15)
    try:
        with conn:
            yield conn
    finally:
        conn.close()

def insert(table, data):
    with db() as c:
        return c.execute(f"INSERT INTO {table}(data) VALUES (?)", (json.dumps(data),)).lastrowid

def records(table, key=None):
    with db() as c:
        rows = c.execute(f"SELECT id,data FROM {table} ORDER BY id DESC") if key is None else c.execute(
            f"SELECT id,data FROM {table} WHERE id=?", (key,))
        return [dict(json.loads(data), id=i) for i,data in rows]

def get(table, key):
    rows = records(table,key)
    if not rows:
        raise ValueError("Record not found")
    return rows[0]

def update(run, **changes):
    with db() as c:
        c.execute("UPDATE runs SET data=json_patch(data,?) WHERE id=?", (json.dumps(changes),run))

def save(run, row):
    with db() as c:
        c.execute("INSERT INTO results VALUES (?,?)", (run,json.dumps(row)))

def results(run):
    with db() as c:
        return [json.loads(row[0]) for row in c.execute("SELECT data FROM results WHERE run=? ORDER BY rowid",(run,))]

def init():
    with db() as c:
        for table in ("datasets","models","runs"):
            c.execute(f"CREATE TABLE IF NOT EXISTS {table}(id INTEGER PRIMARY KEY,data TEXT NOT NULL)")
        c.execute("CREATE TABLE IF NOT EXISTS results(run INTEGER REFERENCES runs(id),data TEXT NOT NULL)")
        c.execute("CREATE INDEX IF NOT EXISTS idx_run ON results(run)")
        c.execute("""UPDATE runs SET data=json_set(data,'$.status','Interrupted')
                     WHERE json_extract(data,'$.status')='Running'""")
        return not c.execute("SELECT 1 FROM models").fetchone()
