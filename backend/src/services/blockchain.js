const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const User = require("../models/User");
const PlotMeta = require("../models/PlotMeta");
const ActivityLog = require("../models/ActivityLog");
const { AppError } = require("../utils/revertParser");

const CONTRACT_CONFIG_PATH = path.resolve(__dirname, "../config/contract.json");

function loadContractConfig() {
  if (!fs.existsSync(CONTRACT_CONFIG_PATH)) {
    throw new AppError(
      "Smart contract deployment file not found. Run Hardhat deploy script first.",
      503
    );
  }
  const raw = fs.readFileSync(CONTRACT_CONFIG_PATH, "utf8");
  return JSON.parse(raw);
}

function getProvider() {
  const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";
  // staticNetwork prevents background retry loops when the local Hardhat node is offline;
  // cacheTimeout: -1 prevents stale nonce/block caches across rapid automined txs.
  return new ethers.JsonRpcProvider(rpcUrl, undefined, {
    cacheTimeout: -1,
    staticNetwork: true,
  });
}

function getReadContract() {
  const { address, abi } = loadContractConfig();
  return new ethers.Contract(address, abi, getProvider());
}

function getRegistrarWallet() {
  const pk = process.env.REGISTRAR_PRIVATE_KEY;
  if (!pk) {
    throw new AppError("REGISTRAR_PRIVATE_KEY is not configured in environment.", 500);
  }
  return new ethers.Wallet(pk, getProvider());
}

function getUserWallet(privateKey) {
  return new ethers.Wallet(privateKey, getProvider());
}

function getWriteContract(wallet) {
  const { address, abi } = loadContractConfig();
  return new ethers.Contract(address, abi, wallet);
}

/**
 * Funds a newly registered citizen wallet with test ETH from the registrar/faucet account
 * on the local Hardhat network so they can submit transactions in this custodial demo.
 */
async function fundWalletFromRegistrar(targetAddress) {
  const registrarWallet = getRegistrarWallet();
  const amountEth = process.env.FAUCET_FUND_ETH || "0.5";
  const tx = await registrarWallet.sendTransaction({
    to: targetAddress,
    value: ethers.parseEther(amountEth),
  });
  await tx.wait();
  return tx.hash;
}

function hashBuffer(buffer) {
  return ethers.keccak256(buffer);
}

function shortAddress(addr) {
  if (!addr || addr === ethers.ZeroAddress) return "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

async function buildUserWalletMap() {
  const users = await User.find({}, "name email walletAddress role").lean();
  const map = new Map();
  for (const u of users) {
    map.set(u.walletAddress.toLowerCase(), u);
  }
  return map;
}

function formatPlot(plot, pendingReq, meta, userMap) {
  const ownerAddr = plot.owner;
  const ownerUser = userMap.get(ownerAddr.toLowerCase());
  const statusCode = Number(plot.status);

  const pendingTransfer =
    pendingReq && pendingReq.pending
      ? {
          plotId: Number(pendingReq.plotId),
          seller: pendingReq.seller,
          sellerName: userMap.get(pendingReq.seller.toLowerCase())?.name || shortAddress(pendingReq.seller),
          buyer: pendingReq.buyer,
          buyerName: userMap.get(pendingReq.buyer.toLowerCase())?.name || shortAddress(pendingReq.buyer),
          price: Number(pendingReq.price),
          documentHash: pendingReq.documentHash,
          requestedAt: new Date(Number(pendingReq.requestedAt) * 1000).toISOString(),
          pending: true,
          buyerDecision: meta?.pendingBuyerDecision?.status || "awaiting_buyer",
          buyerDecisionAt: meta?.pendingBuyerDecision?.decidedAt || null,
          buyerNote: meta?.pendingBuyerDecision?.buyerNote || "",
        }
      : null;

  return {
    id: Number(plot.id),
    surveyNumber: plot.surveyNumber,
    location: plot.location,
    areaSqFt: Number(plot.areaSqFt),
    owner: ownerAddr,
    ownerName: ownerUser?.name || meta?.ownerName || shortAddress(ownerAddr),
    ownerEmail: ownerUser?.email || "",
    status: statusCode === 1 ? "UnderDispute" : "Active",
    statusCode,
    documentHash: plot.documentHash,
    registeredAt: new Date(Number(plot.registeredAt) * 1000).toISOString(),
    qrDataUrl: meta?.qrDataUrl || "",
    documentOriginalName: meta?.documentOriginalName || "",
    pendingTransfer,
  };
}

async function fetchEnrichedPlot(plotId) {
  const contract = getReadContract();
  const [plot, pendingReq, meta, userMap] = await Promise.all([
    contract.getPlot(plotId),
    contract.getTransferRequest(plotId),
    PlotMeta.findOne({ plotId: Number(plotId) }).lean(),
    buildUserWalletMap(),
  ]);
  return formatPlot(plot, pendingReq, meta, userMap);
}

async function fetchEnrichedPlotWithHistory(plotId) {
  const contract = getReadContract();
  const [plot, pendingReq, historyRaw, meta, userMap, historyLogs] = await Promise.all([
    contract.getPlot(plotId),
    contract.getTransferRequest(plotId),
    contract.getHistory(plotId),
    PlotMeta.findOne({ plotId: Number(plotId) }).lean(),
    buildUserWalletMap(),
    ActivityLog.find({
      plotId: Number(plotId),
      type: { $in: ["registered", "approved"] },
    })
      .sort({ timestamp: 1 })
      .lean(),
  ]);

  const enriched = formatPlot(plot, pendingReq, meta, userMap);
  const history = historyRaw.map((record, index) => {
    const ownerUser = userMap.get(record.owner.toLowerCase());
    const matchingLog = historyLogs[index];
    return {
      step: index + 1,
      owner: record.owner,
      ownerName: ownerUser?.name || shortAddress(record.owner),
      timestamp: new Date(Number(record.timestamp) * 1000).toISOString(),
      price: Number(record.price),
      documentHash: record.documentHash,
      txHash: matchingLog?.txHash || "",
    };
  });

  return { ...enriched, history };
}

async function fetchAllEnrichedPlots() {
  const contract = getReadContract();
  const total = Number(await contract.totalPlots());
  if (total === 0) return [];

  const [metas, userMap] = await Promise.all([
    PlotMeta.find({}).lean(),
    buildUserWalletMap(),
  ]);

  const metaMap = new Map(metas.map((m) => [m.plotId, m]));
  const ids = Array.from({ length: total }, (_, idx) => idx + 1);

  const plots = await Promise.all(
    ids.map(async (id) => {
      const [plot, pendingReq] = await Promise.all([
        contract.getPlot(id),
        contract.getTransferRequest(id),
      ]);
      return formatPlot(plot, pendingReq, metaMap.get(id), userMap);
    })
  );

  return plots;
}

async function inspectTransaction(txHash) {
  if (!txHash || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    throw new AppError("Invalid transaction hash format.", 400);
  }
  const provider = getProvider();
  const { abi } = loadContractConfig();
  const iface = new ethers.Interface(abi);

  const [tx, receipt] = await Promise.all([
    provider.getTransaction(txHash),
    provider.getTransactionReceipt(txHash),
  ]);

  if (!tx) {
    throw new AppError("Transaction not found on the current Hardhat node.", 404);
  }

  let blockTimestamp = null;
  if (receipt?.blockNumber !== undefined && receipt?.blockNumber !== null) {
    const block = await provider.getBlock(receipt.blockNumber);
    if (block) {
      blockTimestamp = new Date(Number(block.timestamp) * 1000).toISOString();
    }
  }

  const decodedLogs = [];
  for (const log of receipt?.logs || []) {
    try {
      const parsed = iface.parseLog(log);
      if (parsed) {
        const argsObj = {};
        parsed.fragment.inputs.forEach((input, idx) => {
          const val = parsed.args[idx];
          argsObj[input.name] = typeof val === "bigint" ? val.toString() : val;
        });
        decodedLogs.push({
          eventName: parsed.name,
          args: argsObj,
        });
      }
    } catch {
      // Ignore non-LandRegistry logs
    }
  }

  return {
    hash: tx.hash,
    from: tx.from,
    to: tx.to,
    nonce: tx.nonce,
    blockNumber: receipt?.blockNumber ?? null,
    timestamp: blockTimestamp,
    status: receipt ? (receipt.status === 1 ? "Confirmed" : "Reverted") : "Pending",
    gasUsed: receipt?.gasUsed ? receipt.gasUsed.toString() : null,
    gasLimit: tx.gasLimit ? tx.gasLimit.toString() : null,
    logs: decodedLogs,
  };
}

module.exports = {
  loadContractConfig,
  getProvider,
  getReadContract,
  getRegistrarWallet,
  getUserWallet,
  getWriteContract,
  fundWalletFromRegistrar,
  hashBuffer,
  fetchEnrichedPlot,
  fetchEnrichedPlotWithHistory,
  fetchAllEnrichedPlots,
  inspectTransaction,
};
