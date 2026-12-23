import { z } from "zod";
import {
  ProviderError,
  type OutgoingMessage,
  type WhatsAppProvider,
} from "./provider";
const graphBase = () =>
  (process.env.META_GRAPH_BASE_URL ?? "https://graph.facebook.com").replace(
    /\/$/,
    "",
  );
const graphVersion = () => process.env.META_GRAPH_VERSION ?? "v27.0";
/** Meta error codes a business can act on, in plain language. */
const explanations: Record<number, string> = {
  10: "This access token is missing WhatsApp permissions. Create a token with whatsapp_business_messaging and whatsapp_business_management.",
  190: "The WhatsApp access token has expired or was removed. Reconnect the number with a new permanent token.",
  200: "This access token is missing WhatsApp permissions. Create a token with whatsapp_business_messaging and whatsapp_business_management.",
  368: "Meta has temporarily restricted this WhatsApp account. Check Account Quality in WhatsApp Manager.",
  131005:
    "This access token cannot send from this number. Reconnect it with a token for the correct WhatsApp account.",
  131026:
    "WhatsApp could not deliver to this customer. The number may not use WhatsApp.",
  131030:
    "Meta test numbers can only message phone numbers added to the test recipient list in your Meta app.",
  131031:
    "Meta has locked this WhatsApp account. Check Account Quality in WhatsApp Manager.",
  131042:
    "Meta needs a payment method. Add one in WhatsApp Manager to continue after the free monthly replies.",
  131047:
    "More than 24 hours have passed since this customer's last message, so WhatsApp does not allow a normal reply.",
  131051: "WhatsApp does not support this message type.",
  133010:
    "This number is not registered for the WhatsApp Cloud API yet. Reconnect it and enter a 6-digit PIN.",
};
const brokenConnection = new Set([10, 190, 200, 368, 131005, 131031, 133010]);
const retryable = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131056]);
export const explainMetaError = (code: number | undefined, fallback: string) =>
  (code !== undefined && explanations[code]) || fallback;
const errorBody = z.object({
  error: z.object({
    code: z.number().optional(),
    message: z.string().optional(),
  }),
});
export async function graph(
  path: string,
  token: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<unknown> {
  let response: Response;
  const sending = (options.method ?? "GET") !== "GET";
  try {
    response = await fetch(`${graphBase()}/${graphVersion()}/${path}`, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    // A refused or unresolved connection never reached Meta. A timeout might have, so a
    // send is not repeated: Meta's status callback settles the real result.
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new ProviderError(
      timedOut
        ? "WhatsApp did not confirm this request in time."
        : "WhatsApp could not be reached.",
      { retryable: !timedOut || !sending, retryAfterMs: 5000 },
    );
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body;
  const parsed = errorBody.safeParse(body);
  const code = parsed.success ? parsed.data.error.code : undefined;
  throw new ProviderError(
    explainMetaError(
      code,
      `WhatsApp rejected the request${code === undefined ? "" : ` (code ${code})`}${
        parsed.success && parsed.data.error.message
          ? `: ${parsed.data.error.message.slice(0, 200)}`
          : "."
      }`,
    ),
    {
      code,
      retryable:
        (code !== undefined && retryable.has(code)) ||
        response.status === 429 ||
        (response.status >= 500 && !(code !== undefined && explanations[code])),
      retryAfterMs: 15000,
      connectionBroken:
        (code !== undefined && brokenConnection.has(code)) ||
        response.status === 401,
    },
  );
}
/** A saved contact address is +E.164, or a WhatsApp business-scoped user ID when no number is shared. */
export const recipientFields = (address: string) =>
  address.startsWith("+") ? { to: address.slice(1) } : { recipient: address };
export function messagePayload(input: OutgoingMessage) {
  const base = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    ...recipientFields(input.to),
    // Returned in every status callback, so a result can be matched even after a crash.
    biz_opaque_callback_data: input.messageId,
  };
  if (!input.interactive)
    return {
      ...base,
      type: "text",
      text: { body: input.text.slice(0, 4096), preview_url: true },
    };
  const { kind, options } = input.interactive;
  return {
    ...base,
    type: "interactive",
    interactive:
      kind === "buttons"
        ? {
            type: "button",
            body: { text: input.text.slice(0, 1024) },
            action: {
              buttons: options.map(({ id, title }) => ({
                type: "reply",
                reply: { id, title },
              })),
            },
          }
        : {
            type: "list",
            body: { text: input.text.slice(0, 4096) },
            action: {
              button: "Choose",
              sections: [
                {
                  title: "Options",
                  rows: options.map(({ id, title }) => ({ id, title })),
                },
              ],
            },
          },
  };
}
const sendResponse = z.object({
  messages: z.array(z.object({ id: z.string().min(1) })).min(1),
});
export class MetaCloudProvider implements WhatsAppProvider {
  readonly name = "meta";
  constructor(
    private readonly phoneNumberId: string,
    private readonly token: string,
  ) {}
  async send(input: OutgoingMessage) {
    const result = sendResponse.safeParse(
      await graph(`${this.phoneNumberId}/messages`, this.token, {
        method: "POST",
        body: messagePayload(input),
      }),
    );
    if (!result.success)
      throw new ProviderError("WhatsApp did not confirm this message.", {
        retryable: false,
      });
    return {
      providerId: result.data.messages[0]!.id,
      status: "SENT" as const,
    };
  }
}
// Webhook contract. Unknown fields and message types are accepted, because Meta adds them often.
const inboundMessage = z.object({
  id: z.string().min(1).max(512),
  from: z.string().optional(),
  from_user_id: z.string().optional(),
  timestamp: z.string().optional(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  button: z.object({ text: z.string() }).optional(),
  interactive: z
    .object({
      button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
    })
    .optional(),
  context: z.object({ id: z.string().optional() }).optional(),
  image: z.object({ caption: z.string().optional() }).optional(),
  video: z.object({ caption: z.string().optional() }).optional(),
  document: z
    .object({
      caption: z.string().optional(),
      filename: z.string().optional(),
    })
    .optional(),
  location: z
    .object({ latitude: z.number(), longitude: z.number() })
    .optional(),
});
const statusUpdate = z.object({
  id: z.string().min(1),
  status: z.string(),
  biz_opaque_callback_data: z.string().optional(),
  errors: z
    .array(
      z.object({ code: z.number().optional(), title: z.string().optional() }),
    )
    .optional(),
});
export const webhookSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            contacts: z
              .array(
                z.object({
                  wa_id: z.string().optional(),
                  user_id: z.string().optional(),
                  profile: z.object({ name: z.string().optional() }).optional(),
                }),
              )
              .optional(),
            messages: z.array(z.unknown()).optional(),
            statuses: z.array(z.unknown()).optional(),
          }),
        }),
      ),
    }),
  ),
});
export const parseInboundMessage = (value: unknown) =>
  inboundMessage.safeParse(value);
export const parseStatusUpdate = (value: unknown) =>
  statusUpdate.safeParse(value);
export type InboundMetaMessage = z.infer<typeof inboundMessage>;
/** Text the team sees, and whether the chatbot may treat it as a typed answer. */
export function inboundContent(message: InboundMetaMessage): {
  text: string;
  kind: "TEXT" | "MEDIA";
} {
  const choice =
    message.interactive?.button_reply ?? message.interactive?.list_reply;
  const typed = message.text?.body ?? choice?.title ?? message.button?.text;
  if (typed?.trim()) return { text: typed.slice(0, 4096), kind: "TEXT" };
  const caption =
    message.image?.caption ??
    message.video?.caption ??
    message.document?.caption ??
    message.document?.filename ??
    (message.location
      ? `${message.location.latitude}, ${message.location.longitude}`
      : undefined);
  const label = message.type.replace(/[^a-z_]/gi, "").replace(/_/g, " ");
  return {
    text: `[${label || "unsupported"} received]${caption ? ` ${caption}` : ""}`.slice(
      0,
      4096,
    ),
    kind: "MEDIA",
  };
}
