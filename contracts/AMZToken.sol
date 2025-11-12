// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";
import "./IAMZCore.sol";

/**
 * @title AMZToken - Multi-Phase Staking Protocol
 * @notice Each deposit adds +4 claims to ALL active phases, max 12 claims per phase total
 * @dev Key mechanics:
 *  - Base deposit: 4 claims available
 *  - Half deposit: Base gets +4 (total 8), Half gets 4
 *  - Quarter deposit: Base gets +4 (total 12), Half gets +4 (total 8), Quarter gets 4
 *  - Base redeposit: Resets ALL phases to 0, Base gets 4 new claims
 *  - No auto-continuation: phases STOP after 4th claim unless next phase deposited
 *  - Early deposit: Can deposit after 3rd claim time, activates on 4th claim
 */
contract AMZToken is ERC20, ReentrancyGuard, IAMZCore {
    using SafeERC20 for IERC20;

    // ===== Constants =====
    IERC20 public immutable usdt;
    uint8  public immutable usdtDecimals;
    address public treasury;

    uint256 public priceInCentsPerToken = 1e18;

    uint256 public constant DAY = 1 minutes; // Change to 1 days for production
    uint256 public rewardPeriod = 10 * DAY;
    uint8   public constant MAX_PAYOUTS = 4;
    uint8   public constant MAX_TOTAL_CLAIMS = 12; // Max claims per phase
    uint256 public constant EARLY_DEPOSIT_WINDOW = 3; // Can deposit after 3rd claim
    uint256 public constant DEEP_REF_WINDOW = 10 * DAY;
    uint8   public constant MAX_CYCLES_PER_PHASE = 3;

    uint16  public claimFeeBps = 500;         // 5% burn on staking claims
    uint16  public refClaimFeeBps = 2000;     // 20% on referral withdrawals
    uint16  public sellFeeBps = 2500;         // 25% on sells
    uint16  public sellAdminFeeBps = 500;     // 5% admin fee on sells

    uint256 public directRefPercent = 5;
    uint256 public l2RefPercent = 2;
    uint256 public l3RefPercent = 2;

    uint256 private constant PHASES = 3;
    uint8 public constant MAX_UPLINE_DEPTH = 20;

    uint256[7] private _allowedPlans = [
        uint256(10_000),   // $100
        uint256(20_000),   // $200
        uint256(40_000),   // $400
        uint256(80_000),   // $800
        uint256(160_000),  // $1600
        uint256(320_000),  // $3200
        uint256(640_000)   // $6400
    ];

    // ===== Tranche Structure =====
    struct Tranche {
        uint256 amountUSDCents;
        // this gets reset every 4 claims, used for tracking accurate timing of next claim
        uint8   totalClaimsMade;       // Total claims made (0-4)
        // this gets reset every 12 claims, used for tracking total claims given out of 12
        uint8   totalClaimsTaken;       // Total claims made (0-12)
        uint8   totalClaimsAvailable;  // Total claims available (increments by 4 on deposits)
        uint64  cycleStartTime;        // When this phase started
        uint64  lastClaimTime;         // Last claim timestamp
        bool    hasEarlyDeposit;       // Queued early deposit flag
        uint256 earlyDepositAmount;    // Amount of early deposit
    }

    struct UserInfo {
        bool    hasPlan;
        uint256 baseUSDCents;
        uint8   currentPhase;          // 0=base, 1=half, 2=quarter
        uint64  lastDepositAt;
        bool    isExpired;
        uint64  depositExpiresAt;      // When current deposit cycle expires

        Tranche[PHASES] tranches;

        uint256 totalDepositedUSDCents;
        uint256 totalRewardsUSDCents;

        address referrer;
        bool    hasReferrer;
        uint16  directCount;
        uint16  directsVip1Count;
        uint32  teamTotalCount;
        uint256 teamDepositsUSDCents;

        uint256 totalAvailableToWithdraw;
        uint256 totalWithdrawn;
        uint256 totalTokensWithdrawn;
        uint256 refAccruedUSD;
        uint64  refLastClaimAt;
        uint256 totalReferralUSDCents;

        uint64  deepRefWindowStart;
        uint16  deepRefDirectsInWindow;
        bool    deepRefUnlocked;
    }

    // ===== History Structures =====
    struct DepositHistory {
        uint256  depositAmount;
        uint256  tokenPrice;
        uint256  depositedAt;
    }

    struct ClaimHistory {
        uint256  claimAmount;
        uint256  netTokens;
        uint256  feeTokens;
        uint256  periods;
        uint256  tokenPrice;
        uint256  claimedAt;
    }

    struct ReferralClaimHistory {
        uint256  claimAmount;
        uint256  tokenPrice;
        uint256  claimedAt;
        uint256  level;
    }

    struct WithdrawHistory {
        uint256  claimAmount;
        uint256  netTokens;
        uint256  feeTokens;
        uint256  tokenPrice;
        uint256  claimedAt;
    }

    struct SellHistory {
        uint256  sellAmount;
        uint256  netTokens;
        uint256  feeTokens;
        uint256  tokenPrice;
        uint256  soldAt;
    }

    struct VIPClaimHistory {
        uint256  claimAmount;
        uint256  period;
        uint256  tokenPrice;
        uint256  claimedAt;
        bool     oneTime;
    }

    // ===== Storage =====
    mapping(address => UserInfo) private users;
    mapping(address => DepositHistory[]) private depositHistory;
    mapping(address => ClaimHistory[]) private claimHistory;
    mapping(address => ReferralClaimHistory[]) private referralClaimHistory;
    mapping(address => VIPClaimHistory[]) private vipClaimHistory;
    mapping(address => WithdrawHistory[]) private withdrawHistory;
    mapping(address => SellHistory[]) private sellHistory;

    address public vipModule;
    bool private _updatingPrice;

    // ===== Events =====
    event ReferrerSet(address indexed user, address indexed referrer);
    event TeamLinked(address indexed referrer, address indexed user);
    event Sold(address indexed seller, uint256 tokenAmount, uint256 usdtReceived);
    event DepositMade(
        address indexed user,
        uint8 indexed phase,
        uint256 depositUSDCents,
        uint256 usdtAmount,
        uint256 baseUSDCentsAfter,
        address indexed referrer,
        bool firstDepositReferralPaid
    );
    event Claim(address indexed user, uint8 indexed phase, uint8 periods, uint256 grossTokens, uint256 feeTokens, uint256 netTokens);
    event WithdrawClaimed(address indexed user, uint256 grossTokens, uint256 feeTokens, uint256 netTokens);
    event VIPClaimed(address indexed user, uint256 grossTokens, uint256 feeTokens, uint256 netTokens);
    event VIPAchieved(address indexed user, uint8 level);
    event VIPUpgrade1Counted(address indexed user, address indexed upline);

    modifier onlyVipModule() {
        require(msg.sender == vipModule, "vip: only module");
        _;
    }

    constructor(
        address usdtToken_,
        address treasury_
    ) ERC20("AMZ 5", "AMZ5") {
        require(usdtToken_ != address(0), "usdt=0");
        require(treasury_  != address(0), "treasury=0");
        usdt = IERC20(usdtToken_);
        usdtDecimals = 18;
        treasury = treasury_;

        UserInfo storage u = users[treasury_];
        require(!u.hasReferrer, "ref already set");
        u.referrer = address(this);
        u.hasReferrer = true;
    }

    function setVipModule(address mod) external {
        require(vipModule == address(0), "already set");
        vipModule = mod;
    }

    // ===== UTILITY FUNCTIONS =====

    function maxPayout() external pure returns(uint256) {
        return MAX_PAYOUTS;
    }

    function isAllowedPlan(uint256 cents) external view returns (bool) {
        return _isAllowedPlan(cents);
    }

    function referrerOf(address user) external view returns (address) {
        return users[user].referrer;
    }

    function getDeepReferralStatus(address user)
        external
        view
        returns (
            bool unlocked,
            uint16 directsInWindow,
            uint64 windowStart,
            uint64 windowEnd
        )
    {
        UserInfo storage u = users[user];
        return (
            u.deepRefUnlocked,
            u.deepRefDirectsInWindow,
            u.deepRefWindowStart,
            u.deepRefWindowStart + uint64(DEEP_REF_WINDOW)
        );
    }

    function _isAllowedPlan(uint256 cents) internal view returns (bool) {
        for (uint256 i = 0; i < _allowedPlans.length; i++) {
            if (cents == _allowedPlans[i]) return true;
        }
        return false;
    }

    function _usdCentsToUSDT(uint256 usdCents) internal view returns (uint256) {
        return (usdCents * (10 ** usdtDecimals)) / 100;
    }

    function _usdCentsToTokens(uint256 usdCents) internal view returns (uint256) {
        uint256 usdWad = usdCents * 1e16;
        return (usdWad * 1e18) / priceInCentsPerToken;
    }

    function _tokensToUSDT(uint256 tokens) internal view returns (uint256) {
        uint256 usdWad = Math.mulDiv(tokens, priceInCentsPerToken, 1e18);
        return Math.mulDiv(usdWad, (10 ** usdtDecimals), 1e18);
    }

    function _applyClaimFee(uint256 gross, uint256 feeBps) internal pure returns (uint256 net, uint256 fee) {
        fee = (gross * feeBps) / 10_000;
        net = gross - fee;
    }

//    function setPriceFromTreasuryBacked() internal returns (uint256) {
//        if (_updatingPrice) return priceInCentsPerToken;
//
//        _updatingPrice = true;
//
//        uint256 balUSDT = usdt.balanceOf(address(this));
//        uint256 supplyTokens = totalSupply();
//
//        if (supplyTokens == 0 || balUSDT == 0) {
//            _updatingPrice = false;
//            return priceInCentsPerToken;
//        }
//
//        uint256 assetsUsdWad;
//        if (usdtDecimals >= 18) {
//            assetsUsdWad = balUSDT / (10 ** (usdtDecimals - 18));
//        } else {
//            assetsUsdWad = balUSDT * (10 ** (18 - usdtDecimals));
//        }
//
//        uint256 newPriceWad = Math.mulDiv(assetsUsdWad, 1e18, supplyTokens);
//        priceInCentsPerToken = newPriceWad;
//
//        _updatingPrice = false;
//        return newPriceWad;
//    }

    function setPriceFromTreasuryBacked() internal returns (uint256) {
        uint256 balUSDT = usdt.balanceOf(address(this));
//        bal -= _tokensToUSDT(totalPendingClaimAmount);
//        uint256 supplyTokens = balanceOf(address(this)); // or: totalSupply();
        uint256 supplyTokens = totalSupply(); // or: totalSupply();

        if (supplyTokens == 0 || balUSDT == 0) return priceInCentsPerToken;

        uint256 assetsUsdWad;
        if (usdtDecimals >= 18) {
            assetsUsdWad = balUSDT / (10 ** (usdtDecimals - 18));
        } else {
            assetsUsdWad = balUSDT * (10 ** (18 - usdtDecimals));
        }

        // priceWad = (assetsUsdWad / supplyTokens) in 1e18
        // i.e., USD_wad per token = (assetsUsdWad * 1e18) / tokenWeiSupply
        uint256 newPriceWad = Math.mulDiv(assetsUsdWad, 1e18, supplyTokens);

        priceInCentsPerToken = newPriceWad;
        return newPriceWad;
    }

    // ===== REFERRAL SYSTEM =====

    function setReferrer(address ref) internal {
        require(ref != address(0) && ref != msg.sender, "bad ref");
        UserInfo storage u = users[msg.sender];
        require(!u.hasReferrer, "ref already set");
        require(users[ref].hasReferrer, "ref not active");

        u.referrer = ref;
        u.hasReferrer = true;
        users[ref].directCount += 1;

        emit TeamLinked(ref, msg.sender);
        emit ReferrerSet(msg.sender, ref);

        _onFirstDeposit(msg.sender);
        _onDirectFirstDeposit(ref);
        _propagateTeamJoin(ref);
    }

    function _onFirstDeposit(address user) internal {
        UserInfo storage u = users[user];
        if (u.deepRefWindowStart == 0) {
            u.deepRefWindowStart = uint64(block.timestamp);
            u.deepRefDirectsInWindow = 0;
            u.deepRefUnlocked = false;
        }
    }

    function _onDirectFirstDeposit(address parent) internal {
        UserInfo storage p = users[parent];
        if (p.deepRefUnlocked) return;

        if (p.deepRefWindowStart > 0) {
            if (block.timestamp <= (p.deepRefWindowStart + DEEP_REF_WINDOW)) {
                p.deepRefDirectsInWindow += 1;
                if (p.deepRefDirectsInWindow >= 7) {
                    p.deepRefUnlocked = true;
                }
            }
        }
    }

    function _propagateTeamJoin(address start) internal {
        address cur = start;
        for (uint8 depth = 0; depth < MAX_UPLINE_DEPTH; ++depth) {
            if (cur == address(0) || cur == address(this)) break;
            users[cur].teamTotalCount += 1;
            cur = users[cur].referrer;
        }
    }

    function _payReferralRewards(uint256 depositUSDCents) internal {
        UserInfo storage u = users[msg.sender];
        address cur = u.referrer;
        uint256 tokenPrice = priceInCentsPerToken;

        for (uint8 depth = 0; depth < 3; depth++) {
            if (cur == address(0) || cur == address(this)) break;

            UserInfo storage upline = users[cur];
            if (_isExpired(cur)) {
                cur = upline.referrer;
                continue;
            }

            if (depth > 0 && !upline.deepRefUnlocked) {
                cur = upline.referrer;
                continue;
            }

            uint256 refPercent = (depth == 0) ? directRefPercent : (depth == 1) ? l2RefPercent : l3RefPercent;
            uint256 refCents = (depositUSDCents * refPercent) / 100;

            upline.refAccruedUSD += refCents;
            upline.totalAvailableToWithdraw += refCents;
            upline.totalReferralUSDCents += refCents;

            referralClaimHistory[cur].push(ReferralClaimHistory(
                _usdCentsToUSDT(refCents),
                tokenPrice,
                block.timestamp,
                depth
            ));

            cur = upline.referrer;
        }
    }

    // ===== DEPOSIT LOGIC =====

    /**
     * @notice Main deposit function
     * @dev Routes to base or phase deposit based on amount
     */
    function deposit(uint256 depositUSDCents, address ref) external nonReentrant {
        _claimPhase(msg.sender); // Auto-claim pending rewards
        require(depositUSDCents > 0, "zero deposit");

        UserInfo storage u = users[msg.sender];

        if (!u.hasReferrer) {
            setReferrer(ref);
        }

        bool isBaseDeposit = _isAllowedPlan(depositUSDCents) && depositUSDCents >= u.baseUSDCents;
        bool isFirstDeposit = !u.hasPlan;

        if (isBaseDeposit) {
            _handleBaseDeposit(depositUSDCents, isFirstDeposit);
        } else {
            _handlePhaseDeposit(depositUSDCents);
        }

        setPriceFromTreasuryBacked();
    }

    /**
     * @notice Handle base deposit - RESETS all tranches if mid-cycle
     * @dev If user already has plan, this resets everything to 0
     */
    function _handleBaseDeposit(uint256 depositUSDCents, bool isFirstDeposit) internal {
        UserInfo storage u = users[msg.sender];

        bool shouldNotReset = u.currentPhase == 2 && block.timestamp > (u.tranches[2].cycleStartTime + (rewardPeriod * 3));
        bool shouldReset = !shouldNotReset;
        // CRITICAL: Reset all tranches (base redeposit resets everything)
        if(shouldReset) {
            for (uint8 i = 0; i < PHASES; i++) {
                delete u.tranches[i];
            }
            u.currentPhase = 0;
            u.baseUSDCents = depositUSDCents;
        }

        u.hasPlan = true;
        u.isExpired = false;
        u.lastDepositAt = uint64(block.timestamp);

        // Initialize base tranche with 4 claims
        Tranche storage t = u.tranches[0];
        if(shouldReset) {
            t.amountUSDCents = depositUSDCents;
            t.totalClaimsMade = 0;
            t.totalClaimsTaken = 0;
            t.totalClaimsAvailable = MAX_PAYOUTS;
            t.cycleStartTime = uint64(block.timestamp);
            t.lastClaimTime = 0;
            t.hasEarlyDeposit = false;
            t.earlyDepositAmount = 0;
            // Normal deposit: expires after 4 reward periods (40 days)
            u.depositExpiresAt = uint64(block.timestamp + (rewardPeriod * MAX_PAYOUTS));
        } else {
            Tranche storage prev = u.tranches[u.currentPhase];
            bool previousPhaseComplete = (prev.totalClaimsMade >= prev.totalClaimsAvailable);
            if (previousPhaseComplete) {
                // Activate immediately
                _activatePhase(0, depositUSDCents);
            } else {
                // Queue as early deposit
                t.hasEarlyDeposit = true;
                t.earlyDepositAmount = depositUSDCents;
                // Early deposit: extends expiry based on current cycle end + new cycle duration
                uint256 currentCycleEnd = prev.cycleStartTime + (rewardPeriod * MAX_PAYOUTS);
                u.depositExpiresAt = uint64(currentCycleEnd + (rewardPeriod * MAX_PAYOUTS));
            }
        }

        // Charge base + $10 fee
        uint256 usdtAmount = _usdCentsToUSDT(depositUSDCents + 1000);
        usdt.safeTransferFrom(msg.sender, address(this), usdtAmount);
        usdt.safeTransfer(0x6cc2C93867d8e80BA9d8b6c3653325d36De8C5A9, _usdCentsToUSDT(1000));

        uint256 tokenPrice = priceInCentsPerToken;

        // Mint tokens: 80% of deposit value
        uint256 tokensToMint = _usdCentsToTokens(((depositUSDCents + 1000) * 80) / 100);
        uint256 tokensToTreasury = tokensToMint / 10;
        uint256 tokensToContract = tokensToMint - tokensToTreasury;

        _mint(address(this), tokensToContract);
        _mint(treasury, tokensToTreasury);

        // Pay referrals ONLY on base deposits
        if (u.hasReferrer && directRefPercent > 0) {
            _payReferralRewards(depositUSDCents);
        }

        if (u.hasReferrer) {
            users[u.referrer].teamDepositsUSDCents += depositUSDCents;
        }

        u.totalDepositedUSDCents += depositUSDCents;

        depositHistory[msg.sender].push(DepositHistory(
            usdtAmount,
            tokenPrice,
            block.timestamp
        ));

        emit DepositMade(
            msg.sender,
            0,
            depositUSDCents,
            usdtAmount,
            u.baseUSDCents,
            u.referrer,
            isFirstDeposit
        );

        // VIP module integration
        if (vipModule != address(0)) {
            if (isFirstDeposit) {
                (bool ok, ) = vipModule.call(
                    abi.encodeWithSignature(
                        "onFirstDeposit(address,uint256,uint256)",
                        msg.sender,
                        depositUSDCents,
                        0
                    )
                );
                require(ok, "vip onFirstDeposit failed");
            } else {
                (bool ok, ) = vipModule.call(
                    abi.encodeWithSignature(
                        "onRedeDeposit(address,uint256,uint256)",
                        msg.sender,
                        depositUSDCents,
                        0
                    )
                );
                require(ok, "vip onRedeDeposit failed");
            }
        }
    }

    /**
     * @notice Handle phase deposit (half/quarter)
     * @dev Can deposit after 3rd claim time. Adds +4 claims to ALL active phases.
     */
    function _handlePhaseDeposit(uint256 depositUSDCents) internal {
        UserInfo storage u = users[msg.sender];
        require(u.hasPlan, "no base plan");

        uint8 targetPhase = _getTargetPhase(depositUSDCents);
        require(targetPhase > 0, "invalid phase amount");
        uint8 nextPhase = (u.currentPhase + 1) % 3;
        require(targetPhase == nextPhase, "wrong phase sequence");

        // Prevent duplicate deposits
        Tranche storage targetTranche = u.tranches[targetPhase];
        require(
            !targetTranche.hasEarlyDeposit,
            "phase already deposited"
        );

        Tranche storage prev = u.tranches[u.currentPhase];

        // Check timing: can deposit after 3rd claim time OR after 4th claim completes
        uint256 thirdClaimTime = prev.cycleStartTime + (rewardPeriod * 3);
        require(block.timestamp >= thirdClaimTime, "too early");

        // Determine if we activate immediately or queue
        bool previousPhaseComplete = (prev.totalClaimsMade >= prev.totalClaimsAvailable);

        // Charge exact phase amount (no $10 fee)
        uint256 usdtAmount = _usdCentsToUSDT(depositUSDCents);
        usdt.safeTransferFrom(msg.sender, address(this), usdtAmount);

        uint256 tokenPrice = priceInCentsPerToken;

        // Mint tokens
        uint256 tokensToMint = _usdCentsToTokens((depositUSDCents * 80) / 100);
        uint256 tokensToTreasury = tokensToMint / 10;
        uint256 tokensToContract = tokensToMint - tokensToTreasury;

        _mint(address(this), tokensToContract);
        _mint(treasury, tokensToTreasury);

        if (previousPhaseComplete) {
            // Activate immediately
            _activatePhase(targetPhase, depositUSDCents);
        } else {
            // Queue as early deposit
            targetTranche.hasEarlyDeposit = true;
            targetTranche.earlyDepositAmount = depositUSDCents;
            // Early phase deposit: extends expiry based on current cycle end + new cycle duration
            uint256 currentCycleEnd = prev.cycleStartTime + (rewardPeriod * MAX_PAYOUTS);
            u.depositExpiresAt = uint64(currentCycleEnd + (rewardPeriod * MAX_PAYOUTS));
        }

        u.lastDepositAt = uint64(block.timestamp);
        u.totalDepositedUSDCents += depositUSDCents;

        depositHistory[msg.sender].push(DepositHistory(
            usdtAmount,
            tokenPrice,
            block.timestamp
        ));

        emit DepositMade(
            msg.sender,
            targetPhase,
            depositUSDCents,
            usdtAmount,
            u.baseUSDCents,
            u.referrer,
            false
        );

        if (vipModule != address(0)) {
            (bool ok, ) = vipModule.call(
                abi.encodeWithSignature(
                    "onRedeDeposit(address,uint256,uint256)",
                    msg.sender,
                    depositUSDCents,
                    targetPhase
                )
            );
            require(ok, "vip onRedeDeposit failed");
        }
    }

    function _getTargetPhase(uint256 depositUSDCents) internal view returns (uint8) {
        UserInfo storage u = users[msg.sender];
        if (depositUSDCents == u.baseUSDCents / 2) return 1;
        if (depositUSDCents == u.baseUSDCents / 4) return 2;
        return 255;
    }

    /**
     * @notice Activate new phase and add +4 claims to ALL previous active phases
     * @dev This is the CRITICAL fix: each deposit extends all active phases
     */
    function _activatePhase(uint8 phase, uint256 amountUSDCents) internal {
        UserInfo storage u = users[msg.sender];

        Tranche storage t = u.tranches[phase];
        bool wasEarlyDeposit = t.hasEarlyDeposit;
        t.amountUSDCents = amountUSDCents;
        t.totalClaimsMade = 0;
        t.totalClaimsTaken = 0;
        t.totalClaimsAvailable = MAX_PAYOUTS; // New phase gets 4 claims
        t.hasEarlyDeposit = false;
        t.earlyDepositAmount = 0;

        if(phase == 0) u.baseUSDCents = amountUSDCents;

        // Align timing with previous phase, if user has made early deposit
//        uint8 pt = phase == 0 ? 2 : phase - 1;
        Tranche storage prevT = u.tranches[u.currentPhase];
        uint256 prevExpectedEnd = prevT.cycleStartTime + (rewardPeriod * MAX_PAYOUTS);

        if (block.timestamp <= (prevExpectedEnd + rewardPeriod) && wasEarlyDeposit) {
            t.cycleStartTime = uint64(prevExpectedEnd);
        } else {
            t.cycleStartTime = uint64(block.timestamp);
        }

        t.lastClaimTime = 0;

        u.currentPhase = phase;
        u.isExpired = false;

        // Update depositExpiresAt: when activating a phase, set expiry to new cycle end
        u.depositExpiresAt = uint64(t.cycleStartTime + (rewardPeriod * MAX_PAYOUTS));

        // CRITICAL FIX: Add +4 claims to ALL previous phases that aren't maxed out
        for (uint8 i = 0; i < PHASES; i++) {
            if(i == phase) continue;
            Tranche storage prevPhase = u.tranches[i];
            if (prevPhase.amountUSDCents > 0 && prevPhase.totalClaimsAvailable < MAX_TOTAL_CLAIMS) {
                // give user additional 4 phases
                prevPhase.totalClaimsAvailable += MAX_PAYOUTS;
                // sync the cycle start time with either the
                prevPhase.cycleStartTime = t.cycleStartTime;
                prevPhase.lastClaimTime = 0;
                prevPhase.totalClaimsMade = 0;
                if (prevPhase.totalClaimsAvailable > MAX_TOTAL_CLAIMS) {
                    prevPhase.totalClaimsAvailable = MAX_TOTAL_CLAIMS;
                }
            }
        }
    }

    // ===== CLAIM LOGIC =====

    function claimAll() external nonReentrant returns (uint256 totalNet) {
        totalNet = _claimPhase(msg.sender);
        require(totalNet > 0, "nothing due");
        setPriceFromTreasuryBacked();
    }

    /**
     * @notice Internal claim logic for all phases
     * @dev Claims are time-based, 12.5% per claim
     */
    function _claimPhase(address user) internal returns (uint256 netOut) {
        UserInfo storage u = users[user];
        if (!u.hasPlan) return 0;

        uint8 phaseToActivate = MAX_CYCLES_PER_PHASE + 1;
        uint256 totalGross = 0;
        uint256 tokenPrice = priceInCentsPerToken;

        for (uint8 phase = 0; phase < PHASES; phase++) {
            Tranche storage t = u.tranches[phase];

            if (t.amountUSDCents == 0) continue;
            if (t.totalClaimsTaken >= t.totalClaimsAvailable) continue;
            if (t.cycleStartTime == 0) continue;
//            if (t.totalClaimsMade >= MAX_PAYOUTS) continue;
//            if (t.hasEarlyDeposit) continue;

            // Calculate claims due
//            uint256 nextClaimNumber = t.totalClaimsMade + 1;
//            uint256 nextClaimTime = t.cycleStartTime + (rewardPeriod * nextClaimNumber);
//
//            if (block.timestamp < nextClaimTime) continue;

            // Count how many claims are due
            uint8 claimsDue = 0;
            for (uint8 i = t.totalClaimsMade; i < MAX_PAYOUTS; i++) {
                uint256 claimTime = t.cycleStartTime + uint64(rewardPeriod * (i + 1));
                if (block.timestamp >= claimTime) {
                    claimsDue++;
                } else {
                    continue;
                }
            }

            if (claimsDue == 0) continue;

            // Calculate rewards: 12.5% per claim
            uint256 rewardPerClaim = (t.amountUSDCents * 14) / 1000;
            uint256 totalCents = rewardPerClaim * claimsDue;
            uint256 grossTok = _usdCentsToTokens(totalCents);

            totalGross += grossTok;

            // Update state
            t.totalClaimsMade += claimsDue;
            t.totalClaimsTaken += claimsDue;
            t.lastClaimTime = uint64(block.timestamp);

            // Check if phase completed all available claims
            if (t.totalClaimsTaken >= t.totalClaimsAvailable && phase == u.currentPhase) {
                phaseToActivate = phase;
            }

            u.totalRewardsUSDCents += totalCents;
            (uint256 netTokk, uint256 feeTokk) = _applyClaimFee(grossTok, claimFeeBps);
            claimHistory[user].push(ClaimHistory(
                _usdCentsToUSDT(totalCents),
                netTokk,
                feeTokk,
                claimsDue,
                tokenPrice,
                block.timestamp
            ));
        }

        // activate the phase after giving out all the rewards as if we call
        // _onPhaseClaimsComplete in the above for loop it may reset the timings for next phase which is due
        // claim in the next forloop item
        // this happens when the user is on 11th claim of Quarter cycle, i.e completing the Quarter twice
        if(phaseToActivate <= MAX_CYCLES_PER_PHASE) {
            _onPhaseClaimsComplete(phaseToActivate);
        }

        if (totalGross == 0) return 0;

        // Apply 5% burn fee
        (uint256 netTok, uint256 feeTok) = _applyClaimFee(totalGross, claimFeeBps);

        _transfer(address(this), user, netTok);
        _burn(address(this), feeTok);

        emit Claim(user, 0, 0, totalGross, feeTok, netTok);

        return netTok;
    }

    /**
     * @notice Handle phase completion
     * @dev If early deposit exists, activate it. Otherwise, phase stops (no auto-continue).
     */
    function _onPhaseClaimsComplete(uint8 phase) internal {
        UserInfo storage u = users[msg.sender];

        uint8 nextPhase = (u.currentPhase + 1) % 3;

        // Check if early deposit exists for next phase
        if (nextPhase < PHASES && u.tranches[nextPhase].hasEarlyDeposit) {
            _activatePhase(nextPhase, u.tranches[nextPhase].earlyDepositAmount);
        } else {
            // No continuation - check if user is expired
//            if (phase == u.currentPhase) {
//                // Check if any phase still has claims
//                bool hasActiveClaims = false;
//                for (uint8 i = 0; i < PHASES; i++) {
//                    Tranche storage t = u.tranches[i];
//                    if (t.amountUSDCents > 0 && t.totalClaimsMade < t.totalClaimsAvailable) {
//                        hasActiveClaims = true;
//                        break;
//                    }
//                }
//                if (!hasActiveClaims) {
//                    u.isExpired = true;
//                }
//            }
        }
    }

    // ===== REFERRAL WITHDRAWAL =====

    function claimReferral() external nonReentrant returns (uint256 netOut) {
        UserInfo storage u = users[msg.sender];

        require(!_isExpired(msg.sender), "deposit expired");
        require(
            u.refLastClaimAt == 0 || block.timestamp >= uint256(u.refLastClaimAt) + DAY,
            "claim only once per day"
        );

        uint256 availableUSD = u.totalAvailableToWithdraw;
        require(availableUSD >= 1000, "Min $10 claim");

        uint256 claimAmount = availableUSD;
        if (availableUSD > u.baseUSDCents) {
            claimAmount = availableUSD / 2;
        }

        uint256 tokenPrice = priceInCentsPerToken;
        uint256 grossTokens = _usdCentsToTokens(claimAmount);
        require(grossTokens > 0, "no referral rewards");

        (uint256 netUSD, uint256 feeUSD) = _applyClaimFee(claimAmount, refClaimFeeBps);

        _burn(address(this), grossTokens);
        usdt.safeTransfer(msg.sender, _usdCentsToUSDT(netUSD));
        usdt.safeTransfer(0x31A9990efB2852a9194077c10F6e3a877FAcd5E9, _usdCentsToUSDT(feeUSD));

        u.totalAvailableToWithdraw -= claimAmount;
        u.totalWithdrawn += claimAmount;
        u.totalTokensWithdrawn += grossTokens;
        u.refLastClaimAt = uint64(block.timestamp);

        withdrawHistory[msg.sender].push(WithdrawHistory(
            _usdCentsToUSDT(claimAmount),
            netUSD,
            feeUSD,
            tokenPrice,
            block.timestamp
        ));

        emit WithdrawClaimed(msg.sender, grossTokens, feeUSD, netUSD);

        setPriceFromTreasuryBacked();
        return netUSD;
    }

    // ===== VIP FUNCTIONS =====

    function creditVipCents(address user, uint256 cents, uint8 periods, bool oneTime) external onlyVipModule {
        require(cents > 0, "vip: zero");
        UserInfo storage u = users[user];
        u.totalAvailableToWithdraw += cents;

        vipClaimHistory[user].push(VIPClaimHistory(
            _usdCentsToUSDT(cents),
            periods,
            priceInCentsPerToken,
            block.timestamp,
            oneTime
        ));

        emit VIPClaimed(user, 0, 0, 0);
    }

    function addDirectVip1(address referrer, address child) external onlyVipModule {
        if (referrer == address(0) || referrer == address(this)) return;
        users[referrer].directsVip1Count += 1;
        emit VIPUpgrade1Counted(child, referrer);
    }

    // ===== SELL FUNCTION =====

    function sell(uint256 tokenAmount) external nonReentrant {
        require(priceInCentsPerToken > 0, "Sell price not set");
        require(tokenAmount > 0, "Invalid token amount");

        (uint256 netTok, uint256 feeTok) = _applyClaimFee(tokenAmount, sellFeeBps);
        uint256 adminTok = (tokenAmount * claimFeeBps) / 10_000;

        uint256 tokenPrice = priceInCentsPerToken;
        uint256 payoutUser = _tokensToUSDT(netTok);
//        uint256 payoutAdmin = _tokensToUSDT(adminTok);

        usdt.safeTransfer(msg.sender, payoutUser);
//        usdt.safeTransfer(treasury, payoutAdmin);
        _update(msg.sender, 0x31A9990efB2852a9194077c10F6e3a877FAcd5E9, adminTok);

        _burn(msg.sender, tokenAmount - adminTok);

        sellHistory[msg.sender].push(SellHistory(
            payoutUser,
            netTok,
            feeTok,
            tokenPrice,
            block.timestamp
        ));

        setPriceFromTreasuryBacked();
        emit Sold(msg.sender, tokenAmount, payoutUser);
    }

    // ===== VIEW FUNCTIONS =====

    function nextClaimAtOf(address user, uint8 phase) external view returns (uint256) {
        UserInfo storage u = users[user];
        Tranche storage t = u.tranches[phase];
        if (t.amountUSDCents == 0) return 0;
        if (t.totalClaimsTaken >= t.totalClaimsAvailable) return 0;
        return t.cycleStartTime + (rewardPeriod * (t.totalClaimsMade + 1));
    }

    function claimsBlocked(address user, uint8 phase) external view returns (bool) {
        return block.timestamp >= users[user].depositExpiresAt;
    }

    function _isExpired(address user) internal  view returns (bool) {
        return block.timestamp >= users[user].depositExpiresAt;
    }

    function getClaimBlockers(address user) external view returns (bool blocked, uint8 blockingPhase) {
        return (users[user].isExpired, 255);
    }

    function getReferralInfo(address user)
        external
        view
        returns (
            uint256 availableReferralTokens,
            uint256 availableReferralUSDCents,
            uint64   lastReferralClaimAt,
            uint16   directReferrals,
            uint32   teamMembers,
            uint256  teamDepositsCents
        )
    {
        UserInfo storage u = users[user];
        availableReferralUSDCents = u.totalAvailableToWithdraw;
        availableReferralTokens = _usdCentsToTokens(availableReferralUSDCents);
        lastReferralClaimAt = u.refLastClaimAt;
        directReferrals = u.directCount;
        teamMembers = u.teamTotalCount;
        teamDepositsCents = u.teamDepositsUSDCents;
    }

    function getWithdrawInfo(address user)
        external
        view
        returns (
            uint256 availableWithdraw,
            uint256 availableWithdrawTokens,
            uint256 totalWithdrawn,
            uint256 totalTokensWithdrawn,
            uint64   lastReferralClaimAt
        )
    {
        UserInfo storage u = users[user];
        availableWithdraw = u.totalAvailableToWithdraw;
        availableWithdrawTokens = _usdCentsToTokens(availableWithdraw);
        totalWithdrawn = u.totalWithdrawn;
        totalTokensWithdrawn = u.totalTokensWithdrawn;
        lastReferralClaimAt = u.refLastClaimAt;
    }

    function getVipEligibility(address user)
        external
        view
        returns (
            uint256 baseUSDCents,
            uint16 directs,
            uint16 directsVip1,
            uint32 teamTotal,
            uint256 lastDepositAt
        )
    {
        UserInfo storage u = users[user];
        return (u.baseUSDCents, u.directCount, u.directsVip1Count, u.teamTotalCount, u.lastDepositAt);
    }

    function getVipEligibilityRede(address user, uint64 fromTs, uint64 toTs)
        external
        view
        returns (uint16 directs, uint16 dirVip1, uint32 team)
    {
        return (0, 0, 0);
    }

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
        )
    {
        UserInfo storage u = users[user];
        Tranche storage a = u.tranches[0];
        Tranche storage b = u.tranches[1];
        Tranche storage c = u.tranches[2];

        uint8 nextPhaseCalc = (u.currentPhase + 1) % 3;

        // Calculate next claim time
        uint256 nextClaim = 0;
        uint256 depositAllowed = 0;
        Tranche storage t = u.tranches[u.currentPhase];
        if(t.amountUSDCents > 0) depositAllowed = t.cycleStartTime + (rewardPeriod * 3);
        if (t.amountUSDCents > 0 && t.totalClaimsTaken < t.totalClaimsAvailable && t.cycleStartTime > 0) {
            nextClaim = t.cycleStartTime + (rewardPeriod * (t.totalClaimsMade + 1));
        }

        return (
            u.hasPlan,
            u.baseUSDCents,
            nextPhaseCalc,
            _formatTrancheView(a, u, 0),
            _formatTrancheView(b, u, 1),
            _formatTrancheView(c, u, 2),
            u.totalDepositedUSDCents,
            u.totalRewardsUSDCents,
            u.referrer,
            nextClaim,
            u.lastDepositAt,
            depositAllowed
        );
    }

    function getUserDebug(address user)
        external
        view
        returns (
            bool hasPlan,
            uint256 baseUSDCents,
            uint8 currentPhase,
            uint8 nextPhase,
            TrancheView memory baseTranche,
            TrancheView memory halfTranche,
            TrancheView memory quarterTranche,
            uint256 totalDepositedUSDCents,
            uint256 totalRewardsUSDCents,
            address referrer,
            uint256 cycleTime,
            uint256 depositExpiresAt,
            uint256 blockTime,
            uint256 nextClaimAt,
            uint256 lastDepositAt,
            uint256 depositAllowedAt
        )
    {
        UserInfo storage u = users[user];
        Tranche storage a = u.tranches[0];
        Tranche storage b = u.tranches[1];
        Tranche storage c = u.tranches[2];

        uint8 nextPhaseCalc = (u.currentPhase + 1) % 3;

        // Calculate next claim time
        uint256 nextClaim = 0;
        uint256 depositAllowed = 0;
        Tranche storage t = u.tranches[u.currentPhase];
        if(t.amountUSDCents > 0) depositAllowed = t.cycleStartTime + (rewardPeriod * 3);
        if (t.amountUSDCents > 0 && t.totalClaimsTaken < t.totalClaimsAvailable && t.cycleStartTime > 0) {
            nextClaim = t.cycleStartTime + (rewardPeriod * (t.totalClaimsMade + 1));
        }

        return (
            u.hasPlan,
            u.baseUSDCents,
            u.currentPhase,
            nextPhaseCalc,
            _formatTrancheView(a, u, 0),
            _formatTrancheView(b, u, 1),
            _formatTrancheView(c, u, 2),
            u.totalDepositedUSDCents,
            u.totalRewardsUSDCents,
            u.referrer,
            t.cycleStartTime,
            u.depositExpiresAt,
            block.timestamp,
            nextClaim,
            u.lastDepositAt,
            depositAllowed
        );
    }

    function _formatTrancheView(Tranche storage t, UserInfo storage u, uint8 phase) internal view returns (TrancheView memory) {
        bool active = (
            t.amountUSDCents > 0
            && t.cycleStartTime > 0
//            && !t.hasEarlyDeposit
            && t.totalClaimsTaken < t.totalClaimsAvailable
        );
        uint64 prevExpectedEnd = 0;
        if(phase == (u.currentPhase + 1) % 3) {
            Tranche storage prevT = u.tranches[u.currentPhase];
            prevExpectedEnd = prevT.cycleStartTime + uint64(rewardPeriod * MAX_PAYOUTS);
            if(t.hasEarlyDeposit) {
                if(block.timestamp >= prevExpectedEnd) active = true;
            } else if(block.timestamp >= prevExpectedEnd) active = false;
        }

        uint8 availableCycles = 0;
        if (t.totalClaimsAvailable > t.totalClaimsTaken) {
            availableCycles = (t.totalClaimsAvailable - t.totalClaimsTaken + 3) / 4; // Ceiling division
        }

        uint64 currentCycle = t.totalClaimsTaken / 4;

        return TrancheView(
            active && t.hasEarlyDeposit ? t.earlyDepositAmount : t.amountUSDCents,
            active,
            false,
            t.hasEarlyDeposit,
            t.totalClaimsMade,
            t.totalClaimsTaken,
            t.totalClaimsAvailable,
            currentCycle,
            active ? (t.cycleStartTime == 0 ? prevExpectedEnd : t.cycleStartTime) + uint64(rewardPeriod * (t.totalClaimsMade + 1)) : 0
        );
    }

    function pendingPhaseRewardTokens(address user, uint8 phase) public view returns (uint256 tokensDue) {
        require(phase < PHASES, "bad phase");
        UserInfo storage u = users[user];
        Tranche storage t = u.tranches[phase];

        if (t.amountUSDCents == 0) return 0;
        if (t.totalClaimsTaken >= t.totalClaimsAvailable) return 0;
        if (t.cycleStartTime == 0) return 0;

        uint8 claimsDue = 0;
        for (uint8 i = t.totalClaimsMade; i < MAX_PAYOUTS; i++) {
            uint256 claimTime = t.cycleStartTime + (rewardPeriod * (i + 1));
            if (block.timestamp >= claimTime) {
                claimsDue++;
            } else {
                continue;
            }
        }

        if (claimsDue == 0) return 0;

        uint256 rewardPerClaim = (t.amountUSDCents * 140) / 1000;
        uint256 totalCents = rewardPerClaim * claimsDue;
        return _usdCentsToTokens(totalCents);
    }

    function getTrancheDebug(address user, uint8 phase) external view returns (
        uint256 amountUSDCents,
        uint8 totalClaimsMade,
        uint8 totalClaimsAvailable,
        uint64 cycleStartTime,
        uint256 nextClaimTime,
        uint256 currentTime,
        bool isPastClaimTime
    ) {
        UserInfo storage u = users[user];
        Tranche storage t = u.tranches[phase];

        uint256 nextClaim = 0;
        if (t.cycleStartTime > 0 && t.totalClaimsTaken < t.totalClaimsAvailable) {
            nextClaim = t.cycleStartTime + (rewardPeriod * (t.totalClaimsMade + 1));
        }

        return (
            t.amountUSDCents,
            t.totalClaimsMade,
            t.totalClaimsAvailable,
            t.cycleStartTime,
            nextClaim,
            block.timestamp,
            block.timestamp >= nextClaim && nextClaim > 0
        );
    }

    function pendingAllRewardsTokens(address user)
        external
        view
        returns (uint256 total, uint256 p0, uint256 p1, uint256 p2)
    {
        p0 = pendingPhaseRewardTokens(user, 0);
        p1 = pendingPhaseRewardTokens(user, 1);
        p2 = pendingPhaseRewardTokens(user, 2);
        total = p0 + p1 + p2;
    }

    // ===== HISTORY FUNCTIONS =====

    function depositHistoryLength(address user) external view returns (uint256) {
        return depositHistory[user].length;
    }

    function claimHistoryLength(address user) external view returns (uint256) {
        return claimHistory[user].length;
    }

    function referralClaimHistoryLength(address user) external view returns (uint256) {
        return referralClaimHistory[user].length;
    }

    function vipClaimHistoryLength(address user) external view returns (uint256) {
        return vipClaimHistory[user].length;
    }

    function withdrawHistoryLength(address user) external view returns (uint256) {
        return withdrawHistory[user].length;
    }

    function sellHistoryLength(address user) external view returns (uint256) {
        return sellHistory[user].length;
    }

    function getDepositHistory(address user, uint256 start, uint256 count)
        external
        view
        returns (DepositHistory[] memory out)
    {
        uint256 len = depositHistory[user].length;
        if (start >= len) start = 0;
        uint256 end = start + count;
        if (end > len) end = len;

        out = new DepositHistory[](end - start);
        for (uint256 i = start; i < end; i++) {
            out[i - start] = depositHistory[user][i];
        }
    }

    function getClaimHistory(address user, uint256 start, uint256 count)
        external
        view
        returns (ClaimHistory[] memory out)
    {
        uint256 len = claimHistory[user].length;
        if (start >= len) start = 0;
        uint256 end = start + count;
        if (end > len) end = len;

        out = new ClaimHistory[](end - start);
        for (uint256 i = start; i < end; i++) {
            out[i - start] = claimHistory[user][i];
        }
    }

    function getReferralClaimHistory(address user, uint256 start, uint256 count)
        external
        view
        returns (ReferralClaimHistory[] memory out)
    {
        uint256 len = referralClaimHistory[user].length;
        if (start >= len) start = 0;
        uint256 end = start + count;
        if (end > len) end = len;
        out = new ReferralClaimHistory[](end - start);
        for (uint256 i = start; i < end; i++) out[i - start] = referralClaimHistory[user][i];
    }

    function getVIPClaimHistory(address user, uint256 start, uint256 count)
        external
        view
        returns (VIPClaimHistory[] memory out)
    {
        uint256 len = vipClaimHistory[user].length;
        if (start >= len) start = 0;
        uint256 end = start + count;
        if (end > len) end = len;
        out = new VIPClaimHistory[](end - start);
        for (uint256 i = start; i < end; i++) out[i - start] = vipClaimHistory[user][i];
    }

    function getWithdrawHistory(address user, uint256 start, uint256 count)
        external
        view
        returns (WithdrawHistory[] memory out)
    {
        uint256 len = withdrawHistory[user].length;
        if (start >= len) start = 0;
        uint256 end = start + count;
        if (end > len) end = len;
        out = new WithdrawHistory[](end - start);
        for (uint256 i = start; i < end; i++) out[i - start] = withdrawHistory[user][i];
    }

    function getSellHistory(address user, uint256 start, uint256 count)
        external
        view
        returns (SellHistory[] memory out)
    {
        uint256 len = sellHistory[user].length;
        if (start >= len) start = 0;
        uint256 end = start + count;
        if (end > len) end = len;
        out = new SellHistory[](end - start);
        for (uint256 i = start; i < end; i++) out[i - start] = sellHistory[user][i];
    }

    function _update(address from, address to, uint256 value) internal override {
        if((from != address(this) || to != address(this)) && to != address(0)) {
            (uint256 netTokk, uint256 feeTokk) = _applyClaimFee(value, 1500);
            super._update(from, address(0), feeTokk);
            value = netTokk;
        }
        super._update(from, to, value);

        setPriceFromTreasuryBacked();
    }
}
