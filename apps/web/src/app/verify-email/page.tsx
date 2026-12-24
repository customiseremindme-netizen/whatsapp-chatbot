import type { Metadata } from "next";
import { TokenForm } from "../../components/token-form";
export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false },
};
export default function Page() {
  return <TokenForm mode="verify-email" />;
}
