export function isNotesPath(pathname: string) {
  return /^\/notes(?:\/|$)/.test(pathname);
}

export function isArchiveSwitch(from: string, to: string | null | undefined) {
  if (!to) return false;
  const previousPage = new URL(from);
  const nextPage = new URL(to);
  return previousPage.origin === nextPage.origin &&
    isNotesPath(previousPage.pathname) !== isNotesPath(nextPage.pathname);
}

export function shouldSkipOpening(
  navigationType: PerformanceNavigationTiming["type"] | undefined,
  referrer: string,
  origin: string,
) {
  if (navigationType === "reload") return false;
  if (navigationType === "back_forward") return true;
  if (!referrer) return false;

  const previousPage = new URL(referrer);
  return previousPage.origin === origin && isNotesPath(previousPage.pathname);
}

export function getProgress(y: number, height: number, viewport: number) {
  return height <= viewport
    ? 0
    : Math.max(0, Math.min(1, y / (height - viewport)));
}

export function getContentProgress(y: number, top: number, bottom: number, viewport: number, headerOffset: number) {
  const end = Math.max(0, bottom - viewport);
  const start = Math.min(end, Math.max(0, top - headerOffset));
  if (end === start) return y >= end ? 1 : 0;
  return getProgress(y - start, end - start, 0);
}
export function getActiveSection(
  sections: { id: string; top: number }[],
  offset: number,
  atBottom = false,
) {
  const activeSection = atBottom
    ? sections.at(-1)
    : sections.filter((section) => section.top <= offset).at(-1);
  return (
    activeSection?.id ??
    sections[0]?.id ??
    "home"
  );
}
export function getDragTargetIndex(
  startIndex: number,
  nearestIndex: number,
  distance: number,
  count: number,
) {
  const target =
    nearestIndex === startIndex && Math.abs(distance) >= 64
      ? startIndex + Math.sign(distance)
      : nearestIndex;
  return Math.max(0, Math.min(count - 1, target));
}
export function wrapIndex(index: number, count: number) {
  return count <= 0 ? 0 : ((index % count) + count) % count;
}
