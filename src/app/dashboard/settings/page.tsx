import { Settings } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="Settings"
      description="Workspace, security, and preferences."
      icon={Settings}
    />
  );
}
