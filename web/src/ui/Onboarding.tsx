/** The first-run flow: welcome and privacy, body measurements, daily goal. Every step can be skipped. */
import { useState } from "react";
import { formatCount } from "./format.ts";
import { GOAL_CHOICES } from "./onboarding.ts";

export interface OnboardingHandlers {
  /** Returns the problems, empty when saved. */
  onSaveProfile: (fields: Record<string, string>) => string[];
  onSaveGoal: (daily: string) => string[];
  onAllowSteps: () => void;
  onDone: () => void;
}

const STEPS = 3;

function Dots({ step }: { step: number }) {
  return (
    <ol className="steps" aria-label={`Step ${step + 1} of ${STEPS}`}>
      {Array.from({ length: STEPS }, (_, i) => (
        <li key={i} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined} />
      ))}
    </ol>
  );
}

export function Onboarding({ canCount, permissionNeeded, on }: { canCount: boolean; permissionNeeded: boolean; on: OnboardingHandlers }) {
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [goal, setGoal] = useState("8000");

  const next = () => {
    setErrors([]);
    setStep((s) => s + 1);
  };

  return (
    <main className="screen onboarding" id="onboarding">
      <Dots step={step} />
      {step === 0 ? (
        <>
          <h1>Welcome to Cadence</h1>
          <p className="lead">Count your steps, see how far you walk and estimate the calories you burn.</p>
          <section className="card">
            <h2>Your data stays on this device</h2>
            <p>Your profile and step history are stored only here. Nothing is uploaded and there is no account. Uninstalling the app removes all of it.</p>
          </section>
          <button className="primary" id="onboarding-start" onClick={next}>
            Get started
          </button>
          <button id="onboarding-skip" onClick={on.onDone}>
            Skip for now
          </button>
        </>
      ) : null}
      {step === 1 ? (
        <form
          className="card"
          id="onboarding-profile"
          onSubmit={(ev) => {
            ev.preventDefault();
            const f = Object.fromEntries([...new FormData(ev.currentTarget)].map(([k, v]) => [k, String(v)]));
            const problems = on.onSaveProfile(f);
            if (problems.length) setErrors(problems);
            else next();
          }}
        >
          <h1>About you</h1>
          <p className="muted">Calories and distance need your height, weight, age and sex. You can change them later in Profile.</p>
          {errors.length ? (
            <ul className="errors" role="alert">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
          <label>
            Height (cm)
            <input name="height" inputMode="decimal" />
          </label>
          <label>
            Weight (kg)
            <input name="weight" inputMode="decimal" />
          </label>
          <label>
            Age (years)
            <input name="age" inputMode="numeric" />
          </label>
          <label>
            Sex
            <select name="sex" defaultValue="">
              <option value="">Choose</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <input type="hidden" name="stride" value="" />
          <button type="submit" className="primary">
            Continue
          </button>
          <button type="button" id="onboarding-skip-profile" onClick={next}>
            Skip this step
          </button>
        </form>
      ) : null}
      {step === 2 ? (
        <section className="card" id="onboarding-goal">
          <h1>Your daily goal</h1>
          <p className="muted">Pick a number of steps to aim for each day, or type your own.</p>
          {errors.length ? (
            <ul className="errors" role="alert">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
          <div className="chips">
            {GOAL_CHOICES.map((g) => (
              <button key={g} className="chip" aria-pressed={goal === String(g)} onClick={() => setGoal(String(g))}>
                {formatCount(g)}
              </button>
            ))}
          </div>
          <label>
            Steps per day
            <input id="onboarding-goal-input" inputMode="numeric" value={goal} onChange={(ev) => setGoal(ev.target.value)} />
          </label>
          {canCount && permissionNeeded ? <p className="muted">Next, Cadence asks to use your phone's step sensor so it can count for you.</p> : null}
          <button
            className="primary"
            id="onboarding-finish"
            onClick={() => {
              const problems = on.onSaveGoal(goal);
              if (problems.length) return setErrors(problems);
              if (canCount && permissionNeeded) on.onAllowSteps();
              on.onDone();
            }}
          >
            Finish
          </button>
          <button id="onboarding-skip-goal" onClick={on.onDone}>
            Skip this step
          </button>
        </section>
      ) : null}
    </main>
  );
}
