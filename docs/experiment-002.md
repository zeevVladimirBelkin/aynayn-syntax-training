# Experiment 002: full-corpus listwise reranker

Status: research only; not deployed. No change to parser generation, chart pruning, fragment selection or tashkeel.

## Reproduction

Use parser revision 54c6d8edd8b80d028043d5f9b4d5da0ec2db4f5d and the verified UD 2.17 corpora. Run from the training repository:

```sh
npm test
npm run corpora
node scripts/extract-v2.mjs corpora/ar_padt-ud-train.conllu cache/v2-train 6
node scripts/extract-v2.mjs corpora/ar_padt-ud-dev.conllu cache/v2-dev 2
node --max-old-space-size=8192 scripts/train-v2.mjs cache/v2-train cache/v2-dev models/ranker-v2.json
node scripts/extract-v2.mjs corpora/ar_padt-ud-test.conllu cache/v2-padt-test 2
node scripts/extract-v2.mjs corpora/ar_pud-ud-test.conllu cache/v2-pud-test 2
node scripts/evaluate-v2.mjs models/ranker-v2.json cache/v2-padt-test cache/v2-pud-test
```

The feature distances use positions tokenized from the input string, not gold UD token boundaries. Extended features include role/POS/direction/distance interactions, clitic edges, dependency chains, valency, agreement and subtree span. No lexical identities are included. The optimizer uses listwise cross entropy against a softmax of labeled-link/case utility, deterministic shuffled group order, AdaGrad, temperature 0.5, learning rate 0.08, and L2 coefficient 0.002. It compares 1, 3, 6, 12 epochs and three feature sets; highest dev labeled F1 selects the model, with correct case count breaking ties. Train: 6,075 sentences and 26,525 groups. Dev: 909 sentences and 3,617 groups.

## Development model selection

| Feature set | Epochs selected within set | Feature vocabulary | Labeled F1 (%) | Case accuracy (%) |
|---|---:|---:|---:|---:|
| Original parser | ? | ? | 39.44 | 73.13 |
| Experiment 001 (300 train sentences) | 5 | 697 | 39.95 | 73.59 |
| V1 structural features (new learner) | 12 | 1006 | 40.77 | 74.00 |
| V2 full | 1 | 6312 | 41.03 | 74.21 |
| V2 without original rank | 1 | 6311 | 41.03 | 74.25 |

The selected model is V2 without original rank, 1 epoch. The full and no-rank variants tie on link F1; the latter has six more correct cases. This does not demonstrate superiority of either variant beyond this development set. Models and training caches stay local. The test sets were not used to choose variant, epoch, or any weights.

## Frozen model on development and held-out data

| Split | Metric | Baseline | Reranker | Oracle |
|---|---|---:|---:|---:|
| PADT-dev (909) | Correct labeled arcs | 7855 | 8172 | 8563 |
| | Labeled F1 (%) | 39.44 | 41.03 | 42.99 |
| | Correct cases | 7932 | 8056 | 8268 |
| | Case accuracy (%) | 73.13 | 74.25 | 76.12 |
| PADT-test (680) | Correct labeled arcs | 8095 | 8395 | 8837 |
| | Labeled F1 (%) | 41.20 | 42.73 | 44.98 |
| | Correct cases | 8242 | 8416 | 8561 |
| | Case accuracy (%) | 74.55 | 76.01 | 77.29 |
| PUD-test (1000) | Correct labeled arcs | 5045 | 5255 | 5642 |
| | Labeled F1 (%) | 37.47 | 39.04 | 41.91 |
| | Correct cases | 5157 | 5248 | 5458 |
| | Case accuracy (%) | 73.29 | 74.67 | 77.53 |

These are orthographic labeled-link F1 scores, not standard UD LAS. The oracle uses the same fixed group utility as Experiment 001, not a global F1 oracle. Case coverage changes on PADT-dev 85.15 -> 85.18%, PADT-test 86.65 -> 86.78%, and PUD-test 86.82 -> 86.72%. Results show generalization within the available eight alternatives; they do not establish improvement of full-sentence coverage or tashkeel.

The model no longer needs the original rank, a prerequisite for evaluating candidates before final ordering. However, subtree span and other features must be evaluated consistently on partial structures. Training on returned trees is subject to selection bias; integrating the score in chart pruning changes the candidate distribution. The next experiment should use an in-memory research adapter with fixed, documented pruning limits, compare candidate recall and runtime, and retrain on newly generated candidates as needed. Preserve the conservative tashkeel evidence policy until separately validated.

Data licensing: see README. PADT-trained weights, corpora and caches remain local; do not publish or deploy the weights commercially without resolving the applicable license terms.
