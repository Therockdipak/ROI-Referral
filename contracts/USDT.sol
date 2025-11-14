// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
 
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
 
contract USDT is ERC20 {
    constructor() ERC20("USDollar", "USDT") {
        _mint(msg.sender, 100000 * 10 ** 18);
    }
 
    /// @notice Mint new tokens (for testing)
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
 