import type { Metadata } from "next";
import { TokenForm } from "../../components/token-form";
export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
};
export default function Page() {
  return <TokenForm mode="reset-password" />;
}
