"use client";

import * as React from "react";
import {Address, formatEther} from "viem";
import { useChainId } from "wagmi";
import { contracts } from "@/blockchain/contracts";
import {useProtocol} from "@/contexts/ProtocolContext";

// ---------- formatters ----------
const fmtToken18 = (x: bigint) =>
    (Number(x) / 1e18).toLocaleString(undefined, { maximumFractionDigits: 6 });

const fmtUSDc = (c: bigint) =>
    (Number(formatEther(c))).toLocaleString(undefined, { style: "currency", currency: "USD" });

const fmtWad = (w: bigint) =>
    (Number(w) / 1e18).toLocaleString(undefined, { maximumFractionDigits: 6 });

const fmtDate = (s: bigint) =>
    s && s > 0n ? new Date(Number(s) * 1000).toLocaleString() : "—";

// ---------- tiny UI helpers ----------
function Pager({
                   page,
                   setPage,
                   total,
                   pageSize,
                   className = "",
               }: {
    page: number;
    setPage: (n: number) => void;
    total: number;
    pageSize: number;
    className?: string;
}) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const prev = () => setPage(Math.max(0, page - 1));
    const next = () => setPage(Math.min(Math.max(0, pages - 1), page + 1));
    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <button
                className="px-2 py-1 border rounded disabled:opacity-50"
                disabled={page <= 0}
                onClick={prev}
            >
                Prev
            </button>
            <span className="text-xs tabular-nums">
        {pages === 0 ? "0/0" : `${page + 1}/${pages}`}
      </span>
            <button
                className="px-2 py-1 border rounded disabled:opacity-50"
                disabled={page + 1 >= pages}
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
            <span className="tabular-nums">{value}</span>
        </div>
    );
}

// ---------- Tabs ----------
type TabKey = "deposits" | "claims" | "refAccr" | "vip" | "withdraws" | 'sells';

const TABS: { key: TabKey; label: string }[] = [
    { key: "deposits", label: "Deposits" },
    { key: "claims", label: "Staking Claims" },
    { key: "refAccr", label: "Referral Rewards" },
    { key: "vip", label: "VIP Rewards" },
    { key: "withdraws", label: "Withdrawals" },
    { key: "sells", label: "Sell History" },
];

// ---------- Component ----------
export default function HistoryTabs({onlyShow}: {onlyShow?: TabKey}) {
    const { data: {history}, actions: {refetch} } = useProtocol();
    const {
        enabled,
        loading,
        pageSize,
        // totals
        depTotal,
        clmTotal,
        refTotal,
        vipTotal,
        wdTotal,
        sellTotal,
        // pages
        depPage,
        setDepPage,
        clmPage,
        setClmPage,
        refPage,
        setRefPage,
        vipPage,
        setVipPage,
        wdPage,
        setWdPage,
        sellPage,
        setSellPage,
        // rows
        deposits,
        claims,
        refAccr,
        vipClms,
        withdraws,
        sells,
    } = history;
    console.log('history', history)
    const [tab, setTab] = React.useState<TabKey>("deposits");

    if (!enabled) {
        return (
            <section className="rounded-xl border p-4 text-sm text-muted-foreground">
                Connect your wallet to view history.
            </section>
        );
    }

    return (
        <section className="rounded-xl border p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">{onlyShow !== undefined ? TABS.find(a => a.key === onlyShow)?.label : 'History'}</h3>
                <button
                    onClick={() => refetch()}
                    className="text-sm px-3 py-1 border rounded disabled:opacity-60"
                    disabled={loading}
                >
                    {loading ? "Refresh" : "Refresh"}
                </button>
            </div>

            {/* Tabs header */}
            {onlyShow === undefined && <div className="flex flex-wrap gap-2">
                {TABS.map((t) => (
                    <button
                        key={t.key}
                        onClick={() => setTab(t.key)}
                        className={`px-3 py-1.5 rounded-lg border text-sm ${
                            tab === t.key ? "bg-foreground text-white" : "hover:bg-muted"
                        }`}
                    >
                        {t.label}
                        <TabCount
                            tab={t.key}
                            counts={{depTotal, clmTotal, refTotal, vipTotal, wdTotal}}
                        />
                    </button>
                ))}
            </div>}

            {/* Content */}
            {((onlyShow === 'deposits') || (onlyShow === undefined && tab === "deposits")) && (
                <HistorySection
                    title={onlyShow === undefined ? TABS.find(a => a.key === tab)?.label || '' : ''}
                    total={depTotal}
                    page={depPage}
                    setPage={setDepPage}
                    pageSize={pageSize}
                >
                    {/* ≥ md table */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/30">
                            <tr className="text-left">
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">Amount (USD)</th>
                                <th className="px-3 py-2">Price ($/token)</th>
                            </tr>
                            </thead>
                            <tbody>
                            {deposits.map((d, i) => (
                                <tr key={i} className="border-b last:border-b-0">
                                    <td className="px-3 py-2">{fmtDate(d.depositedAt)}</td>
                                    <td className="px-3 py-2">{fmtUSDc(d.depositAmount)}</td>
                                    <td className="px-3 py-2">{fmtWad(d.tokenPrice)}</td>
                                </tr>
                            ))}
                            {deposits.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">
                                        No deposits yet.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    {/* < md cards */}
                    <div className="md:hidden space-y-3">
                        {deposits.length === 0 && (
                            <div className="text-sm text-muted-foreground">No deposits yet.</div>
                        )}
                        {deposits.map((d, i) => (
                            <div key={i} className="rounded-lg border p-3">
                                <Line label="Time" value={fmtDate(d.depositedAt)} />
                                <Line label="Amount" value={fmtUSDc(d.depositAmount)} />
                                <Line label="Price" value={`${fmtWad(d.tokenPrice)} $/token`} />
                            </div>
                        ))}
                    </div>
                </HistorySection>
            )}

            {((onlyShow === 'claims') || (onlyShow === undefined && tab === "claims")) && (
                <HistorySection
                    title={onlyShow === undefined ? TABS.find(a => a.key === tab)?.label || '' : ''}
                    total={clmTotal}
                    page={clmPage}
                    setPage={setClmPage}
                    pageSize={pageSize}
                >
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/30">
                            <tr className="text-left">
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">Amount (USD)</th>
                                <th className="px-3 py-2">Amount (ABC)</th>
                                <th className="px-3 py-2">Periods</th>
                                <th className="px-3 py-2">Price ($/token)</th>
                            </tr>
                            </thead>
                            <tbody>
                            {claims.map((c, i) => (
                                <tr key={i} className="border-b last:border-b-0">
                                    <td className="px-3 py-2">{fmtDate(c.claimedAt)}</td>
                                    <td className="px-3 py-2">{fmtUSDc(c.claimAmount)}</td>
                                    <td className="px-3 py-2">{fmtWad(c.netTokens + c.feeTokens)}</td>
                                    <td className="px-3 py-2">{Number(c.periods)}</td>
                                    <td className="px-3 py-2">{fmtWad(c.tokenPrice)}</td>
                                </tr>
                            ))}
                            {claims.length === 0 && (
                                <tr>
                                    <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                                        No claims yet.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    <div className="md:hidden space-y-3">
                        {claims.length === 0 && (
                            <div className="text-sm text-muted-foreground">No claims yet.</div>
                        )}
                        {claims.map((c, i) => (
                            <div key={i} className="rounded-lg border p-3">
                                <Line label="Time" value={fmtDate(c.claimedAt)} />
                                <Line label="Amount" value={fmtUSDc(c.claimAmount)} />
                                <Line label="Token Amount" value={fmtWad(c.feeTokens + c.netTokens)} />
                                <Line label="Periods" value={Number(c.periods)} />
                                <Line label="Price" value={`${fmtWad(c.tokenPrice)} $/token`} />
                            </div>
                        ))}
                    </div>
                </HistorySection>
            )}

            {((onlyShow === 'refAccr') || (onlyShow === undefined && tab === "refAccr")) && (
                <HistorySection
                    title={onlyShow === undefined ? TABS.find(a => a.key === tab)?.label || '' : ''}
                    total={refTotal}
                    page={refPage}
                    setPage={setRefPage}
                    pageSize={pageSize}
                >
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/30">
                            <tr className="text-left">
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">Amount (USD)</th>
                                <th className="px-3 py-2">Level</th>
                                {/*<th className="px-3 py-2">Price ($/token)</th>*/}
                            </tr>
                            </thead>
                            <tbody>
                            {refAccr.map((r, i) => (
                                <tr key={i} className="border-b last:border-b-0">
                                    <td className="px-3 py-2">{fmtDate(r.claimedAt)}</td>
                                    <td className="px-3 py-2">{fmtUSDc(r.claimAmount)}</td>
                                    <td className="px-3 py-2">{r.level + 1n}</td>
                                    {/*<td className="px-3 py-2">{fmtWad(r.tokenPrice)}</td>*/}
                                </tr>
                            ))}
                            {refAccr.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">
                                        No Referral Rewards yet.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    <div className="md:hidden space-y-3">
                        {refAccr.length === 0 && (
                            <div className="text-sm text-muted-foreground">No Referral Rewards yet.</div>
                        )}
                        {refAccr.map((r, i) => (
                            <div key={i} className="rounded-lg border p-3">
                                <Line label="Time" value={fmtDate(r.claimedAt)} />
                                <Line label="USD" value={fmtUSDc(r.claimAmount)} />
                                <Line label="LVL" value={r.level+ 1n} />
                                {/*<Line label="Price" value={`${fmtWad(r.tokenPrice)} $/token`} />*/}
                            </div>
                        ))}
                    </div>
                </HistorySection>
            )}

            {((onlyShow === 'vip') || (onlyShow === undefined && tab === "vip")) && (
                <HistorySection
                    title={onlyShow === undefined ? TABS.find(a => a.key === tab)?.label || '' : ''}
                    total={vipTotal}
                    page={vipPage}
                    setPage={setVipPage}
                    pageSize={pageSize}
                >
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/30">
                            <tr className="text-left">
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">USD</th>
                                <th className="px-3 py-2">Type</th>
                                <th className="px-3 py-2">Periods</th>
                                {/*<th className="px-3 py-2">Price ($/token)</th>*/}
                            </tr>
                            </thead>
                            <tbody>
                            {vipClms.map((v, i) => (
                                <tr key={i} className="border-b last:border-b-0">
                                    <td className="px-3 py-2">{fmtDate(v.claimedAt)}</td>
                                    <td className="px-3 py-2">{fmtUSDc(v.claimAmount)}</td>
                                    <td className="px-3 py-2">
                      <span
                          className={`inline-flex rounded px-2 py-0.5 text-xs ${
                              v.oneTime ? "bg-emerald-500/15 text-emerald-700" : "bg-blue-500/10 text-blue-700"
                          }`}
                      >
                        {v.oneTime ? "One-Time" : "Monthly"}
                      </span>
                                    </td>
                                    <td className="px-3 py-2">{Number(v.period)}</td>
                                    {/*<td className="px-3 py-2">{fmtWad(v.tokenPrice)}</td>*/}
                                </tr>
                            ))}
                            {vipClms.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                                        No VIP Rewards yet.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    <div className="md:hidden space-y-3">
                        {vipClms.length === 0 && (
                            <div className="text-sm text-muted-foreground">No VIP Rewards yet.</div>
                        )}
                        {vipClms.map((v, i) => (
                            <div key={i} className="rounded-lg border p-3">
                                <Line label="Time" value={fmtDate(v.claimedAt)} />
                                <Line label="USD" value={fmtUSDc(v.claimAmount)} />
                                <Line label="Type" value={v.oneTime ? "One-Time" : "Monthly"} />
                                <Line label="Periods" value={Number(v.period)} />
                                {/*<Line label="Price" value={`${fmtWad(v.tokenPrice)} $/token`} />*/}
                            </div>
                        ))}
                    </div>
                </HistorySection>
            )}

            {((onlyShow === 'withdraws') || (onlyShow === undefined && tab === "withdraws")) && (
                <HistorySection
                    title={onlyShow === undefined ? TABS.find(a => a.key === tab)?.label || '' : ''}
                    total={wdTotal}
                    page={wdPage}
                    setPage={setWdPage}
                    pageSize={pageSize}
                >
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/30">
                            <tr className="text-left">
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">USD (withdrawn)</th>
                                <th className="px-3 py-2">Net Tokens</th>
                                <th className="px-3 py-2">Fee Tokens</th>
                                <th className="px-3 py-2">Price ($/token)</th>
                            </tr>
                            </thead>
                            <tbody>
                            {withdraws.map((w, i) => (
                                <tr key={i} className="border-b last:border-b-0">
                                    <td className="px-3 py-2">{fmtDate(w.claimedAt)}</td>
                                    <td className="px-3 py-2">{fmtUSDc(w.claimAmount)}</td>
                                    <td className="px-3 py-2">{fmtToken18(w.netTokens)}</td>
                                    <td className="px-3 py-2">{fmtToken18(w.feeTokens)}</td>
                                    <td className="px-3 py-2">{fmtWad(w.tokenPrice)}</td>
                                </tr>
                            ))}
                            {withdraws.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                                        No withdrawals yet.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    <div className="md:hidden space-y-3">
                        {withdraws.length === 0 && (
                            <div className="text-sm text-muted-foreground">No withdrawals yet.</div>
                        )}
                        {withdraws.map((w, i) => (
                            <div key={i} className="rounded-lg border p-3">
                                <Line label="Time" value={fmtDate(w.claimedAt)} />
                                <Line label="USD" value={fmtUSDc(w.claimAmount)} />
                                <Line label="Net" value={fmtToken18(w.netTokens)} />
                                <Line label="Fee" value={fmtToken18(w.feeTokens)} />
                                <Line label="Price" value={`${fmtWad(w.tokenPrice)} $/token`} />
                            </div>
                        ))}
                    </div>
                </HistorySection>
            )}

            {((onlyShow === 'sells') || (onlyShow === undefined && tab === "sells")) && (
                <HistorySection
                    title={onlyShow === undefined ? TABS.find(a => a.key === tab)?.label || '' : ''}
                    total={sellTotal}
                    page={sellPage}
                    setPage={setSellPage}
                    pageSize={pageSize}
                >
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/30">
                            <tr className="text-left">
                                <th className="px-3 py-2">Time</th>
                                <th className="px-3 py-2">USD (withdrawn)</th>
                                <th className="px-3 py-2">Net Tokens</th>
                                <th className="px-3 py-2">Fee Tokens</th>
                                <th className="px-3 py-2">Price ($/token)</th>
                            </tr>
                            </thead>
                            <tbody>
                            {sells.map((w, i) => (
                                <tr key={i} className="border-b last:border-b-0">
                                    <td className="px-3 py-2">{fmtDate(w.soldAt)}</td>
                                    <td className="px-3 py-2">{fmtUSDc(w.sellAmount)}</td>
                                    <td className="px-3 py-2">{fmtToken18(w.netTokens)}</td>
                                    <td className="px-3 py-2">{fmtToken18(w.feeTokens)}</td>
                                    <td className="px-3 py-2">{fmtWad(w.tokenPrice)}</td>
                                </tr>
                            ))}
                            {sells.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                                        No tokens sold yet.
                                    </td>
                                </tr>
                            )}
                            </tbody>
                        </table>
                    </div>

                    <div className="md:hidden space-y-3">
                        {sells.length === 0 && (
                            <div className="text-sm text-muted-foreground">No tokens sold yet.</div>
                        )}
                        {sells.map((w, i) => (
                            <div key={i} className="rounded-lg border p-3">
                                <Line label="Time" value={fmtDate(w.soldAt)} />
                                <Line label="USD" value={fmtUSDc(w.sellAmount)} />
                                <Line label="Net" value={fmtToken18(w.netTokens)} />
                                <Line label="Fee" value={fmtToken18(w.feeTokens)} />
                                <Line label="Price" value={`${fmtWad(w.tokenPrice)} $/token`} />
                            </div>
                        ))}
                    </div>
                </HistorySection>
            )}
        </section>
    );
}

// ---------- subcomponents ----------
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
                    <Pager page={page} setPage={setPage} total={total} pageSize={pageSize} />
                </div>
            </div>
            {children}
        </div>
    );
}

function TabCount({
                      tab,
                      counts,
                  }: {
    tab: TabKey;
    counts: { depTotal: number; clmTotal: number; refTotal: number; vipTotal: number; wdTotal: number };
}) {
    const n =
        tab === "deposits"
            ? counts.depTotal
            : tab === "claims"
                ? counts.clmTotal
                : tab === "refAccr"
                    ? counts.refTotal
                    : tab === "vip"
                        ? counts.vipTotal
                        : counts.wdTotal;

    return (
        <span className="ml-2 inline-flex items-center justify-center rounded bg-muted px-1.5 py-0.5 text-[10px] leading-none">
      {n}
    </span>
    );
}
