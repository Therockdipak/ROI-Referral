import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export const contracts: {
    [key: number]: {
        main: string;
        usdt: string;
    }
} = {
    31337: {
        main: '0x3355197aECc63Cc4a5bF6EA3cFE884098FE27975',
        usdt: '0xF5817Ff9b89732348176c44D670f19A415aF437a'
    },
    // testnet
    97: {
        main: '0x3355197aECc63Cc4a5bF6EA3cFE884098FE27975',
        usdt: '0xd6beb6cdab0f23e0663a9aa1d201a3bf10e34efe'
    },
    //bsc
    56: {
        main: '0xC121128EB1A5C6925C5915b60377ED36362Ec0bf',
        usdt: '0x55d398326f99059fF775485246999027B3197955'
    },
}

import hre from "hardhat";
const ProtocolModule = buildModule("Protocol", (m) => {
    console.log('hre.network.config.chainId', hre.network.config.chainId)
    if(hre.network.config.chainId == 31337) {
        const usdt = m.contract("USDTMock", ["USDT", "USDT", 18]);

        const AMZToken = m.contract("AMZToken", [usdt, '0x4Ad03A48A12CD5B641E94dCCC62e9C9140A7F07A'], {
        });

        const VIPModule = m.contract("VIPModule", [AMZToken], {
        });

        m.call(AMZToken, "setVipModule", [VIPModule], {
        });

        // Deploy Treasury contract
        const deployer = m.getAccount(0);
        const Treasury = m.contract("Treasury", [deployer]);

        // Setup beneficiaries: 40%, 20%, 40%
        m.call(Treasury, "addBeneficiary", ["0x6f57F56E00385bCa151E2986A4a3465666551ac2", 4000], {
            id: 'addBeneficiary1'
        });
        m.call(Treasury, "addBeneficiary", ["0x68A29BDeb47E2d6EfB75D27BF6DEbDBC55AEfe15", 2000], {
            id: 'addBeneficiary2'
        });
        m.call(Treasury, "addBeneficiary", ["0xCDcd6dA283D82dbB2d439FF3539d52c3A2a87F0F", 4000], {
            id: 'addBeneficiary3'
        });

        m.call(usdt, "mint", ['0x70997970C51812dc3A010C7d01b50e0d17dc79C8', BigInt(10000 * 10**18)], {
            id: 'mint0x70997970C51812dc3A010C7d01b50e0d17dc79C8'
        });
        m.call(usdt, "mint", ['0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', BigInt(10000 * 10**18)], {
            id: 'mint0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'
        });
        m.call(usdt, "mint", ['0x90F79bf6EB2c4f870365E785982E1f101E93b906', BigInt(10000 * 10**18)], {
            id: 'mint0x90F79bf6EB2c4f870365E785982E1f101E93b906'
        });
        m.call(usdt, "mint", ['0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65', BigInt(10000 * 10**18)], {
            id: 'mint0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65'
        });
        m.call(usdt, "mint", ['0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc', BigInt(10000 * 10**18)], {
            id: 'mint0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc'
        });
        m.call(usdt, "mint", ['0x976EA74026E726554dB657fA54763abd0C3a0aa9', BigInt(10000 * 10**18)], {
            id: 'mint0x976EA74026E726554dB657fA54763abd0C3a0aa9'
        });
        m.call(usdt, "mint", ['0x14dC79964da2C08b23698B3D3cc7Ca32193d9955', BigInt(10000 * 10**18)], {
            id: 'mint0x14dC79964da2C08b23698B3D3cc7Ca32193d9955'
        });
        m.call(usdt, "mint", ['0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f', BigInt(10000 * 10**18)], {
            id: 'mint0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f'
        });
        m.call(usdt, "mint", ['0xa0Ee7A142d267C1f36714E4a8F75612F20a79720', BigInt(10000 * 10**18)], {
            id: 'mint0xa0Ee7A142d267C1f36714E4a8F75612F20a79720'
        });

        m.send('eth0x70997970C51812dc3A010C7d01b50e0d17dc79C8', "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", BigInt(10*10**18));
        m.send('eth0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC", BigInt(10*10**18));
        m.send('eth0x90F79bf6EB2c4f870365E785982E1f101E93b906', "0x90F79bf6EB2c4f870365E785982E1f101E93b906", BigInt(10*10**18));
        m.send('eth0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65', "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65", BigInt(10*10**18));
        m.send('eth0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc', "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc", BigInt(10*10**18));
        m.send('eth0x976EA74026E726554dB657fA54763abd0C3a0aa9', "0x976EA74026E726554dB657fA54763abd0C3a0aa9", BigInt(10*10**18));
        m.send('eth0x14dC79964da2C08b23698B3D3cc7Ca32193d9955', "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955", BigInt(10*10**18));
        m.send('eth0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f', "0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f", BigInt(10*10**18));
        m.send('eth0xa0Ee7A142d267C1f36714E4a8F75612F20a79720', "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720", BigInt(10*10**18));
        console.log({
            main: AMZToken,
            usdt: usdt,
            vip: VIPModule,
            treasury: Treasury,
        },)
        return { AMZToken, VIPModule, Treasury, usdt };
    } else {
        const JAN_1ST_2030 = contracts[hre.network.config.chainId || 31337].usdt;
        // const { proxy, proxyAdmin } = m.useModule(ProxyModule);
        const usdtAddress = m.getParameter("usdtAddress", JAN_1ST_2030);


        // Deploy Treasury contract
        const deployer = m.getAccount(0);
        const Treasury = m.contract("Treasury", [deployer]);

        const AMZToken = m.contract("AMZToken", [usdtAddress, Treasury], {
        });

        const VIPModule = m.contract("VIPModule", [AMZToken], {
        });

        m.call(AMZToken, "setVipModule", [VIPModule], {
        });

        // Setup beneficiaries: 40%, 20%, 40%
        // m.call(Treasury, "addBeneficiary", ["0x6f57F56E00385bCa151E2986A4a3465666551ac2", 4000], {
        //     id: 'addBeneficiary1'
        // });
        // m.call(Treasury, "addBeneficiary", ["0x68A29BDeb47E2d6EfB75D27BF6DEbDBC55AEfe15", 2000], {
        //     id: 'addBeneficiary2'
        // });
        // m.call(Treasury, "addBeneficiary", ["0xCDcd6dA283D82dbB2d439FF3539d52c3A2a87F0F", 4000], {
        //     id: 'addBeneficiary3'
        // });

        return { AMZToken, VIPModule, Treasury };
    }

});

export default ProtocolModule;
