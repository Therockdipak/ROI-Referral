// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
 
/*
  Hybrid ROI + Referral Contract (All in USDT)
 
  - Users JOIN using USDT.
  - ROI, referral, and withdrawals are paid in USDT.
  - Booster & unlock payments are in USDT.
  - Daily ROI = 0.5% per working day (Mon-Fri). ROI stops when user has received 2x their join USDT.
  - 10-level referral: 5% each. Levels 6–10 require level-boost (USDT payment).
  - Withdrawal limit = 2x joinAmountUSDT + boosterFund.
  - Withdrawal fee = 10%.
  - All USDT stays in contract; no project token.
  - Referral business tracked per level for each user.
*/
 
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
 
contract ROIReferral is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;
 
    IERC20 public immutable usdtToken;
    bool public paused;
 
    uint256 public constant MIN_JOIN = 1e18; // $1
    uint256 public constant MAX_JOIN = 50e18; // $50
    uint256 public constant ROI_NUM = 5; // 0.5%
    uint256 public constant ROI_DEN = 1000;
    uint256 public constant DOUBLE_MULTIPLIER = 2; // 2x cap
    uint256 public constant LEVELS = 10;
    uint256 public constant LEVEL_PCT = 5; // 5% per level
    uint256 public constant LEVEL_UNLOCK_COST = 50e18;
    uint256 public constant WITHDRAW_FEE_NUM = 10;
    uint256 public constant WITHDRAW_FEE_DEN = 100;
 
    uint256 public usdtLocked; // locked via boosters or level unlocks (non-withdrawable by owner)
 
    struct User {
        uint256 joinAmountUSDT;
        uint256 joinTimestamp;
        uint256 roiPaidUSDT;
        uint256 lastRoiCalc;
        address referrer;
        uint256 usdtBalance;
        bool levelBoosted;
        uint256 boosterUSDT;
        uint256 dailyWithdrawn;
        uint256 lastWithdrawDay;
    }
 
    mapping(address => User) public users;
 
    // frontend-friendly tracking (existing)
    mapping(address => uint256) public totalWithdrawn; // gross amounts withdrawn via withdrawUSDT (before fee)
    mapping(address => uint256) public lastClaimAmount;
    mapping(address => uint256) public lastClaimTime;
 
    // referral business & structure (existing)
    mapping(address => uint256[LEVELS]) public referralBusiness; // total business volume per level
    mapping(address => address[]) public directs; // direct referrals list
    mapping(address => uint256) public teamCount; // total team members count (propagates up)
 
    // --------------------
    // New: history tracking
    // --------------------
    struct DepositInfo {
        uint256 amount;
        uint256 timestamp;
    }
 
    struct ReferralRewardInfo {
        address from;      // who generated the referral (new user)
        uint8 level;
        uint256 amount;
        uint256 timestamp;
    }
 
    struct WithdrawalInfo {
        uint256 amount;    // gross amount requested (before fee)
        uint256 fee;       // fee taken by owner
        uint256 netAmount; // amount transferred to user after fee
        uint256 timestamp;
    }
 
    // per-user history storage
    mapping(address => DepositInfo[]) public userDeposits;
    mapping(address => ReferralRewardInfo[]) public userReferralRewards;
    mapping(address => WithdrawalInfo[]) public userWithdrawals;
 
    // events (existing)
    event Joined(
        address indexed user,
        uint256 usdtAmount,
        address indexed referrer
    );
    event ReferralCredited(
        address indexed from,
        address indexed to,
        uint8 level,
        uint256 usdtAmount
    );
    event LevelBoostPurchased(address indexed user);
    event WithdrawalBoosterAdded(address indexed user, uint256 usdtAmount);
    event RoiClaimed(address indexed user, uint256 usdtAmount);
    event Withdrawn(
        address indexed user,
        uint256 amountBeforeFee,
        uint256 fee,
        uint256 amountAfterFee
    );
    event Paused(address indexed by);
    event Unpaused(address indexed by);
    event OwnerWithdrewFreeUSDT(address indexed to, uint256 amount);
 
    modifier notPaused() {
        require(!paused, "contract paused");
        _;
    }
 
    constructor(IERC20 _usdtToken) Ownable(msg.sender) {
        require(address(_usdtToken) != address(0), "zero addr");
        usdtToken = _usdtToken;
    }
 
    // ---------------- Owner utilities ----------------
 
    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }
 
    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }
 
    /// Owner may withdraw USDT that is not locked (free)
    function ownerWithdrawFreeUSDT(
        address to,
        uint256 amount
    ) external onlyOwner {
        require(to != address(0), "zero");
        uint256 balanceUSDT = usdtToken.balanceOf(address(this));
        require(balanceUSDT >= usdtLocked, "inconsistent USDT locked");
        uint256 free = balanceUSDT - usdtLocked;
        require(amount <= free, "exceeds free USDT");
        usdtToken.safeTransfer(to, amount);
        emit OwnerWithdrewFreeUSDT(to, amount);
    }
 
    // ---------------- User join ----------------
    function joinPlan(
        address referrer,
        uint256 usdtAmount
    ) external notPaused nonReentrant {
        require(
            usdtAmount >= MIN_JOIN && usdtAmount <= MAX_JOIN,
            "join amount out of range"
        );
        User storage u = users[msg.sender];
        require(u.joinAmountUSDT == 0, "already joined");
 
        // 🔒 Determine referrer before marking join
        address finalReferrer = u.referrer;
        if (finalReferrer == address(0)) {
            finalReferrer = _validReferrer(msg.sender, referrer);
            u.referrer = finalReferrer;
        }
 
        // Transfer USDT
        usdtToken.safeTransferFrom(msg.sender, address(this), usdtAmount);
 
        // ---------- NEW: record deposit history ----------
        userDeposits[msg.sender].push(DepositInfo({
            amount: usdtAmount,
            timestamp: block.timestamp
        }));
        // -------------------------------------------------
 
        // Register join details
        u.joinAmountUSDT = usdtAmount;
        u.joinTimestamp = block.timestamp;
        u.lastRoiCalc = block.timestamp;
 
        // Distribute referral & record business
        _distributeReferral(msg.sender, usdtAmount, finalReferrer);
        _recordBusiness(msg.sender, usdtAmount, finalReferrer);
 
        // --- Update direct referrals & team counts ---
        if (finalReferrer != address(0)) {
            directs[finalReferrer].push(msg.sender);
 
            // increment teamCount for referrer and all ancestors (up to 25), so team size reflects full downline additions
            address walk = finalReferrer;
            for (uint256 i = 0; i < 25 && walk != address(0); i++) {
                teamCount[walk] += 1;
                walk = users[walk].referrer;
            }
        }
 
        emit Joined(msg.sender, usdtAmount, finalReferrer);
    }
 
    // ---------------- Referral distribution ----------------
 
    function _distributeReferral(
        address newUser,
        uint256 usdtAmount,
        address referrer
    ) internal {
        address up = referrer;
        uint256 reward = (usdtAmount * LEVEL_PCT) / 100;
 
        for (uint8 lvl = 1; lvl <= uint8(LEVELS) && up != address(0); lvl++) {
            User storage upl = users[up];
            bool eligible = (lvl <= 5) || upl.levelBoosted;
 
            if (eligible) {
                upl.usdtBalance += reward;
 
                // ---------- NEW: record referral reward history for `up` ----------
                userReferralRewards[up].push(ReferralRewardInfo({
                    from: newUser,
                    level: lvl,
                    amount: reward,
                    timestamp: block.timestamp
                }));
                // ------------------------------------------------------------------
 
                emit ReferralCredited(newUser, up, lvl, reward);
            }
            up = upl.referrer;
        }
    }
 
    function _recordBusiness(
        address /*newUser*/,
        uint256 usdtAmount,
        address referrer
    ) internal {
        address up = referrer;
        for (uint8 lvl = 1; lvl <= uint8(LEVELS) && up != address(0); lvl++) {
            referralBusiness[up][lvl - 1] += usdtAmount;
            up = users[up].referrer;
        }
    }
 
    // ---------------- Level Boosters ----------------
 
    function purchaseLevelBoost() external notPaused nonReentrant {
        User storage u = users[msg.sender];
        require(u.joinAmountUSDT > 0, "not joined");
        require(!u.levelBoosted, "already boosted");
 
        usdtToken.safeTransferFrom(
            msg.sender,
            address(this),
            LEVEL_UNLOCK_COST
        );
        usdtLocked += LEVEL_UNLOCK_COST;
        u.levelBoosted = true;
 
        emit LevelBoostPurchased(msg.sender);
    }
 
    function addWithdrawalBooster(
        uint256 usdtAmount
    ) external notPaused nonReentrant {
        require(
            usdtAmount == 100e18 ||
                usdtAmount == 500e18 ||
                usdtAmount == 1000e18,
            "invalid booster"
        );
        User storage u = users[msg.sender];
        require(u.joinAmountUSDT > 0, "not joined");
 
        usdtToken.safeTransferFrom(msg.sender, address(this), usdtAmount);
        usdtLocked += usdtAmount;
        u.boosterUSDT += usdtAmount;
 
        emit WithdrawalBoosterAdded(msg.sender, usdtAmount);
    }
 
    // ---------------- ROI logic ----------------
 
    function pendingROI(address userAddr) public view returns (uint256) {
        User storage u = users[userAddr];
        if (u.joinAmountUSDT == 0) return 0;
 
        uint256 daysWorked = _workingDaysSince(u.lastRoiCalc, block.timestamp);
        if (daysWorked == 0) return 0;
 
        uint256 daily = (u.joinAmountUSDT * ROI_NUM) / ROI_DEN;
        uint256 amount = daily * daysWorked;
 
        uint256 roiCap = u.joinAmountUSDT * DOUBLE_MULTIPLIER;
        if (u.roiPaidUSDT >= roiCap) return 0;
 
        uint256 remaining = roiCap - u.roiPaidUSDT;
        if (amount > remaining) amount = remaining;
        return amount;
    }
 
    // claimROI: original behaviour = credit user's usdtBalance (so user withdraws via withdrawUSDT)
    function claimROI() external notPaused nonReentrant {
        User storage u = users[msg.sender];
        require(u.joinAmountUSDT > 0, "not joined");
 
        uint256 amount = pendingROI(msg.sender);
        require(amount > 0, "no ROI");
 
        // Bookkeeping (original logic)
        u.roiPaidUSDT += amount;
        u.lastRoiCalc = block.timestamp;
        u.usdtBalance += amount;
 
        // --- NEW: store last claim details for frontend convenience ---
        lastClaimAmount[msg.sender] = amount;
        lastClaimTime[msg.sender] = block.timestamp;
 
        emit RoiClaimed(msg.sender, amount);
    }
 
    // ---------------- Withdrawals ----------------
 
    function withdrawUSDT(uint256 amount) external notPaused nonReentrant {
        require(amount > 0, "zero");
        User storage u = users[msg.sender];
        require(u.joinAmountUSDT > 0, "not joined");
        require(u.usdtBalance >= amount, "insufficient balance");
 
        _resetWithdrawWindowIfNeeded(u);
 
        uint256 dailyCap = (u.joinAmountUSDT * DOUBLE_MULTIPLIER) +
            u.boosterUSDT;
        uint256 remainingCap = dailyCap > u.dailyWithdrawn
            ? (dailyCap - u.dailyWithdrawn)
            : 0;
        require(amount <= remainingCap, "exceeds daily cap");
 
        uint256 fee = (amount * WITHDRAW_FEE_NUM) / WITHDRAW_FEE_DEN;
        uint256 afterFee = amount - fee;
 
        u.usdtBalance -= amount;
        u.dailyWithdrawn += amount;
 
        // Transfer fee to owner and remaining to user
        usdtToken.safeTransfer(owner(), fee);
        usdtToken.safeTransfer(msg.sender, afterFee);
 
        // --- NEW: update totalWithdrawn mapping (gross amount requested) ---
        totalWithdrawn[msg.sender] += amount;
 
        // ---------- NEW: record withdrawal history ----------
        userWithdrawals[msg.sender].push(WithdrawalInfo({
            amount: amount,
            fee: fee,
            netAmount: afterFee,
            timestamp: block.timestamp
        }));
        // ---------------------------------------------------
 
        emit Withdrawn(msg.sender, amount, fee, afterFee);
    }
 
    function _resetWithdrawWindowIfNeeded(User storage u) internal {
        if (block.timestamp >= u.lastWithdrawDay + 1 days) {
            u.dailyWithdrawn = 0;
            u.lastWithdrawDay = block.timestamp;
        }
    }
 
    function _workingDaysSince(
        uint256 from,
        uint256 to
    ) internal pure returns (uint256) {
        if (to <= from) return 0;
        uint256 daysPassed = (to - from) / 1 days;
        if (daysPassed == 0) return 0;
 
        uint256 fullWeeks = daysPassed / 7;
        uint256 working = fullWeeks * 5;
        uint256 rem = daysPassed % 7;
 
        uint256 startDOW = ((from / 1 days) + 4) % 7;
 
        for (uint256 i = 0; i < rem; i++) {
            uint256 dow = (startDOW + i + 1) % 7;
            if (dow >= 1 && dow <= 5) {
                working += 1;
            }
        }
        return working;
    }
 
    function _validReferrer(
        address user,
        address referrer
    ) internal view returns (address) {
        if (referrer == address(0) || referrer == user) return address(0);
        if (users[referrer].joinAmountUSDT == 0) return address(0);
 
        address walk = referrer;
        for (uint256 i = 0; i < 25; i++) {
            if (walk == address(0)) break;
            if (walk == user) return address(0);
            walk = users[walk].referrer;
        }
        return referrer;
    }
 
    // ---------------- View Helpers ----------------
 
    function getUser(
        address addr
    )
        external
        view
        returns (
            uint256 joinUSDT,
            uint256 joinTimestamp,
            uint256 roiPaidUSDT,
            uint256 lastRoiCalc,
            address referrer,
            uint256 usdtBalance,
            bool levelBoosted,
            uint256 boosterUSDT,
            uint256 dailyWithdrawn,
            uint256 lastWithdrawDay,
            uint256 pendingRoi
        )
    {
        User storage u = users[addr];
        joinUSDT = u.joinAmountUSDT;
        joinTimestamp = u.joinTimestamp;
        roiPaidUSDT = u.roiPaidUSDT;
        lastRoiCalc = u.lastRoiCalc;
        referrer = u.referrer;
        usdtBalance = u.usdtBalance;
        levelBoosted = u.levelBoosted;
        boosterUSDT = u.boosterUSDT;
        dailyWithdrawn = u.dailyWithdrawn;
        lastWithdrawDay = u.lastWithdrawDay;
        pendingRoi = pendingROI(addr);
    }
 
    /// frontend helpers
    function nextClaimable(address userAddr) external view returns (uint256) {
        return pendingROI(userAddr);
    }
 
    /// approximate next claim time (simple): lastRoiCalc + 1 day (frontend can display "Next claim in")
    function nextClaimTime(address userAddr) external view returns (uint256) {
        User storage u = users[userAddr];
        if (u.joinAmountUSDT == 0) return 0;
        // If there's pending already, return current timestamp (0 indicates available now)
        if (pendingROI(userAddr) > 0) return block.timestamp;
        return u.lastRoiCalc + 1 days;
    }
 
    function withdrawableUSDT(
        address userAddr
    ) external view returns (uint256) {
        return users[userAddr].usdtBalance;
    }
 
    function dailyWithdrawLimit(
        address userAddr
    ) external view returns (uint256) {
        User storage u = users[userAddr];
        return (u.joinAmountUSDT * DOUBLE_MULTIPLIER) + u.boosterUSDT;
    }
 
    function levelEligibility(
        address userAddr
    ) external view returns (bool[LEVELS] memory) {
        bool[LEVELS] memory eligible;
        User storage u = users[userAddr];
        for (uint8 i = 0; i < uint8(LEVELS); i++) {
            if (i < 5) eligible[i] = true;
            else eligible[i] = u.levelBoosted;
        }
        return eligible;
    }
 
    function getBusinessTillCurrentLevel(
        address userAddr,
        uint8 currentLevel
    ) external view returns (uint256 total) {
        require(currentLevel > 0 && currentLevel <= 10, "Invalid level");
 
        uint256[10] memory levels = referralBusiness[userAddr];
 
        for (uint8 i = 0; i < currentLevel; i++) {
            total += levels[i];
        }
    }
 
    function getDirects(
        address userAddr
    ) external view returns (address[] memory) {
        return directs[userAddr];
    }
 
    function getTeamCount(address userAddr) external view returns (uint256) {
        return teamCount[userAddr];
    }
 
    function getReferralBusiness(
        address user
    ) external view returns (uint256[LEVELS] memory) {
        return referralBusiness[user];
    }
 
    // ---------------- User history getter ----------------
    function getUserHistory(address user)
        external
        view
        returns (
            DepositInfo[] memory deposits,
            ReferralRewardInfo[] memory rewards,
            WithdrawalInfo[] memory withdrawals
        )
    {
        return (
            userDeposits[user],
            userReferralRewards[user],
            userWithdrawals[user]
        );
    }
}