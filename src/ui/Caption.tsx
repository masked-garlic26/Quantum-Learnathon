type Props = {
  /** The step's caption, or the scene's takeaway at the end. */
  text: string;
  /** A takeaway replaces the caption at the end of a scene, larger. */
  takeaway?: boolean;
  /** Scene 6's takeaway: 96px, alone. */
  huge?: boolean;
  /** A smaller second line under a takeaway (Scene 5, Scene 7 step 5). */
  sub?: string;
};

/** Bottom-left caption. Keyed on its text, so each new line cross-fades in. */
export function Caption({ text, takeaway, huge, sub }: Props) {
  const cls = huge ? "huge" : takeaway ? "takeaway" : "caption-text";
  return (
    <div className={"caption" + (huge ? " caption--huge" : "")} aria-live="polite">
      <div key={text + "|" + cls} className="caption__line">
        <p className={cls}>{text}</p>
        {sub && <p className="caption__sub">{sub}</p>}
      </div>
    </div>
  );
}
