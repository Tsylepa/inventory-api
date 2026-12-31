# Derive stock from immutable movements

A product's stock is always calculated as the sum of its receipts minus the sum of its issues, and movements are never edited or deleted: a mistake is corrected by recording an opposite movement. We chose this over a stored stock column and editable movements because stock then cannot drift from the history, and the history shows everything that was recorded and by whom. We accept that corrections stay visible as extra movements and that reading stock aggregates them, which is cheap at the scale of one small shop.

Stock must never be negative, so an issue checks the stock and is recorded in the same immediate transaction.
