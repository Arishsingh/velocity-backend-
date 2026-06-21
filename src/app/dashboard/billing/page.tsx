import { CreditCard } from "lucide-react";

import ComingSoon from "@/components/dashboard/ComingSoon";

export default function Page() {
  return (
    <ComingSoon
      title="Billing & Subscription"
      description="Plan, usage, and invoices."
      icon={CreditCard}
    />
  );
}
