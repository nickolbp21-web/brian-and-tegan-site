# Brian & Tegan

This repository serves [Tegan’s films](https://brianandtegan.com/) and the [free workshop tools](https://brianandtegan.com/tools/). The examples below run in a browser. You can try each one with the supplied files before opening your own.

## Which bag tags need to be remade?

The coach sends a revised roster. Both orders total eight pieces. Counting the rows misses a spelling change and a player swap.

1. Open [Compare Excel files by ID](https://brianandtegan.com/tools/compare-excel-files/) and choose **Team order**. To inspect the two sheets side by side, download the [sample workbook](https://brianandtegan.com/tools/compare-excel-files/sample-roster.xlsx).
2. Find `T02` under **Changed**. Its old name is in B3, but the corrected name is in A2. The ID still matches after the sort. Under **Only after**, look for Parker.
3. Keep five of the original tags. The new pieces are Avery, Reed and Parker. Open the [3MF viewer](https://brianandtegan.com/tools/3mf-to-stl/), choose **Avery 12** and check that the raised letters bring the total height to 3.40 mm.

![Three changes from the built-in example. The spelling of Avery changed and one unit moved from T04 to T03.](../tools/compare-excel-files/roster-changes.png)

The [row matcher](../tools/compare-excel-files/match.js) separates a missing or repeated key from an ordinary edit. Try **Price list** to see why a shirt needs both SKU and size. Three sizes share `TS-9`, but only the medium price changed.

## One plate of ten or two of five?

The [batch comparison](https://brianandtegan.com/tools/3d-print-batch-times/) includes 30 Bambu Studio estimates for the [same spacer](https://brianandtegan.com/tools/3d-print-batch-times/spacer-mm.3mf). Pick the A1 mini profile and set the wait between runs to zero.

| Plan | All runs finish | One complete plate has to run again |
| --- | ---: | ---: |
| One plate of ten | 1:42:25 | 3:24:50 |
| Two plates of five | 1:49:26 | 2:44:09 |

A full plate saves 7 minutes 1 second on a clean run. Lose one plate at the end and the split run finishes 40 minutes 41 seconds earlier. These are slicer estimates in hours, minutes and seconds. The comparison assumes one printer and says nothing about how often a plate will fail.

To check the arithmetic, use the `total_seconds` column in the [slicer data](../tools/3d-print-batch-times/spacer-times.csv). A five-part plate takes 3,283 seconds. Three runs take 9,849 seconds. The [comparison code](../tools/3d-print-batch-times/split.js) also handles uneven splits and the time between jobs.

## When the filename and size both match

In the [file comparison tool](https://brianandtegan.com/tools/compare-two-files/), choose **Try the 27-byte example**. Both files are named `Labels.csv`. The first difference is byte 22, where Nora becomes Cora. A byte comparison checks the contents of the two selections. It cannot tell you whether a whole backup is complete.

## Running locally

From the root of a checkout, run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/tools/`. Serving the site over HTTP lets the tools load their worker scripts and example files. No build step is needed for these examples. Stop the local server with Ctrl+C.

The [workshop feeds](https://brianandtegan.com/tools/#follow) let you follow the whole collection or choose printing or file checks. The same article keeps the same address across formats.
