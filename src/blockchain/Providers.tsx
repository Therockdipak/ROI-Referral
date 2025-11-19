'use client';

import React, {useEffect, useState} from 'react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {WagmiProvider} from 'wagmi';
import {RainbowKitProvider} from '@rainbow-me/rainbowkit';

import {config} from './wagmi';
import {getQueryVar} from "./query";
import {DEFAULT_REFERRER} from "./contracts";
import {ProtocolProvider} from "@/contexts/ProtocolContext";
import { ClientOnly } from "./ClientOnly";

const queryClient = new QueryClient();

export function Providers({children}: { children: React.ReactNode }) {

    useEffect(() => {
        const ref = getQueryVar('ref_id');
        if (typeof window !== 'undefined') {
            localStorage.setItem('ref_id', ref || DEFAULT_REFERRER);
        }
    }, []);

    return (
        <ClientOnly>
            <WagmiProvider config={config}>
                <QueryClientProvider client={queryClient}>
                    <RainbowKitProvider>
                        <ProtocolProvider>
                            {children}
                        </ProtocolProvider>
                    </RainbowKitProvider>
                </QueryClientProvider>
            </WagmiProvider>
        </ClientOnly>
    );
}
