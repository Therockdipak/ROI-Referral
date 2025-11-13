"use client";
import SocialMediaAndContracts from "@/components/socialMedia";
import {
  Banknote,
  DollarSign,
  Clock,
  ChartPie,
  ChartBar,
  Calendar,
  ArrowRightLeft,
  ChevronDown,
} from "lucide-react";
import {useProtocol} from "@/contexts/ProtocolContext";
import {roundWithFormat} from "@/blockchain/roundsNumber";
import {useState} from "react";
import {useAccount} from "wagmi";
import {ConnectButton} from "@rainbow-me/rainbowkit";
import {parseEther} from "viem";
import HistoryTabs from "@/components/History";
const SellComponent = () => {
  const {data, actions} = useProtocol()
  const { address } = useAccount();
  const [amountIn, setAmountIn] = useState(0);
  return (
    <div>
      <div className="md:p-6 p-2 w-full">
        <div className="p-2 pt-4 md:p-6 w-full">
          <div className="grid gap-4 sm:grid-cols-12 md:grid-cols-12 lg:grid-cols-12 xl:grid-cols-12">
            {/* Stats Cards */}
            <div className="col-span-12">
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3">
                <StatCard
                  title="Total Balance"
                  value={roundWithFormat(data.tokenBalance)}
                  unit="ABC"
                  icon={<Banknote color="#31487A" />}
                />
                <StatCard
                  title="USDT Balance"
                  value={roundWithFormat(data.usdtBalance)}
                  unit="USDT"
                  icon={<Banknote color="#31487A" />}
                />
                <StatCard
                  title="ABC Price"
                  value={data.priceUSD || '0'}
                  unit="USD"
                  icon={<DollarSign color="#31487A" />}
                />
                {/*<StatCard*/}
                {/*  title="Limit Reset"*/}
                {/*  value="0"*/}
                {/*  unit="Time"*/}
                {/*  icon={<Clock color="#31487A" />}*/}
                {/*/>*/}
                {/*<StatCard*/}
                {/*  title="Remaining Limit"*/}
                {/*  value="$0.00"*/}
                {/*  unit="USD"*/}
                {/*  icon={<ChartPie color="#31487A" />}*/}
                {/*/>*/}
                {/*<StatCard*/}
                {/*  title="Used Limit"*/}
                {/*  value="$0.00"*/}
                {/*  unit="USD"*/}
                {/*  icon={<ChartBar color="#31487A" />}*/}
                {/*/>*/}
                {/*<StatCard*/}
                {/*  title="Daily Limit"*/}
                {/*  value="$0.00"*/}
                {/*  unit="USD"*/}
                {/*  icon={<Calendar color="#31487A" />}*/}
                {/*/>*/}
              </div>
            </div>

            {/* Sell Form */}
            <div className="col-span-12 lg:col-span-5">
              <div className="rounded-xl border bg-card/500 text-card-foreground">
                <div className="flex flex-col space-y-1.5 p-6">
                  <div className="grid gap-4 grid-cols-2">
                    <div className="font-semibold text-lg md:text-2xl">
                      Sell
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground">
                        Total Balance
                      </p>
                      <p className="text-sm text-muted-foreground">{roundWithFormat(data.tokenBalance)}</p>
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-0 md:p-6 md:pt-0">
                  <form className="space-y-8">
                    {/* Amount In */}
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-semibold">
                          Amount In
                        </label>
                        <button
                          type="button"
                          onClick={() => setAmountIn(Number(roundWithFormat(data.tokenBalance)) * 0.99)}
                          className="text-primary font-medium underline-offset-4 hover:underline text-xs px-3 h-8 rounded-md"
                        >
                          Max
                        </button>
                      </div>
                      <div className="flex items-center border rounded-md px-3 h-9">
                        <input
                            onChange={(e) => setAmountIn(Number(e.target.value))}
                            value={amountIn}
                          placeholder="Amount In"
                          className="w-full bg-transparent  outline-none text-sm"
                        />
                        <select
                          name="
                        "
                          id=""
                          className="!bg-white text-sm outline-none"
                        >
                          <option value="" className="!bg-white">
                            <div className="flex items-center text-muted-foreground">
                              <span className="pr-1.5">ABC</span>
                              <ChevronDown className="h-4 w-4 opacity-50" color="" />
                            </div>
                          </option>
                          <option value="">
                            <div className="flex items-center text-muted-foreground">
                              <span className="pr-1.5">USDT</span>
                              <ChevronDown className="h-4 w-4 opacity-50" />
                            </div>
                          </option>
                        </select>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <p>The amount to swap.</p>
                        <p>{Number(data.priceUSD) * amountIn}&nbsp;USDT</p>
                      </div>
                    </div>

                    {/* Token Selection */}
                    <div className="flex flex-col justify-center items-center space-x-2">
                      <div className="flex-1 w-full">
                        <label className="text-sm font-medium">Token In</label>
                        <div className="border w-full px-3 py-1 rounded-md">
                          <select
                            name=""
                            id=""
                            value={'amz'}
                            disabled={true}
                            className="outline-none text-sm w-full"
                          >
                            <option value="amz">
                              <div className="flex items-center text-muted-foreground">
                                <span className="">ABC</span>
                                <ChevronDown className="h-4 w-4 opacity-50" />
                              </div>
                            </option>
                            <option value="usdt">
                              <div className="flex items-center text-muted-foreground">
                                <span className="">USDT</span>
                                <ChevronDown className="h-4 w-4 opacity-50" />
                              </div>
                            </option>
                          </select>
                        </div>
                      </div>
                      <ArrowRightLeft className="w-6 h-6 mt-3 text-foreground" />
                      <div className="flex-1 w-full">
                        <label className="text-sm font-medium">Token Out</label>
                        <div className="border w-full px-3 py-1 rounded-md">
                          <select
                            name="
                        "
                            value={'usdt'}
                            disabled={true}
                            id=""
                            className="outline-none w-full  text-sm"
                          >
                            <option value="amz">
                              <div className="flex justify-between w-full items-center text-muted-foreground">
                                <span className="">ABC</span>
                                <ChevronDown className="h-4 w-4 opacity-50" />
                              </div>
                            </option>
                            <option value="usdt">
                              <div className="flex justify-between w-full items-center text-muted-foreground">
                                <span className="">USDT</span>
                                <ChevronDown className="h-4 w-4 opacity-50" />
                              </div>
                            </option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Connect Wallet */}
                    <div className="flex justify-center">
                      {!address && <ConnectButton />}
                      {address && (
                          <button
                              onClick={() => actions.sell(parseEther(String(amountIn)))}
                              disabled={actions.loading.sell}
                              className="w-full bg-foreground text-sm text-white px-4 py-2 rounded-md shadow hover:text-black hover:bg-hover disabled:opacity-50">
                            Sell
                          </button>
                      )}
                    </div>
                  </form>
                  <p className="text-xs text-gray-500 mt-2 italic">
                    {amountIn} ABC = ${(amountIn * Number(data.priceUSD) * 0.8)} USDT
                  </p>
                </div>
              </div>
            </div>

            {/* Sell History */}
            <div className="col-span-12 lg:col-span-7">
              <HistoryTabs onlyShow={'sells'} />
            </div>
          </div>
        </div>
      </div>
      {/*<SocialMediaAndContracts />*/}
    </div>
  );
};

export default SellComponent;

function StatCard({
  title,
  value,
  unit,
  icon,
}: {
  title: string;
  value: string;
  unit: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="w-full rounded-lg border bg-card text-card-foreground min-w-0">
      <div className="p-4 md:p-6 flex items-center justify-between">
        <div className="tracking-tight text-sm font-semibold">{title}</div>
        {icon}
      </div>
      <div className="p-4 pt-0 md:p-6 md:pt-0">
        <div className="text-lg md:text-2xl font-bold">
          {value}
          <p className="font-light text-xs text-muted-foreground">{unit}</p>
        </div>
      </div>
    </div>
  );
}
