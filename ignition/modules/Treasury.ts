import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const TreasuryModule = buildModule("TreasuryModule", (m) => {
  // Get the deployer's address
  const deployer = m.getAccount(0);

  // Deploy the Treasury contract with the deployer as the initial owner
  const treasury = m.contract("Treasury", [deployer]);

  // Setup beneficiaries: 40%, 20%, 40%
  const address1 = "0x6f57F56E00385bCa151E2986A4a3465666551ac2";
  const address2 = "0x68A29BDeb47E2d6EfB75D27BF6DEbDBC55AEfe15";
  const address3 = "0xCDcd6dA283D82dbB2d439FF3539d52c3A2a87F0F";

  // Add beneficiaries (40%, 20%, 40%)
  m.call(treasury, "addBeneficiary", [address1, 4000]);
  m.call(treasury, "addBeneficiary", [address2, 2000]);
  m.call(treasury, "addBeneficiary", [address3, 4000]);

  return { treasury };
});

export default TreasuryModule;