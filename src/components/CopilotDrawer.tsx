"use client";

import * as React from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  Activity,
  ArrowUp,
  Check,
  Loader2,
  Plus,
  Wrench,
} from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { CodeRule, PlanPatch } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";

const QUICK_PROMPTS = [
  "Make this plan 100% ADA compliant with minimal demolition",
  "Fix all critical violations",
  'Check against 42" hallway rule',
];

interface ProposedPatchPayload {
  summary: string;
  estimatedTotalCost: string;
  patches: Array<{ label: string; patch: PlanPatch }>;
}

function renderFormattedText(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-medium text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-white/[0.07] px-1 py-0.5 font-mono text-[10.5px] text-[#E4E8F0]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function getToolInfo(part: Record<string, unknown>): {
  toolName: string;
  toolCallId: string;
  input: unknown;
  output: unknown;
  state: string;
} | null {
  const type = typeof part.type === "string" ? part.type : "";
  if (type === "dynamic-tool" && typeof part.toolName === "string") {
    return {
      toolName: part.toolName,
      toolCallId: String(part.toolCallId ?? ""),
      input: part.input,
      output: part.output,
      state: String(part.state ?? ""),
    };
  }
  if (type.startsWith("tool-")) {
    return {
      toolName: type.slice("tool-".length),
      toolCallId: String(part.toolCallId ?? ""),
      input: part.input,
      output: part.output,
      state: String(part.state ?? ""),
    };
  }
  return null;
}

export function CopilotDrawer() {
  const applyPatches = useDatumStore((s) => s.applyPatches);
  const addCompiledRules = useDatumStore((s) => s.addCompiledRules);
  const setDemoModeNotice = useDatumStore((s) => s.setDemoModeNotice);

  const [input, setInput] = React.useState("");
  const [appliedToolIds, setAppliedToolIds] = React.useState<Set<string>>(
    () => new Set()
  );

  const transport = React.useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/copilot",
        fetch: async (url, init) => {
          const res = await fetch(url, init);
          if (res.headers.get("X-Datum-Demo-Mode") === "true") {
            setDemoModeNotice(true);
          }
          return res;
        },
      }),
    [setDemoModeNotice]
  );

  const { messages, sendMessage, status, error } = useChat({
    transport,
  });

  const isBusy = status === "submitted" || status === "streaming";
  const scrollBottomRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isBusy]);

  const submitPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isBusy) return;
    setInput("");
    const { plan, rules } = useDatumStore.getState();
    await sendMessage({ text: trimmed }, { body: { plan, rules } });
  };

  const handleApplyPatchCard = (toolCallId: string, patches: PlanPatch[]) => {
    applyPatches(patches);
    setAppliedToolIds((prev) => new Set(prev).add(toolCallId));
  };

  const handleAddRuleCard = (toolCallId: string, rule: CodeRule) => {
    addCompiledRules([rule]);
    setAppliedToolIds((prev) => new Set(prev).add(toolCallId));
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ScrollArea className="flex-1 px-4 py-4">
        <div className="flex flex-col gap-4">
          {messages.length === 0 && (
            <div className="flex flex-col gap-3 pt-2">
              <div>
                <h3 className="text-[13px] font-medium text-white">
                  Architect Copilot
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#7A8394]">
                  Inspect live geometry violations, test municipal code
                  amendments, or apply atomic remediation patches directly to
                  the plan.
                </p>
              </div>
              <div className="flex flex-col divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-[#0D0F14]">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => submitPrompt(chip)}
                    className="px-3 py-2.5 text-left text-xs text-[#C7CEDB] transition-colors hover:bg-white/[0.04] hover:text-white cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) => {
            const isUser = message.role === "user";
            return (
              <div
                key={message.id}
                className={`flex flex-col gap-2 ${
                  isUser ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`flex max-w-full flex-col gap-2.5 ${
                    isUser ? "items-end" : "w-full items-start"
                  }`}
                >
                  {message.parts?.map((rawPart, idx) => {
                    const part = rawPart as unknown as Record<string, unknown>;
                    if (part.type === "text" && typeof part.text === "string") {
                      if (!part.text.trim()) return null;
                      return (
                        <div
                          key={`${message.id}-text-${idx}`}
                          className={`text-xs leading-relaxed whitespace-pre-wrap ${
                            isUser
                              ? "max-w-[88%] rounded-lg bg-white/[0.08] px-3 py-2 text-white"
                              : "w-full text-[#C7CEDB]"
                          }`}
                        >
                          {isUser ? part.text : renderFormattedText(part.text)}
                        </div>
                      );
                    }

                    const toolInfo = getToolInfo(part);
                    if (!toolInfo) return null;

                    if (toolInfo.toolName === "get_audit_summary") {
                      const out = toolInfo.output as
                        | { score?: number; criticalCount?: number }
                        | undefined;
                      return (
                        <div
                          key={`${message.id}-tool-${idx}`}
                          className="flex w-full items-center justify-between rounded-md border border-white/[0.07] bg-[#0C0D10] px-2.5 py-1.5 font-mono text-[10.5px] text-[#7A8394]"
                        >
                          <span className="flex items-center gap-1.5 text-[#A8B0BE]">
                            <Activity className="size-3" />
                            get_audit_summary
                          </span>
                          {out?.score !== undefined ? (
                            <span>
                              {out.score}% · {out.criticalCount ?? 0} critical
                            </span>
                          ) : (
                            <span>running…</span>
                          )}
                        </div>
                      );
                    }

                    if (toolInfo.toolName === "propose_plan_patches") {
                      const payload = toolInfo.input as
                        | ProposedPatchPayload
                        | undefined;
                      if (!payload?.patches?.length) return null;
                      const isApplied = appliedToolIds.has(toolInfo.toolCallId);
                      return (
                        <div
                          key={`${message.id}-tool-${idx}`}
                          className="w-full rounded-lg border border-white/[0.1] bg-[#0D0F14] p-3.5"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                              <Wrench className="size-3.5 text-[#8B93A3]" />
                              <span>Proposed Remediation Patch</span>
                            </div>
                            <span className="font-mono text-[10.5px] text-[#8B93A3]">
                              {payload.estimatedTotalCost}
                            </span>
                          </div>
                          <p className="mb-3 text-[11.5px] leading-relaxed text-[#7E8798]">
                            {payload.summary}
                          </p>
                          <ol className="mb-3 space-y-1.5">
                            {payload.patches.map((step, sIdx) => (
                              <li
                                key={sIdx}
                                className="flex items-start gap-2 rounded bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10.5px] text-[#D7DCE5]"
                              >
                                <span className="text-[#636C7D]">
                                  {sIdx + 1}.
                                </span>
                                <span>{step.label}</span>
                              </li>
                            ))}
                          </ol>
                          <Button
                            size="sm"
                            variant={isApplied ? "secondary" : "default"}
                            disabled={isApplied}
                            className="w-full"
                            onClick={() =>
                              handleApplyPatchCard(
                                toolInfo.toolCallId,
                                payload.patches.map((p) => p.patch)
                              )
                            }
                          >
                            {isApplied ? (
                              <>
                                <Check className="size-3.5 text-emerald-400" />
                                Applied to Blueprint
                              </>
                            ) : (
                              <>Apply All Fixes ({payload.patches.length})</>
                            )}
                          </Button>
                        </div>
                      );
                    }

                    if (toolInfo.toolName === "compile_and_add_rule") {
                      const out = toolInfo.output as
                        | { rule?: CodeRule }
                        | undefined;
                      const rule =
                        out?.rule ?? (toolInfo.input as CodeRule | undefined);
                      if (!rule?.title) return null;
                      const isAdded = appliedToolIds.has(toolInfo.toolCallId);
                      return (
                        <div
                          key={`${message.id}-tool-${idx}`}
                          className="w-full rounded-lg border border-white/[0.1] bg-[#0D0F14] p-3.5"
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span className="font-mono text-[10.5px] text-[#8B93A3]">
                              {rule.code}
                            </span>
                            <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-[9.5px] text-sky-300">
                              AI-COMPILED
                            </span>
                          </div>
                          <div className="text-xs font-medium text-white">
                            {rule.title}
                          </div>
                          <p className="mt-1 mb-3 text-[11px] text-[#7A8394]">
                            {rule.description}
                          </p>
                          <Button
                            size="sm"
                            variant={isAdded ? "secondary" : "default"}
                            disabled={isAdded}
                            className="w-full"
                            onClick={() =>
                              handleAddRuleCard(toolInfo.toolCallId, rule)
                            }
                          >
                            {isAdded ? (
                              <>
                                <Check className="size-3.5 text-emerald-400" />
                                Active in Rule Engine
                              </>
                            ) : (
                              <>
                                <Plus className="size-3.5" />
                                Add Rule to Audit
                              </>
                            )}
                          </Button>
                        </div>
                      );
                    }

                    return null;
                  })}
                </div>
              </div>
            );
          })}

          {isBusy && (
            <div className="flex items-center gap-2 text-xs text-[#8B93A3]">
              <Loader2 className="size-3.5 animate-spin" />
              <span>Evaluating geometry…</span>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error.message || "Copilot request encountered an error."}
            </div>
          )}
          <div ref={scrollBottomRef} />
        </div>
      </ScrollArea>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitPrompt(input);
        }}
        className="flex items-center gap-2 border-t border-white/[0.07] bg-[#111318] p-3"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Copilot to fix issues or test a code…"
          disabled={isBusy}
          className="h-8 flex-1 text-xs"
        />
        <Button
          type="submit"
          size="icon-sm"
          disabled={isBusy || !input.trim()}
          aria-label="Send message"
        >
          <ArrowUp className="size-3.5" />
        </Button>
      </form>
    </div>
  );
}
