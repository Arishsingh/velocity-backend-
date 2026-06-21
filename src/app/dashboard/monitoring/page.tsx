import { Activity } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="Monitoring"
      description="Live health, alerts, and uptime for your workflows."
      icon={Activity}
    />
  );
}
