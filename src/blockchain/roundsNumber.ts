import {formatEther} from "viem";

export const roundsNumber = (number: string | bigint, decimals: number = 2) => {
    return Number(number).toFixed(decimals);
}

export const roundWithFormat = (number: bigint | undefined, decimals: number = 2) => {
    return roundsNumber(formatEther(number || 0n), decimals);
}

export async function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function shortAddress(addr: string) {
    return addr
        ? addr.slice(0, 6) + "..." + addr.slice(-3)
        : "";
}
