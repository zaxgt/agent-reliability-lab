import { useEffect, useRef, useState } from "react";
import { Trend, Matrix } from "./Plots";
import { token, hosted } from "./Auth";
import { api, base, type Run, type Result, type Metrics } from "./types";
import {
  ArrowRight,
  CheckCircle2,
  XCircle,
  Timer,
  Layers,
  DollarSign,
} from "lucide-react";

const pct = (n: number) => n.toFixed(1) + "%";
const ms = (n: number | null) => (n == null ? "—" : Math.round(n) + " ms");
const usd = (n: number | null) => (n == null ? "—" : "$" + n.toFixed(4));
const date = (r: Run) =>
  new Date(r.created).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
function Stats({ data }: { data: Metrics[] }) {
  let n = 0,
    p = 0,
    t = 0,
    l = 0,
    c = 0;
  for (const m of data)
    if (m.count) {
      n += m.count;
      p += m.passed;
      t += m.measured;
      l += (m.latency || 0) * m.measured;
      c += m.cost || 0;
    }
  return (
    <div className="stats">
      {[CheckCircle2, XCircle, Timer, Layers, DollarSign].map((Icon, i) => (
        <article key={i}>
          <Icon />
          <small>
            {
              [
                "Success rate",
                "Failure rate",
                "Avg. latency",
                "Total tests",
                "Est. cost",
              ][i]
            }
          </small>
          <b>
            {
              [
                n ? pct((p / n) * 100) : "—",
                n ? pct(((n - p) / n) * 100) : "—",
                t ? ms(l / t) : "—",
                n,
                t ? usd(c) : "—",
              ][i]
            }
          </b>
        </article>
      ))}
    </div>
  );
}
export function History({
  runs,
  dashboard,
}: {
  runs: Run[];
  dashboard: boolean;
}) {
  const [filter, set] = useState(localStorage.scope || "All");
  const list = runs.filter(
    (r) => filter === "All" || r.sample === (filter === "Samples"),
  );
  const done = list.filter((r) => r.status === "Complete");
  return (
    <>
      <div className="row spread">
        <select
          aria-label="Run source"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          {["All", "My runs", "Samples"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <small>
          {filter === "All" ? "Includes sample runs · " : ""}Simulated costs ·
          No billing
        </small>
      </div>
      {dashboard && (
        <>
          <Stats data={done.map((r) => r.metrics)} />
          <Trend runs={done} />
        </>
      )}
      <article>
        <div className="row spread">
          <h3>{dashboard ? "Recent experiments" : "Run history"}</h3>
          {dashboard && (
            <a href="#experiments">
              View all <ArrowRight />
            </a>
          )}
        </div>
        {!list.length && (
          <p>No experiments here yet. Create a run or change the filter.</p>
        )}
        {list.slice(0, dashboard ? 5 : undefined).map((r) => (
          <a className="history" key={r.id} href={"#run/" + r.id}>
            <div>
              {r.name} {r.sample && <mark>Sample</mark>}
              <small>
                {r.datasetName} · {r.agents.length} configuration(s)
              </small>
            </div>
            <small>{date(r)}</small>
            <span>
              {r.metrics.count
                ? pct((100 * r.metrics.passed) / r.metrics.count)
                : "—"}
            </span>
            <small>{r.status}</small>
            <ArrowRight />
          </a>
        ))}
      </article>
    </>
  );
}
function Breakdown({ rows }: { rows: Result[] }) {
  const groups = [...new Set(rows.map((r) => r.model))];
  const errors = rows.filter((r) => !r.passed);
  return (
    <>
      <article>
        <h3>Model comparison</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Configuration",
                  "Accuracy",
                  "Success",
                  "Failure",
                  "Avg. latency",
                  "Est. cost",
                ].map((s) => (
                  <th key={s}>{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((name) => {
                const g = rows.filter((r) => r.model === name),
                  n = g.length,
                  ok = g.filter((r) => r.passed).length;
                return (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{pct(g.reduce((a, r) => a + r.score, 0) / n)}</td>
                    <td className="green">{pct((ok / n) * 100)}</td>
                    <td>{pct((100 * (n - ok)) / n)}</td>
                    <td>
                      {ms(
                        g[0].latency === null
                          ? null
                          : g.reduce((a, r) => a + (r.latency || 0), 0) / n,
                      )}
                    </td>
                    <td>
                      {usd(
                        g[0].cost === null
                          ? null
                          : g.reduce((a, r) => a + (r.cost || 0), 0),
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
      <article>
        <h3>
          Failure analysis · {errors.length} of {rows.length}
        </h3>
        {!errors.length
          ? "All evaluated tasks passed."
          : [...new Set(errors.map((r) => r.error))].map((e) => (
              <p key={e}>
                {e} · {errors.filter((r) => r.error === e).length}{" "}
                <small>
                  {groups
                    .map(
                      (n) =>
                        n +
                        " × " +
                        errors.filter((r) => r.error === e && r.model === n)
                          .length,
                    )
                    .join("   /   ")}
                </small>
              </p>
            ))}
      </article>
    </>
  );
}
export function Report({ id, refresh }: { id: number; refresh: () => void }) {
  const [run, set] = useState<Run & { results: Result[] }>(),
    [error, fail] = useState(""),
    [only, toggle] = useState(false);
  useEffect(() => {
    let alive = true,
      t: number;
    async function poll() {
      try {
        const r = await api<Run & { results: Result[] }>("runs/" + id);
        if (!alive) return;
        set(r);
        if (r.status === "Running")
          t = window.setTimeout(poll, hosted ? 1600 : 350);
        else refresh();
      } catch (e) {
        if (alive) fail(String(e));
      }
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [id]);
  if (error) return <p role="alert">{error}</p>;
  if (!run) return <p>Loading results…</p>;
  const rows = run.results;
  return (
    <>
      <div className="row spread">
        <div>
          <h2>
            {run.name} {run.sample && <mark>Sample</mark>}
          </h2>
          <small>
            {run.datasetName} · {run.evaluator} · {run.threshold}% threshold ·
            Seed {run.seed} · {new Date(run.created).toLocaleString()}
          </small>
        </div>
        <div className="row">
          {["csv", "json"].map((ext) => (
            <a
              className="button"
              download
              onClick={async (e) => {
                if (!hosted) return;
                e.preventDefault();
                try {
                  const res = await fetch(base + "runs/" + id + "." + ext, {
                    headers: { Authorization: "Bearer " + (await token()) },
                  });
                  if (!res.ok) throw Error("Download unavailable");
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(await res.blob());
                  a.download = "experiment-" + id + "." + ext;
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
                } catch (e) {
                  fail(String(e));
                }
              }}
              key={ext}
              href={base + "runs/" + id + "." + ext}
            >
              {ext.toUpperCase()}
            </a>
          ))}
        </div>
      </div>
      <article>
        {run.status} · {rows.length} / {run.total} tests
        <progress value={rows.length} max={run.total} />
      </article>
      {rows.length > 0 && (
        <>
          <Breakdown rows={rows} />
          <Matrix rows={rows} />
          <article>
            <div className="row spread">
              <h3>Task results</h3>
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={() => toggle(!only)}
                />{" "}
                Failed only
              </label>
            </div>
            {rows
              .filter((r) => !only || !r.passed)
              .map((r) => (
                <details key={r.model + r.task}>
                  <summary>
                    <span className={r.passed ? "green" : "red"}>
                      {r.error || "Passed"}
                    </span>{" "}
                    · #{r.task} {r.model} · {pct(r.score)} · {ms(r.latency)} ·{" "}
                    {usd(r.cost)}
                  </summary>
                  <small>Prompt</small>
                  <pre>{r.prompt}</pre>
                  <small>Expected</small>
                  <pre>{r.expected}</pre>
                  <small>Actual</small>
                  <pre>{r.actual || "(empty)"}</pre>
                </details>
              ))}
          </article>
        </>
      )}
    </>
  );
}
