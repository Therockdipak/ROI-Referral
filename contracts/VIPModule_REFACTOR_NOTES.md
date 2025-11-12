# VIPModule Refactoring - Rede Counter Tracking

## Problem
The original design stored `redeDirectCount` and `redeTeamCount` in the Window struct. This caused issues:
- Counters are lost when window closes but before new window opens
- Can't track redeposits that happen between windows
- Can't calculate Rede level when there's no active window

## Solution
Move rede counters to User struct:
- `user.redeDirectCount` - tracks unique direct redeposits since last VIP window opened
- `user.redeTeamCount` - tracks unique team redeposits since last VIP window opened
- `user.redeCounterResetAt` - timestamp when counters were last reset (when VIP window opened)

## Key Changes

###1. Data Model
- Remove `redeDirectCount` and `redeTeamCount` from Window struct
- Add to User struct instead
- Add `redeCounterResetAt` to track when to reset uniqueness

### 2. Counting Logic (`onRedeDeposit`)
- Count directly into `user.redeDirectCount` / `user.redeTeamCount`
- Use `redeCounterResetAt` as the uniqueness window key
- No longer need to check if window is open - counters always accumulate

### 3. VIP Window Opening (`_openVipWindow`)
- Reset rede counters to 0
- Set `redeCounterResetAt = block.timestamp`
- This starts a fresh rede accumulation cycle

### 4. Rede Level Calculation (`_calcRedeLevelFor`)
- Now takes `address user` only (no Window parameter)
- Uses `user.redeDirectCount` and `user.redeTeamCount`
- Can be called anytime, even when no window is open

### 5. View Functions
- `getUserStateView` - return user-level rede counters
- `getVipEligibilityRede` - return user-level rede counters

## Benefits
- Continuous tracking - no lost credits
- Simpler logic - no need to track which window has counters
- More flexible - can calculate Rede level at any time
- Consistent with VIP metrics (which also live at user level)