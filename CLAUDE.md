# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **Next.js 15 + Hardhat DeFi Protocol** that implements a multi-phase staking/rewards system with VIP levels, referral mechanics, and redeposit bonuses. The project combines:
- **Frontend**: Next.js 15 with RainbowKit, Wagmi, and Recharts
- **Smart Contracts**: Solidity 0.8.28 with Hardhat, deployed on BSC/BSC Testnet
- **Token**: AMZToken (ERC20) with USDT-based deposits

**📋 For detailed contract mechanics, see [CONTRACT_FEATURES.md](./CONTRACT_FEATURES.md)** - comprehensive documentation covering deposit plans, rewards, referral system, VIP mechanics, token economics, and complete user journey examples.

## Common Commands

### Development
```bash
# Start Next.js dev server (with Turbopack)
npm run dev

# Build production frontend
npm run build

# Start production server
npm start

# Lint code
npm run lint
```

### Blockchain/Smart Contracts
```bash
# Start local Anvil node
npm run anvil

# Compile Solidity contracts
npx hardhat compile

# Run all tests
npx hardhat test

# Run specific test file
npx hardhat test test/VIP.spec.ts

# Deploy to local network (anvil)
npx hardhat ignition deploy ignition/modules/Protocol.ts --network anvil

# Deploy to BSC testnet (Chapel)
npx hardhat ignition deploy ignition/modules/Protocol.ts --network chaple

# Verify contract on BSCScan
npx hardhat verify --network chaple <CONTRACT_ADDRESS> <CONSTRUCTOR_ARGS>

# Generate Wagmi hooks from ABIs
npx wagmi generate
```

## Architecture Overview

### Smart Contract Layer

**Core Contracts** (`contracts/`):
- **AMZToken.sol**: Main ERC20 token with staking mechanics
  - 3-phase tranche system (base/half/quarter) with 4 payouts each over 40 days
  - Multi-level referral rewards (direct 5%, L2 2%, L3 2%)
  - Early deposit windows (can deposit after 3rd claim in cycle)
  - Claim fees: 5% on staking, 20% on referral/sells
  - Price: USD cents per token (18 decimals)

- **VIPModule.sol**: Separate VIP salary & redeposit rewards
  - 7 VIP levels based on self-investment, direct referrals, and team size
  - 4 claims per window (every `rewardPeriod`, e.g., 10 days)
  - VIP salary: first deposits of downline (fresh business)
  - Redeposit salary: separate track for existing users' redeposits
  - Auto-payout for unclaimed rewards after 40 days

- **IAMZCore.sol**: Interface between AMZToken and VIPModule

**Deployment** (`ignition/modules/Protocol.ts`):
- Deploys AMZToken, VIPModule, and USDTMock (local only)
- Links VIPModule to AMZToken via `setVipModule()`
- Mints test USDT to hardhat accounts on local deployment

### Frontend Layer

**Blockchain Integration** (`src/blockchain/`):
- **contracts.ts**: Contract addresses per chain (hardhat:31337, bscTestnet:97, bsc:56)
- **generated.ts**: Wagmi-generated hooks from ABIs (auto-generated via `wagmi generate`)
- **wagmi.ts**: RainbowKit + Wagmi config (chains: bscTestnet, anvil)
- **Providers.tsx**: Wraps app with QueryClient, WagmiConfig, RainbowKit

**Main Context** (`src/contexts/ProtocolContext.tsx`):
- Central data provider using Wagmi's `useReadContracts` multicall
- Fetches all protocol state: balances, prices, user data, VIP info, referral stats
- Provides write actions: `deposit`, `claimAll`, `claimPhase`, `claimReferral`, `claimVIP`, `sell`, `setReferrer`
- Handles transaction flow: approval → tx → toast → refetch
- Implements loading states for all actions
- Computes derived data: `depositWindow`, `withdraw`, `claimVip`, formatted balances

**Screens** (`src/screens/`):
- Dashboard.tsx: Main staking interface
- Plans.tsx: Select deposit plan
- ReferEarn.tsx: Referral stats and withdrawal
- Sell.tsx: Token selling interface
- VIP.tsx: VIP level progression and salary claims

**Components** (`src/components/`):
- Chart.tsx, LiveDepositGraph.tsx: Recharts visualizations
- History.tsx: Transaction history table
- Countdown.tsx: Next claim timer
- StateCard.tsx, WithdrawStatsCard.tsx: Stat displays

### Key Data Flow

1. **User deposits USDT** → `approveUsdtIfNeeded()` → `deposit(cents, referrer)`
2. **Contract mints tokens** at `priceInCentsPerToken`, stores tranche data
3. **Every 10 days** (rewardPeriod), user can call `claimPhase(0|1|2)` or `claimAll()`
4. **VIP salary** accrues based on downline's first deposits; claim via `claimVIP()`
5. **Referral rewards** (5%/2%/2%) go to upline; claim via `claimReferral()`
6. **After 4 claims** (40 days), cycle ends; new deposit allowed in early window

### Configuration Files

- **hardhat.config.ts**: Solidity 0.8.28, optimizer runs=4000, viaIR, BSC/Chapel networks
- **wagmi.config.ts**: Generates hooks from Hardhat artifacts → `src/blockchain/generated.ts`
- **next.config.ts**: Next.js 15 config
- **tailwind.config.ts**: Tailwind v4 CSS

## Important Notes

### Contract Features Reference
See [CONTRACT_FEATURES.md](./CONTRACT_FEATURES.md) for complete details on:
- 7 fixed deposit plans ($100-$6,400) with 3-phase system (base/half/quarter)
- 12.5% per claim, 4 claims per cycle, max 3 cycles per phase (150% total per phase)
- Referral system: 5% L1, 2% L2, 2% L3 (requires 7 directs in 10 days to unlock L2/L3)
- VIP levels 1-7 with salary claims and redeposit rewards
- Token economics: dynamic pricing (USDT reserves ÷ token supply)
- Withdrawal/selling mechanics with fee structures (5% claim, 20% withdrawal/sell)
- Complete user journey examples and timing diagrams

### Contract Addresses
Update `src/blockchain/contracts.ts` after deploying to new chains. Addresses must match deployment output.

### Generated Code
After modifying Solidity contracts:
1. Compile: `npx hardhat compile`
2. Generate Wagmi hooks: `npx wagmi generate`
3. Do NOT manually edit `src/blockchain/generated.ts`

### Time Constants
Contracts use `DAY = 5 seconds` for testing. Change to `1 days` for production in AMZToken.sol:23.

### VIP Mechanics
- VIP levels require specific self-investment, direct referrals, and team size (see `VIPModule.sol` tables)
- VIP salary only counts "fresh business" (first deposits)
- Redeposit salary is separate track, starts after 4 VIP claims if no upgrade occurred
- Upgrading during redeposit window immediately switches back to VIP track

### Testing Strategy
Tests use Hardhat's time manipulation (`ethers.provider.send("evm_increaseTime", [time])`). Key test files:
- `test/VIP.spec.ts`: VIP level progression
- `test/claim.spec.ts`: Claim mechanics
- `test/earlyDepositAndLayering.test.ts`: Early deposit windows

### Deployment Networks
- **Local**: Anvil (chain 31337) - use `npm run anvil` + ignition deploy
- **Testnet**: BSC Chapel (chain 97) - requires `PRGS_PRIVATE_KEY` in Hardhat vars
- **Mainnet**: BSC (chain 56) - production deployment

### Frontend State Management
All blockchain state lives in `ProtocolContext`. Components consume via `useProtocol()` hook. Do NOT duplicate contract reads; extend the context if new data needed.

### Referral System
Default referrer: `0x4Ad03A48A12CD5B641E94dCCC62e9C9140A7F07A`. Referrer extracted from `?ref_id=<address>` query param on first deposit, stored permanently in contract.