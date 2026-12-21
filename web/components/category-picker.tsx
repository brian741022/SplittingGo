"use client";

import type { CategoryNode } from "../types";

/** 分類多選：上層分類與子分類都可以選 */
export function CategoryPicker({
  tree,
  value,
  onChange,
  max,
}: {
  tree: CategoryNode[];
  value: number[];
  onChange: (ids: number[]) => void;
  max: number;
}) {
  const toggle = (id: number) => {
    if (value.includes(id)) onChange(value.filter((v) => v !== id));
    else if (value.length < max) onChange([...value, id]);
  };
  const chip = (node: CategoryNode) => (
    <button
      key={node.category_id}
      type="button"
      aria-pressed={value.includes(node.category_id)}
      onClick={() => toggle(node.category_id)}
      className={`chip ${value.includes(node.category_id) ? "chip-active" : ""}`}
    >
      {node.name}
    </button>
  );

  if (tree.length === 0) return <p className="text-sm text-gray-500">目前沒有分類可選</p>;
  return (
    <div className="space-y-3">
      {tree.map((root) => (
        <div key={root.category_id} className="space-y-1.5">
          <div className="flex flex-wrap gap-2">{chip(root)}</div>
          {root.children.length > 0 && (
            <div className="flex flex-wrap gap-2 border-l-2 border-gray-200 pl-3">
              {flatten(root.children).map(chip)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function flatten(nodes: CategoryNode[]): CategoryNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}
