import { EthereumProvider } from "@walletconnect/ethereum-provider";
import { CHAIN_ID, RPC } from "./chain";

let provider = null; // WalletConnect provider only; EIP-6963 injection needs no cleanup.

// EIP-6963 first (KUB Wallet in-app browser / extension), then WalletConnect v2 fallback.
const announced = [];
if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (e) => {
    const detail = e.detail;
    if (detail?.provider && !announced.some((a) => a.info?.uuid === detail.info?.uuid)) {
      announced.push(detail);
    }
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

const getInjectedKubWallet = () =>
  announced.find(
    (a) => a.info?.rdns === "com.kubwallet" || /kub\s*wallet/i.test(a.info?.name || ""),
  )?.provider || null;

export const kubWalletSupported = () => CHAIN_ID === 96;

export async function connectKubWallet() {
  if (!kubWalletSupported()) throw new Error("KUB Wallet ผ่าน WalletConnect ใช้ได้เฉพาะ KUB Mainnet");

  // 1) Injected KUB Wallet (EIP-6963): no QR and no Reown project ID needed.
  const injected = getInjectedKubWallet();
  if (injected) {
    const [address] = await injected.request({ method: "eth_requestAccounts" });
    return { source: "kub", address, provider: injected };
  }

  // 2) WalletConnect v2 fallback (QR on desktop, deep link on mobile).
  const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;
  if (!projectId || projectId === "YOUR_WALLETCONNECT_PROJECT_ID") {
    throw new Error("ใส่ VITE_WALLETCONNECT_PROJECT_ID จาก https://cloud.reown.com ก่อน");
  }
  if (!provider) {
    provider = await EthereumProvider.init({
      projectId,
      chains: [96],
      methods: ["eth_sendTransaction", "eth_chainId"],
      rpcMap: { 96: RPC },
      showQrModal: true,
      // Privy may share this page: give WalletConnect its own core/storage.
      customStoragePrefix: "smb-kubwallet",
    });
  }
  await provider.connect();
  const [address] = await provider.request({ method: "eth_requestAccounts" });
  return { source: "kub", address, provider };
}

export async function disconnectKubWallet() {
  if (provider) await provider.disconnect();
  provider = null;
}
