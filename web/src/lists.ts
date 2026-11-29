export function withoutRepeated<Item extends { id: number }>(
  current: Item[],
  next: Item[],
): Item[] {
  // An item added between two pages pushes others to the next page.
  const known = new Set(current.map(({ id }) => id));
  return [...current, ...next.filter(({ id }) => !known.has(id))];
}
