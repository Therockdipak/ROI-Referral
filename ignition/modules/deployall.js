// SPDX-License-Identifier: MIT
const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");
 
module.exports = buildModule("ROIReferralTestnetDeployment", (m) => {
  // 1️⃣ Deploy USDT (testing token)
  const usdt = m.contract("USDT", [], { id: "USDT_Token" });
 
  // 2️⃣ Deploy ROIReferral (TradeBNB token is inside the contract now)
  const roiReferral = m.contract("ROIReferral", [usdt], { id: "ROIReferral_Contract" });
 
  // 3️⃣ Optional: call some view functions to print addresses
  m.call(usdt, "symbol", []);
  m.call(roiReferral, "owner", []);
 
  return { usdt, roiReferral };
});
 
// ROIReferralTestnetDeployment#USDT_Token - 0x7635212F16519783cFC1f1AF85013B4c0fD597F2
// ROIReferralTestnetDeployment#ROIReferral_Contract - 0x09CbE5029fb3adb9E87e8caab31eB3f4a782ee9A