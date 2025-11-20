// @ts-ignore
import {bsc, bscTestnet, hardhat} from "wagmi/chains";

export const SCAN_LINK = 'https://testnet.bscscan.com'


export const contracts: {
    [key: number]: {
        main: `0x${string}`;
        usdt: `0x${string}`;
        // vip: `0x${string}`;
        // treasury: `0x${string}`;
    }
} = {
    // [bscTestnet.id]: {
    //     main: '0xE7397FD94b51586B15F6435403C1c0C374Ed077a',
    //     usdt: '0xd6beb6cdab0f23e0663a9aa1d201a3bf10e34efe',
    //     pool: '0xDa715C7b0eF882FDE0d90aB41582CE8B5d557Acd',
    // },
    [hardhat.id]: {
        main: '0xD4858c36E4D9C22dE99D9784C27fC3E25EA75e36',
        usdt: '0x81992f6E4fcECEFa149219671234350e61a47b54',
        // vip: '0xc6e7DF5E7b4f2A278906862b61205850344D4e7d',
        // treasury: '0xc6e7DF5E7b4f2A278906862b61205850344D4e7d',
    },
    [bscTestnet.id]: {
        main: '0x23b904592E11AE17e3017BfDbB7a54c7B6970849',
        usdt: '0x909e1fad834a07021693576173815431183A2Da8',
        // vip: '0x40D9D29f6233f9c34794e9542194a43De5DaCf5B',
        // treasury: '0xa15722E709139Cc8C3637f41900b3D6fCfc86F9D',
    },
    [bsc.id]: {
        main: '0xB40D386b28fC71e47bC3A9c18895beeae9EF4f06',
        usdt: '0x55d398326f99059fF775485246999027B3197955',
        // vip: '0xA958Ed897304F4AB62d106fF913AcB367923F9DD',
        // treasury: '0xA958Ed897304F4AB62d106fF913AcB367923F9DD',
    },
}


export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
export const DEFAULT_REFERRER = '0xa15722E709139Cc8C3637f41900b3D6fCfc86F9D'
