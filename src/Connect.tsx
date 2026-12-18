import { useState, useRef, useEffect } from "react";
import { api, base, type State, type Task } from "./types";
import { hosted, token } from "./Auth";
export function Connect({ state }: { state: State }) {
  const [id, pick] = useState(state.datasets[0].id),
    [msg, status] = useState(""),
    [busy, wait] = useState(false);
  const dataset = state.datasets.find((d) => d.id === id)!;
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const url = new URL(base + "submit", location.href);
  return (
    <>
      <article>
        <h3>Run a chat model</h3>
        <p>
          Use an OpenAI-compatible chat completions endpoint with browser access
          enabled. Local Ollama can run free. Remote providers may bill your
          account. Only prompts go to the model.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            const endpoint = new URL(String(values.get("endpoint")));
            if (
              endpoint.protocol !== "https:" &&
              !(
                endpoint.protocol === "http:" &&
                ["127.0.0.1", "localhost"].includes(endpoint.hostname)
              )
            )
              return status("Use HTTPS or a local server.");
            const key = String(values.get("key")).trim(),
              model = String(values.get("model")).trim();
            if (
              !confirm(
                "Send " +
                  dataset.tasks.length +
                  " prompts " +
                  (key ? "and your key " : "") +
                  "to " +
                  endpoint.origin +
                  " using " +
                  model +
                  "? Your provider may charge you. Results will be saved in the lab.",
              )
            )
              return;
            const control = new AbortController();
            controller.current = control;
            wait(true);
            try {
              const tasks: Task[] = [];
              for (const task of dataset.tasks) {
                control.signal.throwIfAborted();
                status(
                  "Request " +
                    (tasks.length + 1) +
                    " / " +
                    dataset.tasks.length,
                );
                const response = await fetch(endpoint, {
                  method: "POST",
                  signal: AbortSignal.any([
                    control.signal,
                    AbortSignal.timeout(60000),
                  ]),
                  credentials: "omit",
                  redirect: "error",
                  headers: {
                    "Content-Type": "application/json",
                    ...(key ? { Authorization: "Bearer " + key } : {}),
                  },
                  body: JSON.stringify({
                    model,
                    messages: [{ role: "user", content: task.prompt }],
                    max_tokens: 512,
                  }),
                });
                if (!response.ok)
                  throw Error("Provider returned HTTP " + response.status);
                const actual = (await response.json()).choices?.[0]?.message
                  ?.content;
                if (typeof actual !== "string" || actual.length > 4000)
                  throw Error(
                    "Expected a text response up to 4,000 characters",
                  );
                tasks.push({ ...task, actual });
              }
              const { id } = await api<{ id: number }>("submit", {
                name: model.slice(0, 39) + " / " + Date.now(),
                tasks,
                evaluator: values.get("mode"),
              });
              location.hash = "run/" + id;
            } catch (err) {
              status(
                String(err) +
                  " · No automatic retries. Check endpoint, CORS and key.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Endpoint
            <input
              required
              type="url"
              name="endpoint"
              defaultValue="http://localhost:11434/v1/chat/completions"
            />
          </label>
          <div className="grid">
            <label>
              Model ID
              <input required name="model" placeholder="llama3.2" />
            </label>
            <label>
              Provider key (optional)
              <input name="key" type="password" autoComplete="off" />
            </label>
          </div>
          <div className="grid">
            <label>
              Dataset
              <select value={id} onChange={(e) => pick(+e.target.value)}>
                {state.datasets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} · {d.tasks.length} calls
                  </option>
                ))}
              </select>
            </label>
            <label>
              Evaluator
              <select name="mode">
                {state.evaluators.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <button disabled={busy} className="primary">
              Review requests
            </button>
            {busy && (
              <button type="button" onClick={() => controller.current?.abort()}>
                Stop
              </button>
            )}
            <small role="status">{msg}</small>
          </div>
        </form>
      </article>
      <article>
        <h3>Send results from a script</h3>
        <p>
          Use a unique run name. The API returns a run ID. Read the report at
          GET /api/runs/ID using the same credentials.
        </p>
        <pre>{`import os, requests, time
r = requests.post("${url}",${hosted ? '\n    headers={"Authorization": "Bearer " + os.environ["LAB_TOKEN"]},' : ""}
    json={"name": "agent-" + str(time.time_ns()),
          "evaluator": "Exact match",
          "tasks": [{"prompt":"2+2","expected":"4","actual":"4"}]})
r.raise_for_status()
print(r.json())`}</pre>
        {hosted && (
          <>
            <p>
              Keep this short-lived Firebase ID token private. It grants access
              to your workspace until expiry.
            </p>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(await token());
                  status("Token copied");
                } catch {
                  status("Clipboard unavailable");
                }
              }}
            >
              Copy temporary LAB_TOKEN
            </button>
          </>
        )}
      </article>
    </>
  );
}
