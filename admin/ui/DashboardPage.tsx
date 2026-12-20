/* =============================================================
 * DASHBOARD (home page)
 *   - KPI cards: visits, cart adds (₹), orders, order value, gear
 *   - Daily chart with a metric switch
 *   - Recent orders, orders by status, gear by category
 *   - Most wanted gear
 * ============================================================= */

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Eye, IndianRupee, Package, RefreshCw, ShoppingBag, ShoppingCart, TrendingUp } from "lucide-react";
import { ENQUIRY_STATUS_LABELS, type Dashboard, type DayPoint } from "../../shared/enquiries";
import { api } from "./api";
import { BarChart, HBars } from "./charts";
import { EmptyState, Select, StatusBadge, type Option } from "./components";
import { CATEGORY_LABELS, count, dayLabel, plural, rupees, rupeesShort, timeAgo } from "./format";
import { go, type ToastFn } from "./router";

type Range = "7" | "30" | "90";
const RANGES: Option<Range>[] = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

type Metric = "visitors" | "views" | "cartAdds" | "enquiries" | "value";
const METRICS: { key: Metric; label: string; color: string; money?: boolean }[] = [
  { key: "visitors", label: "Visitors", color: "var(--chart-1)" },
  { key: "views", label: "Page views", color: "var(--chart-1)" },
  { key: "cartAdds", label: "Cart adds", color: "var(--chart-3)" },
  { key: "enquiries", label: "Orders", color: "var(--chart-2)" },
  { key: "value", label: "Order value", color: "var(--chart-2)", money: true },
];

const STATUS_COLORS = {
  new: "var(--accent)",
  contacted: "var(--violet)",
  confirmed: "var(--ok)",
  completed: "var(--muted)",
  cancelled: "var(--danger)",
} as const;

export default function DashboardPage({ onToast }: { publicSiteUrl: string; onToast: ToastFn }) {
  const [range, setRange] = useState<Range>("30");
  const [metric, setMetric] = useState<Metric>("visitors");
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    (days: Range) => {
      setLoading(true);
      api
        .dashboard(Number(days))
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : "Couldn't load the dashboard";
          setError(message);
          onToast(message, "error");
        })
        .finally(() => setLoading(false));
    },
    [onToast],
  );

  useEffect(() => load(range), [load, range]);

  const head = (
    <div className="page-head">
      <div>
        <h1>Dashboard</h1>
        <p className="sub">How the website and rentals are doing.</p>
      </div>
      <div className="page-actions">
        <Select className="range-select" value={range} options={RANGES} onChange={setRange} label="Date range" align="right" />
        <button className="btn icon" onClick={() => load(range)} disabled={loading} aria-label="Refresh" title="Refresh">
          <RefreshCw />
        </button>
      </div>
    </div>
  );

  if (error && !data) {
    return (
      <>
        {head}
        <p className="page-error">{error}</p>
      </>
    );
  }
  if (!data) {
    return (
      <>
        {head}
        <div className="grid kpis">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="card kpi">
              <div className="skeleton" style={{ height: 12, width: "50%" }} />
              <div className="skeleton" style={{ height: 26, width: "70%" }} />
              <div className="skeleton" style={{ height: 10, width: "60%" }} />
            </div>
          ))}
        </div>
      </>
    );
  }

  const { traffic, orders, gear } = data;
  const conversion = traffic.visitors > 0 ? (orders.inRange / traffic.visitors) * 100 : 0;
  const m = METRICS.find((x) => x.key === metric) ?? METRICS[0]!;
  const rangeText = RANGES.find((r) => r.value === range)?.label.toLowerCase() ?? "";

  return (
    <>
      {head}

      <div className="stack">
        {/* ---------- KPIs ---------- */}
        <div className="grid kpis">
          <div className="card kpi">
            <div className="kpi-top">
              <span className="kpi-label">Website visits</span>
              <span className="kpi-icon">
                <Eye />
              </span>
            </div>
            <div className="kpi-value">{count(traffic.views)}</div>
            <div className="kpi-foot">
              <strong>{count(traffic.visitors)}</strong> unique visitors
            </div>
          </div>

          <div className="card kpi">
            <div className="kpi-top">
              <span className="kpi-label">Added to cart</span>
              <span className="kpi-icon warn">
                <ShoppingCart />
              </span>
            </div>
            <div className="kpi-value">{count(traffic.cartAdds)}</div>
            <div className="kpi-foot">
              <strong>{rupeesShort(traffic.cartValue)}</strong> rental value / day
            </div>
          </div>

          <div className="card kpi">
            <div className="kpi-top">
              <span className="kpi-label">Orders</span>
              <span className="kpi-icon ok">
                <ShoppingBag />
              </span>
            </div>
            <div className="kpi-value">{count(orders.inRange)}</div>
            <div className="kpi-foot">
              <strong>{orders.open}</strong> open · {count(orders.total)} all time
            </div>
          </div>

          <div className="card kpi">
            <div className="kpi-top">
              <span className="kpi-label">Order value</span>
              <span className="kpi-icon ok">
                <IndianRupee />
              </span>
            </div>
            <div className="kpi-value" title={rupees(orders.rangeValue)}>
              {rupeesShort(orders.rangeValue)}
            </div>
            <div className="kpi-foot">
              <strong>{rupeesShort(orders.confirmedValue)}</strong> confirmed (all time)
            </div>
          </div>

          <div className="card kpi">
            <div className="kpi-top">
              <span className="kpi-label">Equipment</span>
              <span className="kpi-icon violet">
                <Package />
              </span>
            </div>
            <div className="kpi-value">{count(gear.items)}</div>
            <div className="kpi-foot">
              <strong>{count(gear.units)}</strong> units · {gear.visible} on website
            </div>
          </div>
        </div>

        {/* ---------- Chart ---------- */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Activity</h2>
              <div className="sub">
                {rangeText} · conversion <strong className="num">{conversion.toFixed(1)}%</strong> (orders ÷ visitors)
              </div>
            </div>
            <div className="chips" role="group" aria-label="Chart metric">
              {METRICS.map((x) => (
                <button key={x.key} type="button" className="chip" aria-pressed={metric === x.key} onClick={() => setMetric(x.key)}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body">
            <BarChart<DayPoint>
              data={data.series}
              value={(d) => d[metric]}
              label={(d) => dayLabel(d.day)}
              color={m.color}
              formatValue={(n) => (m.money ? rupeesShort(n) : n >= 1000 ? `${Math.round(n / 100) / 10}K` : String(Math.round(n * 10) / 10))}
              tooltip={(d) => [
                { label: "Visitors", value: count(d.visitors), color: "var(--chart-1)" },
                { label: "Page views", value: count(d.views), color: "var(--chart-1)" },
                { label: "Cart adds", value: count(d.cartAdds), color: "var(--chart-3)" },
                { label: "Orders", value: count(d.enquiries), color: "var(--chart-2)" },
                { label: "Order value", value: rupees(d.value), color: "var(--chart-2)" },
              ]}
            />
          </div>
        </section>

        <div className="grid two">
          {/* ---------- Recent orders ---------- */}
          <section className="card">
            <div className="card-head">
              <div>
                <h2>Recent orders</h2>
                <div className="sub">Rental requests from the website cart</div>
              </div>
              <a className="btn sm" href="#/orders">
                View all <ArrowRight />
              </a>
            </div>
            {data.recentOrders.length === 0 ? (
              <EmptyState icon={<ShoppingBag />} title="No orders yet">
                When a visitor sends their cart from the website, it shows up here.
              </EmptyState>
            ) : (
              <>
                <div className="table-wrap hide-mobile">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Gear</th>
                        <th className="right">Total</th>
                        <th>Status</th>
                        <th className="right">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentOrders.map((o) => (
                        <tr key={o.id} className="clickable" onClick={() => go("orders", o.id)}>
                          <td>
                            <div className="cell-main">
                              <strong>{o.customerName}</strong>
                              <span>{o.customerCity}</span>
                            </div>
                          </td>
                          <td className="muted">{plural(o.itemCount, "item")}</td>
                          <td className="right strong num">{rupees(o.quotedTotal)}</td>
                          <td>
                            <StatusBadge status={o.status} />
                          </td>
                          <td className="right muted">{timeAgo(o.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mlist">
                  {data.recentOrders.map((o) => (
                    <button key={o.id} className="mitem" onClick={() => go("orders", o.id)}>
                      <div className="mitem-top">
                        <div className="cell-main">
                          <strong>{o.customerName}</strong>
                          <span>
                            {o.customerCity} · {timeAgo(o.createdAt)}
                          </span>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="mitem-meta">
                        <strong>{rupees(o.quotedTotal)}</strong>
                        <span>{plural(o.itemCount, "item")}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <div className="stack">
            {/* ---------- Orders by status ---------- */}
            <section className="card">
              <div className="card-head">
                <h2>Orders by status</h2>
                <span className="muted num">{count(orders.total)} total</span>
              </div>
              <div className="card-body">
                <HBars
                  rows={orders.byStatus.map((s) => ({
                    key: s.status,
                    label: ENQUIRY_STATUS_LABELS[s.status],
                    value: s.count,
                    color: STATUS_COLORS[s.status],
                  }))}
                />
              </div>
            </section>

            {/* ---------- Gear by category ---------- */}
            <section className="card">
              <div className="card-head">
                <h2>Equipment by category</h2>
                {gear.unpriced > 0 ? (
                  <a href="#/equipment" className="badge warn" style={{ textDecoration: "none" }}>
                    {gear.unpriced} without price
                  </a>
                ) : (
                  <span className="badge ok">All priced</span>
                )}
              </div>
              <div className="card-body">
                <HBars
                  format={(n) => plural(n, "unit")}
                  rows={gear.byCategory.map((c) => ({
                    key: c.category,
                    label: `${CATEGORY_LABELS[c.category]} · ${plural(c.items, "item")}`,
                    value: c.units,
                  }))}
                />
              </div>
            </section>
          </div>
        </div>

        {/* ---------- Most wanted gear ---------- */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Most wanted equipment</h2>
              <div className="sub">Cart adds ({rangeText}) · units ordered (all time)</div>
            </div>
            <TrendingUp className="muted" style={{ width: 18, height: 18 }} aria-hidden />
          </div>
          {data.topGear.length === 0 ? (
            <EmptyState icon={<TrendingUp />} title="No data yet">
              Once visitors start adding gear to their cart, the most popular items appear here.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Equipment</th>
                    <th className="right">Cart adds</th>
                    <th className="right">Units ordered</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topGear.map((g) => (
                    <tr key={g.gearId}>
                      <td>
                        <div className="cell-main">
                          <strong>{g.name}</strong>
                          <span>{CATEGORY_LABELS[g.category]}</span>
                        </div>
                      </td>
                      <td className="right num">{count(g.cartAdds)}</td>
                      <td className="right num strong">{count(g.ordered)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
