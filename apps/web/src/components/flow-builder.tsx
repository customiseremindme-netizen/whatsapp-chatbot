"use client";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  ControlButton,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import {
  ArrowLeft,
  ChevronRight,
  Download,
  History,
  LayoutTemplate,
  Network,
  Play,
  Plus,
  Power,
  Redo2,
  Trash2,
  Undo2,
  Unlink,
  Upload,
  X,
} from "lucide-react";
import {
  flowProblems,
  flowSchema,
  nodeKinds,
  stepName,
  stepNames,
  type Flow,
  type NodeKind,
} from "@portalflow/shared";
import {
  Alert,
  Button,
  cn,
  Dialog,
  Loading,
  Notice,
  Status,
  toast,
  useConfirm,
} from "@portalflow/ui";
import { api, ApiError, post } from "../lib/api";
import {
  answerNames,
  earlier,
  edgeExit,
  exitKey,
  exits,
  insertStep,
  removeSteps,
  tidy,
  toFlow,
  usualExit,
  type CanvasNode,
  type Exit,
} from "../lib/flow-canvas";
import { message, time } from "../lib/format";
import { StepForm } from "./builder/step-form";
import {
  aboutStep,
  CanvasContext,
  Line,
  palette,
  StepCard,
  StepIcon,
} from "./builder/steps";
import { Try } from "./builder/try";
import { TemplatePicker } from "./template-picker";
import { useIdentity } from "./workspace";
interface Bot {
  id: string;
  name: string;
  draft: Flow;
  revision: number;
  priority: number;
  publishedVersion: number | null;
}
interface Version {
  id: string;
  number: number;
  data: Flow;
  createdAt: string;
}
const nodeTypes = Object.fromEntries(nodeKinds.map((kind) => [kind, StepCard])),
  edgeTypes = { default: Line },
  dragged = "application/portalflow-step";
const same = (a: Flow, b: Flow) =>
  JSON.stringify(flowSchema.parse(a)) === JSON.stringify(flowSchema.parse(b));
export function FlowBuilder({ id }: { id: string }) {
  const me = useIdentity();
  // Always starts from what is saved now, and leaves the draft alone while someone edits it.
  const bot = useQuery({
    queryKey: ["bot", me.tenant.id, id],
    queryFn: () => api<Bot>(`/bots/${id}`),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (bot.data)
    return (
      <ReactFlowProvider key={bot.dataUpdatedAt}>
        <Editor bot={bot.data} onReload={() => void bot.refetch()} />
      </ReactFlowProvider>
    );
  return (
    <div className="p-5 sm:p-8">
      {bot.error ? (
        <Alert>
          {bot.error.message}{" "}
          <Link href="/dashboard/bots" className="font-bold underline">
            See all chatbots
          </Link>
        </Alert>
      ) : (
        <Loading label="Opening the chatbot" rows={5} />
      )}
    </div>
  );
}
type View = "none" | "steps" | "step" | "test";
function Editor({ bot, onReload }: { bot: Bot; onReload: () => void }) {
  const me = useIdentity(),
    client = useQueryClient(),
    canvas = useReactFlow<CanvasNode>(),
    router = useRouter(),
    confirm = useConfirm();
  const { id } = bot,
    editable = ["OWNER", "ADMIN", "MANAGER"].includes(me.role);
  const [first] = useState(() => flowSchema.parse(bot.draft));
  const [nodes, setNodes] = useState<CanvasNode[]>(first.nodes),
    [edges, setEdges] = useState<Edge[]>(first.edges),
    [name, setName] = useState(bot.name),
    [dirty, setDirty] = useState(false),
    [saving, setSaving] = useState(false),
    [publishing, setPublishing] = useState(false),
    [error, setError] = useState<unknown>(null),
    [published, setPublished] = useState(bot.publishedVersion),
    [past, setPast] = useState<Flow[]>([]),
    [future, setFuture] = useState<Flow[]>([]),
    [view, setView] = useState<View>("none"),
    [chosen, setChosen] = useState<Exit | null>(null),
    // The place under a step that is being dragged in.
    [over, setOver] = useState<Exit | null>(null),
    [fresh, setFresh] = useState(""),
    [testing, setTesting] = useState(""),
    [picking, setPicking] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLHeadingElement>(null),
    lastMark = useRef({ tag: "", at: 0 }),
    revision = useRef(bot.revision),
    savingNow = useRef(false);
  const graph = useMemo(() => toFlow(nodes, edges), [nodes, edges]);
  const latest = useRef({ graph, name, dirty });
  useEffect(() => {
    latest.current = { graph, name, dirty };
  });
  const versions = useQuery({
    queryKey: ["versions", id],
    queryFn: () => api<Version[]>(`/bots/${id}/versions`),
  });
  const numbers = useQuery({
    queryKey: ["connections", me.tenant.id],
    queryFn: () => api<unknown[]>("/whatsapp/connections"),
    enabled: editable,
  });
  const active = nodes.find((n) => n.selected),
    shown: View = view === "step" && !active ? "none" : view;
  const problems = useMemo(() => flowProblems(graph), [graph]);
  const live = versions.data?.find((v) => v.number === published);
  const unpublished = useMemo(
    () => !published || (!!live && !same(live.data, graph)),
    [published, live, graph],
  );
  /** Remembers the chatbot before a change. Typing in one field counts as one change. */
  function mark(tag = "") {
    const now = Date.now(),
      typing =
        tag && lastMark.current.tag === tag && now - lastMark.current.at < 1500;
    lastMark.current = { tag, at: now };
    if (!typing) setPast((flows) => [...flows.slice(-49), graph]);
    setFuture([]);
    setDirty(true);
  }
  function show(flow: Pick<Flow, "nodes" | "edges">) {
    setNodes(flow.nodes.map((n) => ({ ...n, selected: n.id === active?.id })));
    setEdges(flow.edges);
    setDirty(true);
  }
  function travel(back: boolean) {
    const flow = (back ? past : future).at(-1);
    if (!flow || !editable) return;
    (back ? setPast : setFuture)((flows) => flows.slice(0, -1));
    (back ? setFuture : setPast)((flows) => [...flows, graph]);
    lastMark.current.tag = "";
    show(flow);
  }
  const save = useCallback(async () => {
    if (!editable || savingNow.current) return null;
    savingNow.current = true;
    setSaving(true);
    setError(null);
    const { graph: draft, name } = latest.current;
    try {
      const result = await api<Bot>(`/bots/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name,
          draft,
          revision: revision.current,
          priority: bot.priority,
        }),
      });
      revision.current = result.revision;
      const now = latest.current;
      if (now.graph === draft && now.name === name) setDirty(false);
      return result;
    } catch (e) {
      setError(e);
      return null;
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }, [id, editable, bot.priority]);
  useEffect(() => {
    if (!dirty || saving || error) return;
    const timer = setTimeout(() => void save(), 1200);
    return () => clearTimeout(timer);
  }, [graph, name, dirty, saving, error, save]);
  // Leaving the page within that second must not lose the last words.
  useEffect(
    () => () => {
      if (latest.current.dirty) void save();
      void client.invalidateQueries({ queryKey: ["bots"] });
    },
    [save, client],
  );
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        (event.target as Element).closest("input, textarea, select, dialog")
      )
        return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      event.preventDefault();
      travel(key === "z" && !event.shiftKey);
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  });
  const target = over ?? chosen ?? usualExit(nodes, edges, active);
  /** The place in the chatbot at a point on the screen: a +, a line or a step. */
  function exitAt(x: number, y: number) {
    for (const element of document.elementsFromPoint(x, y)) {
      const plus = element.closest<HTMLElement>("[data-exit]")?.dataset.exit,
        line = element.closest<SVGElement>(".react-flow__edge")?.dataset.id,
        step = element.closest<HTMLElement>(".react-flow__node")?.dataset.id;
      const edge = edges.find(({ id }) => id === line),
        node = nodes.find(({ id }) => id === step);
      const exit =
        nodes.flatMap(exits).find((each) => exitKey(each) === plus) ??
        (edge ? edgeExit(edge) : node && usualExit(nodes, edges, node));
      if (exit) return exit;
    }
    return null;
  }
  function add(
    kind: NodeKind,
    at: Exit | null,
    position?: { x: number; y: number },
  ) {
    mark();
    const result = insertStep(nodes, edges, kind, at, position);
    setNodes(result.nodes);
    setEdges(result.edges);
    setChosen(null);
    setFresh(result.added);
    setView("step");
    const { x, y } = result.nodes.at(-1)!.position;
    if (!position) center(x, y);
  }
  function center(x: number, y: number) {
    void canvas.setCenter(x + 120, y + 60, {
      zoom: Math.max(0.8, canvas.getZoom()),
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 400,
    });
  }
  function open(stepId: string) {
    setNodes((all) => all.map((n) => ({ ...n, selected: n.id === stepId })));
    setTesting("");
    setView("step");
    const step = nodes.find((n) => n.id === stepId);
    if (step) center(step.position.x, step.position.y);
  }
  function erase(steps: string[], lines: string[]) {
    mark();
    const result = steps.length
      ? removeSteps(nodes, edges, steps)
      : { nodes, edges: edges.filter((edge) => !lines.includes(edge.id)) };
    setNodes(result.nodes);
    setEdges(result.edges);
  }
  const onStep = useCallback(
    (stepId: string) => {
      setTesting(stepId);
      const step = stepId && canvas.getNode(stepId);
      if (step) center(step.position.x, step.position.y);
    },
    // The canvas stays the same for as long as this chatbot is open.
    [canvas],
  );
  function changeNodes(changes: NodeChange<CanvasNode>[]) {
    setNodes((all) => applyNodeChanges(changes, all));
    if (changes.some((c) => c.type === "select" && c.selected)) {
      setTesting("");
      setChosen(null);
      setView("step");
    }
    if (changes.some((c) => c.type === "position" && c.dragging))
      setDirty(true);
  }
  async function publish() {
    if (problems.length) {
      setView("steps");
      requestAnimationFrame(() => panel.current?.focus());
      return;
    }
    setPublishing(true);
    try {
      const saved = await save();
      if (!saved) return;
      const { version } = await post<{ version: number }>(
        `/bots/${id}/publish`,
        { revision: saved.revision },
      );
      setPublished(version);
      toast(`Version ${version} is published and answers customers.`);
      await client.invalidateQueries({ queryKey: ["versions", id] });
    } catch (e) {
      setError(e);
    } finally {
      setPublishing(false);
    }
  }
  async function stop() {
    if (
      !(await confirm({
        title: "Stop this chatbot?",
        text: "It no longer answers new customers. Chats that already started go on to their end. You can publish again at any time.",
        action: "Stop the chatbot",
        danger: true,
      }))
    )
      return;
    try {
      await post(`/bots/${id}/unpublish`);
      setPublished(null);
      toast("The chatbot has stopped.");
    } catch (e) {
      setError(e);
    }
  }
  async function remove() {
    if (
      !(await confirm({
        title: `Delete “${name}”?`,
        text: "The chatbot and its older versions disappear. Leads and chats stay.",
        action: "Delete the chatbot",
        danger: true,
      }))
    )
      return;
    try {
      await api(`/bots/${id}`, { method: "DELETE" });
      setDirty(false);
      latest.current.dirty = false;
      void client.invalidateQueries({ queryKey: ["subscription"] });
      toast(`“${name}” is deleted.`);
      router.push("/dashboard/bots");
    } catch (e) {
      setError(e);
    }
  }
  function replace(flow: Flow, text: string) {
    mark();
    setNodes(structuredClone(flow.nodes));
    setEdges(structuredClone(flow.edges));
    toast(text);
    requestAnimationFrame(() => void canvas.fitView(opening(flow)));
  }
  const context = useMemo(
    () => ({
      editable,
      problems: new Map(
        problems.flatMap(({ nodeId, text }) =>
          nodeId ? [[nodeId, text] as const] : [],
        ),
      ),
      taken: new Set(edges.map((edge) => exitKey(edgeExit(edge)))),
      target: target && shown !== "test" ? exitKey(target) : "",
      testing,
      onPick: (exit: Exit) => {
        setChosen(exit);
        setView("steps");
        requestAnimationFrame(() => panel.current?.focus());
      },
      onCut: (edge: string) => erase([], [edge]),
      choiceTitle: (variable: string, choice: string) =>
        choicesOf(nodes, variable)?.find((o) => o.id === choice)?.title,
    }),
    // Everything the callbacks use comes from the values listed here.
    [editable, problems, edges, nodes, testing, shown, chosen, over],
  );
  // Lines are thin, so the + on a line also offers to remove it.
  const cuttable =
    chosen && edges.find((edge) => exitKey(edgeExit(edge)) === exitKey(chosen));
  const close = () => {
    setView("none");
    setTesting("");
    setChosen(null);
    setNodes((all) => all.map((n) => ({ ...n, selected: false })));
  };
  return (
    <CanvasContext.Provider value={context}>
      <h1 className="sr-only">Edit a chatbot</h1>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-2.5 sm:px-5">
        <Link
          href="/dashboard/bots"
          aria-label="All chatbots"
          className="grid size-10 shrink-0 place-content-center rounded-xl transition-colors hover:bg-sunken"
        >
          <ArrowLeft size={19} />
        </Link>
        <div className="min-w-0 flex-1">
          <input
            aria-label="Chatbot name"
            value={name}
            maxLength={100}
            readOnly={!editable}
            className="-ml-2 block w-full max-w-sm truncate rounded-lg bg-transparent px-2 py-0.5 font-display text-lg font-extrabold transition-colors hover:bg-page focus:bg-page"
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
          />
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {published ? (
              <Status tone="good">Answering customers</Status>
            ) : (
              <Status tone="plain">Not published</Status>
            )}
            {published && unpublished && (
              <Status tone="warning">New changes not published</Status>
            )}
            {editable && (
              <span>
                {saving ? "Saving…" : dirty ? "Not saved yet" : "Draft saved"}
              </span>
            )}
          </div>
        </div>
        <div className="flex w-full items-center justify-end gap-1.5 sm:w-auto">
          {editable && (
            <div className="mr-auto flex sm:mr-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Undo"
                title="Undo"
                disabled={!past.length}
                onClick={() => travel(true)}
              >
                <Undo2 size={18} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Redo"
                title="Redo"
                disabled={!future.length}
                onClick={() => travel(false)}
              >
                <Redo2 size={18} />
              </Button>
            </div>
          )}
          <Button
            variant="outline"
            aria-pressed={shown === "test"}
            onClick={() => {
              if (shown === "test") return close();
              close();
              setView("test");
            }}
          >
            <Play aria-hidden size={16} />
            Test
          </Button>
          {editable && (
            <Button
              variant="accent"
              loading={publishing}
              disabled={!!published && !unpublished}
              onClick={() => void publish()}
            >
              Publish
            </Button>
          )}
        </div>
      </div>
      {!!error && (
        <Alert className="m-3 mb-0">
          {message(error)}
          {error instanceof ApiError && error.status === 409 && (
            <Button
              variant="outline"
              size="small"
              className="mt-3 flex"
              onClick={onReload}
            >
              Open the latest version
            </Button>
          )}
          {!(error instanceof ApiError && error.status === 409) && dirty && (
            <Button
              variant="outline"
              size="small"
              className="mt-3 flex"
              onClick={() => void save()}
            >
              Save again
            </Button>
          )}
        </Alert>
      )}
      <div className="flex min-h-0 flex-1">
        <div
          className="relative min-w-0 flex-1 bg-page"
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes(dragged)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            // The + of the place under the pointer lights up.
            const place = exitAt(e.clientX, e.clientY);
            if ((place && exitKey(place)) !== (over && exitKey(over)))
              setOver(place);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Element | null))
              setOver(null);
          }}
          onDrop={(e) => {
            const kind = e.dataTransfer.getData(dragged) as NodeKind;
            if (!nodeKinds.includes(kind) || !editable) return;
            e.preventDefault();
            const place = exitAt(e.clientX, e.clientY),
              { x, y } = canvas.screenToFlowPosition({
                x: e.clientX,
                y: e.clientY,
              });
            setOver(null);
            if (place) add(kind, place);
            else add(kind, null, { x: x - 120, y: y - 30 });
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={changeNodes}
            onEdgesChange={(changes: EdgeChange[]) =>
              setEdges((all) => applyEdgeChanges(changes, all))
            }
            onConnect={(connection) => {
              mark();
              const taken = exitKey({
                source: connection.source,
                handle: connection.sourceHandle,
              });
              // An exit leads to one step, so a new line takes the place of the old one.
              setEdges((all) =>
                addEdge(
                  { ...connection, id: crypto.randomUUID() },
                  all.filter((edge) => exitKey(edgeExit(edge)) !== taken),
                ),
              );
            }}
            isValidConnection={({ source, target }) => source !== target}
            onNodeDragStart={() => mark()}
            onPaneClick={() => shown === "step" && setView("none")}
            onBeforeDelete={async ({ nodes: gone, edges: cut }) => {
              if (editable)
                erase(
                  gone.map((n) => n.id),
                  cut.map((edge) => edge.id),
                );
              return false;
            }}
            nodesDraggable={editable}
            nodesConnectable={editable}
            deleteKeyCode={editable ? ["Backspace", "Delete"] : null}
            fitView
            fitViewOptions={opening(first)}
            minZoom={0.25}
            maxZoom={1.6}
            panOnScroll
            zoomOnDoubleClick={false}
            attributionPosition="top-right"
          >
            <Background gap={22} size={1.6} />
            <Controls showInteractive={false} fitViewOptions={{ maxZoom: 1 }}>
              {editable && (
                <ControlButton
                  title="Put the steps in order"
                  aria-label="Put the steps in order"
                  onClick={() => {
                    mark();
                    setNodes(tidy(nodes, edges));
                    requestAnimationFrame(
                      () => void canvas.fitView({ maxZoom: 1, duration: 300 }),
                    );
                  }}
                >
                  <Network aria-hidden />
                </ControlButton>
              )}
            </Controls>
          </ReactFlow>
          {editable && (
            <Button
              className="absolute bottom-4 right-4 z-10 shadow-lg lg:hidden"
              onClick={() => setView("steps")}
            >
              <Plus aria-hidden size={17} />
              Add a step
            </Button>
          )}
        </div>
        <aside
          aria-label="Steps and settings"
          className={cn(
            "border-line bg-surface lg:static lg:z-auto lg:flex lg:h-auto lg:w-[23rem] lg:shrink-0 lg:flex-col lg:rounded-none lg:border-l lg:shadow-none",
            shown === "none"
              ? "hidden"
              : "enter fixed inset-x-0 bottom-0 z-30 flex h-[70dvh] flex-col rounded-t-2xl border-t shadow-2xl lg:animate-none",
          )}
        >
          <div className="flex min-h-14 items-center gap-3 border-b border-line px-5">
            {shown === "step" && active && (
              <StepIcon kind={active.type ?? "text"} />
            )}
            <h2
              ref={panel}
              tabIndex={-1}
              className="min-w-0 flex-1 truncate font-bold outline-none"
            >
              {shown === "test"
                ? "Test the chatbot"
                : shown === "step" && active
                  ? stepName({ type: active.type ?? "text", data: active.data })
                  : editable
                    ? "Add a step"
                    : "Chatbot"}
            </h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label={shown === "test" ? "Close the test" : "Done"}
              className={cn("-mr-2", shown === "none" && "hidden")}
              onClick={close}
            >
              <X size={18} />
            </Button>
          </div>
          {shown === "test" ? (
            <Try
              botId={id}
              flow={graph}
              published={published}
              editable={editable}
              onStep={onStep}
              onOpen={open}
            />
          ) : shown === "step" && active ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <StepForm
                key={active.id}
                node={active}
                editable={editable}
                fresh={fresh === active.id}
                problems={problems
                  .filter((problem) => problem.nodeId === active.id)
                  .map((problem) => problem.text)}
                names={answerNames(earlier(nodes, edges, active.id))}
                choices={(variable) => choicesOf(nodes, variable)}
                onChange={(key, value) => {
                  mark(`${active.id}.${key}`);
                  setNodes((all) =>
                    all.map((n) =>
                      n.id === active.id
                        ? { ...n, data: { ...n.data, [key]: value } }
                        : n,
                    ),
                  );
                  // A choice that is gone leaves no line behind.
                  if (key === "options") {
                    const left = exits({
                      ...active,
                      data: { ...active.data, [key]: value },
                    }).map(exitKey);
                    setEdges((all) =>
                      all.filter(
                        (edge) =>
                          edge.source !== active.id ||
                          left.includes(exitKey(edgeExit(edge))),
                      ),
                    );
                  }
                }}
                onCopy={() => {
                  mark();
                  const copy: CanvasNode = {
                    ...active,
                    id: crypto.randomUUID(),
                    position: {
                      x: active.position.x + 280,
                      y: active.position.y,
                    },
                  };
                  setNodes((all) => [
                    ...all.map((n) => ({ ...n, selected: false })),
                    copy,
                  ]);
                  setFresh(copy.id);
                }}
                onDelete={() => {
                  erase([active.id], []);
                  setView("none");
                }}
              />
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
              {problems.length > 0 && (
                <section
                  aria-label="To correct"
                  className="rounded-xl bg-warn-soft p-4 text-sm text-warn"
                >
                  <h3 className="font-bold">
                    {problems.length === 1
                      ? "Correct this before you publish"
                      : `Correct these ${problems.length} things before you publish`}
                  </h3>
                  <ul className="mt-2 space-y-1">
                    {problems.slice(0, 8).map(({ text, nodeId }, index) => {
                      const step = nodes.find((n) => n.id === nodeId);
                      return (
                        <li key={index}>
                          {step ? (
                            <button
                              type="button"
                              className="flex min-h-10 w-full cursor-pointer items-center gap-2 text-left hover:underline"
                              onClick={() => open(step.id)}
                            >
                              <span className="min-w-0 flex-1">
                                <b>
                                  {stepName({
                                    type: step.type ?? "text",
                                    data: step.data,
                                  })}
                                </b>
                                : {text}
                              </span>
                              <ChevronRight
                                aria-hidden
                                size={16}
                                className="shrink-0"
                              />
                            </button>
                          ) : (
                            text
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
              {published && numbers.data?.length === 0 && (
                <Notice>
                  <p>Customers cannot reach this chatbot yet.</p>
                  <Link
                    href="/dashboard/whatsapp"
                    className="font-bold text-link underline underline-offset-4"
                  >
                    Connect your WhatsApp number
                  </Link>
                </Notice>
              )}
              {!editable && (
                <p className="text-sm leading-relaxed text-muted">
                  You can look at this chatbot and test it. An owner,
                  administrator or manager can change it. Press a step to read
                  it.
                </p>
              )}
              {editable && (
                <Palette
                  target={target}
                  nodes={nodes}
                  onAdd={(kind) => add(kind, target)}
                  onCut={cuttable ? () => erase([], [cuttable.id]) : undefined}
                  onDrag={(event, kind) =>
                    event.dataTransfer.setData(dragged, kind)
                  }
                />
              )}
              <section className="border-t border-line pt-5">
                <h3 className="mb-2 text-sm font-bold">More</h3>
                <div className="-mx-2 text-sm">
                  {editable && (
                    <Tool
                      icon={LayoutTemplate}
                      onClick={() => setPicking(true)}
                    >
                      Start again from a ready chatbot
                    </Tool>
                  )}
                  <Tool
                    icon={Download}
                    onClick={() => {
                      const url = URL.createObjectURL(
                        new Blob([JSON.stringify(graph, null, 2)], {
                          type: "application/json",
                        }),
                      );
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase() || "chatbot"}.json`;
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Save a copy as a file
                  </Tool>
                  {editable && (
                    <Tool icon={Upload} onClick={() => file.current?.click()}>
                      Open a copy from a file
                    </Tool>
                  )}
                  {editable && published && (
                    <Tool icon={Power} onClick={() => void stop()}>
                      Stop this chatbot
                    </Tool>
                  )}
                  {editable && (
                    <Tool icon={Trash2} onClick={() => void remove()}>
                      Delete this chatbot
                    </Tool>
                  )}
                </div>
                <input
                  ref={file}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (!picked) return;
                    try {
                      if (picked.size > 100000) throw new Error();
                      replace(
                        flowSchema.parse(JSON.parse(await picked.text())),
                        "The file is now your draft. Undo brings the old one back.",
                      );
                      setError(null);
                    } catch {
                      setError(
                        new Error(
                          "This file is not a chatbot. Choose one that you saved here.",
                        ),
                      );
                    }
                  }}
                />
              </section>
              {!!versions.data?.length && (
                <section className="border-t border-line pt-5">
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
                    <History aria-hidden size={16} />
                    Published versions
                  </h3>
                  <ul className="text-sm">
                    {versions.data.slice(0, 10).map((version) => (
                      <li
                        key={version.id}
                        className="flex min-h-11 items-center justify-between gap-3"
                      >
                        <span>
                          Version {version.number}
                          <span className="block text-xs text-muted">
                            {time(version.createdAt, me.tenant.timezone)}
                          </span>
                        </span>
                        {version.number === published ? (
                          <Status tone="good">In use</Status>
                        ) : (
                          editable && (
                            <button
                              type="button"
                              className="min-h-10 cursor-pointer font-semibold text-link hover:underline"
                              onClick={() =>
                                replace(
                                  flowSchema.parse(version.data),
                                  `Version ${version.number} is your draft. Publish to use it.`,
                                )
                              }
                            >
                              Bring back
                            </button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </aside>
      </div>
      {picking && (
        <Dialog
          wide
          title="Start again from a ready chatbot"
          onClose={() => setPicking(false)}
        >
          <p className="mb-4 text-sm text-muted">
            It takes the place of your draft. What is published stays the same,
            and Undo brings the old draft back.
          </p>
          <TemplatePicker
            busy={false}
            onPick={(template) => {
              setPicking(false);
              replace(template.flow, `“${template.name}” is now your draft.`);
            }}
          />
        </Dialog>
      )}
    </CanvasContext.Provider>
  );
}
/** Opens with the first steps in readable size instead of the whole chatbot in tiny letters. */
const opening = (flow: Flow) => ({
  nodes: flow.nodes.slice(0, 4).map(({ id }) => ({ id })),
  maxZoom: 1,
  padding: 0.12,
});
const choicesOf = (nodes: CanvasNode[], variable: string) => {
  const options = nodes
    .filter(
      (n) =>
        ["buttons", "list"].includes(n.type ?? "") &&
        n.data.variable === variable,
    )
    .flatMap((n) => n.data.options);
  return options.length ? options : undefined;
};
function Palette({
  target,
  nodes,
  onAdd,
  onCut,
  onDrag,
}: {
  target: Exit | null;
  nodes: CanvasNode[];
  onAdd: (kind: NodeKind) => void;
  /** Missing when nobody pointed at a line. */
  onCut?: () => void;
  onDrag: (event: React.DragEvent, kind: NodeKind) => void;
}) {
  const before = nodes.find((n) => n.id === target?.source),
    exit =
      before && target
        ? exits(before).find((e) => exitKey(e) === exitKey(target))?.title
        : undefined;
  return (
    <div className="space-y-5">
      <p className="text-sm leading-relaxed text-muted">
        {before ? (
          <>
            It goes after{" "}
            <b className="text-ink">
              {stepName({ type: before.type ?? "text", data: before.data })}
              {exit && `, ${exit}`}
            </b>
            . Press a + on the chatbot to pick another place.
          </>
        ) : (
          "Press a step to add it."
        )}
      </p>
      {onCut && (
        <Button variant="outline" size="small" onClick={onCut}>
          <Unlink aria-hidden size={15} />
          Remove this connection
        </Button>
      )}
      {palette.map(([title, kinds]) => (
        <section key={title}>
          <h3 className="mb-2 text-sm font-bold">{title}</h3>
          <div className="-mx-2">
            {kinds.map((kind) => (
              <button
                key={kind}
                type="button"
                draggable
                onDragStart={(event) => onDrag(event, kind)}
                onClick={() => onAdd(kind)}
                className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-page"
              >
                <StepIcon kind={kind} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">
                    {stepNames[kind]}
                  </span>
                  <span className="block text-xs text-muted">
                    {aboutStep(kind)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
function Tool({
  icon: Icon,
  onClick,
  children,
}: React.PropsWithChildren<{ icon: typeof Plus; onClick: () => void }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-2 text-left font-medium transition-colors hover:bg-page"
    >
      <Icon aria-hidden size={17} className="shrink-0 text-muted" />
      {children}
    </button>
  );
}
