// SPDX-License-Identifier: UNLICENSED
// Proprietary Durian SDK is used through inheritance only. Do NOT publish the entropy/ SDK folder.
pragma solidity 0.8.24;

import {EntropyConsumerV21} from "./entropy/EntropyConsumerV21.sol";
import {EntropyLib} from "./entropy/EntropyLib.sol";
import {BossToken} from "./BossToken.sol";

/// @title BossCrate - provably fair loot crate on KUB MAINNET only.
/// @dev One signed tx burns 5 $BOSS and requests randomness; Durian keeper settles ~6-9s later.
///      Overpay for the fee is credited to the player (pull payment, no .call in the callback).
contract BossCrate is EntropyConsumerV21 {
    BossToken public token;
    uint32 public constant CB_GAS = 150_000;
    uint256 public constant CRATE_COST = 5 * 10**18; // 5 $BOSS

    struct Result {
        address player;
        uint8 tier; // 0 = BOSS (1%), 1 = EPIC (7%), 2 = NICE (22%), 3 = SMALL (70%)
        uint256 reward;
        bool done;
    }

    mapping(uint256 => Result) public results;
    mapping(address => uint256) public credit;
    uint256 public lastId;
    uint256 private _nonce;
    uint256 private _lastPending;

    event CrateOpened(address indexed player, uint256 indexed id);
    event CrateSettled(uint256 indexed id, address indexed player, uint8 tier, uint256 reward);

    constructor(address entropy_, address token_) EntropyConsumerV21(entropy_) {
        token = BossToken(token_);
    }

    /// @notice Pay the request fee with 2x headroom (see frontend feeAndGas equivalent).
    function openCrate(bytes32 seed) external payable returns (uint256 id) {
        token.burnFrom(msg.sender, CRATE_COST);

        // Self-crank the previous crate so the previous player does not need a second tx.
        if (_lastPending != 0) _tryReveal(_lastPending);

        uint256 fee = entropy.fee(CB_GAS);
        require(msg.value >= fee, "fee");
        credit[msg.sender] += msg.value - fee;

        bytes32 s = keccak256(abi.encodePacked(msg.sender, block.number, seed, _nonce++));
        id = _roll(s, CB_GAS);
        results[id].player = msg.sender;
        lastId = id;
        _lastPending = id;
        emit CrateOpened(msg.sender, id);
    }

    function _onRandomness(uint256 id, uint256 rng) internal override {
        Result storage r = results[id];
        if (r.player == address(0) || r.done) return;
        r.done = true;

        // Expired/unsealed reveals return rng == 0: forfeit to the lowest tier.
        uint256 roll = rng == 0 ? 99 : EntropyLib.pick(rng, 0, 100);
        uint8 tier;
        uint256 reward;
        if (roll < 1) {
            tier = 0; reward = 1000 * 10**18; // BOSS
        } else if (roll < 8) {
            tier = 1; reward = 200 * 10**18; // EPIC
        } else if (roll < 30) {
            tier = 2; reward = 30 * 10**18; // NICE
        } else {
            tier = 3; reward = 5 * 10**18; // SMALL
        }
        r.tier = tier;
        r.reward = reward;

        address player = r.player;
        token.mint(player, reward);
        emit CrateSettled(id, player, tier, reward);
    }

    /// @notice Pull the fee overpay credited by openCrate(). Safe for smart-account wallets.
    function withdrawCredit() external {
        uint256 amount = credit[msg.sender];
        require(amount > 0, "no credit");
        credit[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "credit transfer failed");
    }

    /// @dev UI reads the outcome from THIS contract, never from the raw rng.
    function crateResult(uint256 id) external view returns (address player, uint8 tier, uint256 reward, bool done) {
        Result memory r = results[id];
        return (r.player, r.tier, r.reward, r.done);
    }
}
