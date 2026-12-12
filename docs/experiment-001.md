# Experiment 001: linear reranking of existing candidates

Status: preliminary research, not a production model.

Parser revision: 54c6d8edd8b80d028043d5f9b4d5da0ec2db4f5d.
Corpus: UD Arabic-PADT r2.17. Training used a deterministic sample of 300 train sentences, with 1,377 groups of candidates. Epoch count selected on 200 dev sentences (5, 15, and 30 epochs compared; 5 selected). The final evaluation below reuses the full development split, including those 200 sentences; it is not an independent test.

| Metric | First candidate | Linear reranker | Utility oracle |
|---|---:|---:|---:|
| Correct labeled arcs | 7855 | 7957 | 8563 |
| Labeled F1 (%) | 39.44 | 39.95 | 42.99 |
| Correct cases | 7932 | 8019 | 8268 |
| Case accuracy (%) | 73.13 | 73.59 | 76.12 |
| Case coverage (%) | 85.15 | 85.55 | 85.27 |

909 dev sentences, 3,617 groups. The reranker uses 697 nonlexical features, including an original-rank feature. It improves existing candidate selection only; the candidate generator, fragment boundaries, and pruning remain unchanged. The utility oracle jointly rewards labeled links and correct case, so it is not exactly the same tie-breaking objective as the earlier link-only oracle.

The model, corpus, and caches remain local and are intentionally ignored. No PADT-test or PUD-test scores were used for fitting or tuning. See README for data-license limitations and reproduction commands. The future shared feature implementation must obtain equivalent positions from the input text (not gold annotations), and lexical-confidence features require explicit parser metadata.

Next: expand training data, evaluate the frozen model on held-out splits, investigate feature ablations and broader candidate generation, then assess end-to-end tashkeel effects before considering production integration.
