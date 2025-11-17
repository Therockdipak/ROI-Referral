// SPDX-License-Identifier: MIT
const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

module.exports = buildModule("ROIReferralTestnetDeployment", (m) => {
  const usdt = m.contract("USDT", [], { id: "USDT_Token" });
  const roiReferral = m.contract("ROIReferral", [usdt], { id: "ROIReferral_Contract" });

  m.call(usdt, "symbol", []);
  m.call(roiReferral, "owner", []);

  return { usdt, roiReferral };
});
