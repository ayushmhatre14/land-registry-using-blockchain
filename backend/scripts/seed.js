require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { ethers } = require("ethers");

const User = require("../src/models/User");
const PlotMeta = require("../src/models/PlotMeta");
const ActivityLog = require("../src/models/ActivityLog");
const BlockedAttempt = require("../src/models/BlockedAttempt");
const { generatePlotQr } = require("../src/utils/fileStorage");
const {
  loadContractConfig,
  getProvider,
  getWriteContract,
  hashBuffer,
} = require("../src/services/blockchain");
const { extractRevertReason, toFriendlyRevertMessage } = require("../src/utils/revertParser");

// Hardhat local node default accounts #0 - #3 (demo-only keys)
const SEED_USERS = [
  {
    name: "Officer Deshmukh (Registrar)",
    email: "registrar@landchain.gov.demo",
    role: "registrar",
    walletAddress: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    privateKey:
      "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  {
    name: "Mr. Patil",
    email: "patil@example.com",
    role: "citizen",
    walletAddress: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    privateKey:
      "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
  {
    name: "Ravi Kulkarni",
    email: "ravi@example.com",
    role: "citizen",
    walletAddress: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    privateKey:
      "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  },
  {
    name: "Priya Nair",
    email: "priya@example.com",
    role: "citizen",
    walletAddress: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    privateKey:
      "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  },
];

function createSampleDeedFiles() {
  const sampleDir = path.resolve(__dirname, "../../sample-deeds");
  fs.mkdirSync(sampleDir, { recursive: true });

  const originalDeedText = [
    "LANDCHAIN EDUCATIONAL DEMO - SYNTHETIC SALE DEED",
    "Survey Number: SUR-MH-2026-101",
    "Location: Plot 14, Green Valley Layout, Pune",
    "Area: 2400 sq. ft.",
    "Initial Registered Owner: Mr. Patil",
    "Issued For: Demo Hash Verification Only",
  ].join("\n");

  const modifiedDeedText = originalDeedText.replace("2400 sq. ft.", "4200 sq. ft.");

  const originalPath = path.join(sampleDir, "plot1-original-deed.txt");
  const modifiedPath = path.join(sampleDir, "plot1-modified-deed.txt");

  fs.writeFileSync(originalPath, originalDeedText, "utf8");
  fs.writeFileSync(modifiedPath, modifiedDeedText, "utf8");

  return {
    originalPath,
    modifiedPath,
    originalBuffer: Buffer.from(originalDeedText, "utf8"),
  };
}

async function seed() {
  const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/landchain";
  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB:", MONGODB_URI);

  const { address, abi } = loadContractConfig();
  const provider = getProvider();
  const readContract = new ethers.Contract(address, abi, provider);

  const existingTotal = Number(await readContract.totalPlots());
  if (existingTotal > 0) {
    console.log(
      `Contract at ${address} already has ${existingTotal} plot(s). Restart Hardhat node and redeploy before re-seeding for a clean chain.`
    );
    await mongoose.disconnect();
    return;
  }

  // Clear MongoDB collections
  await Promise.all([
    User.deleteMany({}),
    PlotMeta.deleteMany({}),
    ActivityLog.deleteMany({}),
    BlockedAttempt.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash("password123", 10);
  const usersByEmail = {};

  for (const u of SEED_USERS) {
    const doc = await User.create({
      name: u.name,
      email: u.email,
      passwordHash,
      role: u.role,
      walletAddress: u.walletAddress,
      encryptedOrDemoPrivateKey: u.privateKey,
    });
    usersByEmail[u.email] = doc;
  }
  console.log("Seeded 1 registrar and 3 citizens (password: password123).");

  const { originalBuffer } = createSampleDeedFiles();
  const registrarWallet = new ethers.Wallet(SEED_USERS[0].privateKey, provider);
  const patilWallet = new ethers.Wallet(SEED_USERS[1].privateKey, provider);
  const raviWallet = new ethers.Wallet(SEED_USERS[2].privateKey, provider);
  const priyaWallet = new ethers.Wallet(SEED_USERS[3].privateKey, provider);

  const registrarContract = getWriteContract(registrarWallet);

  const samplePlots = [
    {
      surveyNumber: "SUR-MH-2026-101",
      location: "Plot 14, Green Valley Layout, Pune",
      areaSqFt: 2400,
      owner: usersByEmail["patil@example.com"],
      deedHash: hashBuffer(originalBuffer),
      deedName: "plot1-original-deed.txt",
    },
    {
      surveyNumber: "SUR-MH-2026-102",
      location: "Plot 07, Riverfront Enclave, Nashik",
      areaSqFt: 1850,
      owner: usersByEmail["ravi@example.com"],
      deedHash: ethers.keccak256(ethers.toUtf8Bytes("SYNTHETIC-DEED-SUR-MH-2026-102")),
      deedName: "deed-102.txt",
    },
    {
      surveyNumber: "SUR-KA-2026-203",
      location: "Site 22, Cedar Park Avenue, Mysuru",
      areaSqFt: 3200,
      owner: usersByEmail["priya@example.com"],
      deedHash: ethers.keccak256(ethers.toUtf8Bytes("SYNTHETIC-DEED-SUR-KA-2026-203")),
      deedName: "deed-203.txt",
    },
    {
      surveyNumber: "SUR-GJ-2026-304",
      location: "Plot 09, Horizon Industrial Park, Surat",
      areaSqFt: 4500,
      owner: usersByEmail["patil@example.com"],
      deedHash: ethers.keccak256(ethers.toUtf8Bytes("SYNTHETIC-DEED-SUR-GJ-2026-304")),
      deedName: "deed-304.txt",
    },
    {
      surveyNumber: "SUR-TN-2026-405",
      location: "Plot 31, Bayview Colony, Coimbatore",
      areaSqFt: 2100,
      owner: usersByEmail["ravi@example.com"],
      deedHash: ethers.keccak256(ethers.toUtf8Bytes("SYNTHETIC-DEED-SUR-TN-2026-405")),
      deedName: "deed-405.txt",
    },
  ];

  // Register 5 plots on-chain
  for (let i = 0; i < samplePlots.length; i++) {
    const p = samplePlots[i];
    const plotId = i + 1;
    const tx = await registrarContract.registerPlot(
      p.surveyNumber,
      p.location,
      p.areaSqFt,
      p.owner.walletAddress,
      p.deedHash
    );
    const receipt = await tx.wait();
    const qrDataUrl = await generatePlotQr(plotId);

    await PlotMeta.create({
      plotId,
      surveyNumber: p.surveyNumber,
      ownerName: p.owner.name,
      documentOriginalName: p.deedName,
      qrDataUrl,
    });

    await ActivityLog.create({
      type: "registered",
      plotId,
      actorName: SEED_USERS[0].name,
      actorRole: "registrar",
      txHash: receipt.hash,
      message: `Registered plot ${p.surveyNumber} (${p.areaSqFt} sq.ft.) for ${p.owner.name}`,
    });
  }
  console.log("Registered 5 sample plots on-chain.");

  // Completed Transfer #1: Plot #2 (Ravi -> Priya)
  const txProp2 = await getWriteContract(raviWallet).proposeTransfer(
    2,
    priyaWallet.address,
    1850000,
    ethers.ZeroHash
  );
  const recProp2 = await txProp2.wait();
  await ActivityLog.create({
    type: "proposed",
    plotId: 2,
    actorName: "Ravi Kulkarni",
    actorRole: "citizen",
    txHash: recProp2.hash,
    message: "Ravi Kulkarni proposed transfer of Plot #2 to Priya Nair for ₹18,50,000",
  });

  const txApp2 = await registrarContract.approveTransfer(2);
  const recApp2 = await txApp2.wait();
  await PlotMeta.findOneAndUpdate({ plotId: 2 }, { ownerName: "Priya Nair" });
  await ActivityLog.create({
    type: "approved",
    plotId: 2,
    actorName: SEED_USERS[0].name,
    actorRole: "registrar",
    txHash: recApp2.hash,
    message: "Approved transfer of Plot #2 (SUR-MH-2026-102) from Ravi Kulkarni to Priya Nair",
  });

  // Completed Transfer #2: Plot #3 (Priya -> Mr. Patil)
  const txProp3 = await getWriteContract(priyaWallet).proposeTransfer(
    3,
    patilWallet.address,
    3100000,
    ethers.ZeroHash
  );
  const recProp3 = await txProp3.wait();
  await ActivityLog.create({
    type: "proposed",
    plotId: 3,
    actorName: "Priya Nair",
    actorRole: "citizen",
    txHash: recProp3.hash,
    message: "Priya Nair proposed transfer of Plot #3 to Mr. Patil for ₹31,00,000",
  });

  const txApp3 = await registrarContract.approveTransfer(3);
  const recApp3 = await txApp3.wait();
  await PlotMeta.findOneAndUpdate({ plotId: 3 }, { ownerName: "Mr. Patil" });
  await ActivityLog.create({
    type: "approved",
    plotId: 3,
    actorName: SEED_USERS[0].name,
    actorRole: "registrar",
    txHash: recApp3.hash,
    message: "Approved transfer of Plot #3 (SUR-KA-2026-203) from Priya Nair to Mr. Patil",
  });
  console.log("Completed 2 historical transfers (Plot #2 and Plot #3).");

  // Pending Transfer: Plot #4 (Mr. Patil -> Ravi Kulkarni) left pending for Registrar approval
  const txProp4 = await getWriteContract(patilWallet).proposeTransfer(
    4,
    raviWallet.address,
    4200000,
    ethers.ZeroHash
  );
  const recProp4 = await txProp4.wait();
  await ActivityLog.create({
    type: "proposed",
    plotId: 4,
    actorName: "Mr. Patil",
    actorRole: "citizen",
    txHash: recProp4.hash,
    message: "Mr. Patil proposed transfer of Plot #4 to Ravi Kulkarni for ₹42,00,000",
  });
  console.log("Left 1 pending transfer on Plot #4 for Registrar approval.");

  // Mark Plot #5 Under Dispute so all statuses are represented
  const txDispute5 = await registrarContract.setDisputeStatus(5, true);
  const recDispute5 = await txDispute5.wait();
  await ActivityLog.create({
    type: "dispute",
    plotId: 5,
    actorName: SEED_USERS[0].name,
    actorRole: "registrar",
    txHash: recDispute5.hash,
    message: "Marked Plot #5 (SUR-TN-2026-405) as Under Dispute",
  });

  // Trigger 1 real blocked duplicate-sale attempt on Plot #2 (Ravi tries to re-sell Plot #2 after selling to Priya)
  try {
    await getWriteContract(raviWallet).proposeTransfer(
      2,
      patilWallet.address,
      1950000,
      ethers.ZeroHash
    );
  } catch (err) {
    const reason = extractRevertReason(err) || "Only current owner";
    const friendlyMessage = toFriendlyRevertMessage(reason);
    await BlockedAttempt.create({
      plotId: 2,
      attemptedByName: "Ravi Kulkarni",
      reason,
      friendlyMessage,
    });
    await ActivityLog.create({
      type: "blocked",
      plotId: 2,
      actorName: "Ravi Kulkarni",
      actorRole: "citizen",
      txHash: "",
      message: `Blocked transfer attempt on Plot #2 by Ravi Kulkarni: ${reason}`,
    });
    console.log("Recorded 1 pre-seeded blocked duplicate sale attempt on Plot #2.");
  }

  console.log("Seed completed successfully!");
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
