// Reads docs/DEMO.md, the script the team speaks, so the presenter page and
// the screens share one copy of the words.

export type ScriptSection = {
  /** "landing", "bridge", or the scene's mark as a string ("1" to "7"). */
  key: string;
  title: string;
  question: string | null;
  /** One line per step, in order; the takeaway (or end line) is the last. */
  lines: string[];
};

export type JudgeQuestion = { q: string; a: string };

export type Script = { sections: ScriptSection[]; judge: JudgeQuestion[] };

const stripMd = (s: string) => s.replace(/\*\*|\*/g, "").trim();

export function parseScript(md: string): Script {
  const sections: ScriptSection[] = [];
  const judge: JudgeQuestion[] = [];
  const blocks = md.replace(/\r\n/g, "\n").split(/\n(?=## )/);
  for (const block of blocks) {
    const [head, ...rest] = block.split("\n");
    if (!head.startsWith("## ")) continue;
    const title = head.slice(3).trim();
    const body = rest.join("\n");

    if (/^judge questions/i.test(title)) {
      const parts = body.split(/\n(?=\*\*)/).map((p) => p.trim()).filter(Boolean);
      for (const p of parts) {
        const m = p.match(/^\*\*(.+?)\*\*\s*\n([\s\S]+)$/);
        if (m) judge.push({ q: m[1].trim(), a: m[2].trim().replace(/\n/g, " ") });
      }
      continue;
    }

    const scene = title.match(/^Scene (\d)/i);
    const key = scene ? scene[1] : /bridge/i.test(title) ? "bridge" : /landing/i.test(title) ? "landing" : title.toLowerCase();
    const q = body.match(/^\*\*(.+)\*\*\s*$/m);
    const lines: string[] = [];
    for (const line of body.split("\n")) {
      const item = line.match(/^\d+\.\s+(.*)$/);
      if (item) lines.push(stripMd(item[1]));
      const end = line.match(/^(Takeaway|End):\s*(.*)$/);
      if (end) lines.push(stripMd(end[2]));
      // a smaller second line belonging to the line before
      if (/^Below it:/.test(line) && lines.length) lines[lines.length - 1] += " " + stripMd(line.replace(/^Below it:\s*/, ""));
    }
    if (!lines.length) {
      const para = body.split("\n").map((l) => l.trim()).filter(Boolean);
      if (para.length) lines.push(stripMd(para.join(" ")));
    }
    sections.push({ key, title, question: q ? q[1] : null, lines });
  }
  return { sections, judge };
}

/** The section for a film position: scene id "landing" / "bridge", otherwise the mark. */
export function sectionFor(script: Script, sceneId: string, mark: number | null): ScriptSection | undefined {
  const key = sceneId === "landing" || sceneId === "bridge" ? sceneId : String(mark);
  return script.sections.find((s) => s.key === key);
}
