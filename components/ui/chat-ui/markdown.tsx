import React from "react";

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**"))
          return (
            <strong key={i} className="text-white/90 font-bold">
              {part.slice(2, -2)}
            </strong>
          );
        if (part.startsWith("*") && part.endsWith("*"))
          return (
            <em key={i} className="text-white/70">
              {part.slice(1, -1)}
            </em>
          );
        if (part.startsWith("`") && part.endsWith("`"))
          return (
            <code
              key={i}
              className="text-amber-300/80 bg-black/30 rounded px-1 text-[13px]"
            >
              {part.slice(1, -1)}
            </code>
          );
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

export function renderMarkdown(text: string): React.ReactNode[] {
  const lines = text.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      nodes.push(
        <pre
          key={`code-${i}`}
          className="my-2 rounded bg-black/40 border border-white/10 px-3 py-2 text-[13px] text-green-300/80 overflow-x-auto"
        >
          {lang && (
            <div className="text-[11px] text-white/40 mb-1 uppercase">{lang}</div>
          )}
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      nodes.push(
        <div
          key={i}
          className="text-[13px] font-bold text-accent uppercase tracking-wider mt-3 mb-1"
        >
          {renderInline(line.slice(4))}
        </div>,
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      nodes.push(
        <div
          key={i}
          className="text-[14px] font-bold text-accent uppercase tracking-wider mt-3 mb-1"
        >
          {renderInline(line.slice(3))}
        </div>,
      );
      i++;
      continue;
    }
    if (line.startsWith("# ")) {
      nodes.push(
        <div
          key={i}
          className="text-[15px] font-bold text-accent uppercase tracking-wider mt-3 mb-1"
        >
          {renderInline(line.slice(2))}
        </div>,
      );
      i++;
      continue;
    }
    if (line.match(/^[\-\*] /)) {
      nodes.push(
        <div key={i} className="flex gap-2 leading-relaxed">
          <span className="text-accent/40 mt-0.5 shrink-0">·</span>
          <span>{renderInline(line.slice(2))}</span>
        </div>,
      );
      i++;
      continue;
    }
    if (line.match(/^\d+\. /)) {
      const num = line.match(/^(\d+)\. /)?.[1];
      nodes.push(
        <div key={i} className="flex gap-2 leading-relaxed">
          <span className="text-accent/40 shrink-0 w-4 text-right">{num}.</span>
          <span>{renderInline(line.replace(/^\d+\. /, ""))}</span>
        </div>,
      );
      i++;
      continue;
    }
    if (line.match(/^---+$/)) {
      nodes.push(<hr key={i} className="border-white/10 my-2" />);
      i++;
      continue;
    }
    if (line.trim() === "") {
      nodes.push(<div key={i} className="h-1.5" />);
      i++;
      continue;
    }
    nodes.push(
      <div key={i} className="leading-relaxed">
        {renderInline(line)}
      </div>,
    );
    i++;
  }
  return nodes;
}
