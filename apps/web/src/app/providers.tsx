"use client";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PlatformConfiguration } from "@portalflow/shared";
import { ConfirmProvider, Toaster } from "@portalflow/ui";
import { BrandingProvider } from "../components/branding";
export default function Providers({
  configuration,
  children,
}: {
  configuration: PlatformConfiguration;
  children: React.ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 10000 } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <BrandingProvider saved={configuration}>
        <ConfirmProvider>{children}</ConfirmProvider>
        <Toaster />
      </BrandingProvider>
    </QueryClientProvider>
  );
}
