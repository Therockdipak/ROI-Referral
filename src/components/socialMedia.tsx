"use client";
import React, { useState } from "react";
import { Copy, Instagram, Link as LinkIcon, Plus } from "lucide-react";
import { RiTelegramFill } from "react-icons/ri";
import { FaXTwitter } from "react-icons/fa6";

// Helper: copy text
const useClipboard = () => {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string, key?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key ?? text);
      setTimeout(() => setCopied(null), 1500);
    } catch (e) {
      console.error("Clipboard error", e);
    }
  };
  return { copied, copy };
};

// Helper: request wallet to watch ERC20 (MetaMask/EIP-747)
async function addTokenToWallet(opts: {
  address: `0x${string}`;
  symbol: string;
  decimals: number;
  image?: string;
}) {
  const { address, symbol, decimals, image } = opts;
  const eth = (globalThis as any).ethereum;
  if (!eth?.request) {
    alert("No wallet found. Please install MetaMask or a compatible wallet.");
    return;
  }
  try {
    const wasAdded = await eth.request({
      method: "wallet_watchAsset",
      params: {
        type: "ERC20",
        options: { address, symbol, decimals, image },
      },
    });
    if (!wasAdded) console.log("User rejected token add");
  } catch (err) {
    console.error("wallet_watchAsset error", err);
  }
}

// Data
const CONTRACTS = [
  {
    title: "AMZ Token",
    address: "0x240c54c51E359aDc86458ec6aa69ceDEDfEdfCd5" as const,
    scanUrl:
      "https://polygonscan.com/address/0x240c54c51E359aDc86458ec6aa69ceDEDfEdfCd5",
    canAddToWallet: true,
    token: { symbol: "AMZ", decimals: 18, image: undefined },
  },
  {
    title: "USDT Token",
    address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F" as const,
    scanUrl:
      "https://polygonscan.com/address/0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
    canAddToWallet: true,
    token: { symbol: "USDT", decimals: 6, image: undefined },
  },
  {
    title: "Liquidity Pool",
    address: "0x6ab8A0299495e5d076B93705EB50B161bd1ac5dc" as const,
    scanUrl:
      "https://polygonscan.com/address/0x6ab8A0299495e5d076B93705EB50B161bd1ac5dc",
    canAddToWallet: false,
  },
  {
    title: "Insurance Lock",
    address: "0xE9Ba4F738460cE7f31EC95a2407f0019B117F6c6" as const,
    scanUrl:
      "https://polygonscan.com/address/0xE9Ba4F738460cE7f31EC95a2407f0019B117F6c6",
    canAddToWallet: false,
  },
  {
    title: "Reward Wallet",
    address: "0x4AB88e440945410655BA63813A97ab8093b547b8" as const,
    scanUrl:
      "https://polygonscan.com/address/0x4AB88e440945410655BA63813A97ab8093b547b8",
    canAddToWallet: false,
  },
] as const;

const SOCIALS = [
  {
    name: "Instagram",
    href: "https://instagram.com/amazeprotocol",
    label: "Instagram",
    // Simple SVG to avoid external deps
    icon: <Instagram color="#31487A" className="text-foreground" size={18}/>
  },
  {
    name: "X",
    href: "https://x.com/AMZPROTOCOL",
    label: "X (Twitter)",
    icon: <FaXTwitter color="#31487A" size={18}/>,
  },
  {
    name: "Telegram",
    href: "https://t.me/amazeprotocolofficial",
    label: "Telegram",
    icon: <RiTelegramFill color="#31487A" size={18}/>
  },
];

export default function SocialMediaAndContracts() {
  const { copied, copy } = useClipboard();

  return (
    <section className="py-6 border-t mt-3 border-[#cfc8da]">
      <div className="rounded-lg">
        <header className="flex flex-col space-y-1.5 px-6 pb-2">
          <h5 className="text-lg font-bold text-sidebar-foreground">Social Media &amp; Public Token Contracts</h5>
        </header>

        <div className="p-0 pt-4 md:pt-0  grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {CONTRACTS.map((c) => (
            <div
              key={c.address}
              className="p-6 hover:shadow-lg transition-shadow border-b md:border-b-0  md:border-r  flex flex-col gap-2"
            >
              <p className="text-sm font-semibold text-sidebar-foreground">{c.title}</p>
              <p className="text-xs break-all my-2 text-muted-foreground">{c.address}</p>

              <div className="flex gap-2 flex-col lg:flex-row items-start lg:items-center">
                {c.canAddToWallet && (
                  <button
                    onClick={() =>
                      addTokenToWallet({
                        address: c.address,
                        symbol: (c as any).token.symbol,
                        decimals: (c as any).token.decimals,
                        image: (c as any).token.image,
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium border !border-border-sec border-input 
                    bg-background shadow-sm w-full text-foreground  md:w-min hover:bg-hover hover:text-accent-foreground h-8 rounded-md px-3 text-xs"
                  >
                    <Plus className="size-4" />
                    Add to Wallet
                  </button>
                )}

                <div className="flex gap-2">
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                    href={c.scanUrl}
                    aria-label={`Open ${c.title} on PolygonScan`}
                  >
                    <button className="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium border 
                    !border-border-sec shadow-sm hover:bg-hover hover:text-accent-foreground h-8 
                    rounded-md px-3 text-xs">
                      <LinkIcon className="size-4" color="#31487A" />
                    </button>
                  </a>

                  <button
                    onClick={() => copy(c.address, c.address)}
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium border !border-border-sec border-input hover:bg-hover shadow-sm  h-8 rounded-md px-3 text-xs"
                    aria-label="Copy to clipboard"
                  >
                    <Copy className="size-4" color="#31487A" />
                    <span className="sr-only">Copy</span>
                  </button>
                </div>
              </div>

              {/* Tiny copied toast */}
              {copied === c.address && (
                <span className="text-[11px] text-blue-600">Copied!</span>
              )}
            </div>
          ))}

          {/* Social block */}
          <div className="p-6 hover:shadow-lg transition-shadow border-r flex flex-col gap-2">
            <p className="text-sm font-semibold my-1">Connect &amp; Engage</p>
            <div className="flex gap-2">
              {SOCIALS.map((s) => (
                <a
                  key={s.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                  href={s.href}
                  aria-label={s.label}
                >
                  <button className="inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium hover:bg-hover border 
                  !border-border-sec border-input bg-background text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground h-8 rounded-md px-3 text-xs">
                    {s.icon}
                  </button>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
