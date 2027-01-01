# Licence for foods-packaged.json

`foods-packaged.json` is a database derived from [Open Food Facts](https://world.openfoodfacts.org).

Contains data from Open Food Facts, available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Individual contents are available under the [Database Contents License 1.0](https://opendatacommons.org/licenses/dbcl/1-0/).

This derived database is offered under the same Open Database License. If you publish a changed version of it, you must credit Open Food Facts and keep it under the ODbL. The rest of this repository is not covered by this file.

**Changes made:** only products sold in India or with an Indian (890) barcode, only the columns the app needs, tidied names and brand spellings, and no product that fails the checks in `scripts/foods/packaged.mjs`. That script rebuilds the file from the official download.

Taken from the full CSV export on 1 January 2027.
