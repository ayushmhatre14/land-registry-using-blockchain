const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying LandRegistry with registrar account:", deployer.address);

  const LandRegistry = await hre.ethers.getContractFactory("LandRegistry");
  const registry = await LandRegistry.deploy();
  await registry.waitForDeployment();

  const contractAddress = await registry.getAddress();
  console.log("LandRegistry deployed to:", contractAddress);

  const artifact = await hre.artifacts.readArtifact("LandRegistry");

  const outputData = {
    address: contractAddress,
    registrar: deployer.address,
    network: hre.network.name,
    chainId: Number((await hre.ethers.provider.getNetwork()).chainId),
    deployedAt: new Date().toISOString(),
    abi: artifact.abi,
  };

  // Write directly where the backend reads contract metadata
  const backendConfigDir = path.resolve(__dirname, "../../backend/src/config");
  fs.mkdirSync(backendConfigDir, { recursive: true });
  const backendOutputPath = path.join(backendConfigDir, "contract.json");
  fs.writeFileSync(backendOutputPath, JSON.stringify(outputData, null, 2));
  console.log("Saved contract artifact to:", backendOutputPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
