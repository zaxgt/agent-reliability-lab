import json
import random
import time
from typing import Annotated
from pydantic import BaseModel, Field, StringConstraints, ConfigDict

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Text = Annotated[str, StringConstraints(min_length=1, max_length=4000)]

class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    name: Name

class Task(BaseModel):
    prompt: Text
    expected: Text
    actual: str | None = Field(default=None, max_length=4000)

class Dataset(Input):
    tasks: list[Task] = Field(min_length=1, max_length=200)

class Model(Input):
    reliability: int = Field(ge=0, le=100)
    latency: int = Field(ge=1, le=2000)
    cost: float = Field(ge=0, le=10, allow_inf_nan=False)

class Experiment(Input):
    dataset: int
    models: list[int] = Field(min_length=1, max_length=6)
    evaluator: Name
    threshold: int = Field(ge=1, le=100, default=100)
    seed: int = Field(default=42, ge=0, le=999999)

def valid_json(_, actual):
    try:
        json.loads(actual, parse_constant=lambda x: int(x))
        return 1
    except (ValueError, RecursionError):
        return 0

def keywords(expected, actual):
    words = set(expected.casefold().split())
    return len(words.intersection(actual.casefold().split())) / max(1, len(words))

CUSTOM = {"Starts with": lambda e,a: a.startswith(e)}
SCORERS = {
    "Exact match": lambda e,a: e == a,
    "Normalized": lambda e,a: e.casefold().split() == a.casefold().split(),
    "Valid JSON": valid_json,
    "Keyword coverage": keywords,
    **CUSTOM
}

def mock(task, model, rng, sample):
    delay = model["latency"] * rng.uniform(.75, 1.25)
    start = time.perf_counter()
    if not sample:
        time.sleep(delay / 1000)
    roll = rng.random()*100
    actual = task["expected"]
    if roll >= model["reliability"]:
        actual = rng.choice(["Unknown", "", actual.upper()+" ", "{invalid"])
    elapsed = delay if sample else (time.perf_counter()-start)*1000
    return actual, round(elapsed, 2), model["cost"]

def evaluate(task, model, config, index, sample):
    if model.get("replay"):
        actual, latency, cost = task["actual"], None, None
    else:
        rng = random.Random(f"{config['seed']}/{index}/{model['id']}")
        actual, latency, cost = mock(task, model, rng, sample)
    mode = config["evaluator"]
    try:
        score = float(SCORERS[mode](task["expected"], actual))*100
        if not 0 <= score <= 100:
            raise ValueError()
        error = "" if score >= config["threshold"] else (
            "Empty response" if not actual else "Invalid JSON" if mode == "Valid JSON"
            else "Below threshold" if mode == "Keyword coverage" else "Output mismatch")
    except Exception:
        score, error = 0, "Evaluator error"
    return dict(task=index+1, model=model["name"], prompt=task["prompt"],
                expected=task["expected"], actual=actual, latency=latency, cost=cost,
                score=round(score, 4), passed=not error, error=error)
