import { interactiveSchema, type InteractiveMessage } from "@portalflow/shared";
export interface OutgoingMessage {
  messageId: string;
  to: string;
  text: string;
  interactive?: InteractiveMessage;
}
export interface WhatsAppProvider {
  readonly name: string;
  send(
    input: OutgoingMessage,
  ): Promise<{ providerId: string; status: "SENT" | "DELIVERED" }>;
}
/** A failure whose cause is known. `message` is shown to the business, so it must be plain and safe. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly options: {
      retryable: boolean;
      retryAfterMs?: number;
      connectionBroken?: boolean;
      code?: number;
    },
  ) {
    super(message);
  }
}
export class MockWhatsAppProvider implements WhatsAppProvider {
  readonly name = "mock";
  async send(input: OutgoingMessage) {
    if (input.interactive) interactiveSchema.parse(input.interactive);
    return {
      providerId: `mock-out-${input.messageId}`,
      status: "DELIVERED" as const,
    };
  }
}
