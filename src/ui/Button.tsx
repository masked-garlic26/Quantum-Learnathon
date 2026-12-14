import type { ButtonHTMLAttributes, MouseEvent } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** The single main button on a screen: graphite with light text. */
  main?: boolean;
  /** A quiet text link instead of a button shape. */
  quiet?: boolean;
  /** No built-in look; only the given className. */
  plain?: boolean;
};

/**
 * Every click blurs the button afterwards, so arrow keys and Page Down
 * always reach the film player instead of a focused control (section 12).
 */
export function Button({ main, quiet, plain, className, onClick, ...rest }: Props) {
  const base = plain ? "" : quiet ? "link" : "btn";
  const cls = [base, main && !quiet && !plain ? "btn--main" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type="button"
      className={cls}
      onClick={(e: MouseEvent<HTMLButtonElement>) => {
        onClick?.(e);
        e.currentTarget.blur();
      }}
      {...rest}
    />
  );
}
