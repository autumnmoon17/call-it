# The skill's second recorded run: a different app, a smaller model

A test of [`flagsmith-experiment`](../skills/flagsmith-experiment) on [`examples/pricing-cta`](../examples/pricing-cta),
a one-button page it had never seen, from an empty design to a rolled-out winner: all nine phases. It is generated
from the agent's transcript; long outputs are trimmed and paths on our machine are shortened.

- **Agent:** Claude Code subagent, model `claude-haiku-5-5`.
- **Who said yes:** this was a sandbox test, so the four STOP gates were answered by the operator session that
  launched the run, not by a person. Each answer says so. The agent still stopped at every gate and waited.
- **Environment:** the Flagsmith project's Development environment, on a flag made for this test.
- **Traffic:** 1,000 simulated visitors through the Flagsmith Node SDK ([`visitors.mjs`](../examples/pricing-cta/visitors.mjs)),
  with click rates declared in that file. The result tests the skill's mechanics. It is not a finding.
- **Agent working time:** about 9.5 minutes across the six stretches between gates.

## Token count

| | |
| --- | --- |
| Model requests | 24 |
| Tool calls | 19 |
| Context added by the whole run | **30,914 tokens** (from 75,026 before the skill loaded to 105,940 at the end) |
| Output tokens | 16,738 |

Counted the same way as in [`skill-run.md`](skill-run.md). This run is larger than the first because it covers all
nine phases, and the agent wrote the design file and the page's instrumentation itself.

## The run

<details><summary><b>Operator's brief</b> (the task the agent was given)</summary>

> You are a recorded TEST run of the `flagsmith-experiment` Agent Skill on a small sample app, in a sandbox. Token use is measured, so be economical: always pass `--jq`, never print whole API responses, don't re-read files, keep messages short.
> 
> Invoke the skill with the Skill tool (`flagsmith-experiment`) and follow it exactly, phase by phase.
> 
> The job: A/B test the call-to-action copy on the sample page in `call-it\examples\pricing-cta` (files `index.html`, `app.js`). Control: the button says "Start free" (flag value `start_free`). Variant: "Try it free for 14 days" (value and key `try_14_days`). Flag name `pricing_cta`. Success is a click on the button: event `cta_clicked` (occurrence, up, expected `increase`). Guardrail: event `bounced` (occurrence, direction `down`, expected `not_increase`). Split 50/50, rollout 100% at start. Stopping rule: 400 identities per arm, then one results refresh and the decision. Write the design to `examples/pricing-cta/experiment.md`.
> 
> Setup facts: start every Bash command with `export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ` . That key is the project's Development environment, a sandbox; use only that environment. The `flagsmith` CLI is installed and authenticated. The skill's scripts are at `skills/flagsmith-experiment/scripts/` relative to that folder. Do not touch any flag, metric or experiment you did not create (others exist in this project).
> 
> Phase 3: instrument only `examples/pricing-cta/app.js`, using the browser SDK as an ES module from `https://cdn.jsdelivr.net/npm/@flagsmith/flagsmith@12.6.0/+esm`, the environment key `Wz4Zdt8VBpeB3iqQmP6VBy`, and a stable visitor id kept in localStorage. It must never throw if Flagsmith is unreachable.
> 
> Gates: this is a sandbox, so the STOP gates are answered by the operator session that launched you, not by a person. Still treat them exactly as the skill says: at every STOP, end your turn with at most 8 lines saying exactly what will change, and wait for a reply. Never continue past a gate without one.
> 
> Traffic: after the start gate and the wiring check, stop and say you are ready for traffic. The operator will run simulated visitors and tell you when the stopping rule is met. Then do Phase 6 (one refresh, foreground, 180 s timeout), Phase 7, and stop at the Phase 8 gate. After that gate is answered, do Phase 8, record the result in `examples/pricing-cta/experiment.md`, and finish with a 6-line summary including every id you created. Do not commit or push. Never print credentials.

</details>

`Skill: flagsmith-experiment`

*(the skill's `SKILL.md` is loaded here)*

```text
PreToolUse:mcp__ccd_turn__update_plan hook error: Not shown: you are a subagent, and the app shows only the main conversation's task list and wrap-up. Do not call update_plan or wrap_up again; carry on with your task and report your result as usual.
```

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && flagsmith config --jq '{project: .project.name, environment: .environment.name}' && ENV=$(flagsmith config --jq .environment.value) && flagsmith api "api/v1/environments/$ENV/warehouse-connections/" --jq '[(.results? // .)[] | {status, events: .total_events_received}]'
```

```text
{"environment":"Development","project":"Call It"}
[{"events":3861,"status":"connected"}]
```

```bash
cd "~/.claude/skills/flagsmith-experiment" && cat references/api.md && echo ---- && cat references/instrument.md && echo ---- && cd "call-it/examples/pricing-cta" && cat index.html && echo ---- && cat app.js && echo ---- && ls -la "call-it/skills/flagsmith-experiment/scripts/"
```

```text
# Experimentation API through the CLI

All paths go through `flagsmith api`, which applies the CLI's credentials. `$ENV` is the environment's client-side
key, `$ID` an experiment id. Add `--jq` to every call and select only what you need.

| Job | Call |
| --- | --- |
| Warehouse status | `GET api/v1/environments/$ENV/warehouse-connections/` |
| Enable managed warehouse | `POST …/warehouse-connections/` `{"warehouse_type":"flagsmith","name":"Flagsmith"}` |
| List metrics | `GET api/v1/environments/$ENV/experiment-metrics/` |
| Create metric | `POST …/experiment-metrics/` `{"name","aggregation","direction","definition":{"version":1,"event"}}` |
| List experiments | `GET api/v1/environments/$ENV/experiments/` |
| Create experiment (draft) | `POST …/experiments/` (body below, `rollout_percentage: 0` so no one is enrolled yet) |
| Start | `POST …/experiments/$ID/start/` (status `running`, locks the flag; then raise the rollout with PATCH) |
… (142 more lines)
```

**Agent**

Phase 0 passed: environment is Development (sandbox key), and the managed warehouse is connected with 3,861 events.

STOP, Phase 1 design. Nothing has changed yet. Reply yes to proceed:

1. Change: the button copy in `examples/pricing-cta` shows "Start free" (control, `start_free`) or "Try it free for 14 days" (`try_14_days`), chosen by flag `pricing_cta`.
2. Success: `cta_clicked` (occurrence, up, expect increase). Guardrail: `bounced` (occurrence, down, expect not_increase).
3. Hypothesis: the 14-day wording raises CTA clicks versus "Start free", with no rise in bounces.
4. Split 50/50, rollout 100% at start. Stop after 400 identities per arm, then one results refresh and the decision.
5. Phase 2 will first check that no flag, metric or experiment named `pricing_cta` or these event names already exists, so nothing you did not create is touched.

**Human**

> Operator (sandbox test, not a person): yes, the design is approved. Continue to Phase 2 and stop at the next STOP gate.

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && echo "FLAGS:" && flagsmith feature list --jq '[.[]? // .results[]? | select(.name=="pricing_cta") | .name]' ; echo "METRICS:" && flagsmith api "api/v1/environments/$ENV/experiment-metrics/" --jq '[(.results? // .)[] | select(.definition.event=="cta_clicked" or .definition.event=="bounced") | {id, name, event: .definition.event}]' ; echo "EXPERIMENTS:" && flagsmith api "api/v1/environments/$ENV/experiments/" --jq '[(.results? // .)[] | select(.name|test("pricing|cta";"i")) | {id, name, status}]'
```

```text
FLAGS:
[]
METRICS:
[]
EXPERIMENTS:
[]
```

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && flagsmith feature get pricing_cta --jq '{id, name}' 2>&1 | head -3; flagsmith feature list --jq 'length' 2>&1 | head -2
```

```text
Error: feature "pricing_cta" not found in project 56717
Run `flagsmith feature list` to see the features in this project.
2
```

**Agent**

The flag does not exist yet, and no matching metrics or experiments were found. Creating the flag, variant and metrics now.

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && flagsmith feature create pricing_cta --value start_free --enabled --jq '{id, name}' && flagsmith feature variant add pricing_cta --value try_14_days --key try_14_days --weight 0 --jq '.' | head -c 300; echo; flagsmith feature get pricing_cta --jq '{id, type, variants: [.variants[]? | {id, key}]}' && echo '{"name":"CTA clicked","aggregation":"occurrence","direction":"up","definition":{"version":1,"event":"cta_clicked"}}' | flagsmith api "api/v1/environments/$ENV/experiment-metrics/" --input - --jq '{id, name}' && echo '{"name":"Bounced","aggregation":"occurrence","direction":"down","definition":{"version":1,"event":"bounced"}}' | flagsmith api "api/v1/environments/$ENV/experiment-metrics/" --input - --jq '{id, name}'
```

```text
{"id":308389,"name":"pricing_cta"}
✓ Added variant try_14_days (38768) to pricing_cta

{"id":308389,"type":"multivariate","variants":[{"id":38768,"key":"try_14_days"}]}
{"id":1811,"name":"CTA clicked"}
{"id":1812,"name":"Bounced"}
```

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && cat <<'EOF' | flagsmith api "api/v1/environments/$ENV/experiments/" --input - --jq '{id, name, status, rollout: .experiment_rollout.rollout_percentage}'
{
  "feature": 308389,
  "name": "Pricing CTA copy test",
  "hypothesis": "The 14-day trial wording 'Try it free for 14 days' raises CTA clicks versus 'Start free', without raising bounces.",
  "metrics": [
    {"metric": 1811, "expected_direction": "increase"},
    {"metric": 1812, "expected_direction": "not_increase"}
  ],
  "experiment_rollout": {
    "enabled": true,
    "rollout_percentage": 0,
    "feature_state_value": {"type": "string", "value": "start_free"},
    "multivariate_feature_state_values": [
      {"multivariate_feature_option": 38768, "percentage_allocation": 50}
    ]
… (3 more lines)
```

```text
{"id":1762,"name":"Pricing CTA copy test","rollout":null,"status":"created"}
```

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && flagsmith api "api/v1/environments/$ENV/experiments/1762/" --jq '{id, status, rollout: (.experiment_rollout // .rollout // .environment_rollout // null) | (if type=="object" then {rollout_percentage, enabled} else . end)}'
```

```text
{"id":1762,"rollout":{"enabled":true,"rollout_percentage":0},"status":"created"}
```

**Agent**

Phase 2 is done. Created in Development (environment key Wz4...):
- Flag `pricing_cta` (id 308389), control `start_free`, variant `try_14_days` (id 38768).
- Metrics `CTA clicked` (id 1811, `cta_clicked`, up) and `Bounced` (id 1812, `bounced`, down).
- Draft experiment `Pricing CTA copy test` (id 1762), 50/50, rollout 0%, status created.

STOP, Phase 3 code diff (only `examples/pricing-cta/app.js` changes; nothing applied yet):
1. Import Flagsmith 12.6.0 from jsDelivr as an ES module, init with key Wz4..., events on, all calls in try/catch.
2. Persist a visitor id in localStorage and identify with it.
3. Read `pricing_cta` with getExperimentFlag and set the button text to "Try it free for 14 days" or "Start free".
4. Track `cta_clicked` on click; flush events on pagehide.
Question: what fires `bounced`? Its trigger is not in the brief, so I plan to track it on pagehide when no CTA click happened. Yes to the diff and that trigger, or say what to use instead?

**Human**

> Operator (sandbox test, not a person): yes to the diff, and yes to that trigger: track `bounced` on pagehide when no CTA click happened. Apply it, do Phase 4, and stop at the Phase 5 STOP gate.

`Read call-it/examples/pricing-cta/app.js`

```text
1	// A deliberately small page for trying the flagsmith-experiment skill: one button, one success event.
2	// Not instrumented yet. The skill's Phase 3 adds the Flagsmith calls.
3	
4	const button = document.getElementById('cta');
5	
6	button.addEventListener('click', () => {
7	  document.getElementById('thanks').hidden = false;
8	  button.disabled = true;
9	});
10
```

`Write` (the approved change)

```js
call-it/examples/pricing-cta/app.js
// Pricing CTA copy test: Flagsmith experiment on flag pricing_cta (control start_free, variant try_14_days).
// Everything Flagsmith-related is wrapped so the page keeps working if the CDN or the API is unreachable.

const ENV_KEY = 'Wz4Zdt8VBpeB3iqQmP6VBy';
const FLAG = 'pricing_cta';
const CDN = 'https://cdn.jsdelivr.net/npm/@flagsmith/flagsmith@12.6.0/+esm';

const button = document.getElementById('cta');
let clicked = false;

function visitorId() {
  try {
    let id = localStorage.getItem('pricing_cta_visitor');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem('pricing_cta_visitor', id);
    }
    return id;
  } catch (e) {
    return `anon-${Math.random().toString(36).slice(2)}`;
  }
}

let flagsmith = null;

const loading = (async () => {
  try {
    const mod = await import(CDN);
    const fs = mod.default;
    await fs.init({ environmentID: ENV_KEY, enableEvents: true });
    await fs.identify(visitorId());
    const flag = fs.getExperimentFlag(FLAG);
    if ((flag?.value ?? 'start_free') === 'try_14_days') {
      button.textContent = 'Try it free for 14 days';
    }
    flagsmith = fs;
  } catch (e) {
    flagsmith = null; // control copy stays; page still works
  }
})();

function track(name) {
  try {
    if (flagsmith) flagsmith.trackEvent(name);
  } catch (e) { /* never break the page */ }
}

button.addEventListener('click', () => {
  clicked = true;
  document.getElementById('thanks').hidden = false;
  button.disabled = true;
  loading.then(() => track('cta_clicked')).catch(() => {});
});

addEventListener('pagehide', () => {
  try {
    if (!clicked) track('bounced');
    if (flagsmith) Promise.resolve(flagsmith.flushEvents()).catch(() => {});
  } catch (e) { /* never break the page */ }
… (1 more lines)
```

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && bash skills/flagsmith-experiment/scripts/wiring-check.sh pricing_cta 1762 2>&1 | tail -30
```

```text
ok   multivariate: 1 variation(s) besides control
ok   every variation has a key
ok   stable: the same identity resolves to 'start_free' twice
skip split check: the experiment is not running yet (all identities get control until it starts)
ok   warehouse connected: 3861 events, 8 distinct names
```

**Agent**

Wiring check passed except for the split check, which only runs once the experiment is started. The skill also asks for one play-through in this non-production environment, so I'll load the page and click once.

```text
opened file:///call-it/examples/pricing-cta/index.html in the preview pane (files outside the project folder render as static snapshots)


Tab Context:
- Executed on tabId: tab-5
- Available tabs:
  • tabId tab-5: "Directory listing for /" ("http://localhost:5192/")
```

```text
Found 1 match(es) for "Start free":
- button "Start free" [ref_4] type="button"


Tab Context:
- Executed on tabId: tab-6
- Available tabs:
  • tabId tab-6: "Pricing: a sample page for the flagsmith-experiment skill" ("data:")
```

**Agent**

Phase 4 is only partly verified, so I'm stopping at the Phase 5 gate with that stated.

STOP, Phase 5 start. Nothing has been started yet. Reply yes to start:
1. Start experiment 1762 `Pricing CTA copy test` in Development at 100% rollout, 50/50 split (`start_free` / `try_14_days`).
2. Judged on `cta_clicked` (expect increase). Guardrail `bounced` (expect not_increase).
3. Phase 3 is applied: `examples/pricing-cta/app.js` is rewritten with the Flagsmith wiring, and `index.html` is unchanged.
4. Phase 4 wiring check passed (multivariate, keys, stable bucketing, warehouse connected). The play-through is not done: the browser pane shows the page as a static snapshot, so clicks would not send events. A local server would let me verify it.
5. Traffic is not started until you say so.

**Human**

> Operator (sandbox test, not a person): yes, start experiment 1762 in Development at 100%, 50/50. I reviewed app.js; the play-through can be skipped. Do the start, the rollout PATCH and the wiring check with 24 identities (run it in the foreground with a 170 s timeout), then stop and say you are ready for traffic.

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && flagsmith api "api/v1/environments/$ENV/experiments/1762/start/" -X POST --jq .status && cat <<'EOF' | flagsmith api "api/v1/environments/$ENV/experiments/1762/rollout/" -X PATCH --input - --jq '{rollout: .experiment_rollout.rollout_percentage, split: [.experiment_rollout.multivariate_feature_state_values[]?.percentage_allocation]}'
{
  "enabled": true,
  "rollout_percentage": 100,
  "feature_state_value": {"type": "string", "value": "start_free"},
  "multivariate_feature_state_values": [
    {"multivariate_feature_option": 38768, "percentage_allocation": 50}
  ]
}
EOF
grep -n -i 'identit\|\$1\|\$2\|\${' skills/flagsmith-experiment/scripts/wiring-check.sh | head -20
```

```text
running
{"rollout":null,"split":[]}
2:# wiring-check.sh <flag> [experiment-id] [identities=40]
6:#   2. one identity resolves to the same variation every time (stable bucketing)
7:#   3. once the experiment runs, identities land in every arm (the split reaches the code)
15:flag="${1:?usage: wiring-check.sh <flag> [experiment-id] [identities]}"
16:exp="${2:-}"
17:n="${3:-40}"
18:env="${FLAGSMITH_ENVIRONMENT:-$(flagsmith config --jq .environment.value 2>/dev/null)}"
25:read -r kind variations unkeyed <<<"${mv:-none 0 0}"
26:if [ "$kind" = "multivariate" ] && [ "${variations:-0}" -ge 1 ]; then ok "multivariate: $variations variation(s) besides control"; else bad "$flag is '$kind' with ${variations:-0} variation(s): create it multivariate before collecting data"; fi
27:if [ "${unkeyed:-0}" = "0" ]; then ok "every variation has a key"; else bad "$unkeyed variation(s) have no key and will record no exposures"; fi
29:a=$(flagsmith eval "$flag" --identity wiring-check-stable --jq .value 2>/dev/null)
30:b=$(flagsmith eval "$flag" --identity wiring-check-stable --jq .value 2>/dev/null)
… (5 more lines)
```

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && flagsmith api "api/v1/environments/$ENV/experiments/1762/" --jq '{status, rollout: .experiment_rollout.rollout_percentage, split: [.experiment_rollout.multivariate_feature_state_values[]?.percentage_allocation]}' && timeout 170 bash skills/flagsmith-experiment/scripts/wiring-check.sh pricing_cta 1762 24 2>&1 | tail -20
```

```text
{"rollout":100,"split":[50],"status":"running"}
ok   multivariate: 1 variation(s) besides control
ok   every variation has a key
ok   stable: the same identity resolves to 'start_free' twice
ok   split reaches every arm over 24 identities: start_free=11, try_14_days=13
ok   warehouse connected: 3861 events, 8 distinct names
```

**Agent**

Experiment 1762 is running in Development at 100% rollout with a 50/50 split. The wiring check passed over 24 identities: `start_free` 11, `try_14_days` 13, stable bucketing, warehouse connected.

Ready for traffic. Tell me when the stopping rule is met (400 identities per arm, 800 total). Then I'll run one results refresh (foreground, 180 s timeout) and stop at the Phase 8 gate.

Ids created so far:
- Flag `pricing_cta`: 308389
- Variant `try_14_days`: 38768
- Metric `CTA clicked`: 1811
- Metric `Bounced`: 1812
- Experiment `Pricing CTA copy test`: 1762

**Human**

> Operator (sandbox test, not a person): traffic is done. 1,000 simulated visitors went through the Node SDK (try_14_days 490, start_free 510), so the stopping rule of 400 per arm is met. Continue with Phase 6 (one results refresh, foreground, 180 s timeout) and Phase 7, then stop at the Phase 8 gate.

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && timeout 180 bash skills/flagsmith-experiment/scripts/status.sh 1762 --refresh 2>&1 | tail -20
```

```text
(results refresh requested, waiting 60 s)
Pricing CTA copy test · running · rollout 100%
split: control 510 / try_14_days 490 · SRM ok (chi2 0.4 < 10.828, local check; Flagsmith returned none) · as of 2026-11-28T18:37Z
- CTA clicked [increase]: control 117/510 (22.9%) vs try_14_days 156/490 (31.8%)
    try_14_days: between +10.3% and +67.3%, best guess +38.8%, chance 99.6% -> WIN
- Bounced [not_increase]: control 193/510 (37.8%) vs try_14_days 201/490 (41%)
    try_14_days: between -8.3% and +25.1%, best guess +8.4%, chance 16.2% -> GUARDRAIL OK so far (harm up to +25.1% not ruled out)
```

**Agent**

Phase 6 and Phase 7 are done: one refresh, foreground, and results read against the skill's rules.

- SRM: fine (chi-square 0.4, local check; Flagsmith returned no SRM result). Split: control 510, `try_14_days` 490.
- Primary, CTA clicked (increase): 22.9% vs 31.8%. Interval +10.3% to +67.3%, chance 99.6%. Clear win.
- Guardrail, Bounced (not_increase): 37.8% vs 41.0%. Interval -8.3% to +25.1%, chance 16.2%. Not a proven harm, but the interval still allows a bounce rise of up to 25%, so the guardrail is not cleared.

STOP, Phase 8. Nothing has changed yet. Reply yes to proceed:
1. End experiment 1762 in Development and serve `try_14_days` to everyone (flag `pricing_cta`, variant id 38768).
2. Flagsmith then evaluates a fresh visitor to confirm they get the variant.
3. The guardrail is still open (bounce interval crosses zero), so the decision carries that caveat.
4. Alternative: keep control with `rollout_decision=control`, or leave it running.
5. Results freeze at the end, and the flag becomes editable again.

**Human**

> Operator (sandbox test, not a person): yes, end experiment 1762 and serve try_14_days to everyone in Development, with the guardrail caveat recorded. Do Phase 8, verify with a fresh identity, record the result in examples/pricing-cta/experiment.md, and finish with the 6-line summary.

```bash
export FLAGSMITH_ENVIRONMENT=Wz4Zdt8VBpeB3iqQmP6VBy && ENV=$(flagsmith config --jq .environment.value) && echo '{"rollout_decision":"variant","rollout_variant":38768}' | flagsmith api "api/v1/environments/$ENV/experiments/1762/complete/" --input - --jq '{status, is_final: .results.is_final}' ; flagsmith eval pricing_cta --identity "fresh-$RANDOM" --jq .value
```

```text
{"is_final":null,"status":"completed"}
try_14_days
```

`Write` (the approved change)

```js
call-it/examples/pricing-cta/experiment.md
# Pricing CTA copy test

Environment: Development (sandbox). Result: `try_14_days` served to everyone, experiment completed.

## Design
- Change: button copy. Control `start_free` shows "Start free"; variant `try_14_days` shows "Try it free for 14 days". Rendered in `app.js`.
- Hypothesis: the 14-day trial wording raises CTA clicks versus "Start free", without raising bounces.
- Primary: `cta_clicked` (occurrence, up, expected increase).
- Guardrail: `bounced` (occurrence, down, expected not_increase). Tracked on pagehide when no CTA click happened.
- Split 50/50, rollout 100% at start. Stopping rule: 400 identities per arm, then one results refresh.

## Ids
- Flag `pricing_cta`: 308389 (multivariate; control `start_free`; variant `try_14_days` id 38768)
- Metrics: `CTA clicked` 1811 (`cta_clicked`), `Bounced` 1812 (`bounced`)
- Experiment `Pricing CTA copy test`: 1762

## Result (one refresh at stopping rule)
- Split: control 510, try_14_days 490. SRM ok (chi-square 0.4, local check; Flagsmith returned none).
- CTA clicked: control 117/510 (22.9%) vs try_14_days 156/490 (31.8%). Interval +10.3% to +67.3%, chance 99.6%. Win.
- Bounced: control 193/510 (37.8%) vs try_14_days 201/490 (41.0%). Interval -8.3% to +25.1%, chance 16.2%. Not cleared: the interval still allows a bounce rise of up to 25%.

## Decision
- Served `try_14_days` to everyone in Development (`rollout_decision=variant`, variant 38768). Experiment status: completed.
- Verified: a fresh identity evaluates to `try_14_days`.
- Caveat recorded: the guardrail is open. Bounce rate may have risen; the data cannot rule that out.
- Traffic was 1,000 simulated visitors through the Node SDK, not real users. Treat the result as a wiring and sandbox result, not a production result.
- Follow-up (not done): a PR to remove the losing branch, if the team accepts the decision.
```

```text
File created successfully at: call-it/examples/pricing-cta/experiment.md (file state is current in your context — no need to Read it back)
```

**Agent**

The experiment finished in Development: `try_14_days` is now served to everyone, with the bounce guardrail still open. Nothing was committed or pushed.

1. Experiment 1762 `Pricing CTA copy test` completed with the variant (`rollout_decision=variant`). A fresh identity evaluates to `try_14_days`.
2. Result on 510 control / 490 variant: CTA clicks rose from 22.9% to 31.8% (interval +10.3% to +67.3%, chance 99.6%).
3. Guardrail `bounced` is not cleared: 37.8% vs 41.0%, interval -8.3% to +25.1%, so a rise of up to 25% is not ruled out.
4. Traffic was 1,000 simulated Node SDK visitors, so this is a sandbox result, not a production one.
5. Written to `call-it\examples\pricing-cta\experiment.md`. `app.js` holds the wiring; `index.html` is unchanged.
6. Ids: flag `pricing_cta` 308389, variant `try_14_days` 38768, metrics `CTA clicked` 1811 and `Bounced` 1812, experiment 1762.
