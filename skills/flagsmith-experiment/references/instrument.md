# Instrumenting the app

Experiments need remote evaluation and an identified user. The SDK records the **exposure** when it evaluates the
experiment flag, and **conversions** only count after an identity's first exposure.

| SDK | Minimum | Exposure (evaluate + record) | Conversion |
| --- | --- | --- | --- |
| JavaScript / browser | `@flagsmith/flagsmith` 12.4.0 | `flagsmith.getExperimentFlag('flag')` | `flagsmith.trackEvent('event', { value })` |
| React | same package | `useExperiment('flag')` (null until loaded) | `useFlagsmith().trackEvent(...)` |
| Node.js | `@flagsmith/nodejs` 9.1.0 | `await fs.getExperimentFlag('flag', id)` | `fs.trackEvent('event', { identifier: id, value })` |
| Python | `flagsmith` 6.3.0 | `fs.get_experiment_flag("flag", identifier=id)` | `fs.track_event("event", identifier=id, value=v)` |
| Go | `flagsmith-go-client/v5` 5.3.0 | `client.GetExperimentFlag(ctx, "flag", ec)` | `client.TrackEvent("event", &flagsmith.EventOptions{Identifier: id})` |
| Java | `flagsmith-java-client` 8.2.0 | `fs.getExperimentFlag("flag", id)` | `fs.trackEvent("event", id, value, null, null)` |
| Flutter | `flagsmith` 6.2.0 | `await fs.getExperimentFlag('flag', user: u)` | `fs.trackEvent('event', user: u)` |

Initialise with events on: JS/React `enableEvents: true`, Node `enableEvents: true`, Python `enable_events=True`,
Java `FlagsmithConfig.newBuilder().withEnableEvents(true)`, Go `flagsmith.WithEvents(ctx)`, Flutter
`FlagsmithConfig(enableEvents: true)`. Events are batched (~10 s): send what is left before exit. JS/Flutter
`await flushEvents()`, Node `await close()`, Java `close()`, Go `FlushEvents(ctx)`, Python short scripts
`EventProcessorConfig(max_buffer_items=1)`.
Self-hosted: also set the API URL (`…/api/v1/`) and the events URL (your ingestion service, or `…/api/` when events go
to the Flagsmith database), or events go to Cloud and are silently dropped.
Never key a variation `control` (reserved). Fall back to the control value, not the string 'control'.

## Browser example

```js
import flagsmith from '@flagsmith/flagsmith';

await flagsmith.init({ environmentID: CLIENT_SIDE_KEY, enableEvents: true });
await flagsmith.identify(visitorId);                     // stable: persisted in localStorage

// where the variation is actually shown:
const variation = flagsmith.getExperimentFlag('checkout_button')?.value ?? CONTROL_VALUE;  // the flag's own control value, never the string 'control'

// at the moment of success, never on page load:
flagsmith.trackEvent('purchase_completed');

addEventListener('pagehide', () => flagsmith.flushEvents());
```

If you evaluate in one place and display in another, read the flag with the normal call and record the exposure
at display time: `if (flag?.experiment?.inExperiment) flagsmith.trackExposureEvent('flag', { value: flag.variant })`.

## The four wiring mistakes (each one yields a healthy-looking dashboard full of meaningless numbers)

1. **Unstable identifier.** A fresh id per request reassigns visitors constantly. Persist one per visitor.
2. **Exposures on one side only.** You read the flag in one place and render from another.
3. **Exposures rise, conversions stay flat.** The event fires with a different id, a different name (case
   matters), before the exposure, or never.
4. **Boolean converted late.** Start multivariate; earlier data was recorded against a one-value flag.

Also: the environment needs a connected warehouse, every variation needs a key, and identities outside the
rollout record nothing.
