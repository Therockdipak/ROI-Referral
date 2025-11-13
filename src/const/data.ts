import {
  DollarSign,
  TrendingUp,
  Droplets,
  RotateCcw,
  Building,
  Users,
  Wallet,
  UserCheck,
  Landmark,
  icons,
  UsersRound,
  ChartNoAxesCombined,
  User,
  BarChart3,
  Home,
  ShoppingCart,
  HelpCircle,
  Megaphone,
  Gift, Handshake, History, Currency,
  LayoutDashboard,
  ShoppingBag,
  SquareKanban
} from "lucide-react";

export const transactions = [
  {
    type: "TOPUP",
    amount: 25.0,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
  {
    type: "TOPUP",
    amount: 25.0,
    username: "0x123456789abcdef  ",
    hash: "0xabcdef987654321",
    timestamp: "2025-08-14 13:20",
  },
  {
    type: "TOPUP",
    amount: 25.0,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
  {
    type: "TOPUP",
    amount: 25.0,
    username: "0x123456789abcdef  ",
    hash: "0xabcdef987654321",
    timestamp: "2025-08-14 13:20",
  },
  {
    type: "TOPUP",
    amount: 25.0,
    username: "0x123456789abcdef  ",
    hash: "0xabcdef987654321",
    timestamp: "2025-08-14 13:20",
  },
];
export const sampleData = [
  { time: "(14-13:03 PM)", amount: 50 },
  { time: "(15-12:33 PM)", amount: 90 },
  { time: "(15-14:00 PM)", amount: 150 },
  { time: "(15-15:30 PM)", amount: 80 },
];

export const depositData = [
  {
    id: "1",
    name: "Total Deposits",
    icon: Landmark,
    price: "5594",
    value: "Deposits across system",
  },
  {
    id: "2",
    name: "Total Participants",
    icon: UsersRound,
    price: "1591",
    value: "Unique users",
  },
  {
    id: "3",
    name: "Total Deposits",
    icon: ChartNoAxesCombined,
    price: "$707,037.50",
    value: "Total deposit value in USD",
  },
  {
    id: "4",
    name: "Active Deposits",
    icon: User,
    price: "3,776.00",
    value: "No. of deposits with 0 missed top-ups",
  },
];

export const columns = [
  { Header: "Type", accessor: "type" },
  { Header: "Amount", accessor: "amount" },
  { Header: "User", accessor: "user" },
  { Header: "Hash", accessor: "hash" },
  { Header: "Timestamp", accessor: "timestamp" },
];

export const data = [
  {
    type: "DEPOSIT",
    amount: "$50.00",
    user: "0xf578...d927",
    hash: "0x60ce...cd76",
    timestamp: "27/01 01:50",
  },
  // more rows...
];

export const rewardData = [
  {
    amountUsdt: 3.125,
    amountDcn: 0.3941,
    deductionDcn: 0.0207,
    rate: 7.5333,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
  {
    amountUsdt: 3.125,
    amountDcn: 0.7841,
    deductionDcn: 0.0107,
    rate: 7.5333,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
  {
    amountUsdt: 6.125,
    amountDcn: 0.9841,
    deductionDcn: 0.0307,
    rate: 7.5333,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
  {
    amountUsdt: 12.50,
    amountDcn: 0.071,
    deductionDcn: 0.1207,
    rate: 7.5333,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
  {
    amountUsdt: 1.5625,
    amountDcn: 0.3521,
    deductionDcn: 0.0007,
    rate: 7.5333,
    username: "0x123456789abcdef",
    hash: "0x123456789abcdef",
    timestamp: "2025-08-14 14:35",
  },
];  
export const statsTop = [
  {
    title: "Available Referral Rewards",
    value: "$0.00",
    subtitle: "USDT",
    icon: Gift,
  },
  {
    title: "Claimed Rewards",
    value: "$0.00",
    subtitle: "USDT",
    icon: Handshake,
  },
  {
    title: "Direct Referrals",
    value: "0",
    icon: UsersRound,
  },
  {
    title: "Last Claimed At",
    value: "0",
    icon: History,
  },
];

export const statsBottom = [
  {
    title: "Your team members",
    value: "0",
    icon: Handshake,
  },
  {
    title: "Team deposits",
    value: "$0.00",
    subtitle: "USDT",
    icon: Currency,
  },
];

export const menuItems = [
  { id: "Home", label: "Home", icon: Home, herf : "/" },
  // {
  //   id: "Dashboard",
  //   label: "Dashboard",
  //   icon: LayoutDashboard,
  //   herf : "/dashboard",
  // },
  // {
  //   id: "Refer & Earn",
  //   label: "Refer & Earn",
  //   icon: Gift,
  //   herf : "/refer-earn",
  // },
  // { id: "Sell", label: "Sell", icon: ShoppingBag, herf : "/sell" },
  // { id: "Plans", label: "Plans", icon: SquareKanban, herf : "/plans" },

 
];

export const bottomItems = [
  { id: "Promotional Tools", label: "Promotional Tools", icon: Megaphone },
  { id: "Graphs", label: "Graphs", icon: BarChart3 },
  { id: "Support", label: "Support", icon: HelpCircle },
];
