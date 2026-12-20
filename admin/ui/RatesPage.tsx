/* =============================================================
 * PRODUCTION RATES — the prices behind the website's
 * "Plan your production" calculator. Saved prices show on the
 * site within ~30 seconds.
 * ============================================================= */

import { useEffect, useMemo, useState } from "react";
import { Calculator, RotateCcw } from "lucide-react";
import { RateCardSchema, type RateCard } from "../../shared/schemas";
import { api, ApiError } from "./api";
import { Field, Select, type Option } from "./components";
import { rupees } from "./format";
import type { ToastFn } from "./router";

/* Labels match the buttons on the website */
const GROUPS = [
  {
    key: "projectBase",
    title: "Project type",
    help: "Base price per shoot day for each kind of project.",
    fields: [
      { key: "mv", label: "Music video" },
      { key: "ep", label: "EP visualizer" },
      { key: "commercial", label: "Commercial" },
      { key: "realestate", label: "Real estate" },
    ],
  },
  {
    key: "crew",
    title: "Crew",
    help: "Added per shoot day.",
    fields: [
      { key: "minimal", label: "Solo DP" },
      { key: "standard", label: "Standard crew" },
      { key: "full", label: "Full production" },
    ],
  },
  {
    key: "camera",
    title: "Camera package",
    help: "Added per shoot day.",
    fields: [
      { key: "fx9", label: "Sony FX9" },
      { key: "red", label: "RED V-Raptor" },
      { key: "arri", label: "ARRI Alexa LF" },
    ],
  },
] as const;

type Group = (typeof GROUPS)[number];
/** Form values as text, keyed "projectBase.mv", "vfx" … */
type FormValues = Record<string, string>;

function toForm(card: RateCard): FormValues {
  const v: FormValues = { vfx: String(card.vfx) };
  for (const g of GROUPS) for (const f of g.fields) v[`${g.key}.${f.key}`] = String((card[g.key] as Record<string, number>)[f.key]);
  return v;
}

const toInt = (text: string | undefined) => {
  const t = (text ?? "").replaceAll(",", "").trim();
  return t === "" ? Number.NaN : Number(t);
};

function fromForm(v: FormValues): unknown {
  const group = (g: Group) => Object.fromEntries(g.fields.map((f) => [f.key, toInt(v[`${g.key}.${f.key}`])]));
  return {
    projectBase: group(GROUPS[0]),
    crew: group(GROUPS[1]),
    camera: group(GROUPS[2]),
    vfx: toInt(v.vfx),
  };
}

type ProjectKey = keyof RateCard["projectBase"];
type CrewKey = keyof RateCard["crew"];
type CameraKey = keyof RateCard["camera"];
const opts = <K extends string>(g: Group): Option<K>[] => g.fields.map((f) => ({ value: f.key as K, label: f.label }));

export default function RatesPage({ onToast }: { onToast: ToastFn }) {
  const [saved, setSaved] = useState<RateCard | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Sample estimate (same maths as the website)
  const [days, setDays] = useState("2");
  const [project, setProject] = useState<ProjectKey>("mv");
  const [crew, setCrew] = useState<CrewKey>("standard");
  const [camera, setCamera] = useState<CameraKey>("arri");
  const [withPost, setWithPost] = useState<"yes" | "no">("yes");

  useEffect(() => {
    api
      .getRates()
      .then((card) => {
        setSaved(card);
        setValues(toForm(card));
      })
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : "Couldn't load rates"));
  }, []);

  const parsed = useMemo(() => RateCardSchema.safeParse(fromForm(values)), [values]);
  const dirty = saved !== null && JSON.stringify(toForm(saved)) !== JSON.stringify(values);

  const estimate = useMemo(() => {
    if (!parsed.success) return null;
    const card = parsed.data;
    const d = Math.max(1, Math.min(60, Number(days) || 1));
    const perDay = card.projectBase[project] + card.crew[crew] + card.camera[camera];
    const post = withPost === "yes" ? card.vfx : 0;
    return { d, perDay, post, total: perDay * d + post, card };
  }, [parsed, days, project, crew, camera, withPost]);

  const set = (key: string, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const rest = { ...e };
      delete rest[key];
      return rest;
    });
  };

  async function save() {
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[issue.path.join(".")] ??= issue.message;
      setErrors(next);
      onToast("Please fix the highlighted prices.", "error");
      return;
    }
    setBusy(true);
    try {
      const card = await api.saveRates(parsed.data);
      setSaved(card);
      setValues(toForm(card));
      onToast("Rates saved. The website updates within a minute.");
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      onToast(err instanceof Error ? err.message : "Couldn't save", "error");
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <p className="page-error">{loadError}</p>;

  const money = (key: string, label: string) => (
    <Field key={key} label={label} error={errors[key]} htmlFor={`rate-${key}`}>
      <div className="affix">
        <span className="affix-icon">₹</span>
        <input
          id={`rate-${key}`}
          className="input num"
          inputMode="numeric"
          value={values[key] ?? ""}
          onChange={(e) => set(key, e.target.value)}
          aria-invalid={errors[key] ? true : undefined}
          disabled={!saved}
        />
      </div>
    </Field>
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Production rates</h1>
          <p className="sub">Prices used by the “Plan your production” calculator on the website.</p>
        </div>
      </div>

      <div className="grid two" style={{ alignItems: "start" }}>
        <section className="card">
          {GROUPS.map((g) => (
            <div key={g.key} className="rate-section">
              <div className="intro">
                <h2>{g.title}</h2>
                <p>{g.help}</p>
              </div>
              <div className="rate-fields">{g.fields.map((f) => money(`${g.key}.${f.key}`, f.label))}</div>
            </div>
          ))}
          <div className="rate-section">
            <div className="intro">
              <h2>Post production</h2>
              <p>One-time price for the edit, grade and VFX add-on.</p>
            </div>
            <div className="rate-fields">{money("vfx", "Post production add-on")}</div>
          </div>
        </section>

        <aside className="card sticky-side">
          <div className="card-head">
            <div>
              <h2>Preview</h2>
              <div className="sub">What a visitor would see</div>
            </div>
            <Calculator className="muted" style={{ width: 18, height: 18 }} aria-hidden />
          </div>
          <div className="estimate">
            <div className="form-grid two">
              <Field label="Shoot days" htmlFor="est-days">
                <input id="est-days" className="input" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 2))} />
              </Field>
              <Field label="Post production" htmlFor="est-post">
                <Select
                  id="est-post"
                  value={withPost}
                  onChange={setWithPost}
                  options={[
                    { value: "yes", label: "Included" },
                    { value: "no", label: "None" },
                  ]}
                />
              </Field>
            </div>
            <Field label="Project type" htmlFor="est-project">
              <Select id="est-project" value={project} onChange={setProject} options={opts<ProjectKey>(GROUPS[0])} />
            </Field>
            <div className="form-grid two">
              <Field label="Crew" htmlFor="est-crew">
                <Select id="est-crew" value={crew} onChange={setCrew} options={opts<CrewKey>(GROUPS[1])} />
              </Field>
              <Field label="Camera" htmlFor="est-camera">
                <Select id="est-camera" value={camera} onChange={setCamera} options={opts<CameraKey>(GROUPS[2])} />
              </Field>
            </div>
            <div className="divider" />
            {estimate ? (
              <>
                <div className="estimate-rows">
                  <div>
                    <span>Per shoot day</span>
                    <strong>{rupees(estimate.perDay)}</strong>
                  </div>
                  <div>
                    <span>× {estimate.d} day{estimate.d === 1 ? "" : "s"}</span>
                    <strong>{rupees(estimate.perDay * estimate.d)}</strong>
                  </div>
                  <div>
                    <span>Post production</span>
                    <strong>{rupees(estimate.post)}</strong>
                  </div>
                </div>
                <div>
                  <div className="kpi-label">Estimated total</div>
                  <div className="estimate-total">{rupees(estimate.total)}</div>
                </div>
              </>
            ) : (
              <p className="hint">Fix the prices on the left to see the estimate.</p>
            )}
          </div>
        </aside>
      </div>

      <div className="save-bar">
        <span className="muted" style={{ fontSize: "0.8125rem" }}>
          {dirty ? "You have unsaved changes." : "All changes saved."}
        </span>
        <div className="page-actions">
          <button className="btn ghost" disabled={!dirty || busy} onClick={() => saved && (setValues(toForm(saved)), setErrors({}))}>
            <RotateCcw /> Undo changes
          </button>
          <button className="btn primary" disabled={!dirty || busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save rates"}
          </button>
        </div>
      </div>
    </>
  );
}
