import type { Metadata } from "next";
import { TokenForm } from "../../components/token-form";
export const metadata: Metadata = {
  title: "Join your team",
  robots: { index: false },
};
export default function Page() {
  return <TokenForm mode="accept-invitation" />;
}
