// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./IAMZCore.sol";

/*
    VIP & Redeposit Salary Module - Complete Rewrite
    ------------------------------------------------

    CORE PRINCIPLES:
    1. VIP Salary: Counts ONLY first deposits (fresh business)
    2. Redeposit Salary: Counts ONLY redeposits from existing users
    3. ONE active track at a time: VIP has priority over Redeposit
    4. 4 claims per window, 1 claim per reward period (10 days)
    5. Upgrade detection: At each claim boundary, check if user leveled up
    6. One-time bonus: Paid on FIRST claim of each VIP level (not for Redeposit)
    7. Auto-payout: Pays all pending claims when user calls claim()

    WINDOW MECHANICS:
    - VIP window opens when user reaches VIP level (after first deposit + metrics)
    - VIP window has 4 claims: claim 1 includes one-time bonus
    - If user upgrades during VIP window: pay all pending, close window, open new window at new level
    - After 4 VIP claims with NO upgrade: transition to Redeposit (if qualified)
    - Redeposit window: same 4-claim structure, no one-time bonus
    - If user upgrades during Redeposit: close Rede, open VIP immediately

    LEVEL CALCULATION:
    - VIP levels 1-7 based on: selfBaseCents, directsFirst, directsVip1, teamFirst
    - Redeposit uses same level table but with: selfBaseCents, redeDirectCount, (ignore dirVip1), redeTeamCount
    - Level upgrades tracked with timestamps for historical split calculation
*/

contract VIPModule {
    IAMZCore public core;

    // ----------------------------------------
    // Constants & Level Tables
    // ----------------------------------------
    uint8 public constant MAX_UPLINE_DEPTH = 20;

    // VIP Level Requirements (index 0 unused; arrays sized 8 to index 1..7)
    uint256[8] private _vipSelfCents   = [uint256(0), 10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 640_000];
    uint16[8]  private _vipDirectsMin  = [uint16(0), 1, 0, 0, 0, 0, 0, 0];
    uint16[8]  private _vipDirectsV1   = [uint16(0), 0, 1, 2, 3, 4, 5, 6];
    uint32[8]  private _vipTeamMin     = [uint32(0), 1, 2, 3, 4, 5, 6, 7];

    // Per-claim salary (USD cents)
    uint256[8] private _vipPerClaimCents = [uint256(0), 1500, 5000, 15000, 40000, 80000, 160000, 330000];

    // One-time rewards (VIP only, not Redeposit)
    uint256[8] private _vipOneTimeCents  = [uint256(0), 700, 9000, 18000, 40200, 90000, 150100, 250000];

    // Allowed redeposit ticket sizes (USD cents)
    uint256[7] private _redeAllowed = [10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 640_000];

    // ----------------------------------------
    // Data Model
    // ----------------------------------------

    struct Window {
        bool    open;                 // Is this window active?
        uint8   level;                // Level for this window
        uint64  startAt;              // When first claim becomes due
        uint8   claimsMade;           // 0..4
    }

    enum Track { None, Vip, Rede }

    struct User {
        // Fresh business metrics (cumulative, for VIP eligibility)
        bool    hasFirstDeposit;
        uint256 selfBaseCents;        // User's own base plan cents (first deposit)
        uint16  directsFirst;         // Total directs (fresh business)
        uint16  directsVip1;          // Directs that achieved VIP1
        uint32  teamFirst;            // Team count (fresh, depth-limited to 20)

        // Current level and level history
        uint8   currentLevel;         // Latest level achieved
        mapping(uint8 => uint64) levelReachedAt; // Timestamp when each level (1..7) first reached
        mapping(uint8 => bool) oneTimeClaimed;   // One-time bonus claimed per level

        // Redeposit metrics (accumulated continuously for Rede eligibility)
        uint16  redeDirectCount;      // Unique directs who redeposited (allowed plan) since last VIP window opened
        uint32  redeTeamCount;        // Unique team who redeposited (any depth) since last VIP window opened

        // Active track
        Track   activeTrack;
        Window  vipWin;               // VIP salary window
        Window  redeWin;              // Redeposit salary window

        // Bookkeeping
        uint64  lastDepositAt;        // For UI hints
        uint64  redeCounterResetAt;   // When rede counters were last reset (VIP window opened)
    }

    mapping(address => User) private _u;

    // Uniqueness sets for redeposit counters per window
    // key = keccak256(abi.encode(upline, windowStartAt))
    mapping(bytes32 => mapping(address => bool)) private _seenRedeDirect;
    mapping(bytes32 => mapping(address => bool)) private _seenRedeTeam;

    // ----------------------------------------
    // Events
    // ----------------------------------------
    event LevelUp(address indexed user, uint8 newLevel, uint64 timestamp);
    event OpenVipWindow(address indexed user, uint8 level, uint64 startAt);
    event CloseVipWindow(address indexed user, uint8 level);
    event OpenRedeWindow(address indexed user, uint8 level, uint64 startAt);
    event CloseRedeWindow(address indexed user, uint8 level);
    event ClaimCredit(
        address indexed user,
        bool isRede,
        bool isOneTime,
        uint8 level,
        uint8 slotNumber,
        uint256 cents
    );
    event RedeCounted(address indexed upline, address indexed redepositor, bool isDirect);

    // ----------------------------------------
    // Admin
    // ----------------------------------------
    constructor(address core_) {
        require(core_ != address(0), "Invalid core address");
        core = IAMZCore(core_);
    }

    // ----------------------------------------
    // Public View Functions
    // ----------------------------------------

    /// @notice Get fresh business eligibility metrics (for VIP calculation)
    function getVipEligibility(address user)
        external
        view
        returns (
            uint256 baseCents,
            uint16 directs,
            uint16 dirVip1,
            uint32 team,
            uint64 lastDepositAt
        )
    {
        User storage s = _u[user];
        return (s.selfBaseCents, s.directsFirst, s.directsVip1, s.teamFirst, s.lastDepositAt);
    }

    /// @notice Get redeposit window counters (UI shows this in Redeposit Rewards table)
    function getVipEligibilityRede(address user, uint64 /*fromTs*/, uint64 /*toTs*/)
        external
        view
        returns (uint16 directs, uint16 dirVip1Zero, uint32 team)
    {
        // Return user's accumulated rede counters
        User storage s = _u[user];
        return (s.redeDirectCount, 0, s.redeTeamCount);
    }

    /// @notice Get VIP window progress
    function getVipProgress(address user)
        external
        view
        returns (uint8 level, uint8 claimsMade, uint64 nextAt, bool open)
    {
        User storage s = _u[user];
        Window storage w = s.vipWin;
        if (!w.open) return (0, 0, 0, false);

        uint256 period = core.rewardPeriod();
        uint64 next = w.startAt + uint64(period) * (w.claimsMade + 1);
        return (w.level, w.claimsMade, next, true);
    }

    /// @notice Get Redeposit window progress
    function getRedeProgress(address user)
        external
        view
        returns (uint8 level, uint8 claimsMade, uint64 nextAt, bool open)
    {
        User storage s = _u[user];
        Window storage w = s.redeWin;
        if (!w.open) return (0, 0, 0, false);

        uint256 period = core.rewardPeriod();
        uint64 next = w.startAt + uint64(period) * (w.claimsMade + 1);
        return (w.level, w.claimsMade, next, true);
    }

    /// @notice Get complete user state (for comprehensive UI views)
    function getUserStateView(address user) external view returns (UserStateView memory) {
        User storage s = _u[user];
        UserStateView memory v;

        // Core eligibility
        v.currentLevel = s.currentLevel;
        v.selfBaseCents = s.selfBaseCents;
        v.directsFirst = s.directsFirst;
        v.directsVip1 = s.directsVip1;
        v.teamFirst = s.teamFirst;
        v.lastDepositAt = s.lastDepositAt;

        // Level history (VIP 1-7)
        for (uint8 L = 1; L <= 7; L++) {
            v.levelReachedAt[L - 1] = s.levelReachedAt[L];
            v.oneTimeClaimed[L - 1] = s.oneTimeClaimed[L];
        }

        uint256 period = core.rewardPeriod();

        // VIP window
        v.vip.open = s.vipWin.open;
        v.vip.level = s.vipWin.level;
        v.vip.claimsMade = s.vipWin.claimsMade;
        v.vip.startAt = s.vipWin.startAt;
        v.vip.redeDirectCount = s.redeDirectCount;  // User-level counters
        v.vip.redeTeamCount = s.redeTeamCount;      // User-level counters
        if (s.vipWin.open) {
            v.vip.nextAt = s.vipWin.startAt + uint64(period) * (s.vipWin.claimsMade + 1);
        }

        // Redeposit window
        v.rede.open = s.redeWin.open;
        v.rede.level = s.redeWin.level;
        v.rede.claimsMade = s.redeWin.claimsMade;
        v.rede.startAt = s.redeWin.startAt;
        v.rede.redeDirectCount = s.redeDirectCount;  // User-level counters
        v.rede.redeTeamCount = s.redeTeamCount;      // User-level counters
        if (s.redeWin.open) {
            v.rede.nextAt = s.redeWin.startAt + uint64(period) * (s.redeWin.claimsMade + 1);
        }

        return v;
    }

    /// @notice Get level configuration
    function getLevelConfig(uint8 level)
        external
        view
        returns (
            uint256 selfCents,
            uint16 directsMin,
            uint16 directsVip1Min,
            uint32 teamMin,
            uint256 perClaimCents,
            uint256 oneTimeCents
        )
    {
        require(level >= 1 && level <= 7, "Invalid level");
        return (
            _vipSelfCents[level],
            _vipDirectsMin[level],
            _vipDirectsV1[level],
            _vipTeamMin[level],
            _vipPerClaimCents[level],
            _vipOneTimeCents[level]
        );
    }

    /// @notice Get all level tables (for UI config)
    function getAllLevelTables()
        external
        view
        returns (
            uint256[8] memory selfCents,
            uint16[8] memory directsMin,
            uint16[8] memory directsVip1Min,
            uint32[8] memory teamMin,
            uint256[8] memory perClaimCents,
            uint256[8] memory oneTimeCents,
            uint256[7] memory redeAllowed,
            uint256 periodSeconds
        )
    {
        return (
            _vipSelfCents,
            _vipDirectsMin,
            _vipDirectsV1,
            _vipTeamMin,
            _vipPerClaimCents,
            _vipOneTimeCents,
            _redeAllowed,
            core.rewardPeriod()
        );
    }

    /// @notice Get current active track (0=none, 1=VIP, 2=Redeposit)
    function currentTrack(address user) external view returns (uint8) {
        Track t = _u[user].activeTrack;
        if (t == Track.Vip) return 1;
        if (t == Track.Rede) return 2;
        return 0;
    }

    /// @notice Preview what Redeposit level user would qualify for
    function previewRedeLevel(address user) external view returns (uint8) {
        return _calcRedeLevelFor(user);
    }

    /// @notice Get claimable cents right now (preview without modifying state)
    function getClaimableCents(address user)
        external
        view
        returns (uint256 vipCents, uint256 redeCents)
    {
        return _previewClaimable(user);
    }

    // ----------------------------------------
    // Main Integration Hooks (called by AMZToken)
    // ----------------------------------------

    /// @notice Called when user makes their FIRST deposit (fresh business)
    function onFirstDeposit(address user, uint256 planCents, uint256 phase) external {
        require(msg.sender == address(core), "Only core can call");
        User storage s = _u[user];
        require(!s.hasFirstDeposit, "Already has first deposit");

        s.hasFirstDeposit = true;
        s.selfBaseCents = planCents;
        s.lastDepositAt = uint64(block.timestamp);

        // Update level and potentially open VIP window
        _updateLevel(user);

        // Propagate to upline (fresh business)
        address parent = core.referrerOf(user);
        bool blocked = core.claimsBlocked(parent, 0);
        if (parent != address(0) && !blocked) {
            _u[parent].directsFirst += 1;
            _updateLevel(parent);
        }

        // Team propagation up the chain (max 20 levels)
        address cur = parent;
        for (uint8 d = 0; d < MAX_UPLINE_DEPTH && cur != address(0); d++) {
            bool blocked = core.claimsBlocked(cur, 0);
            if(blocked) {
                cur = core.referrerOf(cur);
                continue;
            }
            _u[cur].teamFirst += 1;
            _updateLevel(cur);
            cur = core.referrerOf(cur);
        }
    }

    /// @notice Called when EXISTING user does a redeposit (base plan amount)
    function onRedeDeposit(address redepositor, uint256 planCents, uint256 phase) external {
        require(msg.sender == address(core), "Only core can call");

        User storage s = _u[redepositor];
        s.lastDepositAt = uint64(block.timestamp);

        // Update self investment if this is phase 0 and allowed plan
        if (phase == 0 && _isAllowedRede(planCents)) {
            s.selfBaseCents = planCents;
        }
        _updateLevel(redepositor);

        // Count redeposit for uplines' active windows
        address parent = core.referrerOf(redepositor);
        if (parent == address(0)) return;

        bool blocked = core.claimsBlocked(parent, 0);

        if(!blocked) {
            // DIRECT: only immediate parent
            User storage p = _u[parent];

            // Try to open track first if parent has none

            // Now count redeposit at USER level (continuous tracking)
            // Use parent's counter reset timestamp as uniqueness window
            bytes32 key = _redeKey(parent, p.redeCounterResetAt);
            if (!_seenRedeDirect[key][redepositor]) {
                _seenRedeDirect[key][redepositor] = true;
                p.redeDirectCount += 1;
                emit RedeCounted(parent, redepositor, true);
            }

            _tryOpenTrackForRedeposit(parent, redepositor, true);
        }

        // TEAM: all uplines up to MAX_UPLINE_DEPTH
        address cur = parent;
        for (uint8 d = 0; d < MAX_UPLINE_DEPTH && cur != address(0); d++) {
            User storage u = _u[cur];
            bool blocked = core.claimsBlocked(cur, 0);
            if(blocked) {
                cur = core.referrerOf(cur);
                continue;
            }

            // Try to open track first if upline has none

            // Now count at USER level (continuous tracking)
            bytes32 keyTeam = _redeKey(cur, u.redeCounterResetAt);
            if (!_seenRedeTeam[keyTeam][redepositor]) {
                _seenRedeTeam[keyTeam][redepositor] = true;
                u.redeTeamCount += 1;
                emit RedeCounted(cur, redepositor, false);
            }
            _tryOpenTrackForRedeposit(cur, redepositor, false);

            cur = core.referrerOf(cur);
        }
    }

    /// @notice User calls this to claim all due VIP/Redeposit salary
    function claim() external {
        require(!core.claimsBlocked(msg.sender, 0), "Please activate your account first");
        _drainAllPayable(msg.sender);
    }

    /// @notice Admin/user can call to force level recalculation
    function recomputeLevel(address user) external {
        _updateLevel(user);
    }

    // ----------------------------------------
    // Internal: Claim Engine
    // ----------------------------------------

    /// @notice Main claim processing loop - pays all due slots across both tracks
    function _drainAllPayable(address user) internal {
        User storage s = _u[user];
        if (s.activeTrack == Track.None) return;

        uint256 period = core.rewardPeriod();
        bool loopAgain = true;

        while (loopAgain) {
            loopAgain = false;

            // 1) VIP TRACK
            if (s.vipWin.open) {
                uint8 dueSlots = _dueSlots(s.vipWin.startAt, s.vipWin.claimsMade, period);
                if (dueSlots > 0) {
                    for (uint8 i = 0; i < dueSlots; i++) {
                        uint8 currentLevel = s.vipWin.level;
                        uint64 nextBoundary = s.vipWin.startAt + uint64(period) * (s.vipWin.claimsMade + 1);

                        // Pay one-time bonus on FIRST claim of this level
                        if (s.vipWin.claimsMade == 0 && !s.oneTimeClaimed[currentLevel]) {
                            s.oneTimeClaimed[currentLevel] = true;
                            uint256 bonusCents = _vipOneTimeCents[currentLevel];
                            core.creditVipCents(user, bonusCents, 1, true);
                            emit ClaimCredit(user, false, true, currentLevel, 1, bonusCents);
                        }

                        // Pay per-claim salary
                        uint256 salaryCents = _vipPerClaimCents[currentLevel];
                        core.creditVipCents(user, salaryCents, 1, false);
                        s.vipWin.claimsMade += 1;
                        emit ClaimCredit(user, false, false, currentLevel, s.vipWin.claimsMade, salaryCents);

                        // Check if user upgraded BY this boundary
                        bool upgraded = (s.currentLevel > currentLevel) &&
                                       (s.levelReachedAt[s.currentLevel] > 0) &&
                                       (s.levelReachedAt[s.currentLevel] <= nextBoundary);

                        if (upgraded) {
                            // Close current window, open new one at upgraded level
                            emit CloseVipWindow(user, currentLevel);
                            s.vipWin.open = false;
                            s.activeTrack = Track.None;

                            _openVipWindow(user, s.currentLevel, nextBoundary);
                            loopAgain = true;
                            break;
                        }

                        // Check if window complete (4 claims done)
                        if (s.vipWin.claimsMade >= 4) {
                            emit CloseVipWindow(user, currentLevel);
                            s.vipWin.open = false;
                            s.activeTrack = Track.None;

                            // If upgraded during window, open new VIP window
                            if (s.currentLevel > currentLevel) {
                                _openVipWindow(user, s.currentLevel, uint64(block.timestamp));
                                loopAgain = true;
                            } else {
                                // No upgrade - try Redeposit
                                uint8 redeLvl = _calcRedeLevelFor(user);
                                if (redeLvl > 0) {
                                    _openRedeWindow(user, redeLvl, uint64(block.timestamp));
                                    loopAgain = true;
                                }
                            }

                            s.redeDirectCount = 0;
                            s.redeTeamCount = 0;
                            break;
                        }
                    }
                    continue;
                }
            }

            // 2) REDEPOSIT TRACK
            if (s.redeWin.open) {
                uint8 dueSlots = _dueSlots(s.redeWin.startAt, s.redeWin.claimsMade, period);
                if (dueSlots > 0) {
                    for (uint8 i = 0; i < dueSlots; i++) {
                        uint8 currentLevel = s.vipWin.level;
                        uint64 nextBoundary = s.redeWin.startAt + uint64(period) * (s.redeWin.claimsMade + 1);

                        // Pay Redeposit salary (NO one-time bonus)
                        uint256 salaryCents = _vipPerClaimCents[s.redeWin.level];
                        core.creditVipCents(user, salaryCents, 1, false);
                        s.redeWin.claimsMade += 1;
                        emit ClaimCredit(user, true, false, s.redeWin.level, s.redeWin.claimsMade, salaryCents);

                        // Check if upgraded to VIP by this boundary
                        bool upgradedToVip = (s.currentLevel > currentLevel) &&
                                            (s.levelReachedAt[s.currentLevel] > 0) &&
                                            (s.levelReachedAt[s.currentLevel] <= nextBoundary);

                        if (upgradedToVip) {
                            // Close Redeposit, open VIP window
                            emit CloseRedeWindow(user, s.redeWin.level);
                            s.redeWin.open = false;
                            s.activeTrack = Track.None;

                            _openVipWindow(user, s.currentLevel, nextBoundary);
                            loopAgain = true;
                            break;
                        }

                        if(s.redeWin.claimsMade < 4) {
                            emit CloseRedeWindow(user, currentLevel);
                            s.redeWin.open = false;
                            s.activeTrack = Track.None;

                            uint8 redeLvl = _calcRedeLevelFor(user);
                            if (redeLvl > 0) {
                                _openRedeWindow(user, redeLvl, uint64(block.timestamp));
                                loopAgain = true;
                                s.redeDirectCount = 0;
                                s.redeTeamCount = 0;
                            }
                        }
                        // Check if Redeposit window complete
                        if (s.redeWin.claimsMade >= 4) {
                            emit CloseRedeWindow(user, currentLevel);
                            s.redeWin.open = false;
                            s.activeTrack = Track.None;

                            // If upgraded, open VIP; else re-evaluate Redeposit
                            if (s.currentLevel > currentLevel) {
                                _openVipWindow(user, s.currentLevel, uint64(block.timestamp));
                                loopAgain = true;
                            } else {
                                uint8 redeLvl = _calcRedeLevelFor(user);
                                if (redeLvl > 0) {
                                    _openRedeWindow(user, redeLvl, uint64(block.timestamp));
                                    loopAgain = true;
                                }
                            }

                            s.redeDirectCount = 0;
                            s.redeTeamCount = 0;
                            break;
                        }
                    }
                    continue;
                }
            }
        }
    }

    /// @notice Calculate how many claims are due based on time elapsed
    function _dueSlots(uint64 startAt, uint8 made, uint256 period) internal view returns (uint8) {
        if (startAt == 0 || made >= 4) return 0;
        if (block.timestamp < startAt) return 0;

        uint256 elapsed = (block.timestamp - startAt) / period;
        uint8 totalDue = uint8(elapsed);
        if (totalDue > 4) totalDue = 4;
        if (totalDue <= made) return 0;
        return totalDue - made;
    }

    // ----------------------------------------
    // Internal: Level Calculation & Management
    // ----------------------------------------

    /// @notice Calculate current VIP level based on fresh business metrics
    function _calcLevel(address user) internal view returns (uint8) {
        User storage s = _u[user];

        for (uint8 L = 7; L >= 1; L--) {
            if (
                s.selfBaseCents >= _vipSelfCents[L] &&
                s.directsFirst >= _vipDirectsMin[L] &&
                s.directsVip1 >= _vipDirectsV1[L] &&
                s.teamFirst >= _vipTeamMin[L]
            ) {
                return L;
            }
            if (L == 1) break; // Prevent underflow
        }
        return 0;
    }

    /// @notice Update user's level and handle VIP1 propagation
    function _updateLevel(address user) internal {
        User storage s = _u[user];
        uint8 newLevel = _calcLevel(user);

        if (newLevel > s.currentLevel) {
            uint8 oldLevel = s.currentLevel;
            s.currentLevel = newLevel;

            // Record timestamp when this level was first reached
            if (s.levelReachedAt[newLevel] == 0) {
                s.levelReachedAt[newLevel] = uint64(block.timestamp);
            }

            emit LevelUp(user, newLevel, uint64(block.timestamp));

            // If just reached VIP1, notify parent
            if (newLevel >= 1 && oldLevel == 0) {
                address parent = core.referrerOf(user);
                if (parent != address(0)) {
                    _u[parent].directsVip1 += 1;
                    core.addDirectVip1(user, parent);
                    _updateLevel(parent); // Parent might level up too
                }
            }

            // If no window open and user qualified for VIP, open VIP window
            if (s.activeTrack == Track.None && newLevel >= 1) {
                _openVipWindow(user, newLevel, uint64(block.timestamp));
            }
        }
    }

    /// @notice Try to open a track for upline during a redeposit event
    /// @param upline The upline address to check/open track for
    /// @param redepositor The address making the redeposit (used to determine qualification for Rede level 1)
    /// @param isDirect Whether redepositor is a direct downline
    function _tryOpenTrackForRedeposit(address upline, address redepositor, bool isDirect) internal {
        User storage s = _u[upline];

        // Already has active track, nothing to do
        if (s.activeTrack != Track.None) return;

        // First priority: VIP (fresh business)
        uint8 vipLevel = _calcLevel(upline);
        if (vipLevel > s.vipWin.level) {
            _openVipWindow(upline, vipLevel, uint64(block.timestamp));
            return;
        }

        uint8 redeLevel = _calcRedeLevelFor(upline);
        // Open Redeposit window at level 1 initially
        // The actual level will be calculated based on accumulated counters
        if(redeLevel >= 1) _openRedeWindow(upline, redeLevel, uint64(block.timestamp));
    }

    /// @notice Calculate Redeposit level from user's accumulated redeposit counters
    function _calcRedeLevelFor(address user) internal view returns (uint8) {
        User storage s = _u[user];

        for (uint8 L = 7; L >= 1; L--) {
            if (
                s.selfBaseCents >= _vipSelfCents[L] &&
//                s.redeDirectCount >= _vipDirectsMin[L] &&
                L <= s.currentLevel &&
                // Ignore directsVip1 requirement for Redeposit
                s.redeTeamCount >= _vipTeamMin[L]
            ) {
                return L;
            }
            if (L == 1) break;
        }
        return 0;
    }

    // ----------------------------------------
    // Internal: Window Management
    // ----------------------------------------

    function _openVipWindow(address user, uint8 level, uint64 startAt) internal {
        User storage s = _u[user];
        s.activeTrack = Track.Vip;
        s.vipWin.open = true;
        s.vipWin.level = level;
        s.vipWin.startAt = startAt;
        s.vipWin.claimsMade = 0;

        // Reset user-level rede counters (new cycle starts)
        s.redeDirectCount = 0;
        s.redeTeamCount = 0;
        s.redeCounterResetAt = startAt;

        emit OpenVipWindow(user, level, startAt);
    }

    function _openRedeWindow(address user, uint8 level, uint64 startAt) internal {
        User storage s = _u[user];
        s.activeTrack = Track.Rede;
        s.redeWin.open = true;
        s.redeWin.level = level;
        s.redeWin.startAt = startAt;
        s.redeWin.claimsMade = 0;

        // Reset user-level rede counters (new cycle starts)
        s.redeDirectCount = 0;
        s.redeTeamCount = 0;
        s.redeCounterResetAt = startAt;

        // No counter resets - rede counters continue accumulating at user level
        emit OpenRedeWindow(user, level, startAt);
    }

    // ----------------------------------------
    // Internal: Helpers
    // ----------------------------------------

    function _winKey(address upline, uint64 startAt) internal pure returns (bytes32) {
        return keccak256(abi.encode(upline, startAt));
    }

    function _redeKey(address user, uint64 resetAt) internal pure returns (bytes32) {
        return keccak256(abi.encode(user, resetAt));
    }

    function _isAllowedRede(uint256 cents) internal view returns (bool) {
        for (uint256 i = 0; i < _redeAllowed.length; i++) {
            if (_redeAllowed[i] == cents) return true;
        }
        return false;
    }

    // ----------------------------------------
    // Preview Claimable (View Function)
    // ----------------------------------------

    /// @notice Simulate claim logic without modifying state
    function _previewClaimable(address user)
        internal
        view
        returns (uint256 vipCents, uint256 redeCents)
    {
        User storage s = _u[user];
        if (s.activeTrack == Track.None) return (0, 0);

        uint256 period = core.rewardPeriod();

        // Simulate VIP claims
        if (s.vipWin.open) {
            uint8 dueVip = _dueSlots(s.vipWin.startAt, s.vipWin.claimsMade, period);
            uint8 level = s.vipWin.level;

            for (uint8 i = 0; i < dueVip; i++) {
                // Add one-time if first claim and not claimed
                if (s.vipWin.claimsMade + i == 0 && !s.oneTimeClaimed[level]) {
                    vipCents += _vipOneTimeCents[level];
                }
                vipCents += _vipPerClaimCents[level];
            }
        }

        // Simulate Redeposit claims
        if (s.redeWin.open) {
            uint8 dueRede = _dueSlots(s.redeWin.startAt, s.redeWin.claimsMade, period);
            uint8 level = s.redeWin.level;
            redeCents = _vipPerClaimCents[level] * dueRede;
        }

        return (vipCents, redeCents);
    }

    // ----------------------------------------
    // View Structs (for getUserStateView)
    // ----------------------------------------

    struct WindowView {
        bool   open;
        uint8  level;
        uint8  claimsMade;
        uint64 startAt;
        uint64 nextAt;
        uint16 redeDirectCount;
        uint32 redeTeamCount;
    }

    struct UserStateView {
        uint8   currentLevel;
        uint256 selfBaseCents;
        uint16  directsFirst;
        uint16  directsVip1;
        uint32  teamFirst;
        uint64  lastDepositAt;
        uint64[7] levelReachedAt;   // VIP 1-7 timestamps
        bool[7]   oneTimeClaimed;   // VIP 1-7 one-time claimed
        WindowView vip;
        WindowView rede;
    }
}
