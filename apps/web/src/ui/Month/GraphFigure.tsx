import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

type GraphFigureProps = {
  title: string;
  figure: string;
  /** The same graph, in figures. */
  rows: readonly (readonly [name: string, value: string])[];
  children: ReactNode;
};

/** A graph that says one figure at a time in words, and all of them for who asks. */
export default function GraphFigure({ title, figure, rows, children }: GraphFigureProps) {
  const { t } = useTranslation();
  return (
    <>
      <p aria-live="polite" className="mb-3 mt-5 text-[1.0625rem]">
        {title}{" "}
        <b className="block break-words text-2xl tracking-tight tabular-nums">{figure}</b>
      </p>
      {children}
      <details className="mt-1">
        <summary className="inline-flex min-h-12 cursor-pointer list-none items-center font-bold text-ocean-dark">{t("month.showFigures")}</summary>
        <dl className="divide-y divide-border">
          {rows.map(([name, value]) => <div key={name} className="flex min-h-11 items-center justify-between gap-3 py-1"><dt>{name}</dt><dd className="text-right tabular-nums">{value}</dd></div>)}
        </dl>
      </details>
    </>
  );
}
