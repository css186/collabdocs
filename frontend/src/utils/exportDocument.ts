import type { Editor, JSONContent } from "@tiptap/react";

function serializeInline(nodes?: JSONContent[]): string {
  if (!nodes || nodes.length === 0) return "";

  return nodes
    .map((node) => {
      if (node.type === "hardBreak") {
        return "  \n";
      }

      if (node.type !== "text") {
        return serializeInline(node.content);
      }

      let text = node.text ?? "";
      if (!text) return "";

      const marks = node.marks ?? [];
      for (const mark of marks) {
        if (mark.type === "bold") {
          text = `**${text}**`;
        } else if (mark.type === "italic") {
          text = `*${text}*`;
        } else if (mark.type === "underline") {
          text = `<u>${text}</u>`;
        }
      }

      return text;
    })
    .join("");
}

function serializeList(
  node: JSONContent,
  ordered: boolean,
  depth: number
): string {
  const items = node.content ?? [];
  const indent = "  ".repeat(depth);

  return items
    .map((item, idx) => {
      const marker = ordered ? `${idx + 1}. ` : "- ";
      const children = item.content ?? [];
      if (children.length === 0) {
        return `${indent}${marker}`;
      }

      const lines: string[] = [];
      children.forEach((child, childIdx) => {
        if (child.type === "bulletList") {
          lines.push(serializeList(child, false, depth + 1));
        } else if (child.type === "orderedList") {
          lines.push(serializeList(child, true, depth + 1));
        } else {
          const text = serializeInline(child.content);
          if (childIdx === 0) {
            lines.push(`${indent}${marker}${text}`);
          } else if (text) {
            lines.push(`${indent}  ${text}`);
          }
        }
      });

      return lines.join("\n");
    })
    .join("\n");
}

export function tiptapJsonToMarkdown(doc: JSONContent): string {
  const blocks = doc.content ?? [];
  const output: string[] = [];

  for (const node of blocks) {
    if (node.type === "heading") {
      const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 1)));
      const prefix = "#".repeat(level);
      output.push(`${prefix} ${serializeInline(node.content)}`.trimEnd());
    } else if (node.type === "paragraph") {
      output.push(serializeInline(node.content));
    } else if (node.type === "bulletList") {
      output.push(serializeList(node, false, 0));
    } else if (node.type === "orderedList") {
      output.push(serializeList(node, true, 0));
    } else {
      const fallback = serializeInline(node.content);
      if (fallback) output.push(fallback);
    }
  }

  return `${output.join("\n\n").trimEnd()}\n`;
}

function sanitizeFilename(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "document";
}

export function downloadMarkdown(editor: Editor, title: string): void {
  const markdown = tiptapJsonToMarkdown(editor.getJSON());
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${sanitizeFilename(title)}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportPdf(title: string): void {
  const previousTitle = document.title;
  document.title = sanitizeFilename(title);

  const restore = () => {
    document.title = previousTitle;
    window.removeEventListener("afterprint", restore);
  };

  window.addEventListener("afterprint", restore);
  window.print();
  window.setTimeout(restore, 1000);
}
