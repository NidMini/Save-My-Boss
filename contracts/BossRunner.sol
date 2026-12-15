// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {BossToken} from "./BossToken.sol";

/// @title BossRunner - on-chain score bank and USDT "Boss Rush" entry for Save My Boss.
/// @dev Rules live here, not in the frontend. KUB Wallet accounts are smart accounts, so
///      msg.sender is the account contract: never use tx.origin checks.
contract BossRunner {
    using SafeERC20 for IERC20;

    BossToken public token;
    IERC20 public usdt;
    address public owner;
    address public treasury;

    uint256 public constant RUN_SCORE_CAP = 100_000; // max $BOSS points accepted per run
    uint256 public constant MAX_BATCH = 5; // runs per tx: one phone approval for KUB Wallet
    uint256 public constant COOLDOWN = 10 seconds;
    uint256 public constant BOSS_PER_POINT = 1e18; // 1 point = 1 $BOSS (18 decimals)
    uint256 public constant USDT_ENTRY = 1_000_000; // 1 USDT (6 decimals)

    mapping(address => uint256) public lastSettle;
    mapping(address => uint256) public totalOnChainScore;
    mapping(address => uint256) public bossRushEntries;

    event RunsSettled(address indexed player, uint256 count, uint256 score, uint256 coins);
    event BossRushEntered(address indexed player, uint256 amount, uint256 entries);
    event TreasurySet(address indexed treasury);

    constructor(address token_, address usdt_) {
        require(token_ != address(0) && usdt_ != address(0), "zero address");
        token = BossToken(token_);
        usdt = IERC20(usdt_);
        owner = msg.sender;
        treasury = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "only owner");
        _;
    }

    function setTreasury(address to) external onlyOwner {
        require(to != address(0), "zero address");
        treasury = to;
        emit TreasurySet(to);
    }

    /// @notice Save up to 5 finished runs in one transaction and mint the earned $BOSS.
    /// @dev The contract validates the batch; a caller cannot mint for another address.
    function settleRuns(uint256[] calldata scores) external {
        uint256 n = scores.length;
        require(n > 0 && n <= MAX_BATCH, "bad batch");
        require(block.timestamp >= lastSettle[msg.sender] + COOLDOWN, "cooldown");
        lastSettle[msg.sender] = block.timestamp;

        uint256 total;
        for (uint256 i; i < n; ++i) {
            require(scores[i] <= RUN_SCORE_CAP, "score cap");
            total += scores[i];
        }
        require(total > 0, "zero score");
        require(total <= RUN_SCORE_CAP * MAX_BATCH, "batch cap");

        uint256 coins = total * BOSS_PER_POINT;
        totalOnChainScore[msg.sender] += total;
        token.mint(msg.sender, coins);
        emit RunsSettled(msg.sender, n, total, coins);
    }

    /// @notice Pay 1 USDT to enter Boss Rush. Frontend must reset USDT allowance to 0 first.
    function enterBossRush() external {
        usdt.safeTransferFrom(msg.sender, treasury, USDT_ENTRY);
        bossRushEntries[msg.sender] += 1;
        emit BossRushEntered(msg.sender, USDT_ENTRY, bossRushEntries[msg.sender]);
    }

    /// @notice Convenience view for the submission/demo.
    function playerStats(address player) external view returns (uint256 score, uint256 rushEntries, uint256 bossBalance) {
        return (totalOnChainScore[player], bossRushEntries[player], token.balanceOf(player));
    }
}
