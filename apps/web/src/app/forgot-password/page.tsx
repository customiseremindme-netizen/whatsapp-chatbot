import type { Metadata } from "next";
import { ForgotForm } from "../../components/auth-form";
export const metadata: Metadata = { title: "Choose a new password" };
export default function Page() {
  return <ForgotForm />;
}
