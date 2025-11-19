import { useEffect } from "react";
import { usePublicClient, useAccount } from "wagmi";

const TestBalance = () => {
  const client = usePublicClient();
  const { address } = useAccount();

  const test = async () => {
    const usdt = "0xA555065A4405Bc88EF3CfC3828e7E28475efF993";

    const bal = await client.readContract({
      address: usdt,
      abi: [
        {
          constant: true,
          inputs: [{ name: "owner", type: "address" }],
          name: "balanceOf",
          outputs: [{ name: "", type: "uint256" }],
          type: "function"
        }
      ],
      functionName: "balanceOf",
      args: [address],
    });

    console.log("🧪 Direct balance check:", bal);
  };

  useEffect(() => {
    test();
  }, []);

  return null;
};

export default TestBalance;