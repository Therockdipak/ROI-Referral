import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import {
    bsc,
    bscTestnet,
    anvil,
    localhost
} from 'wagmi/chains';

export const config = getDefaultConfig({
    appName: 'App',
    projectId: 'YOUR_PROJECT_ID',
    chains: [
        // bsc,
        bscTestnet,
        // anvil,
        // {...localhost, id: 31337}
    ],
    ssr: false,
});
