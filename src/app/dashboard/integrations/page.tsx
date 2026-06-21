import { Boxes } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="Integrations"
      description="Browse the full catalog of integrations and MCP servers."
      icon={Boxes}
    />
  );
}
