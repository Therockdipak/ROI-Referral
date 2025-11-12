import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("USDTModule", (m) => {
    const usdtDecimals = m.getParameter("usdtDecimals", 18);

    const usdt = m.contract("USDTMock", ["USDT", "USDT", usdtDecimals]);

    return { usdt, usdtDecimals };
});
