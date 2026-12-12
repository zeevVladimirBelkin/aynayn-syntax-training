# Experiment 003: learned scoring inside chart pruning

Status: research-only. No changes to the production extension, grammar, beam width (12 per kind), or output tree limit (8).

## Method

Use the frozen Experiment 002 V2/no-rank model, trained on all 6,075 PADT-train sentences. A Node module hook transforms the chart implementation in memory at known source anchors. Grammar scores remain separate from learned scores, preventing repeated addition of a subtree's learned score when children are combined. The candidate score is grammarWeight * grammarScore + alpha * learnedScore. The learned term is the same feature dot product used offline; the cached evaluator matched the offline implementation on 2,078 actual trees (maximum absolute difference 7.1e-15).

A 200-sentence deterministic PADT-dev sample was used to select alpha=1 and grammarWeight=1. Full dev and both test splits were then scored without changing weights or parameters. PADT-test and PUD-test had previously been reported in Experiment 002; these are fixed held-out splits, not newly collected independent corpora.

| 200-sentence dev sample | Labeled F1 (%) | Case accuracy (%) |
|---|---:|---:|
| Original chart | 40.39 | 72.28 |
| Original chart + final V2 reranking | 42.19 | 73.89 |
| Grammar + 0.25 ML | 44.41 | 76.09 |
| Grammar + ML | 45.58 | 77.74 |
| ML only | 45.56 | 77.90 |

## Full corpus results

| Split | Metric | Original | Final reranking only (Exp. 002) | Chart hybrid |
|---|---|---:|---:|---:|
| PADT-dev (909) | Labeled F1 (%) | 39.44 | 41.03 | 43.44 |
| | Correct labeled arcs | 7855 | 8172 | 8661 |
| | Correct cases | 7932 | 8056 | 8368 |
| | Case accuracy (%) | 73.13 | 74.25 | 76.84 |
| | Complete parses | 84 | 84 | 86 |
| PADT-test (680) | Labeled F1 (%) | 41.20 | 42.73 | 45.50 |
| | Correct labeled arcs | 8095 | 8395 | 8949 |
| | Correct cases | 8242 | 8416 | 8720 |
| | Case accuracy (%) | 74.55 | 76.01 | 78.63 |
| | Complete parses | 55 | 55 | 55 |
| PUD-test (1000) | Labeled F1 (%) | 37.47 | 39.04 | 41.41 |
| | Correct labeled arcs | 5045 | 5255 | 5581 |
| | Correct cases | 5157 | 5248 | 5414 |
| | Case accuracy (%) | 73.29 | 74.67 | 76.95 |
| | Complete parses | 190 | 190 | 197 |

Hybrid oracle F1: dev 45.98%, PADT-test 48.02%, PUD-test 44.38%. The new top-candidate F1 exceeds even the previous fixed-candidate oracle on dev and PADT-test. Additional learned-only reranking after hybrid chart pruning gives dev 43.56%, PADT-test 45.50%, PUD-test 41.04%, so there is no consistent benefit.

The hybrid score is slower: on the 200-sentence dev sample baseline median/P95 were about 17/131 ms, hybrid 42/600 ms. These are indicative timings from concurrent processes, not controlled latency measurements. Optional structural-ID caching reproduces aggregate sample metrics but has not demonstrated a consistent speed benefit. Keep it disabled by default. Full-corpus timings were likewise affected by concurrency. Production needs controlled single-process measurements and a more efficient scoring representation before considering deployment.

## Reproduction

Requires Node.js supporting module.registerHooks (Node 22.15+ or a recent Node 24/26), the frozen model from Experiment 002 and the original parser revision.

```sh
npm test
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-dev.conllu models/ranker-v2.json results/chart-dev.json 4 1 1
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-test.conllu models/ranker-v2.json results/chart-padt-test.json 4 1 1
node scripts/run-chart-experiment.mjs corpora/ar_pud-ud-test.conllu models/ranker-v2.json results/chart-pud-test.json 4 1 1
```

For the dev sample add the argument 200 after the final grammar weight. Structural caching is opt-in via AYNAYN_STRUCTURAL_CACHE=1. Raw logs and models are ignored by Git.

Next: optimize scoring on immutable subtrees (including precomputed lexical and edge contributions), measure performance in isolation, collect candidates under the new pruning policy and retrain on those candidates. Then compare against the frozen model and evaluate end-to-end tashkeel before integrating any changes. PADT license restrictions remain unresolved for commercial deployment and distribution of weights.
