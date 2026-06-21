import { Users } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="Team & Members"
      description="Invite teammates and manage roles."
      icon={Users}
    />
  );
}
