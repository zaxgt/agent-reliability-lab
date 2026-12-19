import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  FlaskConical,
  Database,
  Scale,
  BookOpen,
  Settings,
  Plus,
  Play,
} from "lucide-react";
import { Login, logout, hosted, signed } from "./Auth";
import { Connect } from "./Connect";
import { Cable } from "lucide-react";
import "./style.css";
import "./press.css";
import { Home, Brand } from "./Hero";
import { api, type State } from "./types";
import { History, Report } from "./Reports";

type Props = { state: State; refresh: () => void };
function Form({
  children,
  submit,
  title,
}: {
  children: ReactNode;
  submit: (v: FormData) => Promise<void>;
  title: string;
}) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    set("");
    try {
      await submit(new FormData(form));
      set("Saved");
      form.reset();
    } catch (e) {
      set(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={save}>
      {children}
      <div className="row">
        <button disabled={busy} className="primary">
          {busy ? "Saving…" : title}
        </button>
        <span role="alert">{msg}</span>
      </div>
    </form>
  );
}
function field(
  name: string,
  label: string,
  value: string | number = "",
  min = 0,
  max = 100,
  step = 1,
) {
  return (
    <label>
      {label}
      <input
        required
        name={name}
        type={typeof value === "number" ? "number" : "text"}
        defaultValue={value}
        min={min}
        max={max}
        step={step}
        maxLength={80}
      />
    </label>
  );
}
function Runner({ state: s, refresh, compare }: { compare: boolean } & Props) {
  const [dataset, choose] = useState(s.datasets[0].id);
  const d = s.datasets.find((x) => x.id === dataset)!;
  const replay = d.tasks.every((t) => t.actual != null);
  const [mode, pick] = useState(s.evaluators[0]);
  return (
    <>
      <article>
        <Form
          title={compare ? "Run comparison" : "Run experiment"}
          submit={async (f) => {
            const models = f.getAll("model").map(Number);
            if (models.length < (compare ? 2 : 1))
              throw Error(
                compare
                  ? "Select at least two configurations"
                  : "Select a configuration",
              );
            const { id } = await api<{ id: number }>("runs", {
              models,
              dataset,
              name: f.get("name"),
              seed: Number(f.get("seed")),
              threshold: Number(f.get("threshold")),
              evaluator: mode,
            });
            refresh();
            location.hash = "run/" + id;
          }}
        >
          {field(
            "name",
            "Experiment name",
            compare ? "Model benchmark" : "Reliability test",
          )}
          <label>
            Dataset
            <select value={dataset} onChange={(e) => choose(+e.target.value)}>
              {s.datasets.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.tasks.length} tasks {x.sample ? "(sample)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div>
            Configurations{" "}
            <small>
              Mock agents use expected outputs and simulated errors. No API
              calls.
            </small>
          </div>
          <div className="grid">
            {s.models.map((m) => (
              <label className="choice" key={m.id}>
                <input
                  disabled={m.replay && !replay}
                  type="checkbox"
                  name="model"
                  defaultChecked={m.id === 1 || (compare && m.id === 2)}
                  value={m.id}
                />
                {m.name}
                <small>
                  {m.replay
                    ? replay
                      ? "Use supplied outputs"
                      : "Requires actual values"
                    : m.reliability +
                      "% target · " +
                      m.latency +
                      " ms · $" +
                      m.cost +
                      "/test"}
                </small>
              </label>
            ))}
          </div>
          <div className="grid">
            <label>
              Evaluator
              <select value={mode} onChange={(e) => pick(e.target.value)}>
                {s.evaluators.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {field("threshold", "Pass threshold (%)", 100, 1)}
            {field("seed", "Random seed", 42, 0, 999999)}
          </div>
        </Form>
      </article>
      {compare && (
        <History
          runs={s.runs.filter((r) => r.agents.length > 1)}
          dashboard={false}
        />
      )}
    </>
  );
}
function Datasets({ state, refresh }: Props) {
  return (
    <>
      <article>
        <h3>Import dataset</h3>
        <Form
          title="Save dataset"
          submit={async (f) => {
            await api("datasets", {
              name: f.get("name"),
              tasks: JSON.parse(String(f.get("tasks"))),
            });
            refresh();
          }}
        >
          {field("name", "Dataset name")}
          <label>
            Tasks · JSON array, up to 200 rows
            <textarea
              name="tasks"
              rows={5}
              required
              defaultValue={
                '[\n  {"prompt":"Capital of Sweden?", "expected":"Stockholm", "actual":"Stockholm"}\n]'
              }
            />
          </label>
          <small>
            Use strings for every value. Include actual on all tasks to replay
            recorded outputs.
          </small>
        </Form>
      </article>
      <article>
        <h3>Dataset library</h3>
        {state.datasets.map((d) => (
          <details key={d.id}>
            <summary>
              {d.name} · {d.tasks.length} tasks{" "}
              {d.sample && <mark>Sample</mark>}
            </summary>
            <pre>{JSON.stringify(d.tasks, null, 2)}</pre>
          </details>
        ))}
      </article>
    </>
  );
}
function Preferences({ state, refresh }: Props) {
  return (
    <>
      <article>
        <h3>Workspace</h3>
        <label>
          Default history filter
          <select
            defaultValue={localStorage.scope || "My runs"}
            onChange={(e) => (localStorage.scope = e.target.value)}
          >
            {["All", "My runs", "Samples"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </article>
      <article>
        <h3>Add mock configuration</h3>
        <Form
          title="Save configuration"
          submit={async (f) => {
            await api("models", {
              name: f.get("name"),
              reliability: Number(f.get("p")),
              latency: Number(f.get("l")),
              cost: Number(f.get("c")),
            });
            refresh();
          }}
        >
          {field("name", "Model / version")}
          <div className="grid">
            {field("p", "Target reliability (%)", 90)}
            {field("l", "Base latency (ms)", 150, 1, 2000)}
            {field("c", "Estimated USD per test", 0.001, 0, 10, 0.000001)}
          </div>
        </Form>
      </article>
      <article>
        <h3>Configurations</h3>
        {state.models.map((m) => (
          <p key={m.id}>
            {m.name} ·{" "}
            {m.replay
              ? "Recorded results"
              : m.reliability + "% / " + m.latency + " ms / $" + m.cost}
          </p>
        ))}
      </article>
    </>
  );
}
function Docs() {
  return (
    <article className="docs leading-relaxed">
      <h2>Run your first evaluation</h2>
      <p>
        Open Datasets and inspect a sample or paste a JSON array with prompt and
        expected strings. Include actual strings to evaluate recorded responses
        using Replay outputs.
      </p>
      <p>
        Create a new experiment, select one or more configurations and choose a
        scoring method. Keep the seed fixed to reproduce mock outputs for a
        given configuration. Set up versioned mock profiles in Settings.
      </p>
      <a href="#new" className="primary">
        <Play /> New experiment
      </a>
      <h3>Scoring methods</h3>
      <p>
        Exact match checks every character. Normalized ignores case and repeated
        whitespace. Valid JSON checks syntax only. Keyword coverage scores the
        fraction of unique expected words present. Starts with is a custom
        prefix check registered in engine.py.
      </p>
      <h3>Comparing models</h3>
      <p>
        Choose Bars for side-by-side values, Donut for a separate ring per
        model, or Line to see cumulative results through each task. Drag the
        slider to inspect earlier performance. The browser remembers your chart
        choice.
      </p>
      <p>
        Use Google Sheets to copy a model summary or task table. Paste it into
        cell A1 in a new or existing sheet. Use JSON for the original multiline
        answers.
      </p>
      <h3>Reading reports</h3>
      <p>
        Accuracy averages task scores. Success counts scores meeting the
        threshold. Compare configurations within a run to keep tasks identical.
        Expand failed tasks for expected and actual output. CSV exports task
        rows and JSON includes the run configuration.
      </p>
      <h3>Data and privacy</h3>
      <p>
        Sample experiments use simulated timing. New mock tests measure local
        elapsed time and estimate cost from configuration. Replay has no timing
        or cost and is excluded from those metrics. Mock tests are free. Direct
        model requests can incur provider charges. Hosted accounts use
        Firestore. Local mode uses SQLite. Test with non-sensitive data.
      </p>
    </article>
  );
}
const pages = [
  "dashboard",
  "experiments",
  "datasets",
  "compare",
  "docs",
  "settings",
  "new",
  "run",
  "connect",
];
const names = [
  "Dashboard",
  "Experiments",
  "Datasets",
  "Model comparisons",
  "Documentation",
  "Settings",
  "New experiment",
  "Experiment results",
  "API integrations",
];
function App() {
  const [hash, set] = useState(location.hash.slice(1)),
    [state, load] = useState<State>(),
    [error, fail] = useState("");
  const [page, id] = hash.split("/");
  const index = pages.indexOf(page);
  function refresh() {
    api<State>("state")
      .then((s) => {
        load(s);
        fail("");
      })
      .catch((e) => fail(String(e)));
  }
  useEffect(() => {
    window.onhashchange = () => {
      set(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
  }, []);
  useEffect(() => {
    if (index >= 0 && (!hosted || signed())) refresh();
  }, [hash]);
  useEffect(() => {
    if (page !== "run" && state?.runs.some((r) => r.status === "Running")) {
      const t = setTimeout(refresh, 1500);
      return () => clearTimeout(t);
    }
  }, [state, page]);
  if (page === "privacy") return <Home privacy />;
  if (
    page === "login" ||
    (hosted && !signed() && index >= 0 && page !== "docs")
  )
    return <Login />;
  if (index < 0) return <Home />;
  const props = { state: state!, refresh };
  return (
    <div className="app min-h-screen antialiased">
      <aside>
        <Brand />
        <nav>
          {[
            LayoutDashboard,
            FlaskConical,
            Database,
            Scale,
            BookOpen,
            Settings,
          ].map((Icon, i) => (
            <a
              key={i}
              href={"#" + pages[i]}
              className={
                index === i || (i === 1 && [6, 7].includes(index))
                  ? "active"
                  : ""
              }
            >
              <Icon />
              {names[i]}
            </a>
          ))}
          <a className={index === 8 ? "active" : ""} href="#connect">
            <Cable />
            API integrations
          </a>
        </nav>
        <small>
          {hosted && signed() ? (
            <button onClick={logout}>Sign out</button>
          ) : (
            "Local mock agents"
          )}{" "}
          · Mock runs are free
        </small>
      </aside>
      <main key={hash}>
        <div className="row spread">
          <h1>{names[index]}</h1>
          {index !== 6 && (
            <a href="#new" className="primary">
              <Plus />
              New experiment
            </a>
          )}
        </div>
        {error && <button onClick={refresh}>{error} · Retry</button>}
        {index === 4 ? (
          <Docs />
        ) : !state ? (
          <p>Loading workspace…</p>
        ) : index <= 1 ? (
          <History key={page} runs={state.runs} dashboard={!index} />
        ) : index === 8 ? (
          <Connect state={state} />
        ) : index === 2 ? (
          <Datasets {...props} />
        ) : index === 5 ? (
          <Preferences {...props} />
        ) : index === 7 ? (
          <Report key={id} id={+id} refresh={refresh} />
        ) : (
          <Runner key={page} {...props} compare={index === 3} />
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
