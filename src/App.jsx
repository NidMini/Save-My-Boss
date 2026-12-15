import React, { useCallback, useEffect, useState } from "react";
import { usePrivy, useWallets } from "@privy-io/react-auth";
import { formatEther, parseUnits, zeroAddress, zeroHash } from "viem";
import {
  ABIS,
  CHAIN_NAME,
  CONTRACTS,
  KUBLERX,
  CRATE_CB_GAS,
  NETWORK,
  RUN_SCORE_CAP,
  shortAddr,
  txUrl,
  addrUrl,
} from "./chain";
import { publicClient, sleep, wait, writeLegacy } from "./useGameWallet";
import { connectKubWallet, disconnectKubWallet, kubWalletSupported } from "./kubWallet";
import { privyEnabled } from "./privy";
import { connectPhantom, stampScore } from "./solana";

const configured = Boolean(CONTRACTS.boss && CONTRACTS.runner && CONTRACTS.crate);

// --- KUBLERX V3 price/tick helpers (no external math library) ---
const isqrt = (n) => {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
};
// priceMicro = USDT per $BOSS, scaled by 1e6. token0/token1 must already be sorted.
const sqrtPriceFor = (priceMicro, bossIsToken0) =>
  bossIsToken0
    ? isqrt((BigInt(priceMicro) << 192n) / 1_000_000_000_000n)
    : isqrt((1_000_000_000_000_000_000n << 192n) / BigInt(priceMicro));
const tickFor = (sqrtX96) => Math.floor(Math.log(Number((sqrtX96 * sqrtX96) >> 192n)) / Math.log(1.0001));

function GmailLogin({ onWallet, onError }) {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const embedded = wallets.find(
    (w) => w.connectorType === "embedded" || String(w.walletClientType || "").startsWith("privy"),
  );

  useEffect(() => {
    let alive = true;
    if (authenticated && embedded) {
      embedded
        .getEthereumProvider()
        .then((provider) => {
          if (alive) onWallet({ source: "gmail", address: embedded.address, provider });
        })
        .catch(onError);
    } else if (ready && !authenticated) {
      onWallet(null);
    }
    return () => {
      alive = false;
    };
  }, [authenticated, embedded?.address, ready, onWallet, onError]);

  if (!ready) return <button className="smb ghost" disabled>กำลังโหลด...</button>;
  return authenticated ? (
    <button className="smb ghost" onClick={() => { logout(); onWallet(null); }}>ออกจาก Gmail</button>
  ) : (
    <button className="smb" onClick={() => login()}>เข้าด้วย Gmail</button>
  );
}

export default function App() {
  const [active, setActive] = useState(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(null);
  const [panel, setPanel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [balance, setBalance] = useState(null);
  const [usdtBalance, setUsdtBalance] = useState(null);
  const [lastTx, setLastTx] = useState("");
  const [crate, setCrate] = useState(null);
  const [sol, setSol] = useState(null);
  const [solSig, setSolSig] = useState("");
  const [lp, setLp] = useState({ address: CONTRACTS.boss || "", boss: "1000", usdt: "10", price: "0.01", range: "30" });

  const onError = useCallback((e) => setNotice(String(e?.shortMessage || e?.message || e)), []);
  const onWallet = useCallback((w) => {
    setActive(w);
    if (w) setNotice(`เชื่อมแล้ว: ${shortAddr(w.address)} (${w.source === "gmail" ? "Gmail" : "KUB Wallet"})`);
  }, []);

  const refresh = useCallback(async () => {
    if (!active?.address) return;
    try {
      if (CONTRACTS.boss) {
        const b = await publicClient.readContract({ address: CONTRACTS.boss, abi: ABIS.token, functionName: "balanceOf", args: [active.address] });
        setBalance(b);
      }
      if (CONTRACTS.usdt) {
        const b = await publicClient.readContract({ address: CONTRACTS.usdt, abi: ABIS.usdt, functionName: "balanceOf", args: [active.address] });
        setUsdtBalance(b);
      }
    } catch (e) {
      onError(e);
    }
  }, [active?.address, onError]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    // Never poll faster than 10-15s, and don't stack reads on top of a receipt wait.
    const id = setInterval(() => { if (!busy) refresh(); }, 15_000);
    return () => clearInterval(id);
  }, [refresh, busy]);

  // game.html posts the final score here; the on-chain write is always an explicit click.
  useEffect(() => {
    const onMessage = (e) => {
      const d = e.data;
      if (d && d.type === "SMB_SCORE") {
        setPending(d);
        setPanel(true);
        setNotice("");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const requireWallet = () => {
    if (!active) throw new Error("เชื่อม Gmail หรือ KUB Wallet ก่อน");
    if (!configured) throw new Error("รัน npm run deploy แล้วใส่ address ใน .env.local ก่อน");
    return active;
  };
  const run = async (fn) => {
    setBusy(true);
    setNotice("");
    try { await fn(); } catch (e) { onError(e); } finally { setBusy(false); }
  };

  const saveScore = () => run(async () => {
    const a = requireWallet();
    const score = Math.min(Math.max(0, Number(pending?.score || 0)), RUN_SCORE_CAP);
    const hash = await writeLegacy(a, {
      address: CONTRACTS.runner,
      abi: ABIS.runner,
      functionName: "settleRuns",
      args: [[BigInt(score)]],
    });
    setLastTx(hash);
    setNotice("ส่ง tx แล้ว กำลังรอยืนยัน...");
    await wait(hash);
    setNotice(`บันทึก $BOSS ขึ้น ${CHAIN_NAME} แล้ว ${score < Number(pending?.score || 0) ? "(คะแนนเกินเพดานถูกปรับเป็น " + RUN_SCORE_CAP + ")" : ""}`);
    setPending(null);
    refresh();
  });

  const enterRush = () => run(async () => {
    const a = requireWallet();
    if (!CONTRACTS.usdt) throw new Error("ใส่ VITE_USDT_ADDRESS (USDT บน network ที่ใช้) ก่อน");
    const spender = CONTRACTS.runner;
    const allowance = await publicClient.readContract({
      address: CONTRACTS.usdt, abi: ABIS.usdt, functionName: "allowance", args: [a.address, spender],
    });
    // Old Tether contract: approve reverts when current allowance is not zero.
    if (allowance > 0n) {
      const h0 = await writeLegacy(a, { address: CONTRACTS.usdt, abi: ABIS.usdt, functionName: "approve", args: [spender, 0n] });
      setNotice("รีเซ็ต allowance ของ USDT...");
      await wait(h0);
    }
    const h1 = await writeLegacy(a, { address: CONTRACTS.usdt, abi: ABIS.usdt, functionName: "approve", args: [spender, 1_000_000n] });
    setNotice("approve 1 USDT...");
    await wait(h1);
    const h2 = await writeLegacy(a, { address: CONTRACTS.runner, abi: ABIS.runner, functionName: "enterBossRush", args: [] });
    setLastTx(h2);
    setNotice("จ่าย USDT เข้า Boss Rush...");
    await wait(h2);
    setNotice("เข้า Boss Rush สำเร็จ 🎉");
    refresh();
  });

  const readCrate = async (id) =>
    publicClient.readContract({ address: CONTRACTS.crate, abi: ABIS.crate, functionName: "crateResult", args: [id] });

  const settleCrate = async (id) => {
    if (NETWORK !== "mainnet") {
      const h = await writeLegacy(active, { address: CONTRACTS.crate, abi: ABIS.crate, functionName: "settle", args: [id] });
      setLastTx(h);
      await wait(h);
      const r = await readCrate(id);
      setCrate({ id, status: "done", result: r });
      setNotice("กล่องเปิดแล้ว (testnet stand-in)");
      refresh();
      return;
    }
    // Keeper first, user-signed seal+reveal fallback. Poll every 12s (public RPC rate limit).
    try { await fetch("https://keeper-v21.durianfun.xyz/reveal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: String(id) }), keepalive: true }); } catch (e) {}
    for (let i = 0; i < 8; ++i) {
      const status = Number(await publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "status", args: [id] }));
      if (status === 4) {
        // Reveal succeeded but the callback can fail: use the inherited recovery once.
        let r = await readCrate(id);
        if (!r[3]) {
          const h = await writeLegacy(active, { address: CONTRACTS.crate, abi: ABIS.crate, functionName: "settle", args: [id] });
          setLastTx(h);
          await wait(h);
          r = await readCrate(id);
        }
        setCrate({ id, status: "done", result: r });
        setNotice("สุ่มเสร็จแล้ว (Durian Entropy)");
        refresh();
        return;
      }
      if (status === 3) {
        // EXPIRED is still revealable IF the blockhash was sealed in time.
        const sealed = await publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "sealedHash", args: [id] });
        if (sealed === zeroHash) throw new Error("request หมดอายุแบบไม่ได้ seal → รับ tier ต่ำสุด");
        setCrate({ id, status: "fallback", sealed: true });
        setNotice("request หมดอายุแต่ seal ไว้แล้ว กด Reveal ได้");
        return;
      }
      await sleep(12_000);
    }
    setCrate({ id, status: "fallback" });
    setNotice("keeper เงียบ กด Reveal เพื่อเซล+เปิดเองได้");
  };

  const forceReveal = () => run(async () => {
    const a = requireWallet();
    const id = crate?.id;
    if (!id) return;
    const st = Number(await publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "status", args: [id] }));
    if (st === 4) {
      const r = await readCrate(id);
      setCrate({ id, status: "done", result: r });
      return;
    }
    if (st === 1) throw new Error("ยังไม่พร้อม reveal (รอ reveal block)");
    const sealed = await publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "sealedHash", args: [id] });
    if (st === 3 && sealed === zeroHash) throw new Error("request หมดอายุแบบไม่ได้ seal → รับ tier ต่ำสุด");
    if (sealed === zeroHash) {
      const h = await writeLegacy(a, { address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "seal", args: [id] });
      await wait(h);
    }
    const h2 = await writeLegacy(a, { address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "reveal", args: [id] });
    setLastTx(h2);
    await wait(h2);
    let r = await readCrate(id);
    if (!r[3]) {
      const h3 = await writeLegacy(a, { address: CONTRACTS.crate, abi: ABIS.crate, functionName: "settle", args: [id] });
      await wait(h3);
      r = await readCrate(id);
    }
    setCrate({ id, status: "done", result: r });
    setNotice("เปิดกล่องด้วยตัวเองสำเร็จ");
    refresh();
  });

  const openCrate = () => run(async () => {
    const a = requireWallet();
    let value = 0n;
    if (NETWORK === "mainnet") {
      const [bountyGas, protocolBps, minGasPrice] = await Promise.all([
        publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "bountyGas" }),
        publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "protocolBps" }),
        publicClient.readContract({ address: CONTRACTS.entropy, abi: ABIS.entropy, functionName: "minGasPrice" }),
      ]);
      let gp = await publicClient.getGasPrice();
      if (gp < minGasPrice) gp = minGasPrice;
      // feeAndGas equivalent: 2x headroom so a wallet gas bump cannot revert "fee".
      value = ((bountyGas + CRATE_CB_GAS) * gp * 2n * (10000n + protocolBps)) / 10000n;
    }
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const seed = "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const h = await writeLegacy(a, { address: CONTRACTS.crate, abi: ABIS.crate, functionName: "openCrate", args: [seed], value });
    setLastTx(h);
    setNotice("กล่องถูกสุ่มด้วย block ในอนาคต...");
    await wait(h);
    const id = await publicClient.readContract({ address: CONTRACTS.crate, abi: ABIS.crate, functionName: "lastId" });
    setCrate({ id, status: "settling" });
    await settleCrate(id);
  });

  const addLiquidity = () => run(async () => {
    const a = requireWallet();
    if (NETWORK !== "mainnet") throw new Error("เพิ่ม LP ผ่าน KUB Wallet ได้เฉพาะ KUB Mainnet");
    const boss = lp.address || CONTRACTS.boss;
    if (!boss) throw new Error("ใส่ address ของ $BOSS ก่อน (หรือ deploy แล้วใส่ VITE_BOSS_ADDRESS)");

    const priceMicro = Math.round(Number(lp.price) * 1e6);
    if (!(priceMicro > 0)) throw new Error("ราคา USDT ต่อ $BOSS ต้องมากกว่า 0");
    const bossIsToken0 = BigInt(boss) < BigInt(KUBLERX.usdt);
    const token0 = bossIsToken0 ? boss : KUBLERX.usdt;
    const token1 = bossIsToken0 ? KUBLERX.usdt : boss;
    const bossDesired = parseUnits(lp.boss || "0", 18);
    const usdtDesired = parseUnits(lp.usdt || "0", 6);
    if (bossDesired <= 0n || usdtDesired <= 0n) throw new Error("ใส่จำนวน $BOSS และ USDT ให้มากกว่า 0");

    // approve $BOSS (standard ERC-20)
    const bossAllowance = await publicClient.readContract({ address: boss, abi: ABIS.token, functionName: "allowance", args: [a.address, KUBLERX.npm] });
    if (bossAllowance < bossDesired) {
      const h = await writeLegacy(a, { address: boss, abi: ABIS.token, functionName: "approve", args: [KUBLERX.npm, bossDesired] });
      setNotice("approve $BOSS...");
      await wait(h);
    }
    // Old Tether USDT: reset to zero before setting a nonzero allowance.
    const usdtAllowance = await publicClient.readContract({ address: KUBLERX.usdt, abi: ABIS.usdt, functionName: "allowance", args: [a.address, KUBLERX.npm] });
    if (usdtAllowance > 0n) {
      const h = await writeLegacy(a, { address: KUBLERX.usdt, abi: ABIS.usdt, functionName: "approve", args: [KUBLERX.npm, 0n] });
      setNotice("reset allowance USDT...");
      await wait(h);
    }
    const h = await writeLegacy(a, { address: KUBLERX.usdt, abi: ABIS.usdt, functionName: "approve", args: [KUBLERX.npm, usdtDesired] });
    setNotice("approve USDT...");
    await wait(h);

    const sqrt = sqrtPriceFor(priceMicro, bossIsToken0);
    const pool = await publicClient.readContract({ address: KUBLERX.factory, abi: ABIS.klFactory, functionName: "getPool", args: [token0, token1, KUBLERX.fee] });
    if (pool === zeroAddress) {
      const hp = await writeLegacy(a, { address: KUBLERX.npm, abi: ABIS.klNpm, functionName: "createAndInitializePoolIfNecessary", args: [token0, token1, KUBLERX.fee, sqrt] });
      setNotice("สร้าง pool $BOSS/USDT...");
      await wait(hp);
    }
    const center = tickFor(sqrt);
    const delta = Math.max(60, Math.round((Math.log(1 + Number(lp.range || 30) / 100) / Math.log(1.0001)) / 60) * 60);
    const tickLower = Math.floor((center - delta) / 60) * 60;
    const tickUpper = Math.ceil((center + delta) / 60) * 60;
    const amount0Desired = bossIsToken0 ? bossDesired : usdtDesired;
    const amount1Desired = bossIsToken0 ? usdtDesired : bossDesired;
    const tx = await writeLegacy(a, {
      address: KUBLERX.npm,
      abi: ABIS.klNpm,
      functionName: "mint",
      args: [{
        token0, token1, fee: KUBLERX.fee,
        tickLower, tickUpper,
        amount0Desired, amount1Desired,
        amount0Min: (amount0Desired * 99n) / 100n,
        amount1Min: (amount1Desired * 99n) / 100n,
        recipient: a.address,
        deadline: BigInt(Math.floor(Date.now() / 1000) + 1200),
      }],
    });
    setLastTx(tx);
    setNotice("กำลังเพิ่มสภาพคล่อง $BOSS/USDT...");
    await wait(tx);
    setNotice("เพิ่ม LP $BOSS/USDT สำเร็จ 🎉");
    refresh();
  });

  const connectSol = () => run(async () => {
    const w = await connectPhantom();
    setSol(w);
    setNotice(`Phantom: ${shortAddr(w.address)}`);
  });

  const stampSol = () => run(async () => {
    if (!sol) throw new Error("เชื่อม Phantom ก่อน");
    const signature = await stampScore({ provider: sol.provider, score: pending?.score || 0, name: pending?.name });
    setSolSig(signature);
    setNotice("ประทับผลวิ่งลง Solana แล้ว ✅");
  });

  const connectKub = () => run(async () => {
    try { const w = await connectKubWallet(); onWallet(w); }
    catch (e) { if (e?.code !== 4001) onError(e); }
  });

  const tierName = ["👑 BOSS", "⚡ EPIC", "🙂 NICE", "🍀 SMALL"];

  return (
    <>
      <iframe id="game" src="/game.html" title="Save My Boss" />
      <div className="smb-top">
        <span className="chip net">{NETWORK === "mainnet" ? "●" : "○"} {CHAIN_NAME}</span>
        {configured && <span className="chip">🪙 $BOSS {balance !== null ? Number(formatEther(balance)).toLocaleString() : "—"}</span>}
        {privyEnabled && <GmailLogin onWallet={onWallet} onError={onError} />}
        <button className="smb" onClick={connectKub} disabled={!kubWalletSupported() || busy} title={kubWalletSupported() ? "" : "KUB Wallet ใช้ได้แค่ Mainnet (ใช้ Gmail ทดสอบ testnet)"}>
          {active?.source === "kub" ? shortAddr(active.address) : "เชื่อม KUB Wallet"}
        </button>
        {active && <button className="smb ghost" onClick={async () => { await disconnectKubWallet(); setActive(null); }}>ตัดการเชื่อม</button>}
        <button className="smb ghost" onClick={() => setPanel((v) => !v)}>{panel ? "ปิด ✕" : "🌐 On-chain"}</button>
      </div>

      {(panel || pending) && (
        <div className="smb-sheet">
          <h2>🌐 Save My Boss · On-Chain</h2>
          <p className="note">คะแนนในเกมแสดงเป็น 🪙 $BOSS แบบไม่จำกัด (∞) ส่วนที่บันทึกบน chain มีเพดานต่อรอบ {RUN_SCORE_CAP.toLocaleString()} $BOSS</p>

          {pending && (
            <>
              <h3>รอบล่าสุด</h3>
              <p>🪙 {Number(pending.score || 0).toLocaleString()} $BOSS · ☕ {pending.drinks ?? "—"} แก้ว · 🏃 {pending.name || "—"}</p>
              <div className="row">
                <button className="smb" disabled={busy || !active} onClick={saveScore}>🏆 บันทึก $BOSS ขึ้น {CHAIN_NAME}</button>
                <button className="smb ghost" onClick={() => setPending(null)}>ปิด</button>
              </div>
            </>
          )}

          <h3>💧 เพิ่ม LP $BOSS/USDT (KUBLERX)</h3>
          <p className="note">เชื่อม KUB Wallet แล้วกดสร้าง pool + mint LP ผ่าน Position Manager (fee 0.30%)</p>
          <div className="row">
            <label style={{ flexBasis: "100%" }}>$BOSS address <input value={lp.address} onChange={(e) => setLp({ ...lp, address: e.target.value })} placeholder="0x..." /></label>
            <label>$BOSS <input inputMode="decimal" value={lp.boss} onChange={(e) => setLp({ ...lp, boss: e.target.value })} /></label>
            <label>USDT <input inputMode="decimal" value={lp.usdt} onChange={(e) => setLp({ ...lp, usdt: e.target.value })} /></label>
            <label>ราคา USDT/$BOSS <input inputMode="decimal" value={lp.price} onChange={(e) => setLp({ ...lp, price: e.target.value })} /></label>
            <label>ช่วง ±% <input inputMode="numeric" value={lp.range} onChange={(e) => setLp({ ...lp, range: e.target.value })} /></label>
          </div>
          <button className="smb" disabled={busy || !active || NETWORK !== "mainnet"} onClick={addLiquidity}>💧 สร้าง pool + เพิ่ม LP</button>

          <h3>ค่าเข้า Boss Rush (USDT)</h3>
          <p>จ่าย 1 USDT ต่อรอบ · USDT 6 decimals · ต้อง reset allowance เป็น 0 ก่อน approve ใหม่</p>
          <p className="note">ยอด USDT: {usdtBalance !== null ? Number(usdtBalance) / 1e6 : "—"}</p>
          <button className="smb" disabled={busy || !active || !CONTRACTS.usdt} onClick={enterRush}>💵 เข้า Boss Rush</button>

          <h3>กล่องสุ่ม $BOSS</h3>
          <p>เผา 5 $BOSS แล้วสุ่มด้วย {NETWORK === "mainnet" ? "Durian Entropy (blockhash commit-reveal)" : "testnet stand-in"} · 1% ได้ 1,000 $BOSS</p>
          <button className="smb" disabled={busy || !active} onClick={openCrate}>🎁 เปิดกล่อง</button>
          {crate && (
            <p className={crate.status === "done" ? "ok" : "note"}>
              กล่อง #{String(crate.id)} · {crate.status}
              {crate.result ? ` · ${tierName[Number(crate.result[1])] || "?"} +${Number(crate.result[2]) / 1e18} $BOSS` : ""}
              {crate.status === "fallback" && <button className="smb" onClick={forceReveal}>กด Reveal</button>}
            </p>
          )}

          <h3>โบนัส Solana +250</h3>
          <p>ประทับ best run ของรอบนี้ลง Solana Memo (ต้องมี Phantom extension)</p>
          <div className="row">
            <button className="smb ghost" disabled={busy} onClick={connectSol}>{sol ? shortAddr(sol.address) : "เชื่อม Phantom"}</button>
            <button className="smb ghost" disabled={busy || !sol || !pending} onClick={stampSol}>🪙 Stamp score</button>
          </div>
          {solSig && <p><a href={`https://explorer.solana.com/tx/${solSig}`} target="_blank" rel="noreferrer">ดู tx บน Solana Explorer ↗</a></p>}

          {lastTx && <p><a href={txUrl(lastTx)} target="_blank" rel="noreferrer">ดู tx ล่าสุดบน KubScan ↗</a></p>}
          {active && <p className="note">ผู้เล่น: <a href={addrUrl(active.address)} target="_blank" rel="noreferrer">{shortAddr(active.address)}</a></p>}
          {!configured && <p className="error">ยังไม่มี address: รัน npm run deploy:* แล้วรีสตาร์ท vite</p>}
          {notice && <p className={notice.startsWith("error") || /ไม่|ใส่|เชื่อม|รัน/.test(notice) ? "error" : "ok"}>{notice}</p>}
        </div>
      )}
    </>
  );
}
