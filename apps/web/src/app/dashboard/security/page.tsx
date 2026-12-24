import { PageHeader } from "@portalflow/ui";
import { Devices } from "../../../components/security/devices";
import { ChangePassword } from "../../../components/security/password";
import { TwoStep } from "../../../components/security/two-step";
export default function Security() {
  return (
    <>
      <PageHeader title="Security">
        Your account opens your customers’ chats, so keep it to yourself.
      </PageHeader>
      <div className="space-y-6">
        <TwoStep />
        <Devices />
        <ChangePassword />
      </div>
    </>
  );
}
