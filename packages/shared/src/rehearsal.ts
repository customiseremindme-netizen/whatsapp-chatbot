import {
  answerHints,
  choiceHint,
  condition,
  expectedValue,
  interpolate,
  nextNode,
  validAnswer,
  type Flow,
  type FlowNode,
} from "./flows";
/** A chatbot conversation that happens only on the screen. */
export interface Rehearsal {
  lines: {
    from: "customer" | "chatbot";
    text: string;
    options?: FlowNode["data"]["options"];
  }[];
  /** What the chatbot wrote down. */
  values: Record<string, string>;
  tags: string[];
  leadSaved: boolean;
  /** The step where the chatbot is now, or the one that leads nowhere after `FAILED`. */
  at: string;
  state:
    "RUNNING" | "WAITING" | "SLEEPING" | "HANDOFF" | "COMPLETED" | "FAILED";
}
/**
 * Plays a chatbot without a phone, a database or a worker, so a draft can be tried before any
 * customer meets it. The rules are those of the engine in packages/core. An integration test
 * holds the same conversations with both and compares every word.
 */
export function rehearse(
  flow: Flow,
  before: Rehearsal | null,
  /** `"continue"` ends a waiting time at once. */
  input: { text: string; optionId?: string } | "continue",
): Rehearsal {
  const play: Rehearsal = before
    ? structuredClone(before)
    : {
        lines: [],
        values: { phone: "+919876543210" },
        tags: [],
        leadSaved: false,
        at: flow.nodes.find((n) => n.type === "start")?.id ?? "",
        state: "RUNNING",
      };
  const find = (id = play.at) => flow.nodes.find((n) => n.id === id);
  const go = (target: string | undefined) => {
    if (target && find(target)) play.at = target;
    else play.state = "FAILED";
  };
  const say = (text: string, options?: FlowNode["data"]["options"]) => {
    if (text.trim())
      play.lines.push({
        from: "chatbot",
        text: interpolate(text, play.values),
        ...(options ? { options } : {}),
      });
  };
  if (input !== "continue")
    play.lines.push({ from: "customer", text: input.text });
  if (play.state === "SLEEPING") {
    // Messages during a waiting time are kept for the team but do not shorten it.
    if (input !== "continue") return play;
    play.state = "RUNNING";
    go(nextNode(flow, play.at));
  } else if (play.state === "WAITING" && input !== "continue") {
    const node = find();
    if (node && ["buttons", "list"].includes(node.type)) {
      const option = node.data.options.find((o) => o.id === input.optionId);
      if (!option) {
        say(choiceHint);
        return play;
      }
      play.values[node.data.variable] = option.title;
      play.state = "RUNNING";
      go(
        flow.edges.find(
          (e) =>
            e.source === node.id && e.sourceHandle === `option:${option.id}`,
        )?.target,
      );
    } else if (node) {
      if (!validAnswer(node.data.inputKind, input.text)) {
        say(answerHints[node.data.inputKind]);
        return play;
      }
      play.values[node.data.variable] = input.text.trim();
      play.state = "RUNNING";
      go(nextNode(flow, node.id));
    }
  } else if (before) return play;
  for (let steps = 0; play.state === "RUNNING"; steps++) {
    const node = find();
    if (!node || steps === 100) {
      play.state = "FAILED";
      break;
    }
    const { text, variable, value, operator, options } = node.data;
    switch (node.type) {
      case "text":
        say(text);
        break;
      case "ask":
        say(text);
        play.state = "WAITING";
        break;
      case "buttons":
      case "list":
        say(text, options);
        play.state = "WAITING";
        break;
      case "delay":
        play.state = "SLEEPING";
        break;
      case "set_variable":
        play.values[variable] = interpolate(value, play.values);
        break;
      case "condition":
        go(
          nextNode(
            flow,
            node.id,
            condition(
              play.values[variable],
              operator,
              expectedValue(flow, node.data, play.values),
            ),
          ),
        );
        continue;
      case "apply_tag":
        play.tags = [...new Set([...play.tags, value])];
        break;
      case "remove_tag":
        play.tags = play.tags.filter((tag) => tag !== value);
        break;
      case "create_lead":
        play.leadSaved = true;
        break;
      case "handoff":
        say(text || "A teammate will help you shortly.");
        play.state = "HANDOFF";
        break;
      case "end":
        play.state = "COMPLETED";
        break;
    }
    if (play.state === "RUNNING") go(nextNode(flow, node.id));
  }
  return play;
}
