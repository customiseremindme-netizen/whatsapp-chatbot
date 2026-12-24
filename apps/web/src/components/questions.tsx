import { Plus } from "lucide-react";
export interface QuestionItem {
  question: string;
  answer: React.ReactNode;
}
export function Questions({ items }: { items: QuestionItem[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map(({ question, answer }) => (
        <details key={question} className="answer group">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 font-display text-lg font-bold transition-colors hover:text-link [&::-webkit-details-marker]:hidden">
            {question}
            <Plus
              aria-hidden
              size={22}
              className="shrink-0 text-link transition-transform duration-200 group-open:rotate-45"
            />
          </summary>
          <div className="max-w-2xl pb-6 leading-relaxed text-muted">
            {answer}
          </div>
        </details>
      ))}
    </div>
  );
}
/** Only answers that are true of the product today. */
export const questions = {
  number: {
    question: "Do I need a new phone number?",
    answer:
      "A new number is easiest. A number that you use in the normal WhatsApp app must be removed from that app first, so many shops keep it for personal chats and connect a second number. You can build and test your chatbot before you connect any number.",
  },
  coding: {
    question: "Do I need to know coding?",
    answer:
      "No. Pick a ready chatbot, change the words and press Publish. Connecting WhatsApp means copying four details from your Meta business account, and the page shows where to find each one.",
  },
  meta: {
    question: "Are there other costs?",
    answer:
      "Meta, the company behind WhatsApp, gives each number 1,000 free replies a month and then charges its own fee for each message. You pay Meta directly, and it is separate from our plans.",
  },
  empty: {
    question: "What happens when my messages run out?",
    answer:
      "The chatbot stops replying until the next month starts. We warn you before that. You can move to a larger plan or add a message pack at any time, and unused messages from a pack do not expire.",
  },
  cancel: {
    question: "Can I cancel?",
    answer:
      "Yes, with one button on the plan page. Your plan stays on until the date you paid for, then you return to the free plan. Your contacts and chats stay in place.",
  },
  safe: {
    question: "Who can see my customers?",
    answer:
      "Only the people you invite to your workspace. Every business has its own separate space, the keys you enter are stored encrypted, and you can ask for a second code from your phone at sign-in.",
  },
} satisfies Record<string, QuestionItem>;
