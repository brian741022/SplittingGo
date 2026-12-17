export interface CategoryRow {
  category_id: number;
  name: string;
  parent: number | null;
}

export interface CategoryNode {
  category_id: number;
  name: string;
  children: CategoryNode[];
}

/** 把未刪除的分類組成樹；上層已刪除的分類連同子分類一起隱藏 */
export function buildCategoryTree(rows: CategoryRow[]): CategoryNode[] {
  const nodes = new Map<number, CategoryNode>();
  for (const row of rows) {
    nodes.set(row.category_id, { category_id: row.category_id, name: row.name, children: [] });
  }
  const roots: CategoryNode[] = [];
  for (const row of [...rows].sort((a, b) => a.category_id - b.category_id)) {
    const node = nodes.get(row.category_id)!;
    if (row.parent === null) roots.push(node);
    else nodes.get(row.parent)?.children.push(node);
  }
  return roots;
}
