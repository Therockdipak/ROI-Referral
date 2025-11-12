// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title Treasury
 * @notice A treasury contract that distributes ERC20 tokens to multiple beneficiaries
 * based on predefined percentage splits. Anyone can trigger the distribution.
 */
contract Treasury is Ownable {
    using SafeERC20 for IERC20;

    struct Beneficiary {
        address wallet;
        uint256 percentage; // Basis points (1% = 100, 100% = 10000)
    }

    Beneficiary[] public beneficiaries;

    event BeneficiaryAdded(address indexed wallet, uint256 percentage);
    event BeneficiaryRemoved(address indexed wallet);
    event BeneficiaryUpdated(address indexed wallet, uint256 newPercentage);
    event TokensDistributed(address indexed token, uint256 totalAmount);

    error InvalidPercentage();
    error BeneficiaryNotFound();
    error TotalPercentageExceeds100();
    error NoBalance();

    constructor(address initialOwner) Ownable(initialOwner) {}

    /**
     * @notice Add a new beneficiary with a percentage split
     * @param wallet The beneficiary's wallet address
     * @param percentage The percentage in basis points (1% = 100, 100% = 10000)
     */
    function addBeneficiary(address wallet, uint256 percentage) external onlyOwner {
        if (wallet == address(0)) revert InvalidPercentage();
        if (percentage == 0 || percentage > 10000) revert InvalidPercentage();

        // Check if beneficiary already exists
        for (uint256 i = 0; i < beneficiaries.length; i++) {
            if (beneficiaries[i].wallet == wallet) {
                // Update existing beneficiary
                beneficiaries[i].percentage = percentage;
                emit BeneficiaryUpdated(wallet, percentage);
                return;
            }
        }

        // Add new beneficiary
        beneficiaries.push(Beneficiary({wallet: wallet, percentage: percentage}));
        emit BeneficiaryAdded(wallet, percentage);
    }

    /**
     * @notice Remove a beneficiary
     * @param wallet The beneficiary's wallet address to remove
     */
    function removeBeneficiary(address wallet) external onlyOwner {
        for (uint256 i = 0; i < beneficiaries.length; i++) {
            if (beneficiaries[i].wallet == wallet) {
                // Move the last element to the position being deleted
                beneficiaries[i] = beneficiaries[beneficiaries.length - 1];
                beneficiaries.pop();
                emit BeneficiaryRemoved(wallet);
                return;
            }
        }
        revert BeneficiaryNotFound();
    }

    /**
     * @notice Distribute tokens to all beneficiaries according to their splits
     * @param token The ERC20 token address to distribute
     */
    function distribute(address token) external {
        IERC20 tokenContract = IERC20(token);
        uint256 balance = tokenContract.balanceOf(address(this));

        if (balance == 0) revert NoBalance();

        uint256 distributed = 0;

        for (uint256 i = 0; i < beneficiaries.length; i++) {
            uint256 amount = (balance * beneficiaries[i].percentage) / 10000;

            if (amount > 0) {
                tokenContract.safeTransfer(beneficiaries[i].wallet, amount);
                distributed += amount;
            }
        }

        emit TokensDistributed(token, distributed);
    }

    /**
     * @notice Distribute native currency (BNB/ETH) to all beneficiaries
     */
    function distributeNative() external {
        uint256 balance = address(this).balance;
        if (balance == 0) revert NoBalance();

        uint256 distributed = 0;

        for (uint256 i = 0; i < beneficiaries.length; i++) {
            uint256 amount = (balance * beneficiaries[i].percentage) / 10000;

            if (amount > 0) {
                (bool success, ) = beneficiaries[i].wallet.call{value: amount}("");
                require(success, "Native transfer failed");
                distributed += amount;
            }
        }

        emit TokensDistributed(address(0), distributed);
    }

    /**
     * @notice Get all beneficiaries
     * @return An array of all beneficiaries
     */
    function getBeneficiaries() external view returns (Beneficiary[] memory) {
        return beneficiaries;
    }

    /**
     * @notice Get the total number of beneficiaries
     */
    function getBeneficiaryCount() external view returns (uint256) {
        return beneficiaries.length;
    }

    /**
     * @notice Internal function to validate that total percentages equal 10000 (100%)
     */
    function _validateTotalPercentage() internal view {
        uint256 total = 0;
        for (uint256 i = 0; i < beneficiaries.length; i++) {
            total += beneficiaries[i].percentage;
        }
        if (total != 10000) revert TotalPercentageExceeds100();
    }

    /**
     * @notice Allow contract to receive native currency
     */
    receive() external payable {}
}