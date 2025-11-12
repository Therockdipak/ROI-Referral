import { Instagram } from "lucide-react";
import { FaXTwitter } from "react-icons/fa6";
import { RiTelegramFill } from "react-icons/ri";
import StatCard from "./StateCard";
import GridBackground from "./GridBackground";

const ProtocolHeader = () => {
  return (
    <div className="flex pl-8 py-2 mb-2 relative overflow-hidden md:shadow-xl border h-[300px] border-l-0 border-r-0 border-t-0 border-[#cfc8da] items-center justify-between">
      <div>
        <h1 className="text-5xl font-bold mb-2 text-[#192338]">Amaze Protocol</h1>
        <p className="font-bold text-lg text-sidebar-foreground mb-6">
          Of the Public, For The Public
        </p>

        <div className="flex flex-col items-start">
          <a
            href="#"
            className="text-foreground font-normal underline leading-6  flex items-center gap-2 text-base"
          >
            Protocol Intro - 2 min ⏱️
          </a>
          <a
            href="#"
            className="text-foreground font-normal underline leading-6 flex items-center gap-2 text-base"
          >
            Promotional Tools ⚗️
          </a>
        </div>

        <div className="flex items-center gap-3 mt-4">
          <button className="p-2 bg-hover px-3 text-xs  rounded-lg transition-colors">
            <Instagram size={20} className="text-foreground" />
          </button>
          <button className="p-2 bg-hover rounded-lg px-3 text-xs  transition-colors">
            <FaXTwitter size={20} className="text-foreground" />
          </button>
          <button className="p-2 bg-hover rounded-lg px-3 text-xs  transition-colors">
            <RiTelegramFill size={20} className="text-foreground" />
          </button>
        </div>
      </div>
      <GridBackground />
    </div>
  );
};

export default ProtocolHeader;
