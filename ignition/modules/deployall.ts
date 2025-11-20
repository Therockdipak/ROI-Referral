// SPDX-License-Identifier: MIT
const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

module.exports = buildModule("ROIReferralTestnetDeployment", (m) => {
  const usdt = m.contract("USDT", [], { id: "USDT_Token" });
  const roiReferral = m.contract("ROIReferral", [usdt], { id: "ROIReferral_Contract" });

  m.call(usdt, "symbol", []);
  m.call(roiReferral, "owner", []);

  return { usdt, roiReferral };
});


// USDT_Token - 0x909e1fad834a07021693576173815431183A2Da8
// ROIReferral_Contract - 0x23b904592E11AE17e3017BfDbB7a54c7B6970849