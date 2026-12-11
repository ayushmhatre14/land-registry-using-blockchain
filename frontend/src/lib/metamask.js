import { ethers } from "ethers";
import { apiRequest } from "./api";

export function isMetaMaskInstalled() {
  return typeof window !== "undefined" && Boolean(window.ethereum);
}

export async function getSilentMetaMaskAccount() {
  if (!isMetaMaskInstalled()) return "";
  try {
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    return accounts?.[0] ? ethers.getAddress(accounts[0]) : "";
  } catch {
    return "";
  }
}

export async function ensureNetwork(targetChainId = 31337) {
  if (!isMetaMaskInstalled()) {
    throw new Error("MetaMask is not installed. Install the MetaMask browser extension to continue.");
  }

  const hexChainId = `0x${Number(targetChainId).toString(16)}`;
  const currentChainId = await window.ethereum.request({ method: "eth_chainId" });
  if (currentChainId?.toLowerCase() === hexChainId.toLowerCase()) {
    return;
  }

  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: hexChainId }],
    });
  } catch (switchErr) {
    // 4902 = chain not added to MetaMask yet
    if (switchErr.code === 4902 || switchErr.data?.originalError?.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hexChainId,
            chainName: "Hardhat Localhost (LandChain)",
            rpcUrls: ["http://127.0.0.1:8545"],
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    } else {
      throw new Error("Please switch MetaMask to the Hardhat Localhost (Chain ID 31337) network.");
    }
  }
}

export async function connectMetaMask(targetChainId = 31337, { chooseAccount = false } = {}) {
  if (!isMetaMaskInstalled()) {
    throw new Error("MetaMask extension not found. Please install MetaMask and reload.");
  }

  if (chooseAccount) {
    // Forces MetaMask to open the account-picker popup even when another account was previously approved
    await window.ethereum.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }],
    });
  }

  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  await ensureNetwork(targetChainId);

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner(accounts?.[0]);
  const address = await signer.getAddress();

  return { provider, signer, address };
}

export async function hashFileKeccak256(file) {
  if (!file) return ethers.ZeroHash;
  const buffer = await file.arrayBuffer();
  return ethers.keccak256(new Uint8Array(buffer));
}

export async function getSignedRegistryContract(expectedAddress = "") {
  const contractInfo = await apiRequest("/contract-info");
  const { signer, address } = await connectMetaMask(contractInfo.chainId || 31337);

  if (expectedAddress && address.toLowerCase() !== expectedAddress.toLowerCase()) {
    throw new Error(
      `MetaMask account mismatch: active wallet is ${address.slice(0, 6)}...${address.slice(
        -4
      )}, but you are signed in as ${expectedAddress.slice(0, 6)}...${expectedAddress.slice(
        -4
      )}. Switch accounts in MetaMask or re-login with that wallet.`
    );
  }

  const contract = new ethers.Contract(contractInfo.address, contractInfo.abi, signer);
  return { contract, signer, address, contractInfo };
}

export function parseMetaMaskError(err) {
  if (!err) {
    return { cancelled: false, revertReason: "", message: "Transaction failed." };
  }

  if (
    err.code === "ACTION_REJECTED" ||
    err.code === 4001 ||
    err.info?.error?.code === 4001
  ) {
    return {
      cancelled: true,
      revertReason: "",
      message: "Transaction cancelled in MetaMask.",
    };
  }

  if (typeof err.reason === "string" && err.reason.trim()) {
    return {
      cancelled: false,
      revertReason: err.reason.trim(),
      message: err.reason.trim(),
    };
  }

  const candidates = [
    err.shortMessage,
    err.info?.error?.data?.message,
    err.info?.error?.message,
    err.data?.message,
    err.message,
  ].filter(Boolean);

  for (const text of candidates) {
    const quoted = text.match(/reverted with reason string ['"]([^'"]+)['"]/i);
    if (quoted) {
      return { cancelled: false, revertReason: quoted[1], message: quoted[1] };
    }
    const custom = text.match(/execution reverted:\s*([^(\n"]+)/i);
    if (custom) {
      const reason = custom[1].replace(/['"]/g, "").trim();
      return { cancelled: false, revertReason: reason, message: reason };
    }
  }

  return {
    cancelled: false,
    revertReason: "",
    message: err.shortMessage || err.message || "MetaMask transaction failed.",
  };
}
