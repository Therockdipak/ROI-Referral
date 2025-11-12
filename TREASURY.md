# Treasury Contract

A flexible treasury contract that distributes ERC20 tokens and native currency (BNB/ETH) to multiple beneficiaries based on predefined percentage splits.

## Features

- **Owner-controlled beneficiary management**: Add, remove, or update beneficiaries
- **Flexible percentage splits**: Configure distribution percentages in basis points (1% = 100, 100% = 10000)
- **Public distribution**: Anyone can trigger the distribution
- **Multi-token support**: Works with any ERC20 token
- **Native currency support**: Can also distribute BNB/ETH
- **No minimum value**: Distributions work with any amount (no minimum threshold)
- **Gas efficient**: Optimized for low gas costs

## Contract Address

Currently configured with three beneficiaries:
- **40%**: `0x6f57F56E00385bCa151E2986A4a3465666551ac2`
- **20%**: `0x68A29BDeb47E2d6EfB75D27BF6DEbDBC55AEfe15`
- **40%**: `0xCDcd6dA283D82dbB2d439FF3539d52c3A2a87F0F`

## Deployment

### Local Network (Anvil)

```bash
# Start Anvil in a separate terminal
npm run anvil

# Deploy Treasury
npx hardhat ignition deploy ignition/modules/Treasury.ts --network anvil
```

### BSC Testnet (Chapel)

```bash
npx hardhat ignition deploy ignition/modules/Treasury.ts --network chaple
```

### BSC Mainnet

```bash
npx hardhat ignition deploy ignition/modules/Treasury.ts --network bsc
```

## Usage

### For Contract Owner

#### Add a Beneficiary

```solidity
// Add beneficiary with 25% (2500 basis points)
treasury.addBeneficiary(0x123..., 2500);
```

#### Update a Beneficiary

```solidity
// Update existing beneficiary to 30%
treasury.addBeneficiary(0x123..., 3000);
```

#### Remove a Beneficiary

```solidity
treasury.removeBeneficiary(0x123...);
```

### For Anyone

#### Distribute ERC20 Tokens

```solidity
// Anyone can trigger distribution
treasury.distribute(tokenAddress);
```

#### Distribute Native Currency (BNB/ETH)

```solidity
treasury.distributeNative();
```

## How It Works

1. **Setup**: Owner adds beneficiaries with their percentage splits
2. **Funding**: Tokens or native currency are sent to the treasury contract
3. **Distribution**: Anyone calls `distribute(tokenAddress)` or `distributeNative()`
4. **Result**: Tokens/currency are automatically distributed to beneficiaries according to their splits

## Example Workflow

```javascript
const treasury = await ethers.getContractAt("Treasury", treasuryAddress);

// 1. Owner sets up beneficiaries (40%, 20%, 40%)
await treasury.addBeneficiary("0x6f57F56E00385bCa151E2986A4a3465666551ac2", 4000);
await treasury.addBeneficiary("0x68A29BDeb47E2d6EfB75D27BF6DEbDBC55AEfe15", 2000);
await treasury.addBeneficiary("0xCDcd6dA283D82dbB2d439FF3539d52c3A2a87F0F", 4000);

// 2. Send tokens to treasury (from any address)
const token = await ethers.getContractAt("IERC20", tokenAddress);
await token.transfer(treasuryAddress, ethers.parseEther("10000"));

// 3. Anyone can trigger distribution
await treasury.distribute(tokenAddress);

// Result:
// - 0x6f57...1ac2 receives 4,000 tokens (40%)
// - 0x68A2...e15 receives 2,000 tokens (20%)
// - 0xCDcd...F0F receives 4,000 tokens (40%)
```

## Testing

Run the comprehensive test suite:

```bash
npx hardhat test test/Treasury.spec.ts
```

Tests cover:
- Deployment
- Adding/updating/removing beneficiaries
- Access control (owner-only functions)
- Token distribution with various amounts
- Native currency distribution
- Edge cases and error handling

## Security Features

- **Ownable**: Only the owner can manage beneficiaries
- **SafeERC20**: Uses OpenZeppelin's SafeERC20 for secure token transfers
- **Input validation**: Validates percentages and addresses
- **No reentrancy**: Simple, straightforward distribution logic

## Gas Costs

Average gas costs (optimized with 4000 runs):
- **addBeneficiary**: ~82,000 gas
- **distribute**: ~110,000 gas (for 3 beneficiaries)
- **distributeNative**: ~68,000 gas (for 3 beneficiaries)
- **removeBeneficiary**: ~44,000 gas

## Contract ABI

After deployment, the ABI can be found at:
```
abi/contracts/Treasury.sol/Treasury.json
```

## Notes

- Percentages must be in basis points (1% = 100, 100% = 10000)
- Distribution percentages don't need to equal 100% - they can be any valid percentages
- There's no minimum distribution amount
- Rounding is done via integer division, any dust remains in the contract
- Anyone can call the distribution functions (public goods distribution)

## Support

For issues or questions, please refer to the main project documentation or create an issue in the repository.