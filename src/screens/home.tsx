import StatCard from "../components/StateCard";
import SocialMediaAndContracts from "../components/socialMedia";
import DepositTransactionsTable from "../components/depositTranscation";
import ProtocolHeader from "../components/ProtocolCom";
import LiveDepositsGraph from "../components/LiveDepositGraph";
import GlobalReward from "../components/GlobalReward";
import {
  depositData,
  rewardData,
  sampleData,
  transactions,
} from "@/const/data";
import { DollarSign, Droplets, RotateCcw, TrendingUp } from "lucide-react";

const HomeComponet = () => {
  return (
    <div>
      <div className="md:px-6 p-2">
        <ProtocolHeader />
      </div>
      <div className="p-2 md:px-6">
        <div className="md:px-5 p-2 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
          <StatCard
            title="Token Price"
            value="$7.44"
            subtitle="per AMZ token"
            icon={DollarSign}
            chartColor="#31487A"
          />

          <StatCard
            title="Market Cap"
            value="$15,423.47"
            subtitle="Total valuation in dollar"
            icon={TrendingUp}
            chartColor="#31487A"
          />

          <StatCard
            title="Total Liquidity"
            value="$175,979.21"
            subtitle="Total funds available in liquidity pools"
            icon={Droplets}
            chartColor="#31487A"
          />

          <StatCard
            title="Circulating Supply"
            value="2,074,223.19"
            subtitle="Tokens in circulation"
            icon={RotateCcw}
            showChart={true}
          />
        </div>
        <div className="md:px-5 p-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          {depositData.map((card, index) => {
            const IconComponent = card.icon;
            return (
              <div
                key={card.id}
                className="border p-6 rounded-lg border-[#cfc8da]"
              >
                <div className=" flex justify-between items-center mb-2">
                  <h3 className="text-sm font-semibold text-[#262626]">
                    {card.name}
                  </h3>
                  <IconComponent color="#31487A" />
                </div>
                <p className="font-bold text-2xl text-[#262626]">
                  {card.price}
                </p>
                <p className="font-light text-xs text-[#666]">{card.value}</p>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:px-6 p-2">
          <DepositTransactionsTable
            transactions={transactions}
            onSearch={(query) => console.log("Searching:", query)}
            onExportCSV={() => console.log("Exporting CSV")}
          />
          <LiveDepositsGraph totalDeposits={5618} data={sampleData} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:px-6 p-2">
          <GlobalReward title="Global Rewards" transactions={rewardData} />
          <GlobalReward title="Global Referral Rewards" transactions={rewardData} />
        </div>
      </div>

      {/*<SocialMediaAndContracts />*/}
    </div>
  );
};

export default HomeComponet;
