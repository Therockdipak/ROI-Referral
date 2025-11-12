# AMZ Token Contract - Complete Feature List

## 💰 Core Investment System

### Deposit Plans
- **7 Fixed Base Plans**: $100, $200, $400, $800, $1,600, $3,200, $6,400
- **Base Deposit Fee**: Plan amount + $10 processing fee
- **Phase Deposits**: Half (50% of base) and Quarter (25% of base) - exact amounts only, no fee
- **Upgrade Allowed**: Can upgrade to higher base plan anytime (resets all progress)
- **Downgrade Blocked**: Cannot deposit lower base amount than current

### Three-Phase System
1. **Base Phase (100%)**: Primary investment amount
2. **Half Phase (50%)**: Second phase deposit at half the base amount
3. **Quarter Phase (25%)**: Third phase deposit at quarter of base amount
- Phases must be completed sequentially
- Each phase operates independently after activation

### Rewards & Claims
- **Reward Rate**: 12.5% of deposit amount per claim
- **Claims Per Cycle**: 4 claims per phase cycle
- **Total Per Cycle**: 50% return (4 × 12.5%)
- **Cycles Per Phase**: Maximum 3 cycles per phase
- **Total Possible Claims**: 12 claims per phase (3 cycles × 4 claims)
- **Claim Schedule**: Fixed 10-day intervals (Day 10, 20, 30, 40)
- **Claim Fee**: 5% burned on staking rewards
- **Late Claims**: Can claim multiple periods at once if overdue
- **Fixed Schedule**: Late claims don't delay future claim times

---

## ⏰ Timing & Scheduling

### Deposit Timing
- **Base Deposit**: Allowed anytime (resets all cycles)
- **Half/Quarter Deposit**: Allowed from Day 30 onwards (after 3rd claim time)
- **Early Deposit Window**: Can deposit starting at Day 30 of current cycle
- **Early Deposit Activation**: Queued deposits activate automatically on 4th claim
- **Late Deposit**: If deposited after 40 days, new cycle anchors to current time

### Claim Timing
- **Fixed Schedule**: Claims available at exact 10-day intervals
- **Claim 1**: Day 10
- **Claim 2**: Day 20
- **Claim 3**: Day 30
- **Claim 4**: Day 40
- **Schedule Persistence**: Times don't change even if user claims late
- **Batch Claims**: Can claim multiple periods if several are overdue

### Cycle Progression
- Each phase supports 3 complete cycles (12 total claims)
- When a new phase activates, previous phases gain an additional cycle
- Cycles continue until all 3 cycles exhausted per phase
- User becomes "expired" if no deposit made after cycles exhaust

---

## 🤝 Referral System

### Referral Structure
- **3 Levels Deep**: Direct (L1), Second Level (L2), Third Level (L3)
- **L1 Reward**: 5% of base deposit
- **L2 Reward**: 2% of base deposit
- **L3 Reward**: 2% of base deposit
- **Total Possible**: 9% referral rewards on each base deposit

### Referral Rules
- Only paid on **base deposits** (not on half/quarter deposits)
- Paid only on **first deposit** per user
- Credited in **USD cents**, withdrawable as USDT
- Referrer must have **active (non-expired) deposit**
- Referrer account must be set before first deposit (permanent)
- Cannot change referrer after it's set

### Deep Referral Unlock (L2 & L3)
- **Requirement**: 7 direct referrals within 10 days of first deposit
- **Once Unlocked**: Permanent access to L2 and L3 rewards
- **Before Unlock**: Only receives L1 (direct) rewards
- **Purpose**: Encourages team building early

### Team Tracking
- **Direct Referrals**: Count of immediate referrals
- **Total Team**: Count of all downline members (all depths)
- **Team Deposits**: Sum of all direct referrals' deposits
- **VIP1 Directs**: Count of direct referrals who achieved VIP1
- **Max Depth Tracked**: 20 levels for team propagation

---

## 🏆 VIP & Redeposit Salary System

### Overview
The VIP system operates on **two separate tracks**: VIP Salary (for fresh business) and Redeposit Salary (for existing users' redeposits). **Only ONE track can be active at a time**, with VIP having priority over Redeposit.

### Core Principles
1. **User Eligibility**: User must have an **active (non-expired) deposit** to earn VIP/Redeposit rewards
2. **Track Priority**: VIP salary always takes precedence over Redeposit salary
3. **Window System**: 4 claims per window, 1 claim per reward period (e.g., 10 days)
4. **Upgrade Behavior**: Any upgrade during VIP or Redeposit triggers immediate payout of pending claims and starts new level
5. **One-Time Bonus**: First claim at each VIP level includes a one-time bonus (only for VIP, not Redeposit)

---

### 🎯 VIP Salary (Fresh Business Track)

#### VIP Levels & Requirements
| Level | Self Investment | Min Directs | Min VIP1 Directs | Min Team | Per-Claim Salary | One-Time Bonus |
|-------|----------------|-------------|------------------|----------|------------------|----------------|
| VIP 1 | $100           | 1           | 0                | 0        | $15.00           | $7.00          |
| VIP 2 | $200           | 0           | 1                | 2        | $50.00           | $90.00         |
| VIP 3 | $400           | 0           | 2                | 3        | $150.00          | $180.00        |
| VIP 4 | $800           | 0           | 3                | 4        | $400.00          | $402.00        |
| VIP 5 | $1,600         | 0           | 4                | 5        | $800.00          | $900.00        |
| VIP 6 | $3,200         | 0           | 5                | 6        | $1,600.00        | $1,501.00      |
| VIP 7 | $6,400         | 0           | 6                | 7        | $3,300.00        | $2,500.00      |

#### VIP Eligibility
- **Self Investment**: User's own base deposit amount (first deposit only)
- **Direct Referrals**: Count of immediate referrals who made their first deposit
- **VIP1 Directs**: Direct referrals who achieved at least VIP 1 level
- **Team Size**: Total downline members (all depths, max 20 levels deep)
- **Fresh Business Only**: Only counts FIRST deposits, not redeposits

#### VIP Window Mechanics
1. **Window Opens**: When user first reaches VIP level (after first deposit + period)
2. **4 Claims**: User can make 4 claims, one per reward period (10 days each)
3. **First Claim Bonus**: Includes one-time bonus + per-claim salary
4. **Subsequent Claims**: Only per-claim salary (3 more claims)
5. **Upgrade During Window**: If user upgrades mid-window:
   - Immediately pay all pending claims at old level
   - Start new window at new level with new one-time bonus
6. **Window Closes**: After 4th claim, transitions to Redeposit (if no upgrade) or new VIP window (if upgraded)

---

### 💰 Redeposit Salary Track

#### Redeposit Mechanics
- **Eligible Users**: Only existing users who made a base redeposit (same 7 plan amounts)
- **Allowed Plans**: $100, $200, $400, $800, $1,600, $3,200, $6,400
- **Separate Counters**: Redeposit tracks its own direct/team metrics
- **No One-Time Bonus**: Only per-claim salary (no one-time bonus like VIP)
- **Same Level Table**: Uses same level requirements as VIP but with redeposit counters

#### When Redeposit Starts
1. User completes 4 VIP claims in a window
2. User did NOT upgrade during those 4 VIP claims
3. Redeposit level is calculated based on redeposit metrics collected during VIP window
4. If redeposit level > 0, Redeposit window opens immediately

#### Redeposit to VIP Transition
- **Upgrade Triggers VIP**: If user upgrades (fresh business) during Redeposit window:
  1. Pay all pending Redeposit claims immediately
  2. Close Redeposit window
  3. Open VIP window at new level starting immediately
  4. Next claim includes VIP one-time bonus

---

### 🔄 Claim Mechanics

#### Timing & Schedule
- **Claim Interval**: 1 claim per reward period (10 days on production, 10 minutes on testnet)
- **Window Duration**: 4 periods = 40 days (production) or 40 minutes (testnet)
- **Late Claims**: If user doesn't claim, system auto-pays after >=4 periods when claim() is called
- **Multi-Period Claims**: User can claim multiple periods at once if overdue

#### Claim Distribution Example
**Scenario**: User becomes VIP 2 on day 0, VIP 3 on day 25, claims on day 50

**Claims Breakdown**:
1. **Claim 1** (day 10): VIP 2 → $90 (one-time) + $50 (per-claim) = $140
2. **Claim 2** (day 20): VIP 2 → $50 (per-claim)
3. **Claim 3** (day 30): VIP 2 → $50 (per-claim) - *User upgrades to VIP 3 on day 25*
4. **When claiming on day 50**:
   - Pay claim 3 at VIP 2 level: $50
   - Close VIP 2 window
   - Open VIP 3 window at day 30
   - Pay claim 1 of VIP 3 (day 30): $180 (one-time) + $150 (per-claim) = $330
   - Pay claim 2 of VIP 3 (day 40): $150 (per-claim)
   - Total: $50 + $330 + $150 = $530

**Total Claims**: 3 claims at VIP 2 + 2 claims at VIP 3 (one-time bonus for VIP 3 already paid)

---

### 📊 Upgrade Behavior

#### Mid-Window Upgrade
When user upgrades from VIP X to VIP Y mid-window:

1. **Calculate Pending Claims**: Count all due slots at old level
2. **Pay Old Level**: Credit all pending claims at VIP X rate
3. **Close Old Window**: Mark VIP X window as complete
4. **Open New Window**: Start VIP Y window at current claim boundary
5. **Reset Claims**: New window starts at claim 0/4
6. **One-Time Bonus**: Next claim includes VIP Y one-time bonus

#### Upgrade Detection
- Upgrades detected at **claim boundaries** (when user reaches next claim time)
- System checks if user's level changed between last claim and current boundary
- If upgraded, triggers window transition automatically

---

### 🚫 Expired User Handling

#### Expiration Rules
- User is considered **expired** if their deposit has exhausted all cycles
- Expired users **cannot earn** VIP or Redeposit rewards
- Must make a new base deposit to reactivate

#### Claim Validation
- Before processing claim, system checks: `depositAt + (maxPayout * period) > currentTime`
- If check fails: `"Please activate your account first"`
- Prevents expired users from claiming VIP/Redeposit rewards

---

### 📈 Team Propagation

#### Depth Limits
- **MAX_UPLINE_DEPTH**: 20 levels
- Team count increments propagate up to 20 levels maximum
- Beyond 20 levels, team members are not counted for ancestors

#### Fresh Business Propagation
On first deposit:
1. **Parent (Direct)**: `directsFirst++`
2. **Parent → 20th Ancestor**: `teamFirst++` for each level
3. **All Uplines**: Check if new metrics qualify them for higher VIP level

#### Redeposit Propagation
On redeposit (existing user, allowed plan):
1. **Parent**: `redeDirectCount++` (in active VIP/Rede window)
2. **Parent → 20th Ancestor**: `redeTeamCount++` (in active window)
3. **Uniqueness**: Each redepositor counted only once per window per upline

---

### 🔍 View Functions

#### For Users
- `getVipEligibility(user)`: Returns fresh business metrics (self, directs, dirVip1, team, lastDepositAt)
- `getVipEligibilityRede(user, from, to)`: Returns redeposit window metrics (directs, team)
- `getVipProgress(user)`: Returns VIP window state (level, claims made, next claim time, is open)
- `getRedeProgress(user)`: Returns Redeposit window state
- `getUserStateView(user)`: Complete state including all history and windows
- `getClaimableCents(user)`: Preview how much VIP and Redeposit salary is claimable right now

#### For UI/Config
- `getLevelConfig(level)`: Get requirements and rewards for specific VIP level
- `getAllLevelTables()`: Get all VIP level tables and configurations
- `currentTrack(user)`: Returns 0 (none), 1 (VIP), or 2 (Redeposit)
- `previewRedeLevel(user)`: Calculate what Redeposit level user would qualify for

---

### ⚙️ Integration with Main Contract

#### Module Architecture
- **Separate Contract**: VIPModule is a standalone contract
- **One-Time Setup**: Main contract sets VIP module address once at deployment
- **Callbacks**: Main contract notifies VIP module on deposits
  - `onFirstDeposit(user, planCents, phase)`: Called for first-time deposits
  - `onRedeDeposit(user, planCents, phase)`: Called for redeposits
- **Credit Back**: VIP module credits rewards via `core.creditVipCents(user, cents, periods, oneTime)`

#### Deposit Flow
1. User deposits in main contract (AMZToken)
2. Main contract determines if first deposit or redeposit
3. Calls appropriate VIP module hook
4. VIP module updates metrics and checks for level upgrades
5. VIP module may open windows if user qualifies

#### Claim Flow
1. User calls `claim()` on VIP module
2. VIP module validates user is not expired
3. VIP module calculates all due claims across VIP and Redeposit tracks
4. VIP module credits rewards back to main contract
5. Rewards added to user's withdrawable balance (same as referral rewards)

---

### 🎯 Key Differences: VIP vs Redeposit

| Aspect | VIP Salary | Redeposit Salary |
|--------|------------|------------------|
| **Counts** | First deposits only | Base redeposits only |
| **One-Time Bonus** | ✅ Yes (on first claim per level) | ❌ No |
| **Priority** | Higher (starts first if qualified) | Lower (only after VIP window) |
| **Metrics** | `directsFirst`, `directsVip1`, `teamFirst` | `redeDirectCount`, `redeTeamCount` |
| **Window Start** | On reaching VIP level | After 4 VIP claims (no upgrade) |
| **Upgrade Effect** | Starts new VIP window | Closes Rede, opens VIP window |

---

### 💡 Example User Journey

#### Scenario: User builds team over time
**Day 0**: User deposits $100, becomes VIP 1
- Opens VIP 1 window, first claim due day 10

**Day 10**: Claims VIP 1 slot 1 → $7 (bonus) + $15 (salary) = $22

**Day 15**: 2 direct referrals make first deposits → User becomes VIP 2
- VIP 2 requirements met (1 VIP1 direct + 2 team members)

**Day 20**: Claims trigger upgrade detection
- Pays VIP 1 slot 2: $15
- Closes VIP 1 window  (1 claim paid, 2 remaining forfeited)
- Opens VIP 2 window at day 20
- Pays VIP 2 slot 1: $90 (bonus) + $50 (salary) = $140
- Total paid: $15 + $140 = $155

**Day 30**: Claims VIP 2 slot 2 → $50

**Day 40**: Claims VIP 2 slot 3 → $50

**Day 50**: Claims VIP 2 slot 4 → $50
- VIP 2 window closes (4 claims complete)
- No upgrade occurred → Transition to Redeposit
- Calculate Redeposit level from metrics during VIP 2 window

**Day 51**: Downline member redeposits $200 (counts for parent's redeposit metrics)

**Day 60**: Claims Redeposit slot 1 → $50 (no bonus, same level as VIP 2)

**Summary**: User earned $22 (VIP 1) + $345 (VIP 2) + $50 (Redeposit) = $417 total

---

## 💵 Token Economics

### Token Price Mechanism
- **Dynamic Pricing**: Price = Total USDT in contract ÷ Total token supply
- **Price Updates**: Recalculates on every transaction
- **Starting Price**: $0.10 per token (1e18 wei representation)
- **Price Unit**: USD cents per token (18 decimals)

### Token Minting
- **On Deposit**: Mints tokens worth 80% of deposit value, (including the 10$ fees)
- **Distribution**: 90% to contract, 10% to treasury
- **Example**: $110 deposit → $88 worth of tokens → 90% contract, 10% treasury
- **Minting**: On phase (half/quarter) deposits, minting follows same rules

### Token Supply Management
- Tokens minted on deposits
- Tokens burned on referral withdrawals
- Tokens burned on sell transactions
- Tokens burned on claim fees (5%)
- Supply adjusts dynamically affecting price

---

## 💸 Withdrawals & Selling

### Referral Withdrawal
- **Minimum**: $10 per withdrawal
- **Frequency**: Once per 24 hours
- **Fee**: 20% deducted
- **Cap**: If balance > base deposit, can only withdraw 50%
- **Payout**: Receives USDT directly
- **Token Handling**: Burns equivalent token amount from contract
- **Requirement**: Must have non-expired deposit

### Token Selling
- **Fee**: 20% deducted from tokens sold
- **Admin Fee**: Additional 5% goes to treasury
- **Net to User**: Effectively 75% of value (100% - 20% - 5%)
- **Payout**: Receives USDT based on current token price
- **Token Handling**: Burns user's tokens completely
- **Price Update**: Recalculates price after sale

### Withdrawal Tracking
- Total amount withdrawn (USD cents)
- Total tokens withdrawn/burned
- Complete withdrawal history with timestamps
- Separate tracking for referral and VIP withdrawals

---

## 🔒 Security & Restrictions

### User Protection
- **Non-Reentrant**: All state-changing functions protected
- **Referrer Validation**: Must be active user before setting
- **One-Time Referrer**: Cannot change after initial set
- **Deposit Validation**: Only allowed plan amounts accepted
- **Timing Enforcement**: Phase deposits blocked until eligible
- **Expired Status**: Blocks referral earnings if deposit expires

### Contract Safety
- **Immutable USDT**: Token address set at deployment
- **Treasury Lock**: Treasury address set at deployment
- **VIP Module**: Can only be set once
- **Math Safety**: Uses OpenZeppelin SafeMath operations
- **Overflow Protection**: Uint256 for all monetary values

---

## 📊 Data & History Tracking

### User Information
- Plan status and base amount
- Current phase (0=base, 1=half, 2=quarter)
- All tranche details (amounts, cycles, claims)
- Last deposit and claim timestamps
- Expired status
- Total deposits and rewards earned

### Transaction History
- **Deposit History**: Amount, price, timestamp for each deposit
- **Claim History**: Amount, net/fee tokens, periods, price, timestamp
- **Referral Claims**: Amount, price, timestamp, level (L1/L2/L3)
- **VIP Claims**: Amount, periods, price, timestamp, one-time flag
- **Withdrawals**: Amount, net/fee, price, timestamp
- **Sells**: Amount, net/fee, price, timestamp

### Pagination Support
- All history arrays support paginated retrieval
- Start index and count parameters
- Prevents gas limits on large histories
- Individual length functions for each history type

---

## 🔍 View Functions (Read-Only)

### User Queries
- Get complete user information
- Get specific tranche details with debug info
- Check pending rewards for each phase
- Calculate total pending across all phases
- Check deposit eligibility timing
- View referral statistics
- View withdrawal balances
- Check VIP eligibility data

### System Queries
- Current block timestamp
- Token price (cents per token)
- Reward period duration
- Maximum payouts per cycle
- Check if plan amount is valid
- Get user's referrer address
- Check if claims are blocked
- Get deep referral unlock status

### History Queries
- Get deposit history (paginated)
- Get claim history (paginated)
- Get referral claim history (paginated)
- Get VIP claim history (paginated)
- Get withdrawal history (paginated)
- Get sell history (paginated)
- Get length of each history array

---

## ⚙️ Administrative Functions

### Contract Configuration
- **Set VIP Module**: One-time setting of VIP module address
- **Treasury**: Set at deployment, receives 10% of minted tokens
- **USDT Token**: Set at deployment, used for all deposits/withdrawals
- **Reward Period**: Set at deployment (10 minutes testnet / 10 days production)

### No Admin Controls For:
- User balances (fully automated)
- Reward calculations (hard-coded)
- Fee percentages (hard-coded)
- Plan amounts (hard-coded)
- Price manipulation (algorithmic only)

---

## 📈 Complete User Journey Example

### New User Flow
1. **Day 0**: Deposit $100 Base + $10 fee
   - Receives ~$88 worth of tokens (90% to user, 10% treasury)
   - Referrer receives 5% ($5), L2 gets 2% ($2), L3 gets 2% ($2) if unlocked
   - Claim schedule set: Days 10, 20, 30, 40

2. **Day 10**: First claim available (12.5% = $12.50 in tokens, -5% fee)

3. **Day 20**: Second claim available

4. **Day 30**: Third claim available + Can deposit $50 Half

5. **Day 32**: User deposits $50 Half (early deposit, queued)

6. **Day 40**: Fourth claim available
   - Base cycle 1 completes
   - Half phase auto-activates with its own schedule
   - Base cycle 2 begins on deposit
   - Both deposits earn rewards simultaneously

7. **Day 70**: Can deposit $25 Quarter

8. **Day 80**: Half cycle 1 completes, Quarter activates
   - Now all 3 phases active
   - Earning from Base (cycle 3), Half (cycle 2), Quarter (cycle 1)

9. **Day 120**: Base exhausts (3 cycles × 4 claims = 12 total claims)
   - Must deposit new Base or upgrade to new base

### Referral Withdrawal Flow
1. Accumulate referral rewards from downline deposits
2. Wait 24 hours from last withdrawal
3. Withdraw minimum $10
4. Pay 20% fee
5. Receive USDT directly
6. If balance > base deposit, only 50% withdrawable per transaction

### Expiry & Renewal
1. User completes all cycles without depositing
2. Account marked as "expired"
3. Can no longer receive referral commissions
4. Must make new base deposit to reactivate
5. Renewal resets all cycles to 0

---

## 🎯 Key Metrics

- **Maximum Return Per Phase**: 150% (12.5% × 4 claims × 3 cycles)
- **Maximum Total Return**: 450% (if all 3 phases maxed: 150% × 3)
- **Minimum Investment**: $100 + $10 fee
- **Maximum Investment**: $6,400 + $10 fee
- **Claim Interval**: 10 days (production) / 10 minutes (testnet)
- **Cycle Duration**: 40 days (production) / 40 minutes (testnet)
- **Referral Payout**: Up to 9% per base deposit
- **Token Burn Rate**: 5% on claims, 20% on sells, 100% on withdrawals
- **Price Stability**: Backed by USDT reserves in contract

---

## Claim Cycles
- base deposit (4 claims)
- half deposit (4 base + 4 half)
- quarter deposit (4 base + 4 half + 4 quarter. total 12 claims of base, 8 of half and 4 of quarter)
- base redeposit/upgrade (4 base + 4 half + 4 quarter. total 4 claims of base, 12 of half and 8 of quarter) 
- half deposit (4 claims + 4 half + 4 quarter. total 8 claims of base, 4 of half and 12 of quarter) 
- quarter deposit (4 base + 4 half + 4 quarter. total 12 claims of base, 8 of half and 4 of quarter)
