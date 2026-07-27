import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { formatKES, fmtLarge } from '../utils/helpers';
import { downloadSalesSpreadsheet } from '../utils/salesExport';
import { useToast } from '../contexts/ToastContext';
import Layout from '../components/Layout';
import Icon from '../components/Icon';

const TABS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'ledger', label: 'Sales Ledger', icon: 'receipt_long' },
  { id: 'insights', label: 'Insights', icon: 'analytics' },
];

function formatSaleDay(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-KE', { weekday: 'long' });
}

function formatSaleDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-KE', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatSaleTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-KE', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function itemNames(items = []) {
  return items.map((i) => i.name).filter(Boolean).join(', ') || '—';
}

function itemQty(items = []) {
  return items.reduce((s, i) => s + (i.quantity || 0), 0);
}

/** One row per sale id (items sold together in the same checkout). */
function groupSalesById(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const id = row.sale?.id;
    if (id == null) continue;
    if (!map.has(id)) {
      map.set(id, {
        ...row,
        items: [...(row.items || [])],
      });
    } else {
      const existing = map.get(id);
      existing.items.push(...(row.items || []));
    }
  }
  return [...map.values()];
}

export default function Dashboard() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [gender, setGender] = useState('All');
  const [payment, setPayment] = useState('All');
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    api.getDashboard()
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  const catTotal = data?.categories?.reduce((s, c) => s + (c.revenue || 0), 0) || 1;
  const recent = useMemo(
    () => groupSalesById(data?.recent_sales || []),
    [data],
  );

  const genders = useMemo(() => {
    const set = new Set();
    recent.forEach((row) => (row.items || []).forEach((i) => i.gender && set.add(i.gender)));
    return ['All', ...set];
  }, [recent]);

  const payments = useMemo(() => {
    const set = new Set();
    recent.forEach((row) => row.sale?.payment_method && set.add(row.sale.payment_method));
    return ['All', ...set];
  }, [recent]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recent.filter((row) => {
      const sale = row.sale || {};
      const items = row.items || [];
      if (payment !== 'All' && sale.payment_method !== payment) return false;
      if (gender !== 'All' && !items.some((i) => i.gender === gender)) return false;
      if (q) {
        const hay = [
          sale.mpesa_code,
          sale.receipt_no,
          String(sale.id),
          ...items.map((i) => i.name),
        ].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recent, search, gender, payment]);

  const filtersActive = search || gender !== 'All' || payment !== 'All';

  const toggleExpand = (id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleExportSpreadsheet = () => {
    const rows = filteredSales.length ? filteredSales : recent;
    if (!rows.length) {
      toast.error('No sales to export');
      return;
    }
    downloadSalesSpreadsheet(rows);
    toast.success(`Exported ${rows.length} sale${rows.length !== 1 ? 's' : ''} to spreadsheet`);
  };

  return (
    <Layout>
      <div className="p-gutter lg:px-container-margin-desktop lg:py-8">
        <div className="mb-stack-md flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="font-headline-lg text-on-surface text-[28px] sm:text-[32px]">Reports</h1>
            <p className="text-on-surface-variant text-sm">Sales, ledger &amp; insights</p>
          </div>
          {data && (
            <button
              type="button"
              onClick={handleExportSpreadsheet}
              disabled={!recent.length}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-bold min-h-[44px] disabled:opacity-50 w-full sm:w-auto"
            >
              <Icon name="download" size={18} />
              Export to Spreadsheet
            </button>
          )}
        </div>

        <div className="overflow-x-auto hide-scrollbar mb-stack-lg -mx-1 px-1">
          <div className="inline-flex min-w-full sm:min-w-0 gap-1 p-1 bg-surface-container-low border border-outline-variant rounded-2xl">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-label-lg whitespace-nowrap min-h-[44px] flex-1 sm:flex-none transition-colors ${
                  tab === t.id
                    ? 'bg-white text-primary shadow-sm border border-outline-variant/60'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Icon name={t.icon} size={18} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-error text-center py-8">{error}</p>}
        {!data && !error && <p className="text-on-surface-variant text-center py-8">Loading...</p>}

        {data && tab === 'overview' && (
          <div className="space-y-stack-lg">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter">
              {[
                { label: 'Total Amount Paid', value: fmtLarge(data.month.total), sub: 'This month', color: '' },
                { label: 'Delivery', value: formatKES(data.month.delivery || 0), sub: 'This month', color: '' },
                { label: 'Profit', value: formatKES(data.month.profit || 0), sub: 'After cost & delivery', color: 'text-tertiary' },
                { label: 'Sales', value: data.total_sales, sub: `Today: ${data.today.count} (${formatKES(data.today.total)})`, color: '' },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-white p-stack-md border border-outline-variant rounded-xl min-h-[128px]">
                  <span className="text-on-surface-variant font-label-lg uppercase tracking-wider">{kpi.label}</span>
                  <p className={`font-headline-lg mt-2 ${kpi.color || 'text-on-surface'}`}>{kpi.value}</p>
                  <p className={`font-label-sm mt-1 ${kpi.color || 'text-on-surface-variant'}`}>{kpi.sub}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter">
              {[
                { label: 'Low Stock Items', value: data.low_stock_count, icon: 'warning' },
                { label: 'Stock Units', value: Number(data.total_stock_units).toLocaleString(), icon: 'inventory_2' },
                { label: 'Customers', value: data.customer_count, icon: 'groups' },
              ].map((s) => (
                <div key={s.label} className="bg-white p-4 border border-outline-variant rounded-xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-surface-container-low flex items-center justify-center">
                    <Icon name={s.icon} className="text-primary" />
                  </div>
                  <div>
                    <p className="text-label-sm text-on-surface-variant">{s.label}</p>
                    <p className="font-headline-sm">{s.value}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-outline-variant rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-outline-variant flex items-center justify-between gap-2">
                <h4 className="font-headline-sm flex items-center gap-2">
                  <Icon name="history" size={18} /> Recent Sales
                </h4>
                <button
                  type="button"
                  onClick={() => setTab('ledger')}
                  className="text-sm font-bold text-primary min-h-[44px] px-2"
                >
                  Open ledger →
                </button>
              </div>
              {recent.length === 0 ? (
                <p className="text-on-surface-variant p-6">No sales recorded yet</p>
              ) : (
                <ul className="divide-y divide-outline-variant">
                  {recent.slice(0, 6).map((row) => {
                    const sale = row.sale || {};
                    const qty = itemQty(row.items);
                    return (
                      <li key={sale.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">
                            #{sale.id} · {itemNames(row.items)}
                          </p>
                          <p className="text-label-sm text-on-surface-variant">
                            {formatSaleDate(sale.created_at)} {formatSaleTime(sale.created_at)} · {qty} item{qty !== 1 ? 's' : ''} · {sale.payment_method || '—'}
                          </p>
                        </div>
                        <p className="font-bold text-primary text-sm shrink-0">{formatKES(sale.total)}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {data && tab === 'ledger' && (
          <div className="bg-white border border-outline-variant rounded-xl overflow-hidden">
            <div className="px-4 py-4 border-b border-outline-variant flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 shrink-0">
                  <Icon name="receipt_long" />
                  <h4 className="font-headline-sm text-on-surface">Sales Ledger</h4>
                </div>
                <button
                  type="button"
                  onClick={handleExportSpreadsheet}
                  disabled={!filteredSales.length && !recent.length}
                  className="sm:ml-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-outline-variant rounded-xl text-sm font-bold min-h-[44px] disabled:opacity-50 hover:bg-surface-container-low"
                >
                  <Icon name="table_view" size={18} />
                  Export to Spreadsheet
                </button>
              </div>
              {recent.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2 w-full">
                  <div className="relative flex-1 lg:w-56">
                    <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                    <input
                      type="search"
                      placeholder="Search sale #, item, M-Pesa..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low border border-outline-variant rounded-xl text-sm min-h-[44px]"
                    />
                  </div>
                  <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="flex-1 min-w-[120px] bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2.5 text-sm min-h-[44px]"
                    >
                      {genders.map((g) => <option key={g} value={g}>{g === 'All' ? 'All Genders' : g}</option>)}
                    </select>
                    <select
                      value={payment}
                      onChange={(e) => setPayment(e.target.value)}
                      className="flex-1 min-w-[120px] bg-surface-container-low border border-outline-variant rounded-xl px-3 py-2.5 text-sm min-h-[44px]"
                    >
                      {payments.map((p) => <option key={p} value={p}>{p === 'All' ? 'All Payments' : p}</option>)}
                    </select>
                    {filtersActive && (
                      <button
                        type="button"
                        onClick={() => { setSearch(''); setGender('All'); setPayment('All'); }}
                        className="px-3 py-2.5 border border-outline-variant rounded-xl text-sm font-label-lg min-h-[44px] flex items-center"
                        title="Clear filters"
                      >
                        <Icon name="close" size={18} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            {recent.length === 0 ? (
              <p className="text-on-surface-variant p-6">No sales recorded yet</p>
            ) : filteredSales.length === 0 ? (
              <p className="text-on-surface-variant p-6">No sales match the current filters.</p>
            ) : (
              <>
                <p className="px-4 py-2 text-label-sm text-on-surface-variant border-b border-outline-variant">
                  {filteredSales.length} sale{filteredSales.length !== 1 ? 's' : ''} · tap a row to expand items
                </p>

                {/* Desktop expandable table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full min-w-[880px]">
                    <thead className="bg-surface-container-low text-label-lg text-on-surface-variant">
                      <tr>
                        <th className="px-3 py-3 w-10" aria-label="Expand" />
                        <th className="px-3 py-3 text-left">Sale #</th>
                        <th className="px-3 py-3 text-left">Day</th>
                        <th className="px-3 py-3 text-left">Date / Time</th>
                        <th className="px-3 py-3 text-left">M-Pesa / Pay</th>
                        <th className="px-3 py-3 text-right">Total Paid</th>
                        <th className="px-3 py-3 text-right">Delivery</th>
                        <th className="px-3 py-3 text-center">Items</th>
                        <th className="px-3 py-3 text-right">Profit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {filteredSales.map((row) => {
                        const sale = row.sale || {};
                        const items = row.items || [];
                        const open = expandedId === sale.id;
                        const qty = itemQty(items);
                        return (
                          <SaleExpandableRows
                            key={sale.id}
                            sale={sale}
                            items={items}
                            profit={row.profit}
                            qty={qty}
                            open={open}
                            onToggle={() => toggleExpand(sale.id)}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile expandable cards */}
                <div className="md:hidden divide-y divide-outline-variant">
                  {filteredSales.map((row) => {
                    const sale = row.sale || {};
                    const items = row.items || [];
                    const open = expandedId === sale.id;
                    const qty = itemQty(items);
                    return (
                      <div key={`m-${sale.id}`} className="p-4">
                        <button
                          type="button"
                          onClick={() => toggleExpand(sale.id)}
                          className="w-full text-left space-y-2"
                        >
                          <div className="flex justify-between gap-3 items-start">
                            <div className="min-w-0 flex items-start gap-2">
                              <Icon
                                name={open ? 'expand_less' : 'expand_more'}
                                className="text-on-surface-variant mt-0.5"
                              />
                              <div className="min-w-0">
                                <p className="font-bold text-sm">Sale #{sale.id}</p>
                                <p className="text-label-sm text-on-surface-variant">
                                  {formatSaleDay(sale.created_at)} · {formatSaleDate(sale.created_at)} {formatSaleTime(sale.created_at)}
                                </p>
                                <p className="text-label-sm text-on-surface-variant font-mono mt-0.5">
                                  {sale.mpesa_code || sale.payment_method || '—'} · {qty} item{qty !== 1 ? 's' : ''}
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-bold text-primary">{formatKES(sale.total)}</p>
                              <p className="text-label-sm text-tertiary">{formatKES(row.profit || 0)} profit</p>
                            </div>
                          </div>
                        </button>
                        {open && (
                          <div className="mt-3 ml-8 space-y-2 border-t border-outline-variant pt-3">
                            {items.map((item, idx) => (
                              <div
                                key={item.id || `${sale.id}-${idx}`}
                                className="bg-surface-container-low rounded-xl p-3 text-sm"
                              >
                                <p className="font-bold">{item.name}</p>
                                <p className="text-label-sm text-on-surface-variant mt-1">
                                  {item.years || '—'} · {item.gender || '—'} · Qty {item.quantity}
                                </p>
                                <div className="flex justify-between mt-2 text-label-sm">
                                  <span>Initial {formatKES(item.unit_cost || 0)}</span>
                                  <span className="font-semibold">Sell {formatKES(item.unit_price || 0)}</span>
                                </div>
                              </div>
                            ))}
                            {Number(sale.delivery) > 0 && (
                              <p className="text-label-sm text-on-surface-variant">Delivery: {formatKES(sale.delivery)}</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {data && tab === 'insights' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
            <div className="bg-white p-stack-lg border border-outline-variant rounded-xl">
              <h4 className="font-headline-sm text-on-surface mb-stack-lg flex items-center gap-2">
                <Icon name="pie_chart" /> Sales by Gender
              </h4>
              <div className="space-y-4">
                {data.categories.length ? data.categories.map((c) => {
                  const pct = Math.round((c.revenue / catTotal) * 100);
                  return (
                    <div key={c.category}>
                      <div className="flex justify-between text-label-lg mb-1">
                        <span>{c.category}</span>
                        <span className="text-primary font-bold">{pct}% · {formatKES(c.revenue)}</span>
                      </div>
                      <div className="h-3 bg-surface-container rounded-full">
                        <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                }) : <p className="text-on-surface-variant">No sales data yet</p>}
              </div>
            </div>

            <div className="bg-white p-stack-lg border border-outline-variant rounded-xl">
              <h4 className="font-headline-sm text-on-surface mb-stack-lg flex items-center gap-2">
                <Icon name="trending_up" /> Top Items
              </h4>
              <div className="space-y-3">
                {data.top_products.length ? data.top_products.map((p, i) => (
                  <div key={p.name} className="flex justify-between items-center py-2 border-b border-outline-variant last:border-0">
                    <div>
                      <span className="font-bold text-on-surface">{i + 1}. {p.name}</span>
                      <br />
                      <span className="text-label-sm text-on-surface-variant">{p.qty} sold</span>
                    </div>
                    <span className="font-bold text-primary">{formatKES(p.revenue)}</span>
                  </div>
                )) : <p className="text-on-surface-variant">No sales data yet</p>}
              </div>
            </div>

            <div className="bg-white p-stack-lg border border-outline-variant rounded-xl lg:col-span-2">
              <h4 className="font-headline-sm text-on-surface mb-4 flex items-center gap-2">
                <Icon name="payments" /> Month Cost Snapshot
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Revenue (paid)', value: formatKES(data.month.total) },
                  { label: 'COGS', value: formatKES(data.month.cogs || 0) },
                  { label: 'Delivery spend', value: formatKES(data.month.delivery || 0) },
                ].map((s) => (
                  <div key={s.label} className="bg-surface-container-low rounded-xl p-4">
                    <p className="text-label-sm text-on-surface-variant">{s.label}</p>
                    <p className="font-headline-sm mt-1">{s.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}

function SaleExpandableRows({ sale, items, profit, qty, open, onToggle }) {
  return (
    <>
      <tr
        className={`hover:bg-surface-container-low cursor-pointer ${open ? 'bg-primary/5' : ''}`}
        onClick={onToggle}
      >
        <td className="px-3 py-3">
          <Icon name={open ? 'expand_less' : 'expand_more'} className="text-on-surface-variant" />
        </td>
        <td className="px-3 py-3 text-sm font-bold whitespace-nowrap">#{sale.id}</td>
        <td className="px-3 py-3 text-sm whitespace-nowrap">{formatSaleDay(sale.created_at)}</td>
        <td className="px-3 py-3 text-sm whitespace-nowrap">
          {formatSaleDate(sale.created_at)}
          <span className="text-on-surface-variant"> · {formatSaleTime(sale.created_at)}</span>
        </td>
        <td className="px-3 py-3 text-sm font-mono">
          {sale.mpesa_code || sale.payment_method || '—'}
        </td>
        <td className="px-3 py-3 text-sm text-right font-semibold">{formatKES(sale.total)}</td>
        <td className="px-3 py-3 text-sm text-right">{formatKES(sale.delivery || 0)}</td>
        <td className="px-3 py-3 text-sm text-center">{qty}</td>
        <td className="px-3 py-3 text-sm text-right font-semibold text-tertiary">{formatKES(profit || 0)}</td>
      </tr>
      {open && (
        <tr className="bg-surface-container-low/60">
          <td colSpan={9} className="px-3 py-3">
            <div className="ml-6 overflow-x-auto rounded-xl border border-outline-variant bg-white">
              <table className="w-full min-w-[640px]">
                <thead className="text-label-lg text-on-surface-variant">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-left">Age</th>
                    <th className="px-3 py-2 text-left">Gender</th>
                    <th className="px-3 py-2 text-center">Qty</th>
                    <th className="px-3 py-2 text-right">Initial Cost</th>
                    <th className="px-3 py-2 text-right">Selling Cost</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {items.map((item, idx) => (
                    <tr key={item.id || `${sale.id}-line-${idx}`}>
                      <td className="px-3 py-2.5 text-sm font-medium">{item.name}</td>
                      <td className="px-3 py-2.5 text-sm">{item.years || '—'}</td>
                      <td className="px-3 py-2.5 text-sm">{item.gender || '—'}</td>
                      <td className="px-3 py-2.5 text-sm text-center">{item.quantity}</td>
                      <td className="px-3 py-2.5 text-sm text-right">{formatKES(item.unit_cost || 0)}</td>
                      <td className="px-3 py-2.5 text-sm text-right">{formatKES(item.unit_price || 0)}</td>
                      <td className="px-3 py-2.5 text-sm text-right font-semibold">
                        {formatKES((item.unit_price || 0) * (item.quantity || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sale.receipt_no && (
              <p className="ml-6 mt-2 text-label-sm text-on-surface-variant">
                Receipt {sale.receipt_no}
                {sale.customer_id ? ` · Client #${sale.customer_id}` : ''}
              </p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
