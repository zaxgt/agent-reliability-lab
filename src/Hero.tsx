import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { hosted, signed } from "./Auth";
export function Brand() {
  return (
    <a className="brand" href="#">
      <img width="34" height="34" src="/mark.svg" />
      Agent Reliability Lab
    </a>
  );
}
export const email = "zac.tristan.walters@gmail.com";
const example = [
  ["Billing", "Billing", "Account", "Billing"],
  ["Shipping", "Shipping", "Shipping", "Shipping"],
  ["Account", "Account", "Technical", "Account"],
  ["Technical", "Technical", "Technical", "Technical"],
  ["Billing", "Account", "Billing", "Billing"],
  ["Account", "Account", "Account", "Account"],
  ["Shipping", "Shipping", "Account", "Technical"],
  ["Technical", "Technical", "Technical", "Technical"],
];
export function Home({ privacy = false }: { privacy?: boolean }) {
  const [index, focus] = useState(1);
  const target = hosted && !signed() ? "#login" : "#experiments";
  return (
    <div className="home">
      <header>
        <Brand />
        <nav>
          <a href="#docs">Docs</a>
          <a href="https://github.com/zaxgt/agent-reliability-lab">
            GitHub <ArrowUpRight />
          </a>
        </nav>
        <a href={target} className="button">
          {hosted && !signed() ? "Sign in" : "Experiments"}
        </a>
      </header>
      {privacy ? (
        <section className="privacy">
          <h1>Privacy and contact</h1>
          <p>
            Firebase Authentication handles email and passwords. The hosted lab
            saves datasets, prompts, outputs, model configurations and scores in
            your Firestore workspace. Render processes runs. Vercel serves the
            interface. Local mode uses SQLite on your computer.
          </p>
          <p>
            Only send data you have permission to share. Live requests go from
            your browser to the endpoint you choose. Your model key stays in the
            form until you clear it or leave the page. That provider may log
            prompts and charge for usage.
          </p>
          <p>
            Records remain until removed. For access, deletion or a security
            report, contact <a href={"mailto:" + email}>{email}</a>.
          </p>
        </section>
      ) : (
        <>
          <section className="hero">
            <div>
              <h1>
                Which agent <br />
                would you <br />
                ship?
              </h1>
              <p>
                Run the same tasks across models. Compare accuracy, time and
                estimated cost, then inspect the answers that failed.
              </p>
              <a className="primary" href={hosted ? target : "#dashboard"}>
                {hosted ? "Open experiments" : "Open dashboard"}{" "}
                <ArrowUpRight />
              </a>
            </div>
            <div className="paper">
              <div className="row spread">
                <strong>Support routing</strong>
                <small>Interactive example</small>
              </div>
              <p>Correct decisions per model</p>
              {["Atlas Pro", "Nova Mini", "Orbit v2"].map((m, j) => {
                const n = example.filter((r) => r[0] === r[j + 1]).length;
                return (
                  <button
                    key={m}
                    className={"sampleBar " + (index === j ? "chosen" : "")}
                    onClick={() => focus(j)}
                  >
                    <span>{m}</span>
                    <span className="segments">
                      {example.map((r, i) => (
                        <b
                          key={i}
                          className={r[0] === r[j + 1] ? "pass" : "miss"}
                        />
                      ))}
                    </span>
                    <strong>{n}/8</strong>
                  </button>
                );
              })}
              <div className="receipt">
                <small>Misrouted tickets</small>
                {example.map(
                  (r, i) =>
                    r[0] !== r[index + 1] && (
                      <div className="row spread" key={i}>
                        <code>#{i + 1}</code>
                        <span>
                          {r[0]} → {r[index + 1]}
                        </span>
                      </div>
                    ),
                )}
              </div>
            </div>
          </section>
          <section className="about">
            <h2>Behind the lab</h2>
            <div>
              <p>
                I built this project to get hands-on experience with AI-assisted
                “vibe coding”, then debugged it myself.
              </p>
              <a href={"mailto:" + email}>Zax · {email}</a>
            </div>
          </section>
        </>
      )}
      <footer>
        <span>Agent Reliability Lab / MIT</span>
        <a href="#privacy">Privacy and contact</a>
      </footer>
    </div>
  );
}
