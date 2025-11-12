// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract USDTMock is ERC20 {
    uint8 private immutable _decimals;

    constructor(string memory n, string memory s, uint8 decs) ERC20(n, s) {
        _decimals = decs;
        _mint(_msgSender(), 100000 ether);
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
