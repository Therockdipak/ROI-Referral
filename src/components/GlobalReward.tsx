// DepositTransactionsTable.tsx
"use client";
import React, { useMemo, useState } from "react";
import { Copy, FileDown, Info } from "lucide-react";
import { title } from "process";
import Pagination from "./Pagination";

type Transaction = {
  amountUsdt: number;
  amountAmz: number;
  deductionAmz: number;
  rate: number;
  username: string;
  hash: string;
  timestamp: string;
};

type Props = {
  transactions: Transaction[];
  onSearch?: (query: string) => void;
  onExportCSV?: () => void;
  title: string;
  initialItemsPerPage?: number;
  showItemsPerPageSelector?: boolean;
  itemsPerPageOptions?: number[];
};

const GlobalReward: React.FC<Props> = ({
  transactions,
  onSearch,
  onExportCSV,
  title,
  initialItemsPerPage = 5,
  showItemsPerPageSelector = true,
  itemsPerPageOptions = [5, 10, 25, 50],
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(initialItemsPerPage);
  const [searchQuery, setSearchQuery] = useState("");

  // Filter transactions based on search query
  const filteredTransactions = useMemo(() => {
    if (!searchQuery) return transactions;

    return transactions.filter(
      (tx) =>
        tx.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.hash.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.amountUsdt.toString().includes(searchQuery) ||
        tx.amountAmz.toString().includes(searchQuery)
    );
  }, [transactions, searchQuery]);

  // Calculate pagination
  const totalItems = filteredTransactions.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentTransactions = filteredTransactions.slice(startIndex, endIndex);

  // Reset to first page when search changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  // Reset to first page when items per page changes
  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1);
  };

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    onSearch?.(query);
  };
  return (
    <div className=" md:p-6 p-2  rounded-xl border border-[#cfc8da] text-white w-full">
      <div className="flex justify-between gap-4 mb-4">
        <h2 className="text-lg md:text-2xl font-semibold text-black">
          {title}
        </h2>
      </div>
      <div className="flex  gap-4 overflow-x-auto">
        <div>
          <div className="flex  gap-3 w-auto">
            {/* Search */}
            {/*<input*/}
            {/*  type="text"*/}
            {/*  placeholder="Search..."*/}
            {/*  onChange={(e) => onSearch?.(e.target.value)}*/}
            {/*  className="border border-[#cfc8da] text-black text-xs  rounded px-3 py-2"*/}
            {/*/>*/}
            {/*<button*/}
            {/*  className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors */}
            {/*     focus-visible:outline-none focus-visible:ring-1 text-black focus-visible:ring-ring */}
            {/*     disabled:pointer-events-none disabled:opacity-50 */}
            {/*     [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 */}
            {/*     border  shadow-sm hover:bg-accent hover:text-accent-foreground */}
            {/*     h-9 px-4 py-2 gap-2"*/}
            {/*>*/}
            {/*  Export CSV*/}
            {/*  <Info />*/}
            {/*</button>*/}
          </div>
          <div className="w-full overflow-x-auto">
            <table className="md:min-w-[500px] border-collapse text-sm">
              <thead>
                <tr className="text-left border-b border-[#cfc8da]">
                  <th className="p-3 text-black">Amount (USDT)</th>
                  <th className="p-3 text-black">Amount (AMZ)</th>
                  <th className="p-3 text-black">Deduction (AMZ)</th>
                  <th className="p-3 text-black">Rate</th>
                  <th className="p-3 text-black">User</th>
                  <th className="p-3 text-black">Hash</th>
                  <th className="p-3 text-black">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx, i) => (
                  <tr key={i} className="border-b border-[#cfc8da] transition">
                    <td className="p-2 text-black">${tx.amountUsdt}</td>
                    <td className="p-2 text-black">{tx.amountAmz}</td>
                    <td className="p-2 text-black">{tx.deductionAmz}</td>
                    <td className="p-2 text-black">${tx.rate}</td>
                    <td className="p-2 text-[#3b82f6] ">
                      <div className="flex items-center gap-2">
                        <span className="truncate underline text-foreground">
                          {tx.username}
                        </span>
                        <button
                          onClick={() => navigator.clipboard.writeText(tx.hash)}
                          className="text-foreground p-1 rounded-sm border border-[] "
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="p-2 ">
                      <div className="flex items-center gap-2">
                        <span className="truncate underline text-foreground">
                          {tx.hash}
                        </span>
                        <button
                          onClick={() => navigator.clipboard.writeText(tx.hash)}
                          className="text-foreground p-1 rounded-sm border border-[]"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="p-2 text-black whitespace-nowrap">
                      {tx.timestamp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalItems > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
              onItemsPerPageChange={
                showItemsPerPageSelector ? handleItemsPerPageChange : undefined
              }
              itemsPerPageOptions={itemsPerPageOptions}
              showItemsPerPage={showItemsPerPageSelector}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default GlobalReward;
