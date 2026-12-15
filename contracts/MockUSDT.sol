// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockUSDT - TESTNET ONLY stand-in with 6 decimals.
/// @dev Mirrors the old Tether approve quirk: approve reverts unless the current
///      allowance is zero or the new amount is zero. This exercises the exact
///      reset-to-zero path in src/App.jsx. Never deploy to mainnet.
contract MockUSDT is ERC20 {
    constructor() ERC20("Mock USDT", "USDT") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function faucet() external {
        _mint(msg.sender, 1000 * 10**6);
    }

    function approve(address spender, uint256 amount) public override returns (bool) {
        uint256 current = allowance(msg.sender, spender);
        require(current == 0 || amount == 0, "reset allowance first");
        super.approve(spender, amount);
        return true;
    }
}
