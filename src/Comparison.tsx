import { useState, useRef } from "react";
import { ChartNoAxesColumn, ChartPie, ChartLine, Sheet } from "lucide-react";
import type { Result } from "./types";
import "./comparison.css";

const labels = ["Success", "Accuracy", "Failure", "Avg. latency", "Est. cost"];
const palette = [
  "#16654e",
  "#bb502b",
  "#395fa3",
  "#8a4985",
  "#93700a",
  "#246b7e",
];
const modes = ["Bars", "Donut", "Line"];
function format(v: number | null, i: number) {
  if (v === null) return "N/A";
  if (i === 4) return "$" + v.toFixed(4);
  return i === 3 ? Math.round(v) + " ms" : v.toFixed(1) + "%";
}
export function summarize(rows: Result[]) {
  const groups = new Map<string, Result[]>();
  for (const row of rows) {
    if (!groups.has(row.model)) groups.set(row.model, []);
    groups.get(row.model)!.push(row);
  }
  return Array.from(groups, ([name, data], i) => {
    let passed = 0,
      score = 0,
      latency = 0,
      cost = 0;
    const history = data.map((row, j) => {
      const n = j + 1;
      passed += Number(row.passed);
      score += row.score;
      latency += row.latency ?? 0;
      cost += row.cost ?? 0;
      return [
        (100 * passed) / n,
        score / n,
        (100 * (n - passed)) / n,
        row.latency === null ? null : latency / n,
        row.cost === null ? null : cost,
      ];
    });
    return {
      name,
      color: palette[i % palette.length],
      passed,
      count: data.length,
      history,
      values: history.at(-1)!,
    };
  });
}
type Series = ReturnType<typeof summarize>;
function Lines({
  series,
  metric,
  max,
}: {
  series: Series;
  metric: number;
  max: number;
}) {
  const count = Math.max(...series.map((s) => s.count));
  const [point, set] = useState<number>();
  const selected = Math.min(point ?? count, count);
  const x = (n: number) =>
    count === 1 ? 413 : 86 + (652 * (n - 1)) / (count - 1);
  const y = (v: number) => 218 - (190 * v) / max;
  return (
    <>
      <div className="scroll">
        <svg
          className="series"
          viewBox="0 0 780 260"
          role="img"
          aria-label={"Cumulative " + labels[metric] + " by task"}
        >
          {[0, 1, 2, 3, 4].map((t) => (
            <g key={t}>
              <line
                x1="86"
                x2="738"
                y1={y((t * max) / 4)}
                y2={y((t * max) / 4)}
                stroke="#dce4dc"
              />
              <text x="1" y={y((t * max) / 4) + 4}>
                {format((t * max) / 4, metric)}
              </text>
            </g>
          ))}
          {Array.from({ length: count }, (_, i) => i + 1)
            .filter(
              (t) =>
                t === count ||
                ((t - 1) % Math.ceil(count / 9) === 0 &&
                  count - t >= count / 14),
            )
            .map((t) => (
              <text x={x(t)} y="246" key={t} textAnchor="middle">
                #{t}
              </text>
            ))}
          <line
            x1={x(selected)}
            x2={x(selected)}
            y1="20"
            y2="218"
            stroke="#738e82"
            strokeDasharray="4 4"
          />
          {series.map(
            (s) =>
              s.values[metric] !== null && (
                <g key={s.name}>
                  <polyline
                    className="trace"
                    pathLength="1"
                    fill="none"
                    stroke={s.color}
                    strokeWidth="3"
                    strokeLinejoin="round"
                    points={s.history
                      .map((v, i) => x(i + 1) + "," + y(v[metric]!))
                      .join(" ")}
                  />
                  {s.history[selected - 1]?.[metric] != null && (
                    <circle
                      cx={x(selected)}
                      cy={y(s.history[selected - 1][metric]!)}
                      r="5"
                      stroke="white"
                      fill={s.color}
                    />
                  )}
                </g>
              ),
          )}
          {Array.from({ length: count }, (_, i) => (
            <rect
              key={i}
              x={x(i + 1) - 326 / Math.max(1, count - 1)}
              y="10"
              width={652 / Math.max(count - 1, 1)}
              height="218"
              fill="transparent"
              onPointerEnter={() => set(i + 1)}
              onClick={() => set(i + 1)}
            />
          ))}
        </svg>
      </div>
      <label className="scrubber">
        Through task {selected} of {count}
        <input
          aria-label="Inspect task"
          type="range"
          min="1"
          max={count}
          value={selected}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      <div className="keyline">
        {series.map((s) => (
          <span key={s.name}>
            <b style={{ background: s.color }} />
            {s.name}{" "}
            <strong>
              {format(s.history[selected - 1]?.[metric] ?? null, metric)}
            </strong>
          </span>
        ))}
      </div>
    </>
  );
}
export function Comparison({ series }: { series: Series }) {
  const [mode, change] = useState(
    Math.max(0, modes.indexOf(localStorage.labChart)),
  );
  const [metric, choose] = useState(0);
  const peak = Math.max(0, ...series.map((s) => s.values[metric] ?? 0));
  const max = metric < 3 ? 100 : peak || 1;
  const missing = series.every((s) => s.values[metric] === null);
  return (
    <article className="comparison">
      <div className="row spread">
        <h3>Model comparison</h3>
        <div className="tabs" role="group" aria-label="Chart type">
          {[ChartNoAxesColumn, ChartPie, ChartLine].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={mode === i}
              onClick={() => {
                change(i);
                localStorage.labChart = modes[i];
              }}
            >
              <Icon />
              {modes[i]}
            </button>
          ))}
        </div>
      </div>
      <div className="metrics">
        {labels.map((v, i) => (
          <button key={v} onClick={() => choose(i)} aria-pressed={metric === i}>
            {v}
          </button>
        ))}
      </div>
      {missing ? (
        <p>
          Replay outputs have no recorded {metric === 3 ? "latency" : "cost"}.
          Select a percentage metric.
        </p>
      ) : (
        <>
          <div key={mode + "-" + metric} className="chartBody">
            {mode === 2 ? (
              <Lines series={series} metric={metric} max={max} />
            ) : (
              <div className={mode === 1 ? "rings" : "bars"}>
                {series.map((s) => {
                  const v = s.values[metric],
                    ratio = (v ?? 0) / max;
                  return mode === 1 ? (
                    <div className="dial" key={s.name}>
                      <svg
                        viewBox="0 0 150 150"
                        role="img"
                        aria-label={s.name + " " + format(v, metric)}
                      >
                        <circle
                          cx="75"
                          cy="75"
                          r="61"
                          fill="none"
                          stroke="#e8ede7"
                          strokeWidth="15"
                        />
                        <circle
                          className="arc"
                          cx="75"
                          cy="75"
                          r="61"
                          fill="none"
                          stroke={s.color}
                          strokeWidth="15"
                          pathLength="100"
                          strokeDasharray="100"
                          strokeDashoffset={100 - 100 * ratio}
                          transform="rotate(-90 75 75)"
                        />
                        <text
                          x="75"
                          y="81"
                          textAnchor="middle"
                          fontSize={metric === 4 ? 16 : 21}
                          fontWeight="600"
                        >
                          {format(v, metric)}
                        </text>
                      </svg>
                      <strong>{s.name}</strong>
                      <small>
                        {s.passed} / {s.count} passed
                      </small>
                    </div>
                  ) : (
                    <div key={s.name} className="bar">
                      <span>
                        {s.name}
                        <small>
                          {s.passed} / {s.count} passed
                        </small>
                      </span>
                      <div className="track">
                        <div
                          style={{
                            width: 100 * ratio + "%",
                            background: s.color,
                          }}
                        />
                      </div>
                      <strong>{format(v, metric)}</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <small>
            {mode === 2
              ? "Each point includes all tasks through that number. "
              : ""}
            {metric === 0
              ? "Share of tasks meeting the pass threshold."
              : metric === 1
                ? "Mean task score, including partial credit."
                : metric === 2
                  ? "Share of tasks below the pass threshold."
                  : (metric === 3
                      ? "Mean time per task. "
                      : "Total simulated cost. ") +
                    (peak
                      ? "Scale ends at " + format(max, metric) + ". "
                      : "All measured values are zero. ") +
                    "Replay is unmeasured."}
          </small>
        </>
      )}
    </article>
  );
}

function cell(value: string | number | null) {
  if (typeof value !== "string") return value ?? "";
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, " ");
  return /^[\s]*[=+@'"-]/.test(text) ? "'" + text : text;
}
export function Sheets({ rows, series }: { rows: Result[]; series: Series }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, toggle] = useState(false),
    [message, show] = useState("");
  const data = detail
    ? [
        [
          "Model",
          "Task",
          "Prompt",
          "Expected",
          "Actual",
          "Score (%)",
          "Outcome",
          "Latency (ms)",
          "Estimated USD",
          "Error",
        ],
        ...rows.map((r) => [
          r.model,
          r.task,
          r.prompt,
          r.expected,
          r.actual ?? "",
          r.score,
          r.passed ? "Pass" : "Fail",
          r.latency,
          r.cost,
          r.error,
        ]),
      ]
    : [
        [
          "Model",
          "Tasks",
          "Passed",
          "Success (%)",
          "Accuracy (%)",
          "Failure (%)",
          "Mean latency (ms)",
          "Estimated USD",
        ],
        ...series.map((s) => [
          s.name,
          s.count,
          s.passed,
          ...s.values.map((v) => (v === null ? null : Number(v.toFixed(6)))),
        ]),
      ];
  const tsv = data.map((row) => row.map(cell).join("\t")).join("\n");
  return (
    <>
      <button
        disabled={!rows.length}
        onClick={() => {
          show("");
          dialog.current?.showModal();
        }}
      >
        <Sheet />
        Google Sheets
      </button>
      <dialog ref={dialog} aria-label="Export to Google Sheets">
        <h2>Export to Google Sheets</h2>
        <p>
          Copy the table, open a spreadsheet and paste into cell A1. Nothing is
          sent to Google until you paste.
        </p>
        <label>
          Table
          <select
            aria-label="Export table"
            value={Number(detail)}
            onChange={(e) => {
              toggle(!!+e.target.value);
              show("");
            }}
          >
            <option value="0">Model summary</option>
            <option value="1">All task results</option>
          </select>
        </label>
        <small>
          {data.length - 1} data rows ·{" "}
          {detail
            ? "Includes prompts and answers. Line breaks are flattened."
            : "Excludes prompts and answers."}
        </small>
        <textarea
          aria-label="Spreadsheet preview"
          readOnly
          rows={5}
          value={tsv}
          onFocus={(e) => e.target.select()}
        />
        <div className="row">
          <button
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(tsv);
                show("Copied. Paste into A1.");
              } catch {
                show("Select the preview and copy manually.");
              }
            }}
          >
            Copy table
          </button>
          <a
            href="https://sheets.new"
            target="_blank"
            rel="noopener noreferrer"
          >
            New sheet ↗
          </a>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <small role="status">{message}</small>
      </dialog>
    </>
  );
}
