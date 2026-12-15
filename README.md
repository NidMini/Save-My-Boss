# Save My Boss · KUB Chain

**Source code:** <https://github.com/NidMini/Save-My-Boss>

Endless runner `Save My Boss` ที่เล่นได้ทันที พร้อมเหรียญ **🪙 $BOSS** บน KUB Chain:

- **Gmail / email login** ผ่าน Privy embedded wallet (ไม่มี popup ตอนเซ็น)
- **KUB Wallet** ผ่าน EIP-6963 (in-app browser) หรือ WalletConnect v2 เฉพาะ **KUB Mainnet (chain 96)**
- ทุก tx ส่งแบบ **legacy** พร้อม `gasPrice` ที่อ่านจาก chain
- contract คอมไพล์ด้วย **`evmVersion: "istanbul"`** และ `@openzeppelin/contracts@5.0.2`
- บันทึกผลวิ่งแบบ batch, ใช้จ่าย $BOSS แบบไม่ต้อง approve, ค่าเข้า **USDT**, กล่องสุ่มด้วย **Durian Entropy** บน mainnet (testnet ใช้ stand-in)
- **Solana bonus**: Phantom + Memo tx ประทับคะแนน

## โครงสร้าง

| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `Save My Boss (2).html` | เกมต้นฉบับ (แหล่งเดียว) มี `postMessage('SMB_SCORE')` ตอนจบรอบ |
| `public/game.html` | สำเนาของเกมที่ Vite serve (`npm run sync:game`) |
| `web/index.html` | เกมฉบับ static/host ตรง ๆ (ไม่มี UI กระเป๋า) สำหรับให้เล่นได้เร็ว |
| `contracts/BossToken.sol` | $BOSS ERC-20, mint/burn เฉพาะ minter ที่ owner อนุญาต |
| `contracts/BossRunner.sol` | `settleRuns`, `enterBossRush` (USDT 6 decimals) |
| `contracts/BossCrateDurian.sol` | กล่องสุ่มบน **mainnet** ด้วย Durian Entropy V2.1 |
| `contracts/BossCrateTestnet.sol` | stand-in แบบ commit-reveal สำหรับ testnet |
| `contracts/MockUSDT.sol` | USDT จำลอง 6 decimals สำหรับเทสต์ flow ก่อนรู้ address จริง |
| `src/App.jsx` | UI ครอบเกม: login, KUB Wallet, **เพิ่ม LP $BOSS/USDT**, balance, tx, crate, Solana |
| `src/privy.jsx`, `src/kubWallet.js`, `src/solana.js` | ตัวเชื่อมกระเป๋า |
| `src/useGameWallet.js` | viem client + legacy tx + polling 12 วินาที |
| `scripts/deploy.js` | deploy สัญญาแล้วเขียน `deployed.json` / `.env.local` (อ่าน `.env.local` เหมือน Vite) |

## เริ่มต้น (Mainnet-first — ไม่ผ่าน testnet ตามที่ต้องการ)

```powershell
# 1) ติดตั้ง Node 22+ แล้ว (Hardhat toolbox ดึง EDR ที่ต้องการ Node >=22)
npm install

# 2) ตั้งค่า (.env.local มี VITE_NETWORK=mainnet อยู่แล้วเป็นค่าเริ่มต้น)
copy .env.example .env.local
# ใส่ DEPLOYER_KEY (กระเป๋าที่มี KUB จริงสำหรับค่าก๊าซ) — ห้าม commit
# ใส่ VITE_PRIVY_APP_ID (dashboard.privy.io: เปิด Email + Google)
# ใส่ VITE_WALLETCONNECT_PROJECT_ID (cloud.reown.com: เพิ่ม localhost:5173 + domain ที่ deploy)
# USDT mainnet มี default ให้แล้ว ไม่ต้องใส่ VITE_USDT_ADDRESS

# 3) deploy บน KUB Mainnet (chain 96)
npm run entropy:download     # ต้องการ SDK ของ Durian ก่อน compile กล่องสุ่ม
npm run deploy:mainnet

# 3b) เติมสภาพคล่อง (หรือกดปุ่มใน UI ก็ได้)
#     set LP_BOSS_AMOUNT LP_USDT_AMOUNT LP_PRICE_USDT_PER_BOSS LP_RANGE_PCT ใน .env.local ก่อน
npm run lp:mainnet

# 4) รัน/ build
npm run dev       # http://localhost:5173
npm run build     # dist/ -> ขึ้น Vercel / EdgeOne Pages
```

**ลำดับที่ต้องทำบน page:**

1. เปิด `http://localhost:5173` → กด **เชื่อม KUB Wallet** (EIP-6963 ในแอป หรือ QR WalletConnect)
2. เปิดแผ่น **🌐 On-chain** → หัวข้อ **💧 เพิ่ม LP $BOSS/USDT**
3. ใส่จำนวน `$BOSS` / `USDT`, ราคา `USDT ต่อ $BOSS`, ช่วงราคา ±% แล้วกด **สร้าง pool + เพิ่ม LP**
   - โค้ดจะ approve $BOSS, reset+approve USDT, `createAndInitializePoolIfNecessary`, `mint` ผ่าน KUBLERX Position Manager
   - fee tier `0.30%`, tick ถูกปัดเป็น multiples of 60 แล้ว
4. ทดสอบเล่น 1 รอบ → กด **บันทึก $BOSS ขึ้น KUB Mainnet** → เปิด KubScan tx
5. อัดคลิป <3 นาที แล้วส่ง

> ถ้าไม่มี Node ตอนนี้ ให้ upload โฟลเดอร์ `web/` ขึ้น static host ก่อนได้ (เป็นเกมอย่างเดียว) แต่จะยังไม่มีปุ่มเชื่อมกระเป๋า/LP
> ต้องรัน Vite build ก่อนถึงจะได้ UI ครบชุดครับ

## กฎที่ต้องไม่ลืม

- Mainnet `chainId 96`, RPC `https://rpc.bitkubchain.io`, fallback `https://rpc.kubchain.io`
- Testnet `chainId 25925`, RPC `https://rpc-testnet.bitkubchain.io`, faucet https://faucet.kubchain.com
- **ไม่มี EIP-1559 บน mainnet** → `type: "legacy"` + `gasPrice` จาก `eth_gasPrice` (ห้าม hardcode)
- **KUB Wallet ผ่าน WalletConnect ไม่รองรับ testnet** → ใช้ Privy Gmail ตอนทดสอบ testnet
- KUB Wallet เป็น smart account → `msg.sender` เป็น address ของ account, ห้าม `tx.origin`
- `ecrecover` ใช้ไม่ได้กับ ERC-1271 → ออกแบบให้เซ็นแต่ `eth_sendTransaction`
- USDT mainnet `0x21CdC3706B8C7B1836Df0E533Dd884069521350B` **6 decimals**, `approve(spender,0)` ก่อนเสมอ
- Durian Entropy ไม่มี testnet → สลับผ่าน `NETWORK` ใน `src/chain.js`
- อย่า poll RPC เร็วกว่า 10–15 วินาที (403 `error code: 1006`)

## สิ่งที่กรอกในฟอร์มส่ง (ค่อย copy จาก `deployed.json`)

- **Playable link**: URL ที่ deploy (https, เล่นบนมือถือได้ทันที)
- **Source code**: repo สาธารณะ (ตรวจว่า `contracts/entropy/` ไม่ถูก commit)
- **Demo video**: <3 นาที โชว์วิ่ง → กดบันทึก $BOSS → เปิด KubScan tx
- **Contract address**: `deployed.json → boss` / `runner`
- **Game tx**: hash จากปุ่ม “บันทึก $BOSS ขึ้น KUB Mainnet”
- **What’s on-chain & why**: `settleRuns` เก็บผลวิ่ง + mint $BOSS ให้ผู้เล่นจริง, `enterBossRush` จ่าย USDT, กล่องสุ่มใช้ blockhash ในอนาคต
- **Built with AI**: ดู [`BUILD_LOG.md`](BUILD_LOG.md)
- **Bonus**: tx hash ของ Solana Memo + tx USDT บน KUB

## Pitch 6 ขั้นตอน (18:00)

1. **Hook** — “ลูกน้องวิ่งลากหัวหน้า เก็บ $BOSS แล้วขึ้น chain ให้เพื่อนเห็นเลย”
2. **Live demo** — เล่น 1 รอบจริง กดบันทึก ไม่ต้อง reload
3. **On-chain** — เปิด KubScan โชว์ tx `settleRuns` + token $BOSS
4. **Built with AI** — โชว์ `BUILD_LOG.md`: prompt สร้างเกม 3D, contract และเสียง
5. **Bonus** — โชว์ USDT Boss Rush tx + Solana Memo tx
6. **Next** — leaderboard ข้าม chain, NFT skin จากกล่องสุ่ม

ก่อนขึ้นเวที: อัดวิดีโอสำรอง, เปิดแท็บเกม + KubScan ค้างไว้, เติม KUB/USDT ให้กระเป๋า demo, login ค้างไว้, และซ้อมจับเวลา 1 รอบ
