// IAMZCore.sol
// Only the parts VIPModule needs.
pragma solidity ^0.8.24;

interface IAMZCore {
    struct TrancheView { uint256 amountUSDCents; bool active; bool needsReactivate; bool wasActiveBeforeGate; uint8 payoutsMade; uint8 claimCounts; uint8 availableCycles; uint64 currentCycle; uint64 nextClaimAt; }
    // Timings
    function rewardPeriod() external view returns (uint256);

    // Current (“fresh business”) eligibility snapshot
//    function getVipEligibility(address user)
//    external
//    view
//    returns (
//        uint256 baseCents,   // user's base self-stake (USD cents)
//        uint16 directs,      // total directs
//        uint16 dirVip1,      // directs that achieved VIP1
//        uint32 team,         // total team members
//        uint64 lastDepositAt // for UI / anchoring hints
//    );
//
//    // Windowed metrics for REDEPOSIT eligibility (existing users, allowed plans only)
//    function getVipEligibilityRede(address user, uint64 fromTs, uint64 toTs)
//    external
//    view
//    returns (uint16 directs, uint16 dirVip1, uint32 team);

    // Credit USD-cents to user's withdraw pot (periods = number of assigned slots).
    // isRede == true if credit comes from redeposit cycle
    function creditVipCents(address user, uint256 cents, uint8 periods, bool oneTime) external;

    // Upline bookkeeping helpers (unchanged)
    function referrerOf(address user) external view returns (address);
    function addDirectVip1(address parent, address child) external;

    function maxPayout() external view returns(uint256);
    function claimsBlocked(address user, uint8 phase) external view returns(bool);
    function getUser(address user)
    external
    view
    returns (
        bool hasPlan,
        uint256 baseUSDCents,
        uint8 nextPhase,
        TrancheView memory baseTranche,
        TrancheView memory halfTranche,
        TrancheView memory quarterTranche,
        uint256 totalDepositedUSDCents,
        uint256 totalRewardsUSDCents,
        address referrer,
        uint256 nextClaimAt,
        uint256 lastDepositAt,
        uint256 depositAllowedAt
    );
}
