'use client';

import React, {useEffect} from 'react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {WagmiProvider} from 'wagmi';
import {RainbowKitProvider} from '@rainbow-me/rainbowkit';

import {config} from './wagmi';
import {getQueryVar} from "./query";
import {DEFAULT_REFERRER} from "./contracts";
import {ProtocolProvider} from "@/contexts/ProtocolContext";

const queryClient = new QueryClient();

export function Providers({children}: { children: React.ReactNode }) {
    useEffect(() => {
        if (typeof window === 'undefined') return;
        localStorage?.setItem('ref_id', getQueryVar('ref_id') || DEFAULT_REFERRER)
    }, [])
    return (
        <WagmiProvider config={config}>
            <QueryClientProvider client={queryClient}>
                <RainbowKitProvider>
                    <ProtocolProvider>
                        {children}
                    </ProtocolProvider>
                </RainbowKitProvider>
            </QueryClientProvider>
        </WagmiProvider>
    );
}
