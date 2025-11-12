// Pagination.tsx
import React from "react";
import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";

export type PaginationProps = {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange?: (itemsPerPage: number) => void;
  itemsPerPageOptions?: number[];
  showItemsPerPage?: boolean;
};

const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage,
  onPageChange,
  onItemsPerPageChange,
  itemsPerPageOptions = [5, 10, 25, 50],
  showItemsPerPage = true,
}) => {
  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalItems);

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    
    if (totalPages <= 7) {
      // Show all pages if 7 or fewer
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Always show first page
      pages.push(1);
      
      if (currentPage <= 4) {
        // Show first 4 pages
        for (let i = 2; i <= 4; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 3) {
        // Show last 4 pages
        pages.push("...");
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        // Show pages around current page
        pages.push("...");
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pages.push(i);
        }
        pages.push("...");
        pages.push(totalPages);
      }
    }
    
    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div className="flex flex-col py-4 space-y-3">
      <div className="flex items-center justify-start space-x-2">
        {/* Items per page selector */}
        {showItemsPerPage && onItemsPerPageChange && (
          <div className="flex flex-col justify-center">
            <select
              value={itemsPerPage}
              onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
              className="flex items-center text-[#262626] justify-between whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background
               placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring 
               disabled:cursor-not-allowed disabled:opacity-50 w-auto h-8"
            >
              {itemsPerPageOptions.map((option) => (
                <option className="" key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Pagination controls */}
        <nav role="navigation" aria-label="pagination" className="mx-auto flex w-full flex-1 justify-center">
          <ul className="flex flex-row items-center gap-1">
            {/* Previous button */}
            <li>
              <button
                onClick={() => onPageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="inline-flex items-center text-[#262626] justify-center whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground h-8 rounded-md px-3 text-xs gap-1 pl-2.5"
                aria-label="Go to previous page"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>
            </li>

            {/* Page numbers */}
            {pageNumbers.map((page, index) => (
              <li key={index}>
                {page === "..." ? (
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center">
                    <MoreHorizontal className="h-4 w-4" />
                    <span className="sr-only">More pages</span>
                  </span>
                ) : (
                  <button
                    onClick={() => onPageChange(page as number)}
                    disabled={page === currentPage}
                    className={`inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors 
                        focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring 
                        disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border 
                        border-input shadow-sm h-8 rounded-md px-3 text-xs ${
                      page === currentPage
                        ? "text-[#262626] text-primary-foreground"
                        : "bg-background hover:bg-accent hover:text-accent-foreground"
                    }`}
                  >
                    {page}
                  </button>
                )}
              </li>
            ))}

            {/* Next button */}
            <li>
              <button
                onClick={() => onPageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="inline-flex text-[#262626] items-center justify-center whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground h-8 rounded-md px-3 text-xs gap-1 pr-2.5"
                aria-label="Go to next page"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </li>
          </ul>
        </nav>
      </div>

      {/* Results info */}
      <p className="text-xs sm:text-xs italic text-muted-foreground mb-1">
        *Showing {startItem} to {endItem} of {totalItems} results
      </p>
    </div>
  );
};

export default Pagination;