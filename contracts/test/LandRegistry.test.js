const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LandRegistry", function () {
  let registry;
  let registrar;
  let patil;
  let ravi;
  let priya;

  const SAMPLE_SURVEY = "SUR-MH-2026-101";
  const SAMPLE_LOCATION = "Plot 12, Green Valley Layout, Pune";
  const SAMPLE_AREA = 2400;
  const DOC_HASH_1 = ethers.keccak256(ethers.toUtf8Bytes("sale-deed-original-v1"));
  const DOC_HASH_2 = ethers.keccak256(ethers.toUtf8Bytes("sale-deed-transfer-v2"));

  beforeEach(async function () {
    [registrar, patil, ravi, priya] = await ethers.getSigners();
    const LandRegistry = await ethers.getContractFactory("LandRegistry");
    registry = await LandRegistry.deploy();
    await registry.waitForDeployment();
  });

  it("sets the deployer as immutable registrar", async function () {
    expect(await registry.registrar()).to.equal(registrar.address);
    expect(await registry.totalPlots()).to.equal(0);
  });

  it("registers a plot and records initial ownership history", async function () {
    await expect(
      registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1)
    )
      .to.emit(registry, "PlotRegistered")
      .withArgs(1n, SAMPLE_SURVEY, patil.address, SAMPLE_AREA, DOC_HASH_1, (v) => v > 0n);

    expect(await registry.totalPlots()).to.equal(1n);

    const plot = await registry.getPlot(1);
    expect(plot.id).to.equal(1n);
    expect(plot.surveyNumber).to.equal(SAMPLE_SURVEY);
    expect(plot.location).to.equal(SAMPLE_LOCATION);
    expect(plot.areaSqFt).to.equal(BigInt(SAMPLE_AREA));
    expect(plot.owner).to.equal(patil.address);
    expect(plot.status).to.equal(0n); // Active
    expect(plot.documentHash).to.equal(DOC_HASH_1);
    expect(plot.exists).to.equal(true);

    const bySurvey = await registry.getPlotBySurvey(SAMPLE_SURVEY);
    expect(bySurvey.id).to.equal(1n);

    const history = await registry.getHistory(1);
    expect(history.length).to.equal(1);
    expect(history[0].owner).to.equal(patil.address);
    expect(history[0].price).to.equal(0n);
    expect(history[0].documentHash).to.equal(DOC_HASH_1);
  });

  it("reverts when registering a duplicate survey number", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);

    await expect(
      registry.registerPlot(SAMPLE_SURVEY, "Another Location", 1500, ravi.address, DOC_HASH_2)
    ).to.be.revertedWith("Survey number already registered");
  });

  it("enforces only-registrar access on admin functions", async function () {
    await expect(
      registry
        .connect(patil)
        .registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1)
    ).to.be.revertedWith("Only registrar allowed");

    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);
    await registry.connect(patil).proposeTransfer(1, ravi.address, 500000, DOC_HASH_2);

    await expect(registry.connect(patil).approveTransfer(1)).to.be.revertedWith(
      "Only registrar allowed"
    );
    await expect(registry.connect(ravi).setDisputeStatus(1, true)).to.be.revertedWith(
      "Only registrar allowed"
    );
  });

  it("completes full sale lifecycle and grows ownership history", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);

    await expect(registry.connect(patil).proposeTransfer(1, ravi.address, 750000, DOC_HASH_2))
      .to.emit(registry, "TransferProposed")
      .withArgs(1n, patil.address, ravi.address, 750000n, DOC_HASH_2, (v) => v > 0n);

    let req = await registry.getTransferRequest(1);
    expect(req.pending).to.equal(true);
    expect(req.seller).to.equal(patil.address);
    expect(req.buyer).to.equal(ravi.address);

    await expect(registry.approveTransfer(1))
      .to.emit(registry, "TransferApproved")
      .withArgs(1n, patil.address, ravi.address, 750000n, DOC_HASH_2, (v) => v > 0n);

    const updatedPlot = await registry.getPlot(1);
    expect(updatedPlot.owner).to.equal(ravi.address);
    expect(updatedPlot.documentHash).to.equal(DOC_HASH_2);

    req = await registry.getTransferRequest(1);
    expect(req.pending).to.equal(false);

    const history = await registry.getHistory(1);
    expect(history.length).to.equal(2);
    expect(history[0].owner).to.equal(patil.address);
    expect(history[1].owner).to.equal(ravi.address);
    expect(history[1].price).to.equal(750000n);
    expect(history[1].documentHash).to.equal(DOC_HASH_2);
  });

  it("blocks duplicate sale attempt by previous owner after sale completes", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);
    await registry.connect(patil).proposeTransfer(1, ravi.address, 750000, DOC_HASH_2);
    await registry.approveTransfer(1);

    // Mr. Patil tries to sell the same plot again to Priya
    await expect(
      registry.connect(patil).proposeTransfer(1, priya.address, 800000, DOC_HASH_2)
    ).to.be.revertedWith("Only current owner");
  });

  it("reverts when proposing a second transfer while one is already pending", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);
    await registry.connect(patil).proposeTransfer(1, ravi.address, 750000, DOC_HASH_2);

    await expect(
      registry.connect(patil).proposeTransfer(1, priya.address, 800000, DOC_HASH_2)
    ).to.be.revertedWith("Transfer already pending");
  });

  it("validates buyer address on proposeTransfer", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);

    await expect(
      registry.connect(patil).proposeTransfer(1, ethers.ZeroAddress, 500000, DOC_HASH_2)
    ).to.be.revertedWith("Invalid buyer address");

    await expect(
      registry.connect(patil).proposeTransfer(1, patil.address, 500000, DOC_HASH_2)
    ).to.be.revertedWith("Buyer cannot be current owner");
  });

  it("blocks new proposals and pending approvals while plot is under dispute, then allows after clearing", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);

    // Propose transfer first, then mark under dispute
    await registry.connect(patil).proposeTransfer(1, ravi.address, 750000, DOC_HASH_2);

    await expect(registry.setDisputeStatus(1, true))
      .to.emit(registry, "DisputeStatusChanged")
      .withArgs(1n, 1n, (v) => v > 0n);

    // Approval must be blocked while under dispute, but pending request remains
    await expect(registry.approveTransfer(1)).to.be.revertedWith("Plot is under dispute");
    expect((await registry.getTransferRequest(1)).pending).to.equal(true);

    // Clear dispute and confirm approval now succeeds
    await registry.setDisputeStatus(1, false);
    await registry.approveTransfer(1);
    expect((await registry.getPlot(1)).owner).to.equal(ravi.address);

    // Mark under dispute again: new proposal by Ravi must revert
    await registry.setDisputeStatus(1, true);
    await expect(
      registry.connect(ravi).proposeTransfer(1, priya.address, 900000, DOC_HASH_2)
    ).to.be.revertedWith("Plot is under dispute");
  });

  it("supports transfer rejection by registrar or seller and blocks unrelated users", async function () {
    await registry.registerPlot(SAMPLE_SURVEY, SAMPLE_LOCATION, SAMPLE_AREA, patil.address, DOC_HASH_1);
    await registry.connect(patil).proposeTransfer(1, ravi.address, 750000, DOC_HASH_2);

    // Buyer (Ravi) cannot reject
    await expect(registry.connect(ravi).rejectTransfer(1)).to.be.revertedWith(
      "Only registrar or seller allowed"
    );

    // Seller (Patil) can reject
    await expect(registry.connect(patil).rejectTransfer(1))
      .to.emit(registry, "TransferRejected")
      .withArgs(1n, patil.address, ravi.address, patil.address, (v) => v > 0n);

    expect((await registry.getTransferRequest(1)).pending).to.equal(false);

    // Propose again and let registrar reject
    await registry.connect(patil).proposeTransfer(1, priya.address, 820000, DOC_HASH_2);
    await expect(registry.rejectTransfer(1))
      .to.emit(registry, "TransferRejected")
      .withArgs(1n, patil.address, priya.address, registrar.address, (v) => v > 0n);
  });

  it("reverts appropriately for unknown plots", async function () {
    await expect(registry.getPlot(99)).to.be.revertedWith("Plot does not exist");
    await expect(registry.getPlotBySurvey("UNKNOWN-999")).to.be.revertedWith("Plot does not exist");
    await expect(registry.getHistory(99)).to.be.revertedWith("Plot does not exist");
    await expect(registry.getTransferRequest(99)).to.be.revertedWith("Plot does not exist");
    await expect(
      registry.connect(patil).proposeTransfer(99, ravi.address, 100, DOC_HASH_1)
    ).to.be.revertedWith("Plot does not exist");
    await expect(registry.approveTransfer(99)).to.be.revertedWith("Plot does not exist");
    await expect(registry.rejectTransfer(99)).to.be.revertedWith("Plot does not exist");
    await expect(registry.setDisputeStatus(99, true)).to.be.revertedWith("Plot does not exist");
  });
});
