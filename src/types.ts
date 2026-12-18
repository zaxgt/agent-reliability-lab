export type Task = { prompt: string; expected: string; actual?: string };
export type Result = Task & {
  model: string;
  task: number;
  latency: number | null;
  cost: number | null;
  score: number;
  passed: boolean;
  error: string;
};
export type Model = {
  id: number;
  name: string;
  replay?: boolean;
  reliability: number;
  latency: number;
  cost: number;
};
export type Metrics = {
  count: number;
  passed: number;
  accuracy: number;
  latency: number | null;
  cost: number | null;
  measured: number;
};
export type Run = {
  id: number;
  name: string;
  created: string;
  agents: Model[];
  dataset: number;
  datasetName: string;
  status: string;
  total: number;
  evaluator: string;
  threshold: number;
  seed: number;
  sample: boolean;
  metrics: Metrics;
};
export type State = {
  models: Model[];
  datasets: { name: string; id: number; tasks: Task[]; sample?: boolean }[];
  runs: Run[];
  evaluators: string[];
};
import { token, hosted } from "./Auth";
export const base =
  (import.meta.env.VITE_API_URL ||
    (hosted ? "https://agent-reliability-lab.onrender.com" : "")) + "/api/";
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(base + url, {
    headers: {
      "Content-Type": "application/json",
      ...(hosted ? { Authorization: "Bearer " + (await token()) } : {}),
    },
    ...(body
      ? {
          method: "POST",

          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!res.ok) throw Error((await res.json()).error || "Request failed");
  return res.json();
}
