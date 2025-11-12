// DepositTransactionsTable.tsx
import React, { useMemo, useState } from "react";
import { Copy, FileDown, Info } from "lucide-react";
import Pagination from "./Pagination";

type Transaction = {
  type: string;
  amount: number;
  username: string;
  hash: string;
  timestamp: string;
};

type Props = {
  transactions: Transaction[];
  onSearch?: (query: string) => void;
  onExportCSV?: () => void;
  itemsPerPageOptions?: number[];
  showItemsPerPageSelector?: boolean;
  initialItemsPerPage?: number;
};

const DepositTransactionsTable: React.FC<Props> = ({
  transactions,
  onSearch,
  onExportCSV,
  itemsPerPageOptions = [10, 25, 50, 100],
  showItemsPerPageSelector = true,
  initialItemsPerPage = 10,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(initialItemsPerPage);
  const [searchQuery, setSearchQuery] = useState("");

  // Filter transactions based on search query
  const filteredTransactions = useMemo(() => {
    if (!searchQuery) return transactions;

    return transactions.filter(
      (tx) =>
        tx.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.hash.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.amount.toString().includes(searchQuery)
    );
  }, [transactions, searchQuery]);

  // Calculate pagination values
  const totalItems = filteredTransactions.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  // Get current page transactions
  const currentTransactions = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredTransactions.slice(startIndex, endIndex);
  }, [filteredTransactions, currentPage, itemsPerPage]);

  // Reset to page 1 when search changes
  const handleSearch = (query: string) => {
    setSearchQuery(query);
    setCurrentPage(1);
    onSearch?.(query);
  };

  // Handle items per page change
  const handleItemsPerPageChange = (newItemsPerPage: number) => {
    setItemsPerPage(newItemsPerPage);
    setCurrentPage(1); // Reset to first page
  };

  // Calculate total deposit amount
  const totalDeposits = useMemo(() => {
    return transactions.reduce((sum, tx) => sum + tx.amount, 0);
  }, [transactions]);

  return (
    <div className="md:p-6 p-2 rounded-xl border border-[#cfc8da] text-white w-full">
      {/* Header */}
      <div className="flex justify-between gap-4 mb-4">
        <h2 className="text-lg md:text-2xl font-semibold text-black">
          Global Deposits
        </h2>
        <div className="flex flex-col">
          <p className="text-[#666] text-sm font-light">Total Deposits</p>
          <p className="text-sm text-[#666]"> $708,762.50</p>
        </div>
      </div>
      <div className="flex gap-4 overflow-x-auto">
        <div>
          <div className="flex gap-3 w-auto">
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
            {/*     border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground */}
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
                  <th className="p-3 text-[#666]">Type</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3 ">Username</th>
                  <th className="p-3">Hash</th>
                  <th className="p-3">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx, i) => (
                  <tr key={i} className="border-b border-[#cfc8da] transition">
                    <td className="p-2 text-black">{tx.type}</td>
                    <td className="p-2 text-black">${tx.amount}.00</td>
                    <td className="p-2">
                      <div className="text-foreground flex gap-1 items-center">
                        <span className="truncate underline text-[#3b82f6]]">
                          {tx.username}
                        </span>
                        <button
                          onClick={() => navigator.clipboard.writeText(tx.hash)}
                          className="text-foreground p-1 rounded-sm border border-[]"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="flex items-center gap-1">
                        <span className="truncate underline text-foreground">
                          {tx.hash}
                        </span>
                        <button
                          onClick={() => navigator.clipboard.writeText(tx.hash)}
                          className="text-foreground p-1 rounded-sm border"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="p-2 whitespace-nowrap text-black text-xs">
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

export default DepositTransactionsTable;
