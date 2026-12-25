"use client";

import * as React from "react";
import { Check, Code2, FileCode2, Loader2 } from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { CodeRule } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

interface OrdinanceCompilerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SAMPLE_ORDINANCES = [
  {
    label: 'SF 42" Hallway Rule',
    text: 'SFBC §1020.2.1 Local Amendment: All interior residential and commercial circulation hallways serving habitable suites shall maintain a minimum unobstructed clear width of 42 inches.',
  },
  {
    label: '66" Enhanced ADA Circle',
    text: 'CBC §11B-304.3.1 Enhanced Accessibility: Accessible restrooms in newly permitted ADUs and public retail spaces shall provide an unobstructed 66-inch diameter circular turning space.',
  },
  {
    label: '34" Doorway Ordinance',
    text: 'Ord. 2026-14 §404.2: All interior and exterior doorways along accessible routes shall maintain at least 34 inches of net clear opening width.',
  },
];

export function OrdinanceCompilerModal({
  open,
  onOpenChange,
}: OrdinanceCompilerModalProps) {
  const addCompiledRules = useDatumStore((s) => s.addCompiledRules);
  const setActiveInspectorTab = useDatumStore((s) => s.setActiveInspectorTab);
  const setDemoModeNotice = useDatumStore((s) => s.setDemoModeNotice);

  const [rawText, setRawText] = React.useState(SAMPLE_ORDINANCES[0].text);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [compiled, setCompiled] = React.useState<{
    summary: string;
    rules: CodeRule[];
    demoMode?: boolean;
  } | null>(null);

  const handleCompile = async () => {
    if (!rawText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/compile-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Compilation failed");
      }
      const data = (await res.json()) as {
        summary: string;
        rules: CodeRule[];
        demoMode?: boolean;
      };
      if (data.demoMode) setDemoModeNotice(true);
      setCompiled(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Compilation failed");
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = () => {
    if (!compiled?.rules?.length) return;
    addCompiledRules(compiled.rules);
    setActiveInspectorTab("violations");
    setCompiled(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCode2 className="size-4 text-[#9AA3B2]" />
            Ordinance-to-Rule Compiler
          </DialogTitle>
          <DialogDescription>
            Paste municipal zoning, fire, or accessibility code text to compile
            into typed geometric rules executed live on the floor plan.
          </DialogDescription>
        </DialogHeader>

        {/* Quick sample chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-medium text-[#6D7687]">
            Samples:
          </span>
          {SAMPLE_ORDINANCES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setRawText(sample.text);
                setCompiled(null);
              }}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-[#C7CEDB] transition-colors hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-white cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <Textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={4}
          placeholder="Paste municipal ordinance or building code excerpt here..."
          className="font-mono text-xs leading-relaxed"
        />

        {error && (
          <div className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        {compiled && (
          <div className="rounded-lg border border-white/[0.1] bg-[#0C0D10] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-medium text-white">
                {compiled.summary}
              </span>
              {compiled.demoMode && (
                <Badge variant="outline" className="font-mono text-[9.5px]">
                  Demo Mode
                </Badge>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {compiled.rules.map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-md border border-white/[0.08] bg-[#111318] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10.5px] font-medium text-[#8B93A3]">
                        {rule.code}
                      </span>
                      <span className="text-xs font-medium text-white">
                        {rule.title}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-white">
                      {rule.category === "room_area"
                        ? `${rule.thresholdInches} SF`
                        : `${rule.thresholdInches}"`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#7A8394]">
                    {rule.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {!compiled ? (
            <Button
              onClick={() => void handleCompile()}
              disabled={loading || !rawText.trim()}
            >
              {loading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Compiling Rules…
                </>
              ) : (
                <>
                  <Code2 className="size-3.5" />
                  Compile to Geometric Rules
                </>
              )}
            </Button>
          ) : (
            <Button onClick={handleActivate}>
              <Check className="size-3.5" />
              Activate &amp; Re-Audit Blueprint
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
