# BUILD_LOG — สิ่งที่ AI ช่วยสร้าง (สำหรับข้อ AI-Assisted Build 250)

โปรเจกต์นี้สร้างด้วย AI coding agent (OpenCode / Claude-style agent) ภายใน AI Arcade 2026.
ด้านล่างเป็นบันทึกของ prompt/งานที่มอบหมายและผลที่ได้ สามารถโชว์ใน pitch ได้เลย

## 1. วิเคราะห์ Builder Hub ก่อนเขียนโค้ด
- **Prompt**: “ดาวน์โหลด Builder Hub ทั้งหมด อ่านทุก section ก่อนทำอย่างอื่น แล้วสรุป 5 ข้อ: brief / judging / deadline / submission / KUB settings”
- **ผล**: `docs/ai-arcade.md` (llms-full.txt) + สรุปเกณฑ์ 1,500 คะแนนและกฎ chain 96 (legacy tx, istanbul, RPC limit)

## 2. ออกแบบสถาปัตยกรรมให้ตรงเกณฑ์
- **Prompt**: “เกม Save My Boss แบบ subway endless runner เก็บเหรียญ $BOSS ที่สร้างบน KUB testnet วาง LP คู่ USDT เข้าใช้งานด้วย KUB Wallet + Gmail วางแผนให้ได้คะแนนสูงสุด”
- **ผล**: แยกเป็น contract 3 ตัว + web shell ที่รันเกมเดิมใน iframe + ปุ่ม on-chain แบบกดเองชัดเจน (explicit click) ไม่รบกวนการเล่น

## 3. สร้าง smart contract
- **Prompt**: “สร้าง $BOSS ERC-20 ที่ game contract mint ได้, ระบบบันทึกผลวิ่งแบบ batch พร้อม cooldown/cap, ทางเข่า USDT 6 decimals ที่ reset allowance ก่อน, กล่องสุ่มที่สลับระหว่าง Durian Entropy (mainnet) กับ commit-reveal (testnet) ได้บรรทัดเดียว”
- **ผล**: `contracts/BossToken.sol`, `BossRunner.sol`, `BossCrateDurian.sol`, `BossCrateTestnet.sol`
- **ตรวจสอบ**: ใช้ OpenZeppelin 5.0.2 + `evmVersion: istanbul` + Hardhat 2 ตาม Builder Hub

## 4. เชื่อมกระเป๋าและtx
- **Prompt**: “เขียน React shell ให้ login Gmail ด้วย Privy embedded wallet แบบไม่มี popup, เชื่อม KUB Wallet ด้วย WalletConnect v2 แยก storage, ส่งทุก tx แบบ legacy พร้อม gasPrice จาก chain, poll ไม่เร็วกว่า 12 วินาที”
- **ผล**: `src/privy.jsx`, `src/kubWallet.js`, `src/useGameWallet.js`, `src/App.jsx`

## 5. โบนัส Solana + USDT
- **Prompt**: “เพิ่ม Phantom connect + Memo tx ประทับ best score, และปุ่มจ่าย 1 USDT พร้อมจัดการกับดัก approve ของ USDT รุ่นเก่า”
- **ผล**: `src/solana.js`, `enterRush()` ใน `src/App.jsx`

## 6. เอกสารและความปลอดภัย
- **Prompt**: “เขียน README สำหรับส่งงานพร้อม pitch 6 ขั้นตอน และอย่าเผยแพร่ SDK ที่เป็น proprietary”
- **ผล**: `README.md`, `.gitignore` (กัน `contracts/entropy/`, `.env.local`, `deployed.json`)

## 7. ตรวจความถูกต้องรอบสุดท้าย
- **Prompt**: “เช็ค version npm ว่ามีจริง, เช็ค SDK Durian ว่า feeAndGas/status/reveal ตรงโค้ด, ลด polling ให้ 12 วินาที, แก้ Hardhat ให้อ่าน .env.local ตัวเดียวกับ Vite, เพิ่ม MockUSDT สำหรับเทสต์”
- **ผล**: ทุก version ใน `package.json` มีจริงใน npm registry; `settleCrate` มี recovery `crate.settle()` เมื่อ callback พลาด; `forceReveal` รองรับกรณี seal แล้วหมดอายุ; `kubWallet.js` ลอง EIP-6963 ก่อน WalletConnect

## 8. ปรับเป็น Mainnet-first ตามที่ผู้ใช้ขอ
- **Prompt**: “ข้าม testnet ไปเลย ทำให้เล่นผ่านเว็บได้ เชื่อม KUB Wallet แล้ววาง LP เหรียญ Boss คู่ USDT ก่อน”
- **ผล**: `VITE_NETWORK` default = `mainnet`; ติดตั้ง Node แบบพกพา (ขยับเป็น v22.24.0 เพราะ EDR ของ Hardhat toolbox ต้องการ Node >=22) เพื่อ build จริง; เพิ่ม `web/index.html` สำหรับโฮสต์เกมเร็ว; เพิ่มปุ่ม **สร้าง pool + เพิ่ม LP** ใน `src/App.jsx` ที่เรียก KUBLERX `createAndInitializePoolIfNecessary` + `mint` ด้วย legacy tx ผ่าน KUB Wallet

---

### หมายเหตุสำหรับ pitch
- AI เขียนโค้ดทั้งหมดของ chain layer และ UI shell; มนุษย์เป็นคนตัดสินใจเนื้อเกม/ตัวละคร/คะแนน
- วิดีโอควรโชว์หน้าจอนี้คู่กับโค้ดประมาณ 10–15 วินาที đểให้เห็นว่า AI ช่วยจริง
