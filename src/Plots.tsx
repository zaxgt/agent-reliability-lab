import { useState } from "react";
import type { Run, Result } from "./types";
const axes = ["Success", "Accuracy", "Latency", "Est. cost", "Failures"];
export function Trend({ runs }: { runs: Run[] }) {
  const [metric, select] = useState(0),
    [dataset, set] = useState("All datasets"),
    [hover, focus] = useState<number>();
  const list = runs
    .filter((r) => dataset === "All datasets" || dataset === r.datasetName)
    .filter((r) => ![2, 3].includes(metric) || r.metrics.measured)
    .slice(0, 30)
    .reverse();
  const values = list.map(
    ({ metrics: m }) =>
      [
        (100 * m.passed) / m.count,
        m.accuracy,
        m.latency!,
        m.cost!,
        m.count - m.passed,
      ][metric],
  );
  const max =
    metric < 2 ? 100 : Math.max(...values, metric === 3 ? 0.001 : 1) * 1.1;
  const fmt = (v: number) =>
    metric === 3
      ? "$" + v.toFixed(4)
      : v.toFixed(metric < 2 ? 1 : 0) + ["%", "%", " ms", "", ""][metric];
  const points = values.map((v, i) => [
    85 + (values.length === 1 ? 350 : (690 * i) / (values.length - 1)),
    196 - (v / max) * 170,
  ]);
  const selected = hover != null && list[hover] ? hover : list.length - 1;
  const r = list[selected];
  return (
    <article className="plot">
      <div className="row spread">
        <h3>Performance by run</h3>
        <select
          aria-label="Filter dataset"
          value={dataset}
          onChange={(e) => set(e.target.value)}
        >
          {["All datasets", ...new Set(runs.map((r) => r.datasetName))].map(
            (d) => (
              <option key={d}>{d}</option>
            ),
          )}
        </select>
      </div>
      <div className="tabs">
        {axes.map((a, i) => (
          <button key={i} aria-pressed={metric === i} onClick={() => select(i)}>
            {a}
          </button>
        ))}
      </div>
      {!r ? (
        <p>No measurements for this selection.</p>
      ) : (
        <>
          <div className="scroll">
            <svg
              key={metric + dataset}
              viewBox="0 0 820 236"
              style={{ minWidth: 550, width: "100%" }}
              role="group"
              aria-label={axes[metric] + " over time"}
            >
              {[0, 1, 2, 3, 4].map((i) => (
                <g key={i}>
                  <line
                    stroke="#d3dad2"
                    x1="85"
                    x2="785"
                    y1={196 - i * 42.5}
                    y2={196 - i * 42.5}
                  />
                  <text x="2" y={201 - i * 42.5}>
                    {fmt((max * i) / 4)}
                  </text>
                </g>
              ))}
              <polygon
                points={
                  points[0][0] +
                  ",196 " +
                  points.join(" ") +
                  " " +
                  points.at(-1)![0] +
                  ",196"
                }
                fill="#dcf0e5"
              />
              <polyline
                pathLength="1"
                fill="none"
                stroke="#146652"
                strokeWidth="3"
                points={points.join(" ")}
              />
              {points.map(([x, y], i) => (
                <g key={i}>
                  <a
                    href={"#run/" + list[i].id}
                    onFocus={() => focus(i)}
                    onMouseEnter={() => focus(i)}
                    aria-label={list[i].name + " " + fmt(values[i])}
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={i === selected ? 7 : 4}
                      fill={i === selected ? "#ca532c" : "#146652"}
                      stroke="white"
                      strokeWidth="2"
                    />
                    <rect
                      x={x - 11}
                      y="8"
                      width="22"
                      height="195"
                      fill="transparent"
                    />
                  </a>
                  {i % Math.ceil(list.length / 8) === 0 && (
                    <text textAnchor="middle" x={x} y="223">
                      {new Date(list[i].created).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
          <a className="row spread" href={"#run/" + r.id}>
            <span>
              {r.name} · {new Date(r.created).toLocaleString()}
            </span>
            <strong>{fmt(values[selected])} ↗</strong>
          </a>
        </>
      )}
    </article>
  );
}
export function Matrix({ rows }: { rows: Result[] }) {
  const [active, set] = useState<Result>();
  return (
    <article>
      <h3>Task outcomes</h3>
      <small>
        Select a square to inspect the answer. Green passes and orange fails.
      </small>
      {[...new Set(rows.map((r) => r.model))].map((name) => (
        <div key={name} className="matrix">
          <strong>{name}</strong>
          <div>
            {rows
              .filter((r) => r.model === name)
              .map((r) => (
                <button
                  key={r.task}
                  className={r.passed ? "pass" : "miss"}
                  onClick={() => set(r)}
                  title={r.model + " · " + r.task + " " + (r.error || "Passed")}
                >
                  {r.task}
                </button>
              ))}
          </div>
        </div>
      ))}
      {active && (
        <pre>
          {active.model} · {active.prompt} · {active.error || "Passed"}
          {"\n"}Expected: {active.expected}
          {"\n"}Actual: {active.actual || "(empty)"}
        </pre>
      )}
    </article>
  );
}
