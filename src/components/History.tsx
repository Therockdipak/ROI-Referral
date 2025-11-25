"use client";

import { useProtocol } from "@/contexts/ProtocolContext";
import * as React from "react";
import { formatUnits } from "viem";

// ---------- formatters ----------
const fmtUSD = (n: number) =>
  n.toLocaleString(undefined, { style: "currency", currency: "USD" });

export const fmtDate = (ts: number) =>
  ts
    ? new Date(ts * 1000).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true, // <--- THIS MAKES IT 12-HOUR FORMAT
      })
    : "—";

// ---------- UI helpers ----------
function Pager({
  page,
  setPage,
  total,
  pageSize,
}: {
  page: number;
  setPage: (n: number) => void;
  total: number;
  pageSize: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const prev = () => setPage(Math.max(0, page - 1));
  const next = () => setPage(Math.min(pages - 1, page + 1));

  return (
    <div className="flex items-center gap-2">
      <button
        className="px-2 py-1 border rounded disabled:opacity-50"
        disabled={page <= 0}
        onClick={prev}
      >
        Prev
      </button>
      <span className="text-xs tabular-nums">
        {page + 1}/{pages}
      </span>
      <button
        className="px-2 py-1 border rounded disabled:opacity-50"
        disabled={page >= pages - 1}
        onClick={next}
      >
        Next
      </button>
    </div>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

// ---------- Tabs ----------
type TabKey = "deposits" | "refAccr" | "withdraws";

const TABS: { key: TabKey; label: string }[] = [
  { key: "deposits", label: "Deposits" },
  { key: "refAccr", label: "Referral Rewards" },
  { key: "withdraws", label: "Withdrawals" },
];

// ---------- STATIC DATA ----------
const STATIC_DATA = {
  deposits: [
    { time: 1710000000, amount: 150, price: 1.25 },
    { time: 1710100000, amount: 300, price: 1.32 },
  ],

  refAccr: [
    { time: 1710400000, usd: 10, level: 2 },
    { time: 1710500000, usd: 14, level: 3 },
  ],

  withdraws: [{ time: 1710800000, usd: 120, net: 100, fee: 20, price: 1.15 }],
};

// ---------- MAIN COMPONENT (unchanged name) ----------
export default function HistoryTabs({ onlyShow }: { onlyShow?: TabKey }) {
  const pageSize = 10;

  const [tab, setTab] = React.useState<TabKey>("deposits");

  const pages = {
    deposits: React.useState(0),
    claims: React.useState(0),
    refAccr: React.useState(0),
    vip: React.useState(0),
    withdraws: React.useState(0),
    sells: React.useState(0),
  };

  const activeKey = onlyShow ?? tab;
  const currentPage = pages[activeKey][0];
  const setPage = pages[activeKey][1];

  const rows = STATIC_DATA[activeKey];
  const total = rows.length;

  return (
    <section className="rounded-xl border p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">
          {onlyShow ? TABS.find((t) => t.key === onlyShow)?.label : "History"}
        </h3>
      </div>

      {/* Tabs */}
      {onlyShow === undefined && (
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg border text-sm ${
                tab === t.key ? "bg-foreground text-white" : "hover:bg-muted"
              }`}
            >
              {t.label}
              
            </button>
          ))}
        </div>
      )}

      {/* Section */}
      <HistorySection
        title={TABS.find((a) => a.key === activeKey)?.label || ""}
        total={total}
        page={currentPage}
        setPage={setPage}
        pageSize={pageSize}
      >
        {renderTable(activeKey, rows)}
      </HistorySection>
    </section>
  );
}

function renderTable(tab: TabKey, rows: any[]) {
  switch (tab) {
    case "deposits":
      return <DepositTable  />;

    case "refAccr":
      return <ReferralTable  />;

    case "withdraws":
      return <WithdrawTable />;

    default:
      return null;
  }
}

// ---------- Individual Tables ----------
function DepositTable() {
  const { data } = useProtocol();
  return (
    <div>
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/30">
          <tr>
            <th className="px-3 py-2 text-start">Time</th>
            <th className="px-3 py-2 text-start">Amount</th>
          </tr>
        </thead>
        <tbody>
          {data?.history?.deposits && data.history.deposits.length > 0 ? (
            data?.history?.deposits?.map((r, i) => (
              <tr key={i} className="border-b">
                <td className="px-3 py-2">{fmtDate(Number(r.timestamp))}</td>
                <td className="px-3 py-2">{formatUnits(r.amount, 18)}</td>
              </tr>
            ))
          ) : (
            <tr className="">
              <td className="px-3 py-2 text-center" colSpan={2}>No deposits yet.</td>
            </tr>
          )}
        </tbody>
      </table>

      <div className="md:hidden space-y-3">
        {data?.history?.deposits?.map((r, i) => (
          <div key={i} className="rounded-lg border p-3">
            <Line label="Time" value={fmtDate(Number(r.timestamp))} />
            <Line label="Amount" value={formatUnits(r.amount, 18)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ReferralTable() {
  const { data } = useProtocol();
  return (
    <table className="w-full text-sm">
      <thead className="border-b bg-muted/30">
        <tr>
          <th className="px-3 py-2 text-start">Time</th>
          <th className="px-3 py-2 text-start">USD</th>
          <th className="px-3 py-2 text-start">Level</th>
        </tr>
      </thead>
      <tbody>
        {data.history.rewards && data.history.rewards.length ? (
          data?.history?.rewards.map((r, i) => (
            <tr key={i} className="border-b">
              <td className="px-3 py-2">{fmtDate(Number(r.timestamp))}</td>
              <td className="px-3 py-2">{formatUnits(r.amount, 18)}</td>
              <td className="px-3 py-2">{r.level}</td>
            </tr>
          ))
        ) : (
          <tr >
            <td className="px-3 py-2 text-center" colSpan={3}>No reward yet.</td></tr>
        )}
      </tbody>
    </table>
  );
}

function WithdrawTable() {
  const { data } = useProtocol();

  return (
    <table className="w-full text-sm">
      <thead className="border-b bg-muted/30">
        <tr>
          <th className="px-3 py-2 text-start">Time</th>
          <th className="px-3 py-2 text-start">Net</th>
          <th className="px-3 py-2 text-start">Fee</th>
          <th className="px-3 py-2 text-start">Price</th>
        </tr>
      </thead>
      <tbody>
        {data.history.withdrawals && data.history.withdrawals.length ? (
          data?.history?.withdrawals.map((r, i) => (
            <tr key={i} className="border-b">
              <td className="px-3 py-2">{fmtDate(Number(r.timestamp))}</td>
              <td className="px-3 py-2">{r.netAmount}</td>
              <td className="px-3 py-2">{r.fee}</td>
              <td className="px-3 py-2">${formatUnits(r.amount, 18)}</td>
            </tr>
          ))
        ) : (
          <tr className="">
            <td className="px-3 py-2 text-center" colSpan={4}>No Withdrawal yet.</td></tr>
        )}
      </tbody>
    </table>
  );
}

// ---------- Section wrapper ----------
function HistorySection({
  title,
  total,
  page,
  setPage,
  pageSize,
  children,
}: {
  title: string;
  total: number;
  page: number;
  setPage: (n: number) => void;
  pageSize: number;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold">{title}</h4>
        <div className="flex items-center gap-3">
          <div className="text-xs text-muted-foreground">Total: {total}</div>
          <Pager
            page={page}
            setPage={setPage}
            total={total}
            pageSize={pageSize}
          />
        </div>
      </div>
      {children}
    </div>
  );
}
