# Experiment 005: learning from chart-pruning decisions

Status: research only. The production extension, grammar, candidate limit (12 per kind), and output tree limit (8) are unchanged.

## Collection and training

A research-only observer captures rejected or evicted candidates from sampled chart cells. Each sampled group compares candidates of the same span and grammatical kind. It retains up to six distinct high-scoring rejected trees and six reservoir entries (deduplicated against survivors at the end of the cell), and up to six surviving candidates from the top and bottom of the retained list. Collection is limited to spans of 2?16 tokens, about one in four cells by deterministic hash, and at most ten groups per sentence. Duplicate rejection events are not unique structures. The observer does not use the gold annotations while sampling and does not modify pruning decisions. On 40 training sentences, the complete serialized parser result was identical with observation on and off.

The pilot used 24 train sentences; the full experiment used a deterministic sample of 1,500 PADT-train sentences with the Experiment 004 warm-3 hybrid model. There were 64,101 sampled cells, 23,243 pruned groups with sampled rejected alternatives, and 2,358,547 rejection/eviction events in sampled cells. After bounded sampling and removing equal-utility groups, there were 7,389 informative groups containing 115,555 candidates. In 1,445 selected groups, the best sampled rejected hypothesis had greater gold utility than every sampled survivor. These counts do not estimate the prevalence of errors over all chart cells or all survivors.

The root's expected case is excluded from the gold target because an external attachment can assign it later. Internal cases and labeled links are scored as before. The pairwise learner warm-starts from Experiment 004, preserves the original grammar score as a fixed offset, penalizes missed high-utility candidates and wrong competitors, and anchors updates toward the initial coefficients. Learning rates .005 and .02, each for 1 or 3 epochs, were evaluated on a 200-sentence PADT-dev sample; the two best were evaluated on full dev. The .005 / 3-epoch checkpoint was selected by full-dev labeled F1 before testing.

| Checkpoint | Train pair accuracy (%) | Correctly reordered pairs with better rejected candidate (%) | Dev sample F1 (%) |
|---|---:|---:|---:|
| Warm-3 initial | 70.58 | 0.00 | 45.60 |
| .005 / 1 | 72.73 | 14.86 | 45.44 |
| .005 / 3 | 73.29 | 18.19 | 45.80 |
| .02 / 1 | 73.89 | 22.73 | 45.76 |
| .02 / 3 | 74.47 | 25.57 | 45.60 |

The pair accuracy is in-sample, not independent validation. The initial hard-pair accuracy is zero by construction: the pairs are defined by the prior pruning decisions. Reordering a pair does not prove a tree would survive a new beam search.

## End-to-end results

| Split | Metric | Exp. 004 warm-3 | Exp. 005 selected |
|---|---|---:|---:|
| PADT-dev | Labeled F1 (%) | 43.84 | 43.99 |
| | Correct labeled arcs | 8740 | 8768 |
| | Correct cases | 8366 | 8428 |
| | Case accuracy (%) | 76.82 | 77.12 |
| | Case coverage (%) | 85.50 | 85.80 |
| | Complete parses | 87 | 86 |
| PADT-test | Labeled F1 (%) | 45.81 | 46.05 |
| | Correct labeled arcs | 9009 | 9056 |
| | Correct cases | 8731 | 8812 |
| | Case accuracy (%) | 78.69 | 79.13 |
| | Case coverage (%) | 86.97 | 87.28 |
| | Complete parses | 56 | 55 |
| PUD-test | Labeled F1 (%) | 41.37 | 41.21 |
| | Correct labeled arcs | 5574 | 5552 |
| | Correct cases | 5429 | 5443 |
| | Case accuracy (%) | 77.13 | 77.02 |
| | Case coverage (%) | 86.86 | 87.20 |
| | Complete parses | 195 | 195 |

The selected model gains 25 correct labeled arcs and 95 correct cases in aggregate across the two reused test splits, but PUD F1 and case precision decline slightly. PUD gains 14 correct and 14 incorrect case assignments. Development improvement is modest. Complete parses fall by one on dev and PADT-test. No deployment decision follows from these mixed results.

The fixed-group utility oracle improves on all three splits: PADT-dev 46.38 to 46.68, PADT-test 48.46 to 48.80, PUD-test 44.55 to 44.67. This suggests the new search policy improves the available hypothesis set even when the first tree worsens. Learned-only final reranking is worse than hybrid ordering on all three splits. Next, decouple the pruning and final selection scoring functions; evaluate whether retaining the prior final scoring model while using the pruning-trained policy preserves PUD accuracy and realizes the expanded oracle. Further work should consider cost-aware or dynamic-oracle targets for subtrees, not simply increase the number of epochs.

## Reproduction

Use the local warm-3 model from Experiment 004 and the original parser revision 54c6d8edd8b80d028043d5f9b4d5da0ec2db4f5d. During this experiment an unrelated extension commit 5b9f29cd523293461aaf015a91ae7bd777ac3d76 was made. The src/lex Git tree hash remained 5c67b5e05790a9c7e3db2782ec3c44ec263dd91f. The adapter accepts a different checkout revision only after confirming the same src/lex tree and checking changed tracked module/data dependencies at load time. The parser source itself was not modified.

```powershell
$env:AYNAYN_FAST_SCORE='1'
node scripts/extract-pruning.mjs corpora/ar_padt-ud-train.conllu models/iteration-2/warm-3.json cache/prune-train 1500 6
node --max-old-space-size=8192 scripts/train-pruning.mjs cache/prune-train models/iteration-2/warm-3.json models/pruning
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-dev.conllu models/pruning/rate-0.005-epoch-3.json results/prune-dev-full-rate-0.005-epoch-3.json 4 1 1
node scripts/run-chart-experiment.mjs corpora/ar_padt-ud-test.conllu models/pruning/rate-0.005-epoch-3.json results/prune-padt-test.json 4 1 1
node scripts/run-chart-experiment.mjs corpora/ar_pud-ud-test.conllu models/pruning/rate-0.005-epoch-3.json results/prune-pud-test.json 4 1 1
Remove-Item Env:AYNAYN_FAST_SCORE
```

The sampled corpus, feature caches, weights and raw logs remain local. PADT licensing remains unresolved. Tashkeel quality and controlled latency are not measured in this experiment.
