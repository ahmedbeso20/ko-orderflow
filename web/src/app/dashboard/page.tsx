'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { SalesProfitChart } from '@/components/SalesProfitChart';
import { api, ApiError } from '@/lib/api';
import { useBootstrap } from '@/lib/useBootstrap';
import { fmtEGP, fmtNum, MARKET_NAMES, ORDER_STATUS_LABELS } from '@/lib/format';
import type { MonthRow } from '@/lib/chartData';

interface MarketShareRow {
  key: string;
  name?: string;
  amount?: number;
  sales?: number;
  net?: number;
  margin?: number;
  orders?: number;
  avgOrder?: number;
  productsCount?: number;
  shipped?: number;
  pending?: number;
  delivered?: number;
  returned?: number;
  cancelled?: number;
  pct?: number;
  connected?: boolean;
}

interface DashboardSummary {
  dateRange?: { from?: string; to?: string };
  kpis?: {
    gross?: number;
    net?: number;
    fees?: number;
    orders?: number;
    delivered?: number;
    shipped?: number;
    pending?: number;
    returned?: number;
    cancelled?: number;
    productsCount?: number;
    lowStockCount?: number;
    codReady?: number;
    margin?: number;
    deliveryRate?: number;
    avgOrder?: number;
    grossDelta?: number | null;
    netDelta?: number | null;
  };
  months?: MonthRow[];
  marketShare?:
    | MarketShareRow[]
    | Record<string, Partial<MarketShareRow>>;
  marketShareList?: MarketShareRow[];
  recent?: Array<{ id: number; no: number; customer: string; market: string; total: number; status: number }>;
  hasActiveConnection?: boolean;
}

type DashTab = 'overview' | 'sales' | 'inventory' | 'orders' | 'payments';

const MARKET_META: Record<
  string,
  { name: string; logo: string; icon: string; accent: string; amountTone: string }
> = {
  a: {
    name: 'أمازون مصر',
    logo: '/assets/logos/amazon.svg',
    icon: '/assets/logos/amazon-icon.svg',
    accent: '#D97706',
    amountTone: 'text-slate-900 dark:text-slate-50'
  },
  n: {
    name: 'نون',
    logo: '/assets/logos/noon.svg',
    icon: '/assets/logos/noon-icon.svg',
    accent: '#CA8A04',
    amountTone: 'text-amber-600 dark:text-amber-400'
  },
  j: {
    name: 'جوميا',
    logo: '/assets/logos/jumia-wordmark.png',
    icon: '/assets/logos/jumia-icon.jpg',
    accent: '#EA580C',
    amountTone: 'text-orange-600 dark:text-orange-400'
  },
  t: {
    name: 'ترينديول',
    logo: '/assets/logos/trendyol.svg',
    icon: '/assets/logos/trendyol-icon.jpg',
    accent: '#DC2626',
    amountTone: 'text-rose-600 dark:text-rose-400'
  },
  k: {
    name: 'كنز',
    logo: '/assets/logos/kenzz.svg',
    icon: '/assets/logos/kenzz-icon.png',
    accent: '#7C3AED',
    amountTone: 'text-violet-600 dark:text-violet-400'
  }
};

const DASH_TABS: Array<{ id: DashTab; label: string }> = [
  { id: 'overview', label: 'نظرة عامة' },
  { id: 'sales', label: 'المبيعات والأرباح' },
  { id: 'inventory', label: 'المخزون' },
  { id: 'orders', label: 'أداء الطلبات' },
  { id: 'payments', label: 'المدفوعات وCOD' }
];

function formatDateWindowAr(rangeDays: string, dateRange?: { from?: string; to?: string }): string {
  const days = Number(rangeDays || 30);
  const to = dateRange?.to ? new Date(dateRange.to) : new Date();
  const from = dateRange?.from ? new Date(dateRange.from) : new Date(to.getTime() - days * 86400000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return `آخر ${days} يوم`;
  const fmt = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' });
  return `${fmt.format(from)} — ${fmt.format(to)}`;
}

export default function DashboardOverviewPage() {
  const { data: boot, error: bootError, reload: reloadBoot } = useBootstrap();
  const [range, setRange] = useState<'7' | '30' | '90'>('30');
  const [market, setMarket] = useState<'all' | 'a' | 'n' | 'j' | 't' | 'k'>('all');
  const [source, setSource] = useState<'all' | 'connected'>('all');
  const [dashTab, setDashTab] = useState<DashTab>('overview');
  const [showAllMarkets, setShowAllMarkets] = useState(false);
  const [dash, setDash] = useState<DashboardSummary | null>(null);
  const [dashError, setDashError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async () => {
    setDashError('');
    setRefreshing(true);
    try {
      const params = new URLSearchParams({ range, source });
      if (market !== 'all') params.set('market', market);
      const res = await api.get<DashboardSummary>(`/api/dashboard?${params.toString()}`);
      setDash(res);
    } catch (err) {
      setDashError(err instanceof ApiError ? err.message : 'تعذر تحميل ملخص لوحة التحكم حاليًا');
    } finally {
      setRefreshing(false);
    }
  }, [range, market, source]);

  useEffect(() => {
    if (!boot?.me) return;
    void loadDashboard();
  }, [boot?.me, loadDashboard]);

  const k = dash?.kpis || {};
  const recent = dash?.recent || [];
  const months = dash?.months || [];
  const products = boot?.products || [];
  const lowStockProducts = useMemo(
    () => products.filter((p) => Number(p.stock || 0) <= Number(boot?.settings?.lowStockAlert ?? 5)).slice(0, 6),
    [products, boot?.settings?.lowStockAlert]
  );

  const allMarketCards = useMemo(() => {
    const rawMap: Record<string, Partial<MarketShareRow>> = {};
    if (Array.isArray(dash?.marketShareList)) {
      for (const row of dash.marketShareList) rawMap[row.key] = row;
    } else if (Array.isArray(dash?.marketShare)) {
      for (const row of dash.marketShare) rawMap[row.key] = row;
    } else if (dash?.marketShare && typeof dash.marketShare === 'object') {
      for (const [key, val] of Object.entries(dash.marketShare)) {
        rawMap[key] = { key, ...val };
      }
    }

    const keys: Array<'a' | 'n' | 'j' | 't' | 'k'> = ['a', 'n', 'j', 't', 'k'];
    return keys.map((key) => {
      const m = rawMap[key] || {};
      const meta = MARKET_META[key];
      const sales = Number(m.amount ?? m.sales ?? 0);
      const net = Number(m.net ?? 0);
      const orders = Number(m.orders ?? 0);
      const avgOrder = Number(m.avgOrder ?? (orders > 0 ? Math.round(sales / orders) : 0));
      const shipped = Number(m.shipped ?? m.delivered ?? 0);
      const pending = Number(m.pending ?? 0);
      const cancelled = Number(m.cancelled ?? 0) + Number(m.returned ?? 0);
      const productsCount = Number(
        m.productsCount ?? products.filter((p) => String(p.markets || '').split(',').includes(key)).length
      );
      return {
        key,
        name: m.name || meta.name,
        logo: meta.logo,
        icon: meta.icon,
        accent: meta.accent,
        amountTone: meta.amountTone,
        sales,
        net,
        margin: Number(m.margin ?? (sales > 0 ? Math.round((net / sales) * 100) : 0)),
        orders,
        avgOrder,
        productsCount,
        shipped,
        pending,
        cancelled,
        pct: Number(m.pct ?? 0),
        connected: Boolean(m.connected)
      };
    });
  }, [dash, products]);

  const visibleMarketCards = useMemo(() => {
    if (market !== 'all') {
      return allMarketCards.filter((c) => c.key === market);
    }
    if (showAllMarkets) return allMarketCards;
    return allMarketCards.slice(0, 3);
  }, [allMarketCards, market, showAllMarkets]);

  const dateWindowLabel = formatDateWindowAr(range, dash?.dateRange);
  const productsCount = Number(k.productsCount ?? products.length);

  return (
    <AppShell
      title="لوحة التحكم"
      subtitle={`نظرة عامة على أداء جميع منصاتك${boot?.me?.storeName ? ` · ${boot.me.storeName}` : ''}`}
      user={boot?.me}
      error={bootError}
      onRetry={() => void reloadBoot()}
    >
      {dashError && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm font-bold text-[var(--danger)]"
        >
          <span>{dashError}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Top Executive Toolbar: Date Window + Quick Import + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-xs">
          <span className="text-xs font-extrabold text-[var(--primary)]">الفترة:</span>
          <div className="flex items-center gap-1">
            {(['7', '30', '90'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRange(d)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  range === d
                    ? 'bg-[#09172E] text-white dark:bg-[#0C5CA4]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                آخر {d} يوم
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-[11px] font-mono-num text-[var(--muted)] border-r border-[var(--border)] pr-2.5">
            {dateWindowLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/orders"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-extrabold hover:bg-[var(--surface-alt)] transition-colors"
          >
            <span>↑</span>
            <span>رفع ملفات وطلبات</span>
          </Link>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold hover:bg-[var(--surface-alt)] transition-colors disabled:opacity-60"
            aria-label="تحديث البيانات"
          >
            <span className={refreshing ? 'animate-spin inline-block' : ''}>↻</span>
            <span className="hidden sm:inline">تحديث</span>
          </button>
        </div>
      </div>

      {/* Executive Horizontal Sub-Navigation Tabs */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 mb-4 flex items-center gap-1 overflow-x-auto shadow-xs">
        {DASH_TABS.map((t) => {
          const active = dashTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setDashTab(t.id)}
              className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition-colors ${
                active
                  ? 'bg-[#09172E] text-white shadow-xs dark:bg-[#0C5CA4]'
                  : 'text-[var(--muted)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Platform Filter Strip with Official Logos */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMarket('all')}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-all ${
              market === 'all'
                ? 'bg-[#0C5CA4] text-white shadow-sm'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)]'
            }`}
          >
            الكل
          </button>
          {(['a', 'n', 'j', 't', 'k'] as const).map((key) => {
            const meta = MARKET_META[key];
            const active = market === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMarket(active ? 'all' : key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold transition-all border ${
                  active
                    ? 'border-[#0C5CA4] bg-[#0C5CA4]/10 text-[#0C5CA4] dark:border-sky-400 dark:bg-sky-500/15 dark:text-sky-300'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                <img
                  src={meta.icon}
                  alt={meta.name}
                  className="h-4 w-4 rounded object-contain bg-white p-0.5"
                />
                <span>{meta.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSource('all')}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              source === 'all'
                ? 'bg-[#09172E] text-white dark:bg-[#0C5CA4]'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            كل الطلبات
          </button>
          <button
            type="button"
            onClick={() => setSource('connected')}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              source === 'connected'
                ? 'bg-[#09172E] text-white dark:bg-[#0C5CA4]'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            المربوطة فقط
          </button>
        </div>
      </div>

      {/* Centerpiece Overview Band ("نظرة عامة") */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 mb-6 shadow-xs">
        <div className="grid grid-cols-1 xl:grid-cols-[210px_1fr] gap-5 items-center">
          <div className="space-y-1 xl:border-l xl:border-[var(--border)] xl:pl-4">
            <h2 className="text-xl font-black text-[#0C5CA4] dark:text-sky-400">
              {market === 'all' ? 'نظرة عامة' : MARKET_META[market].name}
            </h2>
            <p className="text-xs font-bold text-[var(--ink)]">
              {market === 'all' ? 'إجمالي أداء المنصات المتصلة' : 'أداء المنصة المحددة'}
            </p>
            <p className="text-[11px] text-[var(--muted)]">
              تسليم {fmtNum(k.deliveryRate)}% · هامش ربح {fmtNum(k.margin)}%
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-center space-y-1">
              <div className="text-[11px] font-bold text-[var(--muted)]">إجمالي المبيعات</div>
              <div className="text-lg font-black font-mono-num text-[#0C5CA4] dark:text-sky-400">
                {fmtEGP(k.gross)}
              </div>
              <div className="text-[10px] text-[var(--muted)]">تم التسليم: {fmtNum(k.delivered)}</div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-center space-y-1">
              <div className="text-[11px] font-bold text-[var(--muted)]">صافي الربح</div>
              <div className="text-lg font-black font-mono-num text-emerald-600 dark:text-emerald-400">
                {fmtEGP(k.net)}
              </div>
              <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                هامش {fmtNum(k.margin)}%
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-center space-y-1">
              <div className="text-[11px] font-bold text-[var(--muted)]">الطلبات</div>
              <div className="text-lg font-black font-mono-num text-violet-600 dark:text-violet-400">
                {fmtNum(k.orders)}
              </div>
              <div className="text-[10px] text-[var(--muted)]">قيد التجهيز: {fmtNum(k.pending)}</div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-center space-y-1">
              <div className="text-[11px] font-bold text-[var(--muted)]">متوسط قيمة الطلب</div>
              <div className="text-lg font-black font-mono-num text-teal-600 dark:text-teal-400">
                {fmtEGP(k.avgOrder)}
              </div>
              <div className="text-[10px] text-[var(--muted)]">مرتجع RTO: {fmtNum(k.returned)}</div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-center space-y-1 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-bold text-[var(--muted)]">المنتجات</div>
              <div className="text-lg font-black font-mono-num text-orange-600 dark:text-orange-400">
                {fmtNum(productsCount)}
              </div>
              <div className="text-[10px] text-[var(--muted)]">
                منخفض المخزون: {fmtNum(k.lowStockCount ?? lowStockProducts.length)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Per-Marketplace Performance Cards Grid */}
      {(dashTab === 'overview' || dashTab === 'sales' || dashTab === 'orders') && (
        <section className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-extrabold text-[var(--ink)]">
              أداء المنصات التفصيلي ({fmtNum(visibleMarketCards.length)} من ٥ منصات)
            </h2>
            {market === 'all' && (
              <button
                type="button"
                onClick={() => setShowAllMarkets((v) => !v)}
                className="text-xs font-extrabold text-[var(--primary)] hover:underline"
              >
                {showAllMarkets ? 'عرض المنصات الرئيسية (٣)' : 'عرض جميع المنصات الـ ٥'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleMarketCards.map((c) => {
              const isSelected = market === c.key;
              return (
                <article
                  key={c.key}
                  onClick={() => setMarket(isSelected ? 'all' : (c.key as 'a' | 'n' | 'j' | 't' | 'k'))}
                  className={`cursor-pointer rounded-2xl border bg-[var(--surface)] p-5 transition-all hover:shadow-md ${
                    isSelected
                      ? 'border-[#0C5CA4] ring-2 ring-[#0C5CA4]/20'
                      : 'border-[var(--border)] hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {/* Official Logo Stage */}
                  <div className="flex items-center justify-center mb-4">
                    <div className="flex h-12 min-w-[148px] items-center justify-center rounded-xl border border-slate-200/80 bg-white px-4 py-2 shadow-2xs">
                      <img
                        src={c.logo}
                        alt={c.name}
                        className="max-h-7 max-w-[120px] object-contain"
                      />
                    </div>
                  </div>

                  {/* 2x2 Metric Grid */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-center mb-4">
                    <div>
                      <div className="text-[11px] font-bold text-[var(--muted)]">الطلبات</div>
                      <div className="text-lg font-black font-mono-num mt-0.5">{fmtNum(c.orders)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-[var(--muted)]">إجمالي المبيعات</div>
                      <div className={`text-lg font-black font-mono-num mt-0.5 ${c.amountTone}`}>
                        {fmtEGP(c.sales)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-[var(--muted)]">متوسط قيمة الطلب</div>
                      <div className="text-base font-extrabold font-mono-num mt-0.5">{fmtEGP(c.avgOrder)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-[var(--muted)]">عدد المنتجات</div>
                      <div className="text-base font-extrabold font-mono-num mt-0.5">{fmtNum(c.productsCount)}</div>
                    </div>
                  </div>

                  {/* OrderFlow Profit + Share Bar Advantage */}
                  <div className="mb-4 space-y-1.5 border-t border-[var(--border)] pt-3">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[var(--muted)]">
                        صافي الربح: <strong className="font-mono-num text-emerald-600 dark:text-emerald-400">{fmtEGP(c.net)}</strong>
                      </span>
                      <span className="font-mono-num text-[var(--muted)]">الحصة {fmtNum(c.pct)}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(c.sales > 0 ? 5 : 0, Math.min(100, c.pct))}%`,
                          backgroundColor: c.accent
                        }}
                      />
                    </div>
                  </div>

                  {/* 3-Column Bottom Order Status Strip */}
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-extrabold">
                    <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2 py-1.5 font-mono-num">
                      تم الشحن: {fmtNum(c.shipped)}
                    </div>
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 px-2 py-1.5 font-mono-num">
                      قيد الانتظار: {fmtNum(c.pending)}
                    </div>
                    <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2 py-1.5 font-mono-num">
                      ملغي/مرتجع: {fmtNum(c.cancelled)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Sales & Profit Chart + COD Card */}
      {(dashTab === 'overview' || dashTab === 'sales' || dashTab === 'payments') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          <div className="lg:col-span-2">
            {months.length > 0 ? (
              <SalesProfitChart months={months} />
            ) : (
              <div className="of-card p-6 text-sm text-[var(--muted)]">
                لا توجد بيانات شهرية كافية بعد لعرض المخطط البياني.
              </div>
            )}
          </div>

          <section className="of-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-sm">التحصيلات والمدفوعات (COD)</h2>
                <Link href="/dashboard/cod" className="text-xs font-bold text-[var(--primary)]">
                  التفاصيل ◂
                </Link>
              </div>
              <div className="rounded-xl bg-[var(--surface-alt)] p-4 space-y-1">
                <div className="text-xs font-bold text-[var(--muted)]">رصيد COD الجاهز للتحويل</div>
                <div className="text-2xl font-black font-mono-num text-amber-600 dark:text-amber-400">
                  {fmtEGP(k.codReady)}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  العمولات ومصاريف الشحن: {fmtEGP(k.fees)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <Link
                href="/dashboard/pnl"
                className="rounded-xl border border-[var(--border)] p-3 font-bold hover:bg-[var(--surface-alt)] transition-colors"
              >
                قائمة الدخل P&amp;L
              </Link>
              <Link
                href="/dashboard/integrations"
                className="rounded-xl border border-[var(--border)] p-3 font-bold hover:bg-[var(--surface-alt)] transition-colors"
              >
                إدارة ربط المنصات
              </Link>
            </div>
          </section>
        </div>
      )}

      {/* Low Stock Inventory Alert Section */}
      {(dashTab === 'overview' || dashTab === 'inventory') && lowStockProducts.length > 0 && (
        <section className="of-card p-5 mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-extrabold text-sm">تنبيهات المخزون المنخفض</h2>
            <Link href="/dashboard/products" className="text-xs font-bold text-[var(--primary)]">
              إدارة المخزون ◂
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {lowStockProducts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">{p.name}</div>
                  <div className="text-[11px] font-mono-num text-[var(--muted)]">{p.sku}</div>
                </div>
                <span className="shrink-0 rounded-lg bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 px-2.5 py-1 text-xs font-black font-mono-num">
                  متبقي {fmtNum(p.stock)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Orders Table */}
      {(dashTab === 'overview' || dashTab === 'orders') && recent.length > 0 && (
        <section className="of-card overflow-x-auto">
          <div className="p-4 border-b border-[var(--border)] flex items-center justify-between">
            <h2 className="font-extrabold text-sm">أحدث الطلبات</h2>
            <Link href="/dashboard/orders" className="text-xs font-bold text-[var(--primary)]">
              عرض الكل ◂
            </Link>
          </div>
          <table className="w-full text-sm text-right">
            <thead className="bg-[var(--surface-alt)] text-xs">
              <tr>
                <th className="p-3">الطلب</th>
                <th className="p-3">العميل</th>
                <th className="p-3">المنصة</th>
                <th className="p-3">الإجمالي</th>
                <th className="p-3">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {recent.slice(0, 6).map((o) => {
                const st = ORDER_STATUS_LABELS[o.status] || ORDER_STATUS_LABELS[0];
                return (
                  <tr key={o.id}>
                    <td className="p-3 font-mono-num font-bold">#{o.no}</td>
                    <td className="p-3 font-bold">{o.customer}</td>
                    <td className="p-3">{MARKET_NAMES[o.market] || o.market}</td>
                    <td className="p-3 font-mono-num font-bold">{fmtEGP(o.total)}</td>
                    <td className="p-3">
                      <span className={`inline-block rounded-lg px-2 py-0.5 text-xs font-bold ${st.tone}`}>
                        {st.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </AppShell>
  );
}
