import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import {
  bscTestnet
} from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'MyApp',
  projectId: 'f5f83f4a661c87ac62ff53bbb3f6e652',   // IMPORTANT
  chains: [bscTestnet],
  ssr: false, // allow nextjs SSR
});
