import type { Metadata } from "next";
import { RegisterForm } from "../../components/auth-form";
import { previewOf } from "../../lib/demo";
import { readPricing } from "../../lib/server";
export const metadata: Metadata = { title: "Create your free account" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { template, plan } = await searchParams;
  const chosen =
    typeof plan === "string"
      ? (await readPricing())?.plans.find((p) => p.id === plan && !p.isDefault)
      : undefined;
  return (
    <RegisterForm
      chatbot={typeof template === "string" ? previewOf(template) : null}
      plan={
        chosen
          ? {
              id: chosen.id,
              name: chosen.name,
              monthlyPaise: chosen.monthlyPaise,
            }
          : null
      }
    />
  );
}
