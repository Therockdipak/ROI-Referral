"use client";
import { menuItems } from "@/const/data";
import {
  Home,
  BarChart3,
  Gift,
  ShoppingCart,
  Megaphone,
  Crown,
  HelpCircle,
  Sun,
  Moon,
  Instagram,
  Twitter,
  Send,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface SidebarProps {
  activeItem?: string;
  onItemClick?: (item: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

const Sidebar = ({
  activeItem = "Home",
  onItemClick,
  isOpen,
  onClose,
}: SidebarProps) => {
  const router = useRouter();
  const [isDark, setIsDark] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const pathname = usePathname();

  // useEffect(() => {
  //   const handleClickOutside = (event: MouseEvent) => {
  //     const sidebar = document.getElementById("sidebar");
  //     if (
  //       sidebar &&
  //       !sidebar.contains(event.target as Node) &&
  //       window.innerWidth < 768
  //     ) {
  //       onClose();
  //     }
  //   };

  //   if (isOpen) {
  //     document.addEventListener("mousedown", handleClickOutside);
  //   }

  //   return () => {
  //     document.removeEventListener("mousedown", handleClickOutside);
  //   };
  // }, [isOpen, onClose]);
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    // Check on mount
    checkIfMobile();

    // Add resize listener
    window.addEventListener("resize", checkIfMobile);

    return () => {
      window.removeEventListener("resize", checkIfMobile);
    };
  }, []);

  // Handle click outside to close sidebar on mobile
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const sidebar = document.getElementById("sidebar");
      if (
        sidebar &&
        !sidebar.contains(event.target as Node) &&
        isMobile &&
        isOpen
      ) {
        onClose();
      }
    };

    if (isOpen && isMobile) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose, isMobile]);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/80 bg-opacity-50 z-40 md:hidden"
          onClick={onClose}
        />
      )}
      <div
        id="sidebar"
        className={`
          w-64 p-2 bg-white  flex flex-col shadow-sm border-r border-[#e5e7eb] z-50
          transition-transform duration-300 ease-in-out
          ${
            isMobile
              ? `fixed ${isOpen ? "translate-x-0 h-full" : "-translate-x-full"}`
              : `relative ${isOpen ? "translate-x-0" : "-translate-x-full"}`
          }
        `}
      >
        <div className="p-3 border rounded-lg border-[#cfc8da]">
          <div className="flex items-center space-x-3 justify-center">
            <span className="text-sm font-bold leading-5">AMAZE</span>
          </div>
        </div>
        <nav className="flex-1  py-6">
          <ul className="space-y-2">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.herf;
              console.log("isActive", isActive);
              return (
                <li key={item.id}>
                  <button
                    onClick={() => {
                      router.push(item.herf);
                    }}
                    className={`sidebar-item w-full 
                      ${
                        isActive
                          ? "bg-blue-50 !text-sidebar-foreground"
                          : "hover:bg-hover text-[#1A1A1A]"
                      }`
                    }
                  >
                    <Icon size={20} color="#1A1A1A" />
                    <span className="flex-1 !text-sidebar-foreground text-sm text-left">
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="px-4 py-4 border-t border-gray-100">
          {/* <ul className="space-y-2 mb-4">
          {bottomItems.map((item) => {
            const Icon = item.icon
            const isActive = activeItem === item.id

            return (
              <li key={item.id}>
                <button
                  onClick={() => onItemClick?.(item.id)}
                  className={`sidebar-item w-full ${isActive ? 'active' : ''}`}
                >
                  <Icon size={20} />
                  <span className="flex-1 text-left">{item.label}</span>
                </button>
              </li>
            )
          })}
        </ul> */}

          {/* Theme Toggle */}
          {/* <div className="flex items-center justify-between mb-4">
          <span className="text-sm text-gray-600">Toggle Theme</span>
          <button
            onClick={() => setIsDark(!isDark)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div> */}

          {/* Social Links */}
          {/* <div className="flex items-center gap-2 mb-4">
          <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <Instagram size={18} className="text-pink-500" />
          </button>
          <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <Twitter size={18} className="text-blue-400" />
          </button>
          <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <Send size={18} className="text-blue-500" />
          </button>
        </div> */}

          {/* Status Indicator */}
          {/* <div className="flex items-center gap-2 text-sm text-gray-600">
          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
          <span>Indexer status</span>
        </div>
        <div className="text-xs text-gray-500 mt-1">v.5e8a50a</div> */}
        </div>
      </div>
    </>
  );
};

export default Sidebar;
