import { PrivyProvider } from "@privy-io/react-auth";
import { defineChain } from "viem";
import { KUB } from "./chain";

// Privy is only for Gmail/email players. KUB Wallet smart accounts cannot use Privy SIWE,
// so they connect separately through WalletConnect (see kubWallet.js).
export function AppPrivy({ children }) {
  return (
    <PrivyProvider
      appId={import.meta.env.VITE_PRIVY_APP_ID}
      config={{
        loginMethods: ["email", "google"],
        appearance: { theme: "dark", walletChainType: "ethereum-only" },
        embeddedWallets: {
          ethereum: { createOnLogin: "users-without-wallets" },
          showWalletUIs: false,
        },
        defaultChain: KUB,
        supportedChains: [KUB],
      }}
    >
      {children}
    </PrivyProvider>
  );
}

export const privyEnabled = Boolean(
  import.meta.env.VITE_PRIVY_APP_ID && import.meta.env.VITE_PRIVY_APP_ID !== "YOUR_PRIVY_APP_ID",
);

// Re-exported for anyone who wants the standalone chain definition.
export const KUB_MAINNET = defineChain({
  id: 96,
  name: "KUB Chain",
  nativeCurrency: { name: "KUB", symbol: "KUB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.bitkubchain.io"] } },
  blockExplorers: { default: { name: "KubScan", url: "https://www.kubscan.com" } },
});
