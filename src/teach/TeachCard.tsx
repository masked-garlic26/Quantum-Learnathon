import type { Lesson, Picture } from "./lessons";
import { primeFactors } from "../core/walkthrough.mjs";
import "./teach.css";

/**
 * One lesson, in the teaching rule's order: the question, a picture, a tiny
 * example, our numbers, and the formula last with arrows to what each symbol
 * means. Covers the scene's view (Drive only) so nothing appears before it is
 * taught.
 */
export function TeachCard({ lesson, part }: { lesson: Lesson; part: 1 | 2 }) {
  if (part === 1)
    return (
      <section className="teach" aria-label={lesson.question}>
        <div className="teach__cols">
          <div className="teach__words">
            <h3 className="teach__head">A tiny example</h3>
            <ol className="teach__list">
              {lesson.example.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ol>
          </div>
          <figure className="teach__picture">
            <PictureView p={lesson.picture} />
            <figcaption className="secondary">{lesson.pictureWords}</figcaption>
          </figure>
        </div>
      </section>
    );
  return (
    <section className="teach" aria-label={lesson.question}>
      <div className="teach__cols">
        <div className="teach__words">
          <h3 className="teach__head">Our numbers</h3>
          <ul className="teach__list teach__list--real">
            {lesson.real.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
          {lesson.after?.map((l, i) => (
            <p key={i} className="teach__after secondary">
              {l}
            </p>
          ))}
        </div>
      </div>
      {lesson.formula && (
        <div className="teach__formula">
          <h3 className="teach__head">The formula, last</h3>
          <p className="teach__expr mono">{lesson.formula.expr}</p>
          <ul className="teach__parts">
            {lesson.formula.parts.map((p) => (
              <li key={p.sym}>
                <span className={"mono teach__sym" + (p.secret ? " secret-word" : "")}>{p.sym}</span>
                <span aria-hidden="true"> ← </span>
                <span>{p.means}</span>
                {p.secret && <span className="secret-word"> (secret)</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function PictureView({ p }: { p: Picture }) {
  switch (p.kind) {
    case "bricks":
      return (
        <div className="teach__bricks" role="img" aria-label="Numbers drawn as bricks of their prime factors">
          {p.numbers.map(({ n, secret }) => (
            <div key={n} className="teach__brick-row">
              <span className="mono teach__brick-n">{n}</span>
              <span className="teach__brick-eq" aria-hidden="true">=</span>
              {primeFactors(n).map((f, i) => (
                <span key={i} className={"teach__brick mono" + (secret ? " teach__brick--secret" : "")}>
                  {f}
                </span>
              ))}
              {primeFactors(n).length === 1 && <span className="secondary teach__brick-note">one brick: prime</span>}
            </div>
          ))}
        </div>
      );
    case "crates": {
      const full = Math.floor(p.value / p.size);
      const left = p.value - full * p.size;
      const drawn = Math.min(full, 16);
      return (
        <svg className="teach__svg" viewBox="0 0 320 80" role="img" aria-label={`${p.value} in crates of ${p.size}: ${full} full, ${left} left over`}>
          {Array.from({ length: drawn }, (_, i) => (
            <rect key={i} x={6 + (i % 8) * 30} y={10 + Math.floor(i / 8) * 34} width={26} height={26} className="teach__crate" />
          ))}

          {Array.from({ length: Math.min(left, 30) }, (_, i) => (
            <rect key={"l" + i} x={252 + (i % 6) * 10} y={10 + Math.floor(i / 6) * 10} width={8} height={8} className="teach__left" />
          ))}

        </svg>
      );
    }
    case "ruler": {
      const k = 60 / Math.max(Math.abs(p.x), Math.abs(p.y), 1);
      const X = 40 + p.x * k;
      const Y = 100 - p.y * k;
      return (
        <svg className="teach__svg" viewBox="0 0 200 120" role="img" aria-label={`A right angle: ${p.x} across, ${p.y} up, and a ruler along the long side`}>
          <line x1={40} y1={100} x2={X} y2={100} className="teach__leg" />
          <line x1={X} y1={100} x2={X} y2={Y} className="teach__leg" />
          <line x1={40} y1={100} x2={X} y2={Y} className="teach__ruler" />
          <circle cx={40} cy={100} r={4} className="teach__dot" />
          <circle cx={X} cy={Y} r={4} className="teach__dot" />

        </svg>
      );
    }
    case "clue":
      return (
        <div className="teach__clue mono" role="img" aria-label="One clue: public numbers times secret numbers, plus a small error">
          <span>{p.A[0]}</span>×<span className="secret-word">{p.s[0]}</span> + <span>{p.A[1]}</span>×<span className="secret-word">{p.s[1]}</span> + <span className="teach__e">{p.e}</span> ={" "}
          <strong>{p.A[0] * p.s[0] + p.A[1] * p.s[1] + p.e}</strong>
          <div className="teach__clue-key secondary">
            <span>public</span> × <span className="secret-word">secret</span> + <span>error</span> = <span>clue</span>
          </div>
        </div>
      );
    case "three-jobs":
      return (
        <div className="teach__jobs" role="img" aria-label="A key, a seal and a stamp">
          <span className="teach__job">
            <svg viewBox="0 0 60 40" aria-hidden="true">
              <circle cx={16} cy={20} r={10} className="teach__icon" />
              <line x1={26} y1={20} x2={54} y2={20} className="teach__icon" />
              <line x1={46} y1={20} x2={46} y2={30} className="teach__icon" />
            </svg>
            key sharing
          </span>
          <span className="teach__job">
            <svg viewBox="0 0 60 40" aria-hidden="true">
              <circle cx={30} cy={20} r={16} className="teach__icon" />
              <circle cx={30} cy={20} r={9} className="teach__icon" />
            </svg>
            seal (tag)
          </span>
          <span className="teach__job">
            <svg viewBox="0 0 60 40" aria-hidden="true">
              <rect x={22} y={4} width={16} height={12} className="teach__icon" />
              <rect x={10} y={16} width={40} height={18} className="teach__icon" />
            </svg>
            stamp (signature)
          </span>
        </div>
      );
  }
}
