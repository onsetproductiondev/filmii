/* =============================================================
 * Gear list: grouped by category, with price, units, a quick
 * show/hide switch and an Edit button for each item.
 * ============================================================= */

import { useEffect, useMemo, useState } from "react";
import { GEAR_CATEGORIES, type Gear, type GearCategory } from "../../shared/schemas";
import { api } from "./api";
import { assetUrl, formatRupees } from "./image";
import GearForm from "./GearForm";

const CATEGORY_LABELS: Record<GearCategory, string> = {
  cameras: "Cameras",
  lenses: "Lenses",
  lighting: "Lighting",
  tripods: "Tripods",
  grip: "Grip",
};

const sortGear = (list: Gear[]) =>
  [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

type Props = {
  publicSiteUrl: string;
  onToast: (text: string, kind?: "ok" | "error") => void;
};

export default function GearPage({ publicSiteUrl, onToast }: Props) {
  const [gear, setGear] = useState<Gear[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Gear | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .listGear()
      .then((list) => !cancelled && setGear(sortGear(list)))
      .catch((err: unknown) => !cancelled && setLoadError(err instanceof Error ? err.message : "Couldn't load gear"));
    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(
    () =>
      GEAR_CATEGORIES.map((category) => ({
        category,
        items: (gear ?? []).filter((g) => g.category === category),
      })).filter((group) => group.items.length > 0),
    [gear],
  );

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
  if (!gear) return <p className="muted">Loading gear…</p>;

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Rental gear</h1>
          <p className="muted">
            {gear.length} items · {gear.filter((g) => g.visible).length} shown on the website
          </p>
        </div>
        <button className="btn primary" onClick={() => setEditing("new")}>
          + Add gear
        </button>
      </div>

      {groups.map(({ category, items }) => (
        <div key={category} className="group">
          <h2 className="group-title">{CATEGORY_LABELS[category]}</h2>
          <ul className="gear-list">
            {items.map((item) => (
              <li key={item.id} className={`gear-row${item.visible ? "" : " is-hidden"}`}>
                <div className="thumb">
                  <img src={assetUrl(item.image, publicSiteUrl)} alt="" loading="lazy" />
                </div>
                <div className="gear-main">
                  <strong>{item.name}</strong>
                  <span className="muted">{item.family}</span>
                </div>
                <div className="gear-price">
                  {item.pricePerDay > 0 ? (
                    <>
                      <strong>{formatRupees(item.pricePerDay)}</strong>
                      <span className="muted"> / day</span>
                    </>
                  ) : (
                    <span className="badge warn">No price set</span>
                  )}
                </div>
                <div className="gear-qty muted">× {item.quantity}</div>
                <label className="switch" title={item.visible ? "Shown on website" : "Hidden from website"}>
                  <input
                    type="checkbox"
                    checked={item.visible}
                    disabled={togglingId === item.id}
                    onChange={() => void toggleVisible(item)}
                  />
                  <span>{item.visible ? "Shown" : "Hidden"}</span>
                </label>
                <button className="btn" onClick={() => setEditing(item)}>
                  Edit
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {editing && (
        <GearForm
          initial={editing === "new" ? undefined : editing}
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
    </section>
  );
}