//// SPDX-License-Identifier: MIT
//pragma solidity ^0.8.24;
//import "hardhat/console.sol";
//
///*
// * Layered Cycle Staking + VIP (1–7)
// *
// * — Deposits (USDT) → treasury; rewards (staking/referral/VIP) are minted in this ERC20 token.
// * — One deposit() handles: first/base deposit (and base upgrades), half/quarter top-ups, and reactivations.
// * — 3 tranches per user (base/half/quarter). Each activation pays 4 times (every 10 days => 40 days).
// * — Gating: when a tranche finishes its 4th payout, all other tranches pause until that tranche is re-deposited.
// * — Price is in USD cents per token; initial = $0.10 (10 cents). Changeable by owner (remove setter to lock).
// * — Referral: 5% of a referred user’s *first* deposit only, accrued in tokens; user claims later.
// * — VIP levels 1–7:
// *      Self-stake thresholds: $100,200,400,800,1600,3200,6400
// *      Member reqs:
// *        VIP1: 5 directs
// *        VIP2: 2 directs with VIP1 & 25 total team members
// *        VIP3: 3 directs with VIP1 & 125 total
// *        VIP4: 4 directs with VIP1 & 500 total
// *        VIP5: 5 directs with VIP1 & 1000 total
// *        VIP6: 6 directs with VIP1 & 2000 total
// *        VIP7: 7 directs with VIP1 & 5000 total
// *      Rewards (claimable):
// *        Monthly x4 (30 days each): $11,$60,$190,$525,$1050,$2150,$4100 (by level)
// *        One-time: $50,$150,$800,$1400,$3000,$7000,$14000
// * — All claims (staking/referral/VIP) charge a 20% fee (claimFeeBps=2000) minted to treasury, net to user.
// */
//
//import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
//import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
//import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
//import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
//import "@openzeppelin/contracts/utils/Pausable.sol";
//import "@openzeppelin/contracts/access/Ownable.sol";
//import "@openzeppelin/contracts/utils/math/Math.sol";
//
//contract AMZToken2 is ERC20, Ownable, Pausable, ReentrancyGuard {
//    using SafeERC20 for IERC20;
//
//    // ===== External stablecoin (USDT) =====
//    IERC20 public immutable usdt;
//    uint8  public immutable usdtDecimals;      // e.g., 6
//    address public treasury;
//
//    // ===== Token price: USD cents per 1 token (18 decimals) =====
//    uint256 public priceInCentsPerToken = 1e17;  // $0.10 initial
//
//    // ===== Timings =====
//    uint256 public constant DAY = 1 minutes;
//    uint256 public rewardPeriod = 10 * DAY;    // staking step length
//    uint256 public totalPendingClaimAmount;
//    uint8   public constant MAX_PAYOUTS = 4;   // 4 x 10d = 40d per activation
//
//    // VIP schedule
//    uint256 public vipPeriod = 30 * DAY;       // "month" for VIP payouts
//
//    // ===== Claims fee =====
//    uint16  public claimFeeBps = 2000;         // 20% (out of 10000 bps)
//
//    // ===== Referral =====
//    uint256 public directRefPercent = 5;       // 5% of first deposit only (in tokens, accrued)
//
//    // ===== Phases (0: base, 1: half, 2: quarter) =====
//    uint256 private constant PHASES = 3;
//
//    // Allowed base plans (USD cents)
//    uint256[7] private _allowedPlans = [
//    uint256(100 ether),   // $100
//    uint256(200 ether),   // $200
//    uint256(400 ether),   // $400
//    uint256(800 ether),   // $800
//    uint256(1600 ether),  // $1600
//    uint256(3200 ether),  // $3200
//    uint256(6400 ether)   // $6400
//    ];
//
//    // VIP arrays indexed 1..7 (index 0 unused)
//    uint256[8] private _vipSelfCents   = [uint256(0), 10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 640_000];
//    uint16[8]  private _vipDirectsMin  = [uint16(0), 5, 0, 0, 0, 0, 0, 0];
//    uint16[8]  private _vipDirectsV1   = [uint16(0), 0, 2, 3, 4, 5, 6, 7];
//    uint32[8]  private _vipTeamMin     = [uint32(0), 0, 25, 125, 500, 1000, 2000, 5000];
//
//    // VIP rewards in USD cents
//    uint256[8] private _vipMonthlyCents = [uint256(0), 1100, 6000, 19000, 52500, 105000, 215000, 410000];
//    uint256[8] private _vipOneTimeCents = [uint256(0), 5000, 15000, 80000, 140000, 300000, 700000, 1_400_000];
//
//    // Limit referral depth for team propagation to avoid gas griefing
//    uint8 public constant MAX_UPLINE_DEPTH = 20; // 50
//
//    // ===== Tranche (staking) =====
//    struct Tranche {
//        uint256 amountUSDCents; // current activation amount for this tranche
//        bool    active;
//        uint8   payoutsMade;    // 0..4 (per activation)
//        uint256 totalPayoutsMade;    // 0..4 (per activation)
//        uint64  nextClaimAt;    // next due time
//    }
//
//    // VIP per-level tracking
//    struct VIPProgress {
//        bool    achieved;         // conditions met (sticky)
//        bool    oneTimeClaimed;   // one-time claimed
//        uint8   monthsClaimed;    // 0..4
//        uint64  nextClaimAt;      // when next monthly is due
//    }
//
//    struct UserInfo {
//        // Plan / tranches
//        bool hasPlan;
//        uint256 currentBaseUSD;     // current base (monotonic non-decreasing via upgrade-on-base deposit)
//        uint8   nextPhase;        // 0 -> 1 -> 2 -> 0 progression
//        Tranche[PHASES] tranches;
//
//        // Accounting (USD cents)
//        uint256 totalDepositedUSDCents;
//        uint256 totalRewardsUSDCents;
//
//        // Referral tree
//        address referrer;
//        bool    hasReferrer;
//        uint16  directCount;          // number of directs
//        uint16  directsVip1Count;     // directs that have achieved VIP1
//        uint32  teamTotalCount;       // total team members (all depths)
//        uint256 teamDepositsUSDCents; // sum of team deposits (directs only here; extend if needed)
//
//        // Referral accrual (token units)
//        uint256 totalReferralUSDCents;
//        uint256 refAccruedTokens;
//        uint256 refAccruedUSD;
//        // TODO: min claim $10
//        // TODO: 50% withdraw daily, refral rewards give $ virtually and then on claim convertxx.
//        // TODO: mint and keep tokens in the contract when user deposits
//        // TODO: show actual claim amount in tokens after -20%
//        // TODO: Show AMZ in the header
//        uint256 refClaimedTokens;
//        uint256 refClaimedUSD;
//        uint64  refLastClaimAt;
//        bool    firstDepositCountedForRef;  // to ensure 5% only once
//
//        // VIP
//        uint8        vipLevel;                  // 0..7
//        VIPProgress[8] vip;                     // [1..7] used
//        bool         countedAsVIP1ForUpline;    // once becomes VIP1, bump upline exactly once
//    }
//
//    mapping(address => UserInfo) private users;
//
//    // ===== Events =====
//    event TreasuryChanged(address indexed newTreasury);
//    event PriceChanged(uint256 centsPerToken);
//    event RewardPeriodChanged(uint256 secondsPeriod);
//    event VipPeriodChanged(uint256 secondsPeriod);
//    event ClaimFeeChanged(uint16 bps);
//    event DirectRefPercentChanged(uint256 percent);
//
//    event ReferrerSet(address indexed user, address indexed referrer);
//    event TeamLinked(address indexed referrer, address indexed user);
//
//    event Sold(address indexed seller, uint256 tokenAmount, uint256 usdtReceived);
//
//    event DepositMade(
//        address indexed user,
//        uint8 indexed phase,
//        uint256 depositUSDCents,
//        uint256 usdtAmount,            // in usdt decimals
//        uint256 baseUSDCentsAfter,
//        address indexed referrer,
//        bool firstDepositReferralPaid
//    );
//
//    event Claim(address indexed user, uint8 indexed phase, uint8 periods, uint256 grossTokens, uint256 feeTokens, uint256 netTokens);
//    event ReferralClaimed(address indexed user, uint256 grossTokens, uint256 feeTokens, uint256 netTokens);
//    event VIPClaimed(address indexed user, uint256 grossTokens, uint256 feeTokens, uint256 netTokens);
//
//    event VIPAchieved(address indexed user, uint8 level);
//    event VIPUpgrade1Counted(address indexed user, address indexed upline);
//
//    constructor(
//        address usdtToken_,
//        address treasury_
//    ) ERC20("AMZ 2", "AMZ2") Ownable(_msgSender()) {
//        require(usdtToken_ != address(0), "usdt=0");
//        require(treasury_  != address(0), "treasury=0");
//        usdt = IERC20(usdtToken_);
//        usdtDecimals = 18;
//        treasury = treasury_;
//
//        UserInfo storage u = users[treasury_];
//        require(!u.hasReferrer, "ref already set");
//        u.referrer = address(this);
//        u.hasReferrer = true;
//    }
//
//    // ===== Admin =====
//    function setTreasury(address newTreasury) external onlyOwner {
//        require(newTreasury != address(0), "treasury=0");
//        treasury = newTreasury;
//        emit TreasuryChanged(newTreasury);
//    }
//    function setPriceInCentsPerToken(uint256 cents) external onlyOwner {
//        require(cents > 0, "price=0");
//        priceInCentsPerToken = cents;
//        emit PriceChanged(cents);
//    }
//    function setRewardPeriod(uint256 secondsPeriod) external onlyOwner {
//        require(secondsPeriod >= 1 days, "period too short");
//        rewardPeriod = secondsPeriod;
//        emit RewardPeriodChanged(secondsPeriod);
//    }
//    function setVipPeriod(uint256 secondsPeriod) external onlyOwner {
//        require(secondsPeriod >= 1 days, "period too short");
//        vipPeriod = secondsPeriod;
//        emit VipPeriodChanged(secondsPeriod);
//    }
//    function setClaimFeeBps(uint16 bps) external onlyOwner {
//        require(bps <= 5000, "fee too high"); // cap 50%
//        claimFeeBps = bps;
//        emit ClaimFeeChanged(bps);
//    }
//    function setDirectRefPercent(uint256 percent) external onlyOwner {
//        require(percent <= 100, "bad %");
//        directRefPercent = percent;
//        emit DirectRefPercentChanged(percent);
//    }
//    function pause() external onlyOwner { _pause(); }
//    function unpause() external onlyOwner { _unpause(); }
//
//    // ===== Referral registration =====
//    function setReferrer(address ref) public whenNotPaused {
//        require(ref != address(0) && ref != msg.sender, "bad ref");
//        UserInfo storage u = users[msg.sender];
//        require(!u.hasReferrer, "ref already set");
//        u.referrer = ref;
//        u.hasReferrer = true;
//
//        // Increment direct count
//        users[ref].directCount += 1;
//        emit TeamLinked(ref, msg.sender);
//        emit ReferrerSet(msg.sender, ref);
//
//        // Propagate team total +1 up the upline
//        address cur = ref;
//        for (uint8 depth = 0; depth < MAX_UPLINE_DEPTH && cur != address(0); depth++) {
//            users[cur].teamTotalCount += 1;
//            // Try VIP eval cheaply on the way up
//            _evaluateVIP(cur, 5);
//            cur = users[cur].referrer;
//        }
//    }
//
//    // ===== Helpers =====
////    function setPriceFromTreasuryBacked() internal returns (uint256) {
////        uint256 bal = usdt.balanceOf(address(this));
//////        bal -= _tokensToUSDT(totalPendingClaimAmount);
////        uint256 supply = balanceOf(address(this));
////        if (supply == 0 || bal == 0) return priceInCentsPerToken;
////        priceInCentsPerToken = (bal * 100) / supply;
////        return priceInCentsPerToken;
////    }
////
//    function setPriceFromTreasuryBacked() internal returns (uint256) {
//        uint256 balUSDT = usdt.balanceOf(address(this));
////        bal -= _tokensToUSDT(totalPendingClaimAmount);
//        uint256 supplyTokens = balanceOf(address(this)); // or: totalSupply();
//
//        if (supplyTokens == 0 || balUSDT == 0) return priceInCentsPerToken;
//
//        uint256 assetsUsdWad;
//        if (usdtDecimals >= 18) {
//            assetsUsdWad = balUSDT / (10 ** (usdtDecimals - 18));
//        } else {
//            assetsUsdWad = balUSDT * (10 ** (18 - usdtDecimals));
//        }
//
//        // priceWad = (assetsUsdWad / supplyTokens) in 1e18
//        // i.e., USD_wad per token = (assetsUsdWad * 1e18) / tokenWeiSupply
//        uint256 newPriceWad = Math.mulDiv(assetsUsdWad, 1e18, supplyTokens);
//
//        priceInCentsPerToken = newPriceWad;
//        return newPriceWad;
//    }
//
//    function _isAllowedPlan(uint256 cents) internal view returns (bool ok) {
//        for (uint256 i = 0; i < _allowedPlans.length; i++) {
//            if (cents == _allowedPlans[i]) return true;
//        }
//        return false;
//    }
//
//    function _usdCentsToUSDT(uint256 usdCents) internal view returns (uint256) {
//        return (usdCents * (10 ** usdtDecimals));
//    }
//    function _usdCentsToTokens(uint256 usdCents) internal view returns (uint256) {
////        uint256 usdWad = usdCents * 1e16;
////        return (usdCents * 1e18) / priceInCentsPerToken;
//        return (usdCents * 1e18) / priceInCentsPerToken;
////        return Math.mulDiv(usdWad, 1e18, priceInCentsPerToken);
//    }
//    function _tokensToUSDT(uint256 tokens) internal view returns (uint256) {
////        return (tokens * priceInCentsPerToken) / 1e18;
//        uint256 usdWad = Math.mulDiv(tokens, priceInCentsPerToken, 1e18);
//        return Math.mulDiv(usdWad, (10 ** usdtDecimals), 1e18);
//    }
//
//    // If ANY other tranche awaits reactivation, block claims on the current one
//    function _claimsBlocked(UserInfo storage u, uint8 currentPhase) internal view returns (bool) {
//        for (uint8 i = 0; i < PHASES; i++) {
//            if (i == currentPhase) continue;
//            if (u.tranches[i].needsReactivate && i > currentPhase) return true;
//        }
//        return false;
//    }
//
//    function _nextRequiredPhase(UserInfo storage u) internal view returns (uint8 phase, bool gated) {
////        for (uint8 i = 0; i < PHASES; i++) {
////            if (u.tranches[i].needsReactivate) return (i, true);
////        }
//        return (u.nextPhase, false);
//    }
//
//    function _applyClaimFee(uint256 gross) internal view returns (uint256 net, uint256 fee) {
//        fee = (gross * claimFeeBps) / 10_000;
//        net = gross - fee;
//    }
//
//    // ===== Core: SINGLE deposit() =====
//    // First deposit sets base; re-depositing when base is required may UPGRADE to a larger allowed plan.
//    // Half/Quarter deposits must equal their tranche amount (first time = derived from current base).
//    function deposit(uint256 depositUSDCents, address ref) external whenNotPaused nonReentrant {
//        claimAll();
//        require(depositUSDCents > 0, "zero deposit");
//        UserInfo storage u = users[msg.sender];
//        if(!u.hasReferrer) {
//            setReferrer(ref);
//        }
//        // Determine required phase (or gating reactivation)
//        uint8 phase;
//        bool isFirstDeposit = !u.hasPlan;
//
//        if (isFirstDeposit) {
//            require(_isAllowedPlan(depositUSDCents), "invalid base plan");
//            u.hasPlan = true;
//            u.currentBaseUSD = depositUSDCents;
//            u.nextPhase = 0;
//            phase = 0;
//        } else {
//            phase = u.nextPhase;
//            require(phase < PHASES, "bad phase");
//
//            if (phase == 0) {
//                // base reactivation or upgrade
//                require(_isAllowedPlan(depositUSDCents), "invalid plan");
//                require(depositUSDCents >= u.currentBaseUSD, "cannot downgrade base");
//                u.currentBaseUSD = depositUSDCents; // upgrade (or same)
//            } else {
//                // must match exact expected amount
//                uint256 expected = (phase == 1) ? (u.currentBaseUSD / 2) : (u.currentBaseUSD / 4);
//                require(depositUSDCents == expected, "must deposit exact tranche amount");
//            }
//        }
//
//        // Pull USDT and forward to treasury
//        uint256 usdtAmount = depositUSDCents;
//        uint256 adminAmount = usdtAmount * 10 / 100;
//        uint256 rateAmount = usdtAmount * 10 / 100;
//        usdt.safeTransferFrom(msg.sender, address(this), usdtAmount - adminAmount);
//        usdt.safeTransferFrom(msg.sender, treasury, adminAmount);
//
//        uint256 grossTok = _usdCentsToTokens((depositUSDCents * 80 / 100));
//        uint256 grossTok2 = _usdCentsToTokens((depositUSDCents * 10 / 100));
//
//        _mint(address(this), grossTok);
//        _mint(treasury, grossTok2);
//        // Track team deposits for direct referrer (optional aggregate)
//        if (u.hasReferrer) {
//            users[u.referrer].teamDepositsUSDCents += depositUSDCents;
//        }
//
//        // Referral bonus (only if this is the user's FIRST deposit)
//        if (u.currentBaseUSD == depositUSDCents && u.hasReferrer && directRefPercent > 0) {
//            uint256 refCents = (depositUSDCents * directRefPercent) / 100;
//            uint256 refTok = _usdCentsToTokens(refCents);
//            users[u.referrer].refAccruedTokens += refTok;
//            users[u.referrer].refAccruedUSD += refCents;
//            users[u.referrer].totalReferralUSDCents += refCents;
//        }
//
//        // Advance pointer only when not gated
//        u.nextPhase = uint8((phase + 1) % PHASES);
//
//        u.totalDepositedUSDCents += depositUSDCents;
//
//        emit DepositMade(
//            msg.sender,
//            phase,
//            depositUSDCents,
//            usdtAmount,
//            u.currentBaseUSD,
//            u.referrer,
//            true
//        );
//
//        // Evaluate VIP after deposit (self-stake may have changed; also triggers upline effects on VIP1)
//        _evaluateVIP(msg.sender, phase);
//        setPriceFromTreasuryBacked();
//    }
//
//
//    function sell(uint256 tokenAmount) external nonReentrant {
//        require(priceInCentsPerToken > 0, "Sell price not set");
//        require(tokenAmount > 0, "Invalid token amount");
//
//        uint256 payout = _tokensToUSDT(tokenAmount);
//
//        _update(msg.sender, address(0), tokenAmount);
//        usdt.safeTransfer(msg.sender, payout);
//
//        emit Sold(msg.sender, tokenAmount, payout);
//    }
//
//    function nextClaimAtOf(address user, uint8 phase) external view returns (uint256) {
//        return users[user].tranches[phase].nextClaimAt;
//    }
//
//    function claimsBlocked(address user, uint8 phase) external view returns (bool) {
//        return _claimsBlocked(users[user], phase);
//    }
//
//    function blockTime() external view returns (uint256) {
//        return block.timestamp;
//    }
//
//    // ===== Staking claims (apply 20% fee) =====
//    function claimAll() external whenNotPaused nonReentrant returns (uint256 totalNet) {
//        totalNet += _claimPhase(msg.sender, 0);
//        totalNet += _claimPhase(msg.sender, 1);
//        totalNet += _claimPhase(msg.sender, 2);
//        require(totalNet > 0, "nothing due");
//    }
//
//    function claimPhase(uint8 phase) external whenNotPaused nonReentrant returns (uint256 netOut) {
//        netOut = _claimPhase(msg.sender, phase);
//        console.log(
//            "New tokens claims: %s %s %s",
//            netOut, netOut > 0, phase
//        );
//        require(netOut > 0, "nothing due");
//    }
//
//    function _claimPhase(address user, uint8 phase) internal returns (uint256 netOut) {
//        require(phase < PHASES, "bad phase");
//        UserInfo storage u = users[user];
//        Tranche storage t = u.tranches[phase];
//
//        if (!t.active || t.payoutsMade >= MAX_PAYOUTS) {
//            console.log(
//                "Returning due to trench active or payout: %s, %s %s",
//                !t.active, t.payoutsMade >= MAX_PAYOUTS, u.hasPlan
//            );
//        return 0;
//        }
//        if (block.timestamp < t.nextClaimAt) {
//            console.log(
//                "Returning due to time: %s, %s %s",
//                block.timestamp < t.nextClaimAt, block.timestamp, t.nextClaimAt
//            );
//            return 0;
//        }
//
//        if (_claimsBlocked(u, phase)) {
//            console.log(
//                "Returning due to claim blocked: %s, %s %s",
//                u.tranches[0].needsReactivate,
//                u.tranches[1].needsReactivate,
//                u.tranches[2].needsReactivate
//            );
//            return 0;
//        }
//
//        // Due periods (>=1)
//        uint256 elapsed = uint256(block.timestamp) - uint256(t.nextClaimAt);
//        uint8 periods = 1 + uint8(elapsed / rewardPeriod);
//        if (periods > (MAX_PAYOUTS - t.payoutsMade)) periods = MAX_PAYOUTS - t.payoutsMade;
//
//        // Reward per step = 12.5% of this tranche amount
//        uint256 rewardPerStepCents = (t.amountUSDCents * 125) / 1000;
//        uint256 cents = rewardPerStepCents * periods;
//        uint256 grossTok = _usdCentsToTokens(cents);
//        console.log("Gross tokens: %s %s %s", grossTok, cents, priceInCentsPerToken);
//        (uint256 netTok, uint256 feeTok) = _applyClaimFee(grossTok);
//
//        // Mint net to user, fee to treasury
//        _update(address(this), user, netTok);
//        _update(address(this), treasury, feeTok);
//
//        // Update tranche
//        t.payoutsMade += periods;
//        t.nextClaimAt = uint64(uint256(t.nextClaimAt) + uint256(periods) * rewardPeriod);
//        if (t.payoutsMade >= MAX_PAYOUTS) {
//            t.active = false;
//            t.needsReactivate = true; // gate others until this tranche is re-deposited
//
//            for (uint8 i = 0; i < PHASES; i++) {
//                if (i == phase) continue;
//                Tranche storage o = u.tranches[i];
//                if (o.active && o.payoutsMade >= MAX_PAYOUTS) {
//                    o.wasActiveBeforeGate = true; // remember it was active
//                    o.active = false;
//                }
//            }
//        }
//
//        users[user].totalRewardsUSDCents += cents;
//        emit Claim(user, phase, periods, grossTok, feeTok, netTok);
//        console.log(
//            "New tokens: %s",
//            netTok
//        );
//        return netTok;
//    }
//
//    // ===== Referral claim (apply 20% fee) =====
//    function claimReferral() external whenNotPaused nonReentrant returns (uint256 netOut) {
//        UserInfo storage u = users[msg.sender];
//        uint256 gross = u.refAccruedUSD;
//        gross = gross / 2;
//        uint256 grossTokens = _usdCentsToTokens(gross);
//        require(gross >= 10, "Min $10 claim");
//        require(grossTokens > 0, "no referral rewards");
//        u.refAccruedUSD -= gross;
//        (uint256 netTok, uint256 feeTok) = _applyClaimFee(grossTokens);
//        _update(address(this), msg.sender, netTok);
//        _update(address(this), treasury, feeTok);
//        u.refClaimedUSD += netTok;
//        u.refLastClaimAt = uint64(block.timestamp);
//        emit ReferralClaimed(msg.sender, grossTokens, feeTok, netTok);
//        return netTok;
//    }
//
//    // ===== VIP evaluation & claim =====
//    function _evaluateVIP(address user, uint8 phase) internal {
//        UserInfo storage u = users[user];
//        console.log("Phases for user: %s", u.hasPlan);
//        if (!u.hasPlan) return;
//
//        console.log("Phases for active: %s", phase <= PHASES);
//        if(phase <= PHASES) {
//            Tranche storage t = u.tranches[phase];
//            if (phase == 0) {
//                t.amountUSDCents = u.currentBaseUSD; // base may have upgraded
//            } else if (t.amountUSDCents == 0) {
//                t.amountUSDCents = (phase == 1) ? (u.currentBaseUSD / 2) : (u.currentBaseUSD / 4);
//            }
//            t.active = true;
//            t.payoutsMade = 0;
//            t.nextClaimAt = uint64(block.timestamp + rewardPeriod);
//
//            for (uint8 i = 0; i < PHASES; i++) {
//                if (i == phase) continue;
//                Tranche storage o = u.tranches[i];
//                if (o.wasActiveBeforeGate) {
//                    o.wasActiveBeforeGate = false;
//                    o.active = true;
//                    o.payoutsMade = 0;
//                    o.nextClaimAt = uint64(block.timestamp + rewardPeriod);
//                }
//            }
//        }
//
//        // Try to advance as high as possible this call
//        for (uint8 lvl = u.vipLevel + 1; lvl <= 7; lvl++) {
//            if (_meetsVIP(user, lvl)) {
//                u.vipLevel = lvl;
//                VIPProgress storage vp = u.vip[lvl];
//                if (!vp.achieved) {
//                    vp.achieved = true;
//                    vp.nextClaimAt = uint64(block.timestamp + vipPeriod);
//                    emit VIPAchieved(user, lvl);
//                }
//                // If achieved VIP1 first time, count for upline once
//                if (lvl >= 1 && !u.countedAsVIP1ForUpline) {
//                    u.countedAsVIP1ForUpline = true;
//                    if (u.hasReferrer) {
//                        users[u.referrer].directsVip1Count += 1;
//                        emit VIPUpgrade1Counted(user, u.referrer);
//                        // Achieving VIP1 in child may bump parent; evaluate parent (and above lightly)
//                        address cur = u.referrer;
//                        for (uint8 depth = 0; depth < MAX_UPLINE_DEPTH && cur != address(0); depth++) {
//                            _evaluateVIP(cur, 5);
//                            cur = users[cur].referrer;
//                        }
//                    }
//                }
//            } else {
//                break;
//            }
//        }
//    }
//
//    function _meetsVIP(address user, uint8 lvl) internal view returns (bool) {
//        UserInfo storage u = users[user];
//        if (u.currentBaseUSD < _vipSelfCents[lvl]) return false;
//
//        // VIP1: 5 directs (no team/dirVIP1 req)
//        if (lvl == 1) {
//            if (u.directCount < _vipDirectsMin[1]) return false;
//            return true;
//        }
//
//        // VIP2..7:
//        if (u.directsVip1Count < _vipDirectsV1[lvl]) return false;
//        if (u.teamTotalCount   < _vipTeamMin[lvl])   return false;
//        return true;
//    }
//
//    // Claim ALL due VIP one-time + monthly payouts (apply 20% fee)
//    function claimVIP() external whenNotPaused nonReentrant returns (uint256 netOut) {
//        UserInfo storage u = users[msg.sender];
//        uint256 grossTokTotal = 0;
//
//        for (uint8 lvl = 1; lvl <= 7; lvl++) {
//            VIPProgress storage vp = u.vip[lvl];
//            if (!vp.achieved) continue;
//
//            // one-time (if not yet claimed)
//            if (!vp.oneTimeClaimed) {
//                grossTokTotal += _usdCentsToTokens(_vipOneTimeCents[lvl]);
//                vp.oneTimeClaimed = true;
//            }
//
//            // monthly (up to 4, spaced by vipPeriod)
//            if (vp.monthsClaimed < 4 && block.timestamp >= vp.nextClaimAt) {
//                uint8 maxLeft = 4 - vp.monthsClaimed;
//                uint8 periods = 1 + uint8((block.timestamp - vp.nextClaimAt) / vipPeriod);
//                if (periods > maxLeft) periods = maxLeft;
//
//                uint256 cents = _vipMonthlyCents[lvl] * periods;
//                grossTokTotal += _usdCentsToTokens(cents);
//
//                vp.monthsClaimed += periods;
//                vp.nextClaimAt = uint64(uint256(vp.nextClaimAt) + uint256(periods) * vipPeriod);
//            }
//        }
//
//        require(grossTokTotal > 0, "no VIP rewards");
//        (uint256 netTok, uint256 feeTok) = _applyClaimFee(grossTokTotal);
//        _mint(msg.sender, netTok);
//        _mint(treasury, feeTok);
//        emit VIPClaimed(msg.sender, grossTokTotal, feeTok, netTok);
//        return netTok;
//    }
//
//    // ===== Views =====
//    struct TrancheView { uint256 amountUSDCents; bool active; bool needsReactivate; bool wasActiveBeforeGate; uint8 payoutsMade; uint64 nextClaimAt; }
//
//    function pendingPhaseRewardTokens(address user, uint8 phase) public view returns (uint256 tokensDue) {
//        require(phase < PHASES, "bad phase");
//        UserInfo storage u = users[user];
//        Tranche storage t = u.tranches[phase];
//
//        if (!t.active || t.payoutsMade >= MAX_PAYOUTS || block.timestamp < t.nextClaimAt) return 0;
//        if (_claimsBlocked(u, phase)) return 0;
//
//        uint256 elapsed = uint256(block.timestamp) - uint256(t.nextClaimAt);
//        uint8 periods = 1 + uint8(elapsed / rewardPeriod);
//        if (periods > (MAX_PAYOUTS - t.payoutsMade)) periods = MAX_PAYOUTS - t.payoutsMade;
//
//        uint256 rewardPerStepCents = (t.amountUSDCents * 125) / 1000;
//        uint256 cents = rewardPerStepCents * periods;
//        tokensDue = _usdCentsToTokens(cents);
//    }
//
//    function pendingAllRewardsTokens(address user)
//    external
//    view
//    returns (uint256 total, uint256 p0, uint256 p1, uint256 p2)
//    {
//        p0 = pendingPhaseRewardTokens(user, 0);
//        p1 = pendingPhaseRewardTokens(user, 1);
//        p2 = pendingPhaseRewardTokens(user, 2);
//        total = p0 + p1 + p2;
//    }
//
//    function getClaimBlockers(address user) external view returns (bool blocked, uint8 blockingPhase) {
//        UserInfo storage u = users[user];
//        for (uint8 i = 0; i < PHASES; i++) {
//            if (u.tranches[i].needsReactivate) return (true, i);
//        }
//        return (false, 255);
//    }
//
//    function getReferralInfo(address user)
//    external
//    view
//    returns (
//        uint256 availableReferralTokens,
//        uint256 availableReferralUSDCents,
//        uint256 claimedReferralTokens,
//        uint64   lastReferralClaimAt,
//        uint16   directReferrals,
//        uint32   teamMembers,
//        uint256  teamDepositsCents
//    )
//    {
//        UserInfo storage u = users[user];
//        availableReferralTokens = u.refAccruedUSD;
//        availableReferralUSDCents = (availableReferralTokens * priceInCentsPerToken) / 1e18;
//        claimedReferralTokens = u.refClaimedUSD;
//        lastReferralClaimAt = u.refLastClaimAt;
//        directReferrals = u.directCount;
//        teamMembers = u.teamTotalCount;
//        teamDepositsCents = u.teamDepositsUSDCents;
//    }
//
//    function getVIPSummary(address user)
//    external
//    view
//    returns (
//        uint8 vipLevel,
//        VIPProgress[8] memory progress,
//        uint16 directs,
//        uint16 directsVip1,
//        uint32 teamTotal,
//        uint256 selfStakeCents
//    )
//    {
//        UserInfo storage u = users[user];
//        return (u.vipLevel, u.vip, u.directCount, u.directsVip1Count, u.teamTotalCount, u.currentBaseUSD);
//    }
//
//    function getUser(address user)
//    external
//    view
//    returns (
//        bool hasPlan,
//        uint256 currentBaseUSD,
//        uint8 nextPhase,
//        TrancheView memory baseTranche,
//        TrancheView memory halfTranche,
//        TrancheView memory quarterTranche,
//        uint256 totalDepositedUSDCents,
//        uint256 totalRewardsUSDCents,
//        address referrer
//    )
//    {
//        UserInfo storage u = users[user];
//        Tranche storage a = u.tranches[0];
//        Tranche storage b = u.tranches[1];
//        Tranche storage c = u.tranches[2];
//        return (
//            u.hasPlan,
//            u.currentBaseUSD,
//            u.nextPhase,
//            TrancheView(a.amountUSDCents, a.active, a.needsReactivate,a.wasActiveBeforeGate, a.payoutsMade, a.nextClaimAt),
//            TrancheView(b.amountUSDCents, b.active, b.needsReactivate,b.wasActiveBeforeGate, b.payoutsMade, b.nextClaimAt),
//            TrancheView(c.amountUSDCents, c.active, c.needsReactivate,c.wasActiveBeforeGate, c.payoutsMade, c.nextClaimAt),
//            u.totalDepositedUSDCents,
//            u.totalRewardsUSDCents,
//            u.referrer
//        );
//    }
//
//    function _update(address from, address to, uint256 value) internal override {
//        super._update(from, to, value);
//
//        setPriceFromTreasuryBacked();
//    }
//}
