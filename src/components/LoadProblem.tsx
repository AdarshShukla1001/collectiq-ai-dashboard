/** Says that data could not be loaded, so empty numbers are not taken for real ones. */
export function LoadProblem() {
  return (
    <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
      The latest data could not be loaded. Check your connection; this page tries again by itself.
    </p>
  );
}
