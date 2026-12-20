/* =============================================================
 * EQUIPMENT — all rental gear.
 *   - search + category dropdown + visibility dropdown
 *   - table on desktop, cards on phones
 *   - quick show/hide switch, Edit opens the side drawer
 * ============================================================= */

import { useEffect, useMemo, useState } from "react";
import { ImageOff, Package, Plus, Search } from "lucide-react";
import { GEAR_CATEGORIES, type Gear, type GearCategory } from "../../shared/schemas";
import { api } from "./api";
import { EmptyState, Select, Switch, type Option } from "./components";
import { CATEGORY_LABELS, plural, rupees } from "./format";
import { assetUrl } from "./image";
import GearForm from "./GearForm";
import type { ToastFn } from "./router";

type CategoryFilter = "all" | GearCategory;
type VisibilityFilter = "all" | "shown" | "hidden" | "unpriced";

const VISIBILITY: Option<VisibilityFilter>[] = [
  { value: "all", label: "All items" },
  { value: "shown", label: "On website" },
  { value: "hidden", label: "Hidden" },
  { value: "unpriced", label: "No price set" },
];

const sortGear = (list: Gear[]) =>
  [...list].sort(
    (a, b) =>
      GEAR_CATEGORIES.indexOf(a.category) - GEAR_CATEGORIES.indexOf(b.category) ||
      a.sortOrder - b.sortOrder ||
      a.name.localeCompare(b.name),
  );

type Props = {
  publicSiteUrl: string;
  onToast: ToastFn;
};

function Thumb({ src, publicSiteUrl }: { src: string; publicSiteUrl: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="thumb">
      {broken ? <ImageOff aria-label="Photo missing" /> : <img src={assetUrl(src, publicSiteUrl)} alt="" loading="lazy" onError={() => setBroken(true)} />}
    </div>
  );
}

export default function GearPage({ publicSiteUrl, onToast }: Props) {
  const [gear, setGear] = useState<Gear[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Gear | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [visibility, setVisibility] = useState<VisibilityFilter>("all");

  useEffect(() => {
    let cancelled = false;
    api
      .listGear()
      .then((list) => !cancelled && setGear(sortGear(list)))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : "Couldn't load equipment"));
    return () => {
      cancelled = true;
    };
  }, []);

  const categoryOptions: Option<CategoryFilter>[] = useMemo(
    () => [
      { value: "all", label: "All categories", hint: String(gear?.length ?? 0) },
      ...GEAR_CATEGORIES.map((c) => ({
        value: c,
        label: CATEGORY_LABELS[c],
        hint: String((gear ?? []).filter((g) => g.category === c).length),
      })),
    ],
    [gear],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (gear ?? []).filter(
      (g) =>
        (category === "all" || g.category === category) &&
        (visibility === "all" ||
          (visibility === "shown" && g.visible) ||
          (visibility === "hidden" && !g.visible) ||
          (visibility === "unpriced" && g.pricePerDay === 0)) &&
        (!q || [g.name, g.family, g.shortSpec, g.id].join(" ").toLowerCase().includes(q)),
    );
  }, [gear, query, category, visibility]);

  const nextSortOrder = useMemo(() => Math.max(0, ...(gear ?? []).map((g) => g.sortOrder)) + 10, [gear]);

  async function toggleVisible(item: Gear) {
    setTogglingId(item.id);
    try {
      const { id, ...rest } = item;
      const saved = await api.updateGear(id, { ...rest, visible: !item.visible });
      setGear((list) => sortGear((list ?? []).map((g) => (g.id === saved.id ? saved : g))));
      onToast(saved.visible ? `${saved.name} is shown on the website` : `${saved.name} is hidden from the website`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Couldn't update", "error");
    } finally {
      setTogglingId(null);
    }
  }

  if (loadError) return <p className="page-error">{loadError}</p>;

  const units = (gear ?? []).reduce((s, g) => s + g.quantity, 0);
  const shown = (gear ?? []).filter((g) => g.visible).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Equipment</h1>
          <p className="sub">{gear ? `${plural(gear.length, "item")} · ${plural(units, "unit")} · ${shown} on the website` : "Loading…"}</p>
        </div>
        <div className="page-actions">
          <button className="btn primary" onClick={() => setEditing("new")}>
            <Plus /> Add equipment
          </button>
        </div>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="affix grow">
            <span className="affix-icon">
              <Search />
            </span>
            <input
              className="input"
              type="search"
              placeholder="Search equipment…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search equipment"
            />
          </div>
          <Select value={category} options={categoryOptions} onChange={setCategory} label="Category" />
          <Select value={visibility} options={VISIBILITY} onChange={setVisibility} label="Show" align="right" />
        </div>

        {!gear ? (
          <div className="card-body stack">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="skeleton" style={{ height: 48 }} />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={<Package />} title={gear.length === 0 ? "No equipment yet" : "Nothing matches"}>
            {gear.length === 0 ? "Add your first camera, lens or light." : "Try another category or search."}
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap hide-mobile">
              <table className="table">
                <thead>
                  <tr>
                    <th>Equipment</th>
                    <th>Category</th>
                    <th className="right">Price</th>
                    <th className="right">Units</th>
                    <th>Website</th>
                    <th className="right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => (
                    <tr key={item.id} className={item.visible ? "" : "row-hidden"}>
                      <td>
                        <div className="cell-gear">
                          <Thumb src={item.image} publicSiteUrl={publicSiteUrl} />
                          <div className="cell-main">
                            <strong>{item.name}</strong>
                            <span>
                              {item.family} · {item.shortSpec}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="muted">{CATEGORY_LABELS[item.category]}</td>
                      <td className="right num">
                        <div className="cell-main" style={{ justifyItems: "end" }}>
                          {item.pricePerDay > 0 ? <strong>{rupees(item.pricePerDay)}</strong> : <span className="badge warn">No price</span>}
                          {item.pricePerHour > 0 && (
                            <span>
                              {rupees(item.pricePerHour)}/h · min {item.minHours} h
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="right num">{item.quantity}</td>
                      <td className="keep">
                        <Switch
                          checked={item.visible}
                          disabled={togglingId === item.id}
                          onChange={() => void toggleVisible(item)}
                          label={item.visible ? "Shown" : "Hidden"}
                        />
                      </td>
                      <td className="right keep">
                        <button className="btn sm" onClick={() => setEditing(item)}>
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mlist">
              {visible.map((item) => (
                <div key={item.id} className="mitem" style={{ cursor: "default", opacity: item.visible ? 1 : 0.7 }}>
                  <div className="mitem-top">
                    <Thumb src={item.image} publicSiteUrl={publicSiteUrl} />
                    <div className="cell-main">
                      <strong>{item.name}</strong>
                      <span>
                        {CATEGORY_LABELS[item.category]} · {item.family}
                      </span>
                    </div>
                    <button className="btn sm" onClick={() => setEditing(item)}>
                      Edit
                    </button>
                  </div>
                  <div className="mitem-meta" style={{ justifyContent: "space-between" }}>
                    <span>
                      {item.pricePerDay > 0 ? <strong>{rupees(item.pricePerDay)}</strong> : <span className="badge warn">No price</span>}
                      {item.pricePerDay > 0 && " / day"}
                      {item.pricePerHour > 0 && ` · ${rupees(item.pricePerHour)}/h`} · {plural(item.quantity, "unit")}
                    </span>
                    <Switch
                      checked={item.visible}
                      disabled={togglingId === item.id}
                      onChange={() => void toggleVisible(item)}
                      label={item.visible ? "Shown" : "Hidden"}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {editing && (
        <GearForm
          initial={editing === "new" ? undefined : editing}
          defaultCategory={category === "all" ? "cameras" : category}
          nextSortOrder={nextSortOrder}
          publicSiteUrl={publicSiteUrl}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setGear((list) => sortGear([...(list ?? []).filter((g) => g.id !== saved.id), saved]));
            setEditing(null);
            onToast(`Saved ${saved.name}`);
          }}
          onDeleted={(id) => {
            setGear((list) => (list ?? []).filter((g) => g.id !== id));
            setEditing(null);
            onToast("Deleted");
          }}
        />
      )}
    </>
  );
}
