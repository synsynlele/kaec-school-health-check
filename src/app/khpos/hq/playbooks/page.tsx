import type { Metadata } from "next";
import { RolePlaybookLibrary } from "@/components/khpos/RolePlaybookLibrary";
export const metadata:Metadata={title:"Leadership playbooks · KAEC HQ",robots:{index:false,follow:false}};
export default function Page(){return <RolePlaybookLibrary scope="hq"/>;}
