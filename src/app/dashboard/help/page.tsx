import { HelpCircle } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="Help Center"
      description="Guides, docs, and support."
      icon={HelpCircle}
    />
  );
}
