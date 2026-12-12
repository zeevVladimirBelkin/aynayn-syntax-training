# Experiment 004: cached scoring and a second training iteration

Status: research only. The production extension and its bundled models remain unchanged.

## Cached scoring

The optional fast scorer caches morphology records and edge contributions across sentences, and immutable subtree scores within each sentence. It retains only the grammatical features used for scoring, not lexical text or roots. The edge cache is bounded. On 2,078 real trees, the maximum difference from the previous chart scorer was 4.44e-15; no score differed by more than 1e-9. Floating-point tie ordering need not be identical.

The 100-sentence dev sample gives identical aggregate accuracy with both learned scorers:

| Scorer | Labeled F1 (%) | Case accuracy (%) | CPU total (s) | Wall median (ms) | Wall P95 (ms) |
|---|---:|---:|---:|---:|---:|
| Original grammar | 39.78 | 71.59 | 15.42 | 48.1 | 374.1 |
| Hybrid, previous scorer | 44.90 | 77.15 | 45.39 | 80.8 | 1734.1 |
| Hybrid, fast scorer | 44.90 | 77.15 | 35.08 | 73.8 | 1116.1 |

CPU savings are approximately 23%, but the experiment ran alongside parallel extraction jobs, so thermal/load effects remain possible. The process CPU clock on Windows has coarse resolution. This is not a controlled single-process latency benchmark. On the full dev set, the fast scorer reproduces all reported top/oracle/post accuracy counts of Experiment 003; the number of returned alternatives differs by one (19,698 versus 19,697). Keep the fast scorer opt-in pending validation.

## Second training iteration

Generated all 6,075 train sentences and 909 dev sentences under the frozen hybrid pruning policy from Experiment 003 (alpha=1, grammar weight=1, model SHA256 0afcac9f12b2d482fda8673e13d4749cb382f0a8b620cee9db8d55dcb68d8e39). There are 26,209 train groups, 679 complete parses (previously 26,525 groups and 656 complete). Dev has 3,590 groups and 86 complete parses. Cache provenance records the candidate model hash and policy; retraining checks that both splits match the initial model.

On the fixed new dev candidate groups, the frozen model gives 43.56% F1 when reranking; warm start gives 43.66% (1 epoch) / 43.76% (3 epochs), cold start gives 43.69% / 43.77%. The two three-epoch checkpoints were then evaluated end-to-end on dev, using the hybrid score and fast scorer. Warm start (rate .02) was selected by labeled F1, before running the fixed test sets. Cold start used rate .08. All test sets had already been used in prior experiments; no claim of a newly collected independent test is made.

| PADT-dev, real parsing | Frozen | Warm 3 | Cold 3 |
|---|---:|---:|---:|
| Correct labeled arcs | 8661 | 8740 | 8726 |
| F1 (%) | 43.44 | 43.84 | 43.77 |
| Correct cases | 8368 | 8366 | 8355 |
| Case accuracy (%) | 76.84 | 76.82 | 76.62 |
| Complete parses | 86 | 87 | 87 |

| Corpus | Metric | Frozen hybrid | Warm 3 hybrid |
|---|---|---:|---:|
| PADT-test | Labeled F1 (%) | 45.50 | 45.81 |
| | Correct labeled arcs | 8949 | 9009 |
| | Correct cases | 8720 | 8731 |
| | Case accuracy (%) | 78.63 | 78.69 |
| | Complete parses | 55 | 56 |
| PUD-test | Labeled F1 (%) | 41.41 | 41.37 |
| | Correct labeled arcs | 5581 | 5574 |
| | Correct cases | 5414 | 5429 |
| | Case accuracy (%) | 76.95 | 77.13 |
| | Complete parses | 197 | 195 |

The improvement is modest and not uniform. In aggregate, the two test sets gain 53 correct labeled links and 26 correct cases. The dev set loses two correct cases. Keep both weight sets as research candidates. A second iteration on already selected top-eight candidates does not substantially expand coverage. The next quality experiment should gather harder alternatives during chart construction (with bounded sample collection), rather than simply repeat training on the final eight candidates. Tashkeel regression testing is still outstanding. No model distribution or deployment is authorized by the experiments; PADT licensing remains unresolved.

## Reproduction

Run from the repository using the original parser revision and the local model from Experiment 002. PowerShell:

```powershell
$env:AYNAYN_CANDIDATE_MODEL='models/ranker-v2.json'
node --max-old-space-size=8192 scripts/extract-v2.mjs corpora/ar_padt-ud-train.conllu cache/v3-train 6
node scripts/extract-v2.mjs corpora/ar_padt-ud-dev.conllu cache/v3-dev 3
Remove-Item Env:AYNAYN_CANDIDATE_MODEL
node --max-old-space-size=8192 scripts/retrain-chart.mjs cache/v3-train cache/v3-dev models/ranker-v2.json models/iteration-2
$env:AYNAYN_FAST_SCORE='1'
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-dev.conllu models/iteration-2/warm-3.json results/chart-v4-warm3-dev.json 3 1 1
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-test.conllu models/iteration-2/warm-3.json results/chart-v4-warm3-padt-test.json 4 1 1
node scripts/run-chart-experiment.mjs corpora/ar_pud-ud-test.conllu models/iteration-2/warm-3.json results/chart-v4-warm3-pud-test.json 4 1 1
Remove-Item Env:AYNAYN_FAST_SCORE
```

The model weights, training caches and raw results remain local.
