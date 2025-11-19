import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import {
    bsc,
    bscTestnet,
    anvil,
    localhost
} from 'wagmi/chains';

export const config = getDefaultConfig({
    appName: 'App',
    projectId: 'f5f83f4a661c87ac62ff53bbb3f6e652',
    chains: [
        // bsc,
        bscTestnet,
        // anvil,
        // {...localhost, id: 31337}
    ],
    ssr: false,
});
