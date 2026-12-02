import type { Metadata } from "next";
import { NetworkGovernanceDesk } from "@/components/khpos/NetworkGovernanceDesk";
export const metadata:Metadata={title:"Network Governance | KAEC HQ",robots:{index:false,follow:false}};
export default function NetworkGovernancePage(){return <NetworkGovernanceDesk/>;}
