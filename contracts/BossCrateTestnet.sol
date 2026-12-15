// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {BossToken} from "./BossToken.sol";

/// @title BossCrateTestnet - honest testnet stand-in for Durian Entropy.
/// @dev Same external shape as BossCrate (mainnet), same reward table, same _onRandomness logic.
///      Result comes from a FUTURE blockhash; expiry gives the lowest tier. Never deploy to mainnet.
contract BossCrateTestnet {
    BossToken public token;
    uint256 public constant CRATE_COST = 5 * 10**18; // 5 $BOSS

    struct Req {
        address player;
        uint64 atBlock;
        bool done;
    }
    struct Result {
        address player;
        uint8 tier;
        uint256 reward;
        bool done;
    }

    mapping(uint256 => Req) public reqs;
    mapping(uint256 => Result) public results;
    uint256 public lastId;

    event CrateOpened(address indexed player, uint256 indexed id);
    event CrateSettled(uint256 indexed id, address indexed player, uint8 tier, uint256 reward);

    constructor(address token_) {
        token = BossToken(token_);
    }

    function openCrate(bytes32 seed) external payable returns (uint256 id) {
        token.burnFrom(msg.sender, CRATE_COST);
        id = ++lastId;
        reqs[id] = Req(msg.sender, uint64(block.number), false);
        results[id].player = msg.sender;
        emit CrateOpened(msg.sender, id);
    }

    /// @notice Anyone can settle from 2 blocks after the request (player or next player).
    function settle(uint256 id) public {
        Req storage q = reqs[id];
        require(q.player != address(0) && !q.done, "bad id");
        require(block.number > q.atBlock + 1, "too early");
        q.done = true;

        bytes32 h = blockhash(q.atBlock + 1);
        uint256 rng = h == bytes32(0)
            ? 0
            : uint256(keccak256(abi.encodePacked(h, id, q.player)));
        _onRandomness(id, rng);
    }

    function _onRandomness(uint256 id, uint256 rng) internal {
        Result storage r = results[id];
        if (r.player == address(0) || r.done) return;
        r.done = true;

        uint256 roll = uint256(keccak256(abi.encodePacked("BOSSCRATE", rng, id))) % 100;
        uint8 tier;
        uint256 reward;
        if (roll < 1) {
            tier = 0; reward = 1000 * 10**18;
        } else if (roll < 8) {
            tier = 1; reward = 200 * 10**18;
        } else if (roll < 30) {
            tier = 2; reward = 30 * 10**18;
        } else {
            tier = 3; reward = 5 * 10**18;
        }
        r.tier = tier;
        r.reward = reward;

        address player = r.player;
        token.mint(player, reward);
        emit CrateSettled(id, player, tier, reward);
    }

    function crateResult(uint256 id) external view returns (address player, uint8 tier, uint256 reward, bool done) {
        Result memory r = results[id];
        return (r.player, r.tier, r.reward, r.done);
    }
}
