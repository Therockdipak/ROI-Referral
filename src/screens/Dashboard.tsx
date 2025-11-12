import ProtocolHeader from "@/components/ProtocolCom";
import SocialMediaAndContracts from "@/components/socialMedia";

const DashboardComponent = () => {
  return (
    <div className="">
      <div className="md:p-6 p-4">
        <ProtocolHeader />

        <div className="p-2 pt-3 md:p-6 w-full">
          <div className="border  bg-background text-foreground shadow-sm rounded-lg">
            {/* Header */}
            <div className="flex flex-col space-y-1.5 p-6">
              <h1 className="text-2xl font-bold text-[#1A1A1A]">
                Start Earning with AmazeProtocol!
              </h1>
              <p className="text-sm mt-2 text-foreground">
                Deposit USDT today and unlock up to 150% rewards in AMZ.
              </p>
            </div>

            {/* Content Grid */}
            <div className="p-4 pt-4 md:p-6 md:pt-0 grid grid-cols-1 lg:grid-cols-2 space-y-3 gap-4 lg:space-y-0 md:gap-0">
              {/* Left Column */}
              <div className="space-y-3">
                {/* Item 1 */}
                <div className="flex items-center justify-start gap-3">
                  <div className="w-8 h-8 bg-hover text-blue-600 rounded-full flex items-center justify-center flex-none">
                    💰
                  </div>
                  <p className="text-sm">
                    Earn up to <strong className="text-foreground" >150% rewards</strong> in 12 steps.
                  </p>
                </div>

                {/* Item 2 */}
                <div className="flex items-center justify-start gap-3">
                  <div className="w-8 h-8 bg-hover text-green-600 rounded-full flex items-center justify-center flex-none">
                    👥
                  </div>
                  <p className="text-sm">
                    Get <strong >referral bonuses</strong> for inviting friends.
                  </p>
                </div>

                {/* Item 3 */}
                <div className="flex items-center justify-start gap-3">
                  <div className="w-8 h-8 bg-hover text-yellow-600 rounded-full flex items-center justify-center flex-none">
                    🔒
                  </div>
                  <p className="text-sm">
                    Part of your deposits goes into a{" "}
                    <strong className="text-foreground">insurance lock</strong> for your safety.
                  </p>
                </div>
              </div>

              {/* Right Column */}
              <div className="grid grid-rows-1">
                <div className="flex items-center justify-center flex-col">
                  <div className="flex items-center justify-center gap-2 px-3 w-full">
                    <button
                      type="button"
                      className="items-center gap-2 w-min whitespace-nowrap
                      rounded-md text-sm font-medium transition-colors focus-visible:outline-none
                       focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50
                       [&_svg]:pointer-events-none [&_svg]:size-4 !text-foreground [&_svg]:shrink-0 border !border-border-sec border-input  shadow-sm hover:bg-hover
                       h-9 px-4 py-2 flex justify-center"
                    >
                      Connect Wallet
                    </button>
                  </div>
                  <p className="text-xs text-center text-foreground mt-2">
                    Fast, Secure, and Rewarding!
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/*<SocialMediaAndContracts />*/}
    </div>
  );
};

export default DashboardComponent;
