"""Co-authorship network legibility analysis for milestone M4.

Reads the frozen ``data/items.json`` and reports the structure of the
person-person co-authorship graph: node and edge counts, degree
distribution, component structure, density, edge-weight distribution,
the effect of filter thresholds, and the mega-clique inflation from
items with many creators. The figures feed ADR-007 in
``knowledge/specification.md``. Person names appear in this output only;
the knowledge documents stay anonymous.

Run: ``python scripts/analyze_network.py`` from the repository root.
"""

from __future__ import annotations

import json
import statistics
from collections import defaultdict
from itertools import combinations
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "items.json"
INSTITUTIONAL_AUTHOR = "IDE"
MEGA_CLIQUE_THRESHOLD = 10  # items with strictly more creators are "mega"


def load_items() -> list[dict]:
    payload = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    return payload.get("items", [])


def person_creators(item: dict) -> list[str]:
    return [c for c in item.get("creators", []) if c != INSTITUTIONAL_AUTHOR]


def build_edges(items: list[dict], max_creators: int | None = None) -> dict[frozenset, int]:
    """Weighted person-person edges. A shared item adds 1 to the pair weight.

    ``max_creators`` caps clique inflation: items with more person-creators
    than the cap contribute no edges when set.
    """
    weights: dict[frozenset, int] = defaultdict(int)
    for item in items:
        people = person_creators(item)
        if max_creators is not None and len(people) > max_creators:
            continue
        for a, b in combinations(sorted(set(people)), 2):
            weights[frozenset((a, b))] += 1
    return weights


def person_item_counts(items: list[dict]) -> dict[str, int]:
    counts: dict[str, int] = defaultdict(int)
    for item in items:
        for name in set(person_creators(item)):
            counts[name] += 1
    return counts


def adjacency(edges: dict[frozenset, int], min_weight: int = 1) -> dict[str, set[str]]:
    adj: dict[str, set[str]] = defaultdict(set)
    for pair, weight in edges.items():
        if weight < min_weight:
            continue
        a, b = tuple(pair)
        adj[a].add(b)
        adj[b].add(a)
    return adj


def components(nodes: set[str], adj: dict[str, set[str]]) -> list[set[str]]:
    seen: set[str] = set()
    result: list[set[str]] = []
    for start in nodes:
        if start in seen:
            continue
        stack = [start]
        comp: set[str] = set()
        while stack:
            node = stack.pop()
            if node in seen:
                continue
            seen.add(node)
            comp.add(node)
            stack.extend(adj.get(node, set()) - seen)
        result.append(comp)
    return result


def degree_stats(nodes: set[str], adj: dict[str, set[str]]) -> tuple[int, float, int]:
    degrees = [len(adj.get(n, ())) for n in nodes]
    if not degrees:
        return 0, 0.0, 0
    return min(degrees), statistics.median(degrees), max(degrees)


def density(node_count: int, edge_count: int) -> float:
    if node_count < 2:
        return 0.0
    return 2 * edge_count / (node_count * (node_count - 1))


def report_graph(label: str, nodes: set[str], edges: dict[frozenset, int]) -> None:
    adj = adjacency(edges)
    comps = components(nodes, adj)
    comps.sort(key=len, reverse=True)
    largest = len(comps[0]) if comps else 0
    isolates = sum(1 for n in nodes if not adj.get(n))
    dmin, dmed, dmax = degree_stats(nodes, adj)
    edge_count = len(edges)
    heavy = sum(1 for w in edges.values() if w >= 2)
    print(f"\n=== {label} ===")
    print(f"persons (nodes):        {len(nodes)}")
    print(f"edges:                  {edge_count}")
    print(f"edges weight >= 2:      {heavy} ({heavy / edge_count:.1%})" if edge_count else "edges weight >= 2:      0")
    print(f"density:                {density(len(nodes), edge_count):.4f}")
    print(f"components:             {len(comps)}")
    print(f"largest component:      {largest} ({largest / len(nodes):.1%} of nodes)" if nodes else "largest component: 0")
    print(f"isolated persons:       {isolates}")
    print(f"degree min/median/max:  {dmin} / {dmed} / {dmax}")


def main() -> None:
    items = load_items()
    print(f"items loaded: {len(items)}")

    # Creator-count distribution across items (mega-clique source).
    creator_sizes = [len(person_creators(it)) for it in items]
    mega_items = [it for it in items if len(person_creators(it)) > MEGA_CLIQUE_THRESHOLD]
    print(f"items with >{MEGA_CLIQUE_THRESHOLD} person-creators: {len(mega_items)}")
    print(f"max person-creators on a single item: {max(creator_sizes)}")
    print("largest creator counts:", sorted(creator_sizes, reverse=True)[:8])

    counts = person_item_counts(items)
    all_people = set(counts)
    print(f"\ntotal distinct persons (excl. {INSTITUTIONAL_AUTHOR}): {len(all_people)}")

    # Full graph, no cap.
    full_edges = build_edges(items)
    report_graph("FULL GRAPH (all items, all edges)", all_people, full_edges)

    # Mega-clique contribution: edges present in the full graph that only exist
    # because of items above the threshold.
    capped_edges = build_edges(items, max_creators=MEGA_CLIQUE_THRESHOLD)
    only_from_mega = set(full_edges) - set(capped_edges)
    print(f"\nedges that vanish when capping items at {MEGA_CLIQUE_THRESHOLD} creators: "
          f"{len(only_from_mega)} of {len(full_edges)} "
          f"({len(only_from_mega) / len(full_edges):.1%})")

    # Degree top-10 (names only here).
    adj_full = adjacency(full_edges)
    top = sorted(all_people, key=lambda n: len(adj_full.get(n, ())), reverse=True)[:10]
    print("\ntop-10 persons by degree (co-authors), names in script output only:")
    for name in top:
        print(f"  {len(adj_full.get(name, ())):3d} co-authors, {counts[name]:2d} items  {name}")

    # Filter A: keep only edges with weight >= 2 (still all persons as candidate nodes,
    # but report on the induced graph of persons that keep at least one such edge).
    heavy_edges = {p: w for p, w in full_edges.items() if w >= 2}
    heavy_nodes = {n for pair in heavy_edges for n in pair}
    report_graph("FILTER A: edges weight >= 2 only", heavy_nodes, heavy_edges)

    # Filter B: keep only persons with >= 3 items, edges among them (any weight).
    prolific = {n for n, c in counts.items() if c >= 3}
    prolific_edges = {
        pair: w for pair, w in full_edges.items()
        if all(n in prolific for n in pair)
    }
    report_graph("FILTER B: persons with >= 3 items", prolific, prolific_edges)

    # Filter C: cap mega-cliques AND require persons with >= 2 items, edges weight >= 1.
    active = {n for n, c in counts.items() if c >= 2}
    capped_active_edges = {
        pair: w for pair, w in capped_edges.items()
        if all(n in active for n in pair)
    }
    capped_active_nodes = {n for pair in capped_active_edges for n in pair}
    report_graph(
        f"FILTER C: cap items >{MEGA_CLIQUE_THRESHOLD} creators + persons with >= 2 items",
        capped_active_nodes,
        capped_active_edges,
    )


if __name__ == "__main__":
    main()
