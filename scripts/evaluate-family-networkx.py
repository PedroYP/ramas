"""Verify every output pair from the real Relate WASM evaluator with a NetworkX pedigree."""
import argparse
import hashlib
import json
from pathlib import Path
import platform
import subprocess

import networkx as nx


ROOT = Path(__file__).resolve().parent.parent


def expected_for(graph, subject):
    """Enumerate named biological relatives outward from a single person."""
    parents = lambda person: set(graph.predecessors(person))
    children = lambda person: set(graph.successors(person))
    ranks = {person: 3 for person in graph if person != subject}
    # Lower ranks take precedence when distinct routes reach the same person.
    # 0: first degree, 1: second degree, 2: indeterminate, 3: outside.
    def add(relatives, rank):
        for relative in relatives - {subject}:
            ranks[relative] = min(ranks[relative], rank)

    def siblings(person):
        own = parents(person)
        for parent in own:
            for relative in children(parent) - {person}:
                theirs = parents(relative)
                if len(own) == len(theirs) == 2:
                    yield relative, "full" if own == theirs else "half"
                else:
                    yield relative, "uncertain"

    for parent in parents(subject):
        add({parent}, 0)
        add(parents(parent), 1)
        for relative, kind in siblings(parent):
            if kind != "half":
                add({relative}, 1 if kind == "full" else 2)
    for child in children(subject):
        add({child}, 0)
        add(children(child), 1)
    for sibling, kind in siblings(subject):
        add({sibling}, {"full": 0, "half": 1, "uncertain": 2}[kind])
        if kind != "half":
            add(children(sibling), 1 if kind == "full" else 2)
    return {person: "12UO"[rank] for person, rank in ranks.items()}


def evaluate(number):
    pair_count = family_count = disagreements = 0
    examples = []
    digest = hashlib.sha256()
    javascript = None
    command = ["node", str(ROOT / "scripts/evaluate-family.js"), str(number), "--stream"]
    with subprocess.Popen(command, cwd=ROOT, stdout=subprocess.PIPE, text=True, encoding="utf-8") as engine:
        for line in engine.stdout:
            case = json.loads(line)
            if "report" in case:
                javascript = case["report"]
                continue
            ids = case["ids"]
            graph = nx.DiGraph()
            graph.add_nodes_from(ids)
            graph.add_edges_from((edge["parent"], edge["child"]) for edge in case["edges"]
                                 if edge["kind"] == "biological")
            labels = case["classifications"]
            if len(labels) != len(ids) * (len(ids) - 1) or not nx.is_directed_acyclic_graph(graph):
                raise ValueError("Malformed synthetic pedigree or pair count")
            digest.update((line.rstrip() + "\n").encode())
            family_count += 1
            offset = 0
            for subject in ids:
                expected = expected_for(graph, subject)
                for person in ids:
                    if person == subject:
                        continue
                    actual = labels[offset]
                    offset += 1
                    pair_count += 1
                    if expected[person] != actual:
                        disagreements += 1
                        if len(examples) < 8:
                            examples.append([case["seed"], subject, person, actual, expected[person]])
        if engine.wait() or not javascript or javascript["orderedPairs"] != pair_count or family_count != number:
            raise RuntimeError("The Relate evaluation did not complete successfully")
    return {
        "engine": javascript["engine"], "python": platform.python_version(), "networkx": nx.__version__,
        "seeds": [1, number], "families": family_count, "orderedPairs": pair_count,
        "agreed": pair_count - disagreements, "disagreements": disagreements,
        "excludedByBoth": javascript["outside"] if not disagreements else None,
        "indeterminateByBoth": javascript["unknown"] if not disagreements else None,
        "firstDifferences": examples, "corpusAndClassificationsSha256": digest.hexdigest(),
        "method": "NetworkX independently enumerates parents, children, siblings, grandparents, grandchildren, aunts, uncles, nieces and nephews from each subject's biological graph. Every ordered pair is compared as first degree, second degree, indeterminate or outside.",
        "scope": "Generated four-generation pedigrees only. The comparison validates software classifications under this prototype's named-role policy; it does not estimate clinical effectiveness.",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--families", type=int, default=1000)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    result = evaluate(args.families)
    serialized = json.dumps(result, indent=2) + "\n"
    if args.output:
        args.output.write_text(serialized, encoding="utf-8")
    print(serialized, end="")
    raise SystemExit(bool(result["disagreements"]))
