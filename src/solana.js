import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const SOLANA_RPC = "https://api.mainnet-beta.solana.com";

export async function connectPhantom() {
  const p = window.phantom?.solana || window.solana;
  if (!p || !p.isPhantom) throw new Error("ติดตั้ง Phantom extension ก่อน");
  const res = await p.connect();
  return { address: res.publicKey.toString(), provider: p };
}

/// @notice One clear Solana feature for the bonus: stamp a best run on Solana via Memo program.
export async function stampScore({ provider, score, name }) {
  const memo = new TextEncoder().encode(`SaveMyBoss ${name || "runner"}: ${score} $BOSS`);
  const tx = new Transaction().add(
    new TransactionInstruction({ keys: [], programId: MEMO_PROGRAM, data: memo }),
  );
  const { signature } = await provider.signAndSendTransaction(tx);
  const conn = new Connection(SOLANA_RPC, "confirmed");
  await conn.confirmTransaction(signature, "confirmed");
  return signature;
}
