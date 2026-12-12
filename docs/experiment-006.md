# Experiment 006: separate pruning and final ranking

Status: research only. Production parser, grammar, chart beam (12 per kind), and output limit (8) are unchanged.

## Method

The Experiment 005 selected model controls intermediate pruning, boundary candidates, punctuation joins and fragment segmentation. A separate final scorer orders the already retained candidate entries immediately before choosing the final eight distinct trees, for both ordinary spans and joined sentences. Original grammar scores remain available independently of the learned score. The final scorer uses grammarWeight * rawGrammarScore + alpha * learnedScore. The final weights do not feed back into chart construction or fragment segmentation.

First compare six alternatives on full PADT-dev, using prior learned coefficients or a 50/50 interpolation, with alpha=1. The original shared-score result is the control.

| Final scoring policy | Labeled F1 (%) | Case accuracy (%) |
|---|---:|---:|
| Exp. 005 shared score | 43.99 | 77.12 |
| Exp. 002 weights, grammar 1 | 43.84 | 77.00 |
| Exp. 004 warm-3 weights, grammar 1 | 43.91 | 76.92 |
| Half Exp. 004 / half Exp. 005, grammar 1 | 43.98 | 77.01 |
| Exp. 004 warm-3, grammar 0 | 44.01 | 77.23 |
| Exp. 004 warm-3, grammar .5 | 44.11 | 77.19 |
| Exp. 005 weights, grammar .5 | 43.97 | 77.41 |

The first three substitutions do not improve over the shared policy. Reducing the grammar contribution at the final stage gives a small benefit. Choose the Exp. 004 warm-3 initializer with grammar weight .5 based on dev F1.

## Dedicated final ranker training

An optional observer collects the actual candidate pools of returned complete trees and fragments before final truncation. It ignores intermediate boundary fragments that are subsequently replaced by a joined tree. Deduplication keeps the best-scoring representative of each identical serialized node; pools are capped at 48 distinct trees sorted by the pruning score. No gold data is consulted when collecting pools. One group in train and one in dev hit the cap; no returned group was missing. The output limit during inference remains 8.

| Split | Sentences | Groups | Candidates |
|---|---:|---:|---:|
| PADT-train deterministic sample | 1500 | 6528 | 62799 |
| PADT-dev | 909 | 3599 | 33985 |

The captured dev top-candidate metrics exactly reproduce the original Exp. 005 result, and the prior warm-3 final scoring metrics reproduce the real parser run. The utility oracle across the larger retained candidate pool reaches 47.32% F1 on dev versus 46.68% over the previously returned eight alternatives. This oracle is a per-group utility oracle, not a globally optimized F1 oracle.

Train a separate listwise linear model with warm initialization, using the raw grammar score as a fixed offset (.5). Compare learning rates .005 and .02 for 1 and 3 epochs. Select the maximum dev F1, before evaluating the test sets.

| Rate / epochs | Dev F1 (%) | Case accuracy (%) |
|---|---:|---:|
| .005 / 1 | 44.10 | 77.23 |
| .005 / 3 (selected) | 44.18 | 77.29 |
| .02 / 1 | 44.13 | 77.32 |
| .02 / 3 | 44.07 | 77.39 |

The selected model has a feature vocabulary of 7,152 entries (not necessarily all nonzero). The real parser run exactly reproduces its cached dev results.

## End-to-end results

| Split | Metric | Exp. 005 shared | Exp. 006 separate |
|---|---|---:|---:|
| PADT-dev | Labeled F1 (%) | 43.99 | 44.18 |
| | Correct labeled arcs | 8768 | 8806 |
| | Correct cases | 8428 | 8445 |
| | Case accuracy (%) | 77.12 | 77.29 |
| | Case coverage (%) | 85.80 | 85.78 |
| PADT-test | Labeled F1 (%) | 46.05 | 46.19 |
| | Correct labeled arcs | 9056 | 9085 |
| | Correct cases | 8812 | 8819 |
| | Case accuracy (%) | 79.13 | 79.22 |
| | Case coverage (%) | 87.28 | 87.25 |
| PUD-test | Labeled F1 (%) | 41.21 | 41.42 |
| | Correct labeled arcs | 5552 | 5580 |
| | Correct cases | 5443 | 5469 |
| | Case accuracy (%) | 77.02 | 77.30 |
| | Case coverage (%) | 87.20 | 87.30 |

Across the two reused held-out test splits, +57 correct labeled arcs and +33 correct cases relative to Exp. 005. Complete parse counts, group counts and number of alternatives remain identical to Exp. 005 (86/55/195 complete parses). Oracle F1 of the returned alternatives improves to 46.71/48.85/44.77 (previously 46.68/48.80/44.67). Compared with Exp. 004, PUD F1 improves from 41.37 to 41.42 and case accuracy from 77.13 to 77.30. The improvements are modest; the repeated test splits are not newly independent evaluation data. No confidence intervals, controlled latency comparison, or tashkeel regression results were obtained.

Separate scoring is a promising research configuration, not a production deployment decision. The independent scorer adds work at final selection, and the two weight maps may have overlapping features. Further work should benchmark latency in isolation, optimize shared scoring computation and test Arabic diacritization on the cached 846-fragment benchmark. Do not infer improved tashkeel from better dependency/case scores alone. PADT licensing remains unresolved; weights, corpora and caches stay local.

## Reproduction

Use the parser revision and local models from Experiments 004 and 005. PowerShell:

```powershell
$env:AYNAYN_FAST_SCORE='1'
node scripts/extract-final.mjs corpora/ar_padt-ud-train.conllu models/pruning/rate-0.005-epoch-3.json cache/final-train 1500 6
node scripts/extract-final.mjs corpora/ar_padt-ud-dev.conllu models/pruning/rate-0.005-epoch-3.json cache/final-dev 909 3
node --max-old-space-size=8192 scripts/train-final.mjs cache/final-train cache/final-dev models/pruning/rate-0.005-epoch-3.json models/iteration-2/warm-3.json models/final
$env:AYNAYN_FINAL_MODEL='models/final/selected.json'
$env:AYNAYN_FINAL_GRAMMAR='0.5'
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-dev.conllu models/pruning/rate-0.005-epoch-3.json results/split-trained-dev.json 3 1 1
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-test.conllu models/pruning/rate-0.005-epoch-3.json results/split-trained-padt-test.json 3 1 1
node scripts/run-chart-experiment.mjs corpora/ar_pud-ud-test.conllu models/pruning/rate-0.005-epoch-3.json results/split-trained-pud-test.json 3 1 1
Remove-Item Env:AYNAYN_FINAL_MODEL,Env:AYNAYN_FINAL_GRAMMAR,Env:AYNAYN_FAST_SCORE
```

Optional AYNAYN_FINAL_BLEND interpolates pruning and final weights (default 1); AYNAYN_FINAL_ALPHA sets the final learned coefficient. Unset the final model to reproduce the shared policy. No production source is modified.
