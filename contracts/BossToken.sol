// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title $BOSS - Save My Boss reward token.
/// @dev Plain ERC-20 (KAP20-compatible getOwner view). No tax, no blacklist, no rebasing.
///      Only contracts explicitly approved by the owner may mint or burn.
contract BossToken is ERC20 {
    address public owner;
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 10**18;

    mapping(address => bool) public minter;

    event MinterSet(address indexed who, bool allowed);

    constructor() ERC20("Save My Boss", "$BOSS") {
        owner = msg.sender;
        minter[msg.sender] = true;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "only owner");
        _;
    }

    function setMinter(address who, bool allowed) external onlyOwner {
        require(who != address(0), "zero address");
        minter[who] = allowed;
        emit MinterSet(who, allowed);
    }

    function mint(address to, uint256 amount) external {
        require(minter[msg.sender], "only minter");
        _mint(to, amount);
        require(totalSupply() <= MAX_SUPPLY, "supply cap");
    }

    /// @dev Game contracts burn the player's tokens directly: no approve tx needed.
    function burnFrom(address from, uint256 amount) external {
        require(minter[msg.sender], "only minter");
        _burn(from, amount);
    }

    /// @dev KAP20-style informational view; grants no powers.
    function getOwner() external view returns (address) {
        return owner;
    }
}
