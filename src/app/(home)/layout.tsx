"use client";

import Header from "@/components/header";
import Sidebar from "@/components/sidebar";
import { useEffect, useState } from "react";

export default function HomeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [activeItem, setActiveItem] = useState("Home");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Handle responsive behavior
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };

    // Set initial state
    handleResize();

    // Add event listener
    window.addEventListener("resize", handleResize);

    // Cleanup
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const toggleSidebar = () => {
    setIsSidebarOpen(!isSidebarOpen);
  };

  const closeSidebar = () => {
    setIsSidebarOpen(false);
  };
  return (
    <div className="flex h-screen overflow-hidden">
      {/* <Sidebar
        activeItem={activeItem}
        onItemClick={setActiveItem}
        isOpen={isSidebarOpen}
        onClose={closeSidebar}
      /> */}
      <div
        className={`relative flex-1 flex overflow-y-auto flex-col 
          // ${isSidebarOpen ? "" : "md:-ml-64" }
        `
      }
      >
        <Header onToggleSidebar={toggleSidebar} />
        <main className="flex-1 ">{children}</main>
      </div>
    </div>
  );
}
