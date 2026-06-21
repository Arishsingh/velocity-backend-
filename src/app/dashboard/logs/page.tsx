import { ScrollText } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="System Logs"
      description="Audit trail of platform activity."
      icon={ScrollText}
    />
  );
}
