import { type Editor, useEditorState } from "@tiptap/react";
import { Bold, Download, Italic, List, ListOrdered, Printer, Underline } from "lucide-react";
import { downloadMarkdown, exportPdf } from "../utils/exportDocument.ts";

interface EditorToolbarProps {
  editor: Editor | null;
  docTitle: string;
}

type HeadingLevel = "paragraph" | "h1" | "h2" | "h3";

export function EditorToolbar({ editor, docTitle }: EditorToolbarProps) {
  const activeState = useEditorState({
    editor,
    selector: (ctx) => {
      const e = ctx.editor;
      if (!e) {
        return {
          heading: "paragraph" as HeadingLevel,
          bold: false,
          italic: false,
          underline: false,
          bulletList: false,
          orderedList: false,
        };
      }
      let heading: HeadingLevel = "paragraph";
      if (e.isActive("heading", { level: 1 })) heading = "h1";
      else if (e.isActive("heading", { level: 2 })) heading = "h2";
      else if (e.isActive("heading", { level: 3 })) heading = "h3";

      return {
        heading,
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        bulletList: e.isActive("bulletList"),
        orderedList: e.isActive("orderedList"),
      };
    },
  });

  if (!editor) {
    return null;
  }

  const handleHeadingChange = (value: HeadingLevel) => {
    const chain = editor.chain().focus();
    if (value === "paragraph") {
      chain.setParagraph().run();
    } else if (value === "h1") {
      chain.toggleHeading({ level: 1 }).run();
    } else if (value === "h2") {
      chain.toggleHeading({ level: 2 }).run();
    } else if (value === "h3") {
      chain.toggleHeading({ level: 3 }).run();
    }
  };

  const buttonClass = (active: boolean) =>
    `inline-flex items-center justify-center rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? "bg-blue-100 text-blue-700"
        : "text-slate-700 hover:bg-slate-100"
    }`;

  return (
    <div className="no-print sticky top-14 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-1.5 px-4 py-2">
        <select
          aria-label="Text style"
          value={activeState?.heading ?? "paragraph"}
          onChange={(e) => handleHeadingChange(e.target.value as HeadingLevel)}
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          <option value="paragraph">Normal text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        <button
          type="button"
          title="Bold (Cmd/Ctrl+B)"
          aria-label="Bold"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={buttonClass(Boolean(activeState?.bold))}
        >
          <Bold className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Italic (Cmd/Ctrl+I)"
          aria-label="Italic"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={buttonClass(Boolean(activeState?.italic))}
        >
          <Italic className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Underline (Cmd/Ctrl+U)"
          aria-label="Underline"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={buttonClass(Boolean(activeState?.underline))}
        >
          <Underline className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        <button
          type="button"
          title="Bulleted list"
          aria-label="Bulleted list"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={buttonClass(Boolean(activeState?.bulletList))}
        >
          <List className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Numbered list"
          aria-label="Numbered list"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={buttonClass(Boolean(activeState?.orderedList))}
        >
          <ListOrdered className="h-4 w-4" />
        </button>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            title="Export as Markdown (.md)"
            onClick={() => downloadMarkdown(editor, docTitle)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.md</span>
          </button>

          <button
            type="button"
            title="Export / Print as PDF"
            onClick={() => exportPdf(docTitle)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
}
