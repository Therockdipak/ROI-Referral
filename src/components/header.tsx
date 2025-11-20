"use client";
import { FiSidebar } from "react-icons/fi";
import {ConnectButton} from "@rainbow-me/rainbowkit";
import {useProtocol} from "@/contexts/ProtocolContext";

interface HeaderProps {
  onToggleSidebar: () => void
}

const Header = ({onToggleSidebar}: HeaderProps) => {
    const {data} = useProtocol();
  return (
    <div className="border-b border-[#cfc8da] px-2 py-6 flex h-16 shrink-0 items-center gap-2 justify-between">
      {/* <div className="" onClick={onToggleSidebar}>
        <FiSidebar size={18} className="cursor-pointer" />
      </div> */}
      <div className="flex gap-2 items-center justify-between w-full">
        <p className="text-[#000] text-2xl font-bold ml-3 leading-3">ABC</p>
        {/*<p className="text-[#666] font-medium italic text-xs leading-3">Price ${data.priceUSD}</p>*/}
        {/*<button className="px-4 py-2 flex items-center text-sm text-foreground font-semibold rounded-lg border !border-border-sec leading-5">*/}
        {/*  Connect Wallet*/}
        {/*</button>*/}
          <ConnectButton />
      </div>
    </div>
  );
};

export default Header;
