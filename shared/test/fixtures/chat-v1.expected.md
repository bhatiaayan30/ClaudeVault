---
title: "Sorting algorithms & math"
source: "https://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000"
conversation_id: "123e4567-e89b-12d3-a456-426614174000"
model: "Claude Sonnet 4.5"
exported_at: "2026-12-07T10:00:00.000Z"
message_count: 4
token_estimate: 331
parser: "dom-v1@1.0.0"
---

# Sorting algorithms & math

## Human

Explain quicksort.
Keep it short. Also: what is $5 + 5?

## Claude

# Quicksort overview

Quicksort picks a **pivot**, partitions the array, and recurses. See [Wikipedia](https://en.wikipedia.org/wiki/Quicksort) or [our docs](https://claude.ai/docs/sorting). Average cost is $O(n \log n)$, snake_case_name stays intact and `arr[i]` is inline code.

```python
def quicksort(a):
    if len(a) <= 1:
        return a
    p = a[0]
    return quicksort([x for x in a[1:] if x < p]) + [p] + quicksort([x for x in a[1:] if x >= p])
```

1. Choose a pivot
2. Partition
   - Smaller left
   - Larger right
3. Recurse

| Case | Time |
| --- | --- |
| Best | n log n |
| Worst \| pathological | n² |

The recurrence is:

$$
T(n) = T(k) + T(n-k-1) + \Theta(n)
$$

> Pivot choice matters.

> **Artifact:** Quicksort demo

### Notes

\# not a heading, - not a list

## Human

Thanks!

## Claude

You're welcome.
