# Deployment step 2

Brings production from main 31ade08 (step 1 plus PR 43) to `release/step2`: the import fix for multi-valued
annotation cells, PR 44 (locus page sets, window, all candidate genes), PR 42 (normalised variant IDs, A31
element scores and predicted links), PR 45 (locusplot 0.3.4 from npm, print downloads), PR 46 (Downloads page,
public `/v1` API; data files not linked until publication) and PR 47 (mongoose 9.13.3 / MongoDB driver 7.9, which
clears the two critical `npm audit` advisories; tested against MongoDB 4.4). It also switches the variant page from the January chr7 test load (`variant`) to the final,
normalised annotation (`variant_v2`).

Hosts: backend `msk-backend` (4 cores, 15 GB RAM; MongoDB 4.4 on 127.0.0.1:27017; pm2 app `msk-atlas-backend`;
checkout `/home/3dgenome/msk_atlas/Musculoskeletal_3D_epigenome_browser`), frontend `msk-frontend` (nginx, static
build in `/var/www/react-app`). Paths below are relative to the backend checkout unless they start with `/` or `~`.

## Order, and why

The old code (31ade08) works with every new table: it ignores the new fields (`*_orig`, `locus_assoc.variant`, the
A31 scores), the new collections (`predicted_links`, `locus_genes_all`) and `variant_v2`. Its allele-order look-up
still finds credible sets stored under normalised IDs. So all imports run first, with the site live, and the code
switch is one short restart. The new code does need the new tables: it matches variant IDs exactly and reads
`locus_assoc.variant`, and `import_phenotype.js` refuses the old exports.

| Step | What | Site | Time (local test, 4 cores) |
|---|---|---|---|
| a | backups | live | a few minutes |
| b | code checked out in a second directory, `npm ci` | live | 1 min |
| c | data imports: phenotypes, A31 scores, predicted links | live, old code | about 5 min |
| (c') | `variant_v2`: 24 chromosomes with the fixed importer, then `--indexes` | live, old code | hours (running separately) |
| d | code switch, `VARIANT_COLLECTION=variant_v2`, restart | about 10 s down | 1 min |
| e | frontend publish (Downloads without file links) | live | 2 min |
| f | checks | live | 15 min |
| g | old `variant` collection removed | only after user approval | |

Do not start step d before c' has finished for all 24 chromosomes and the indexes are built.

## a. Backups

On msk-backend, into `/home/3dgenome/msk_atlas/db_backup/2026-12-XX_before_step2/`, with the credentials of
`backend/.env` (read from the file, never typed or printed; use the same authentication options as the 2026-12-07
dump if they differ from the sketch below):

```
cd /home/3dgenome/msk_atlas
mkdir -p db_backup/2026-12-XX_before_step2
set -a; . Musculoskeletal_3D_epigenome_browser/backend/.env; set +a
for c in loci credible_sets locus_genes locus_assoc phenotypes api_category element_gene; do
  mongodump --host 127.0.0.1 --port 27017 --db "$MONGO_DB" --username "$MONGO_USER" --password "$MONGO_PWD" \
    --authenticationDatabase "$MONGO_DB" --collection "$c" --gzip --out db_backup/2026-12-XX_before_step2
done
unset MONGO_PWD
du -sh db_backup/2026-12-XX_before_step2
```

- `locus_genes_all` and `predicted_links` do not exist in production yet; nothing to back up. If either exists
  (an earlier test), add it to the list.
- `api_category` is included because the phenotype import rewrites its phenotype names.
- Expected size: about 1.5 GB gzip (element_gene dominates). Data volume has about 700 GB free.
- Keep the backend checkout's `node_modules` as `node_modules.bak-31ade08` (`cp -a`), as for earlier deploys.

## b. Code

```
cd /home/3dgenome/msk_atlas/Musculoskeletal_3D_epigenome_browser
git fetch origin
git status                       # must be clean, on main at 31ade08
```

The release is merged into main on GitHub first (user decision). Then, on the server, step d does
`git merge --ff-only origin/main`. Until then the importers are run from a second checkout so that the live
checkout keeps serving the old code:

```
cd /home/3dgenome/msk_atlas
git clone --branch main <repo> step2_code && cd step2_code      # main with release/step2 merged
cp ../Musculoskeletal_3D_epigenome_browser/backend/.env backend/.env && chmod 600 backend/.env
cd backend && npm ci --omit=dev
```

(`npm ci --omit=dev` installs exactly the lock file: mongoose 9.13.3 and driver 7.9.x, which need Node >= 20.19
(production: 20.20.2) and support MongoDB 4.4. The importers below run with this version while the live checkout
still serves the old code with mongoose 8; both work against the same database.)

## c. Data imports (site live, old code serving)

### c1. Phenotype tables from the normalised exports

Copy from workstation2 `MSK_browser/data/phenotype_search/<trait>/export_norm/` the seven files the importer reads
(`phenotypes.tsv`, `loci.tsv`, `credible_set_summary.tsv`, `credible_sets.tsv`, `locus_genes.tsv`,
`locus_genes_all.tsv.gz`, `locus_assoc.jsonl`): 467 MB for the 11 phenotypes (`ld.tsv`, 66 MB, is not needed).

```
# on workstation2
for t in Ap-LM eBMD FemurToHeight Fracture GripR HiptoHeight LSBMD ShoulderToHeight TB-BMD TibiaToHeight TibiofemoralAngle; do
  rsync -a --include='phenotypes.tsv' --include='loci.tsv' --include='credible_set_summary.tsv' --include='credible_sets.tsv' \
    --include='locus_genes.tsv' --include='locus_genes_all.tsv.gz' --include='locus_assoc.jsonl' --exclude='*' \
    MSK_browser/data/phenotype_search/$t/export_norm/ msk-backend:/home/3dgenome/msk_atlas/phenotype_data_norm/$t/
done
```

```
# on msk-backend, in step2_code/backend
for t in Ap-LM eBMD FemurToHeight Fracture GripR HiptoHeight LSBMD ShoulderToHeight TB-BMD TibiaToHeight TibiofemoralAngle; do
  NODE_ENV=production node scripts/import_phenotype.js /home/3dgenome/msk_atlas/phenotype_data_norm/$t || break
done
```

- Each run replaces one phenotype's documents in `phenotypes`, `loci`, `credible_sets`, `locus_genes`,
  `locus_assoc` and `locus_genes_all`, and its names in `api_category`. Rerunnable.
- `import_locus_genes_all.js` is only needed to reload `locus_genes_all` alone; `import_phenotype.js` already
  loads it when the file is present.
- Expected counts (local run): locus_assoc 1,394 loci in all; credible_sets 86,658 rows (five sets listed one allele twice and are merged, A22 12.11); locus_genes_all
  Ap-LM 176,530, eBMD 82,445, FemurToHeight 2,015, Fracture 1,980, GripR 18,100, HiptoHeight 2,465, LSBMD 3,990,
  ShoulderToHeight 1,000, TB-BMD 5,640, TibiaToHeight 3,580, TibiofemoralAngle 310 (298,055 in all).
- Local time: 95 s for all 11.
- The exports must be the versions of 2026-12-09 or later (A22 addendum 12.11: one orientation rule for
  `locus_assoc` and credible sets; `capped_gt1000` on the two Tier 1 sets of more than 1,000 variants,
  eBMD_L0179 and GripR_L0061). Check before copying: `credible_set_summary.tsv` has a `capped_gt1000` column and
  `credible_sets.tsv` a `variant_hg38_merged` column.

### c2. A31 element scores

Copy `MSK_browser/data/element_cislink/site/*.element_gene.tsv.gz` and `*.predicted_links.tsv.gz` (10 files,
60 MB) to `/home/3dgenome/msk_atlas/element_cislink_site/`.

```
NODE_ENV=production node scripts/import_element_gene.js /home/3dgenome/msk_atlas/element_cislink_site
```

Replaces `element_gene` cell by cell with the same pairs plus `cislink_extended`, `extended_percentile`,
`extended_rank_in_gene`, `n_elements_of_gene`. Expected output (scored pairs = A31 summary):
hMSC 542,510; Osteoblast 380,502; Osteocyte 202,841; Myoblast 262,608; Myotube 247,429; 1,636,032 documents
in all. Local time 3 min 10 s. For the seconds a cell type is being replaced, its gene-page element table is
incomplete; run at a quiet time.

### c3. Predicted links

```
NODE_ENV=production node scripts/import_predicted_links.js /home/3dgenome/msk_atlas/element_cislink_site
```

The script reads `frontend/public/igv/annotation/gene_tss_v29.json` relative to its own checkout. In
`step2_code` that file does not exist (not in git); copy it from the live checkout
(`cp ../Musculoskeletal_3D_epigenome_browser/frontend/public/igv/annotation/gene_tss_v29.json` into
`step2_code/frontend/public/igv/annotation/`) or run this one script after step d from the live checkout.

**Annotation JSON files are cached by the backend.** The backend reads `frontend/public/igv/annotation/*.json`
(`gene_tss_v29.json` in `routes/hic.js`, `gene_expression_tpm.json` in `routes/genes.js`) once and keeps them in
memory; `/v1/version` does the same with `frontend/public/downloads/manifest.json`. If any of them is replaced on the
server, restart the backend (`pm2 restart msk-atlas-backend`) afterwards; step d's restart covers changes made before
it.
Expected: hMSC 22,427; Osteoblast 13,886; Osteocyte 17,234; Myoblast 7,782; Myotube 10,205 (71,534). 5 s.

### c'. Variant annotation (separate job)

`variant_v2` is re-imported for all 24 chromosomes with the fixed importer (`fix/import-multi-values`, commit
f2fcb88, included in this release), then `node scripts/import_variants.js --collection variant_v2 --indexes`.
Before step d, check:

- `variant_v2_import_log` has 24 documents with `done: true` and `rows == docs`;
- `db.variant_v2.getIndexes()` lists `_id`, `chr_1_pos_1`, `rsid_1`, `genes_1_region_1`;
- no element holds a non-number: `db.variant_v2.countDocuments({"element.MB": {$elemMatch: {$elemMatch: {$not: {$type: "number"}}}}})` is 0 (same for hMSC, OB, OC, MT; use a small chromosome with `chr: "21"` to keep it quick).

## Pre-flight before any backend restart

Added after the step-2 deployment (2026-12-10): at the restart in step d, an old pm2 daemon under another account
(`pm2-techelainefan.service`, running an old checkout in `/home/techelainefan/`) took port 5555 in the second it
was free. It had been restarted by an unattended upgrade on 2026-12-09 and was crash-looping on EADDRINUSE until
then. The site served the old code (variant pages 500) for about 30 minutes until the user stopped and disabled that
service with sudo. Before every restart:

```
ps -eo pid,user,lstart,args | grep -E "node index.js|God Daemon" | grep -v grep   # only techmingjutsai's pm2 and its one backend
systemctl list-unit-files 'pm2*' --no-pager                                       # only pm2-techmingjutsai enabled
ss -ltn | grep ':5555 '                                                           # one listener
grep -q '"pm_cwd"' ~/.pm2/dump.pm2 && pm2 save                                     # saved list = what runs now
```

Right after the restart, check the API (`/phenotypes`, a gene page, a variant page, `/v1/version`) and the error
log; if any is not 200, look at `ps`/`ss` for another listener before rolling back. pm2 starts at boot through
`pm2-techmingjutsai.service` (`pm2 startup`, set up 2026-12-10); run `pm2 save` after any change to the process list.
The earlier boot mechanism (crontab `@reboot /home/3dgenome/msk_atlas/start_on_boot.sh`) was removed the same day so
that only one resurrect runs at boot (old crontab saved as `/home/3dgenome/msk_atlas/crontab.bak-20261210`). The
systemd unit does not wait for MongoDB; the app's backoff restarts cover that.

## d. Code switch

```
cd /home/3dgenome/msk_atlas/Musculoskeletal_3D_epigenome_browser
git merge --ff-only origin/main
cd backend && npm ci --omit=dev
grep -q '^VARIANT_COLLECTION=' .env && sed -i 's/^VARIANT_COLLECTION=.*/VARIANT_COLLECTION=variant_v2/' .env || echo 'VARIANT_COLLECTION=variant_v2' >> .env
pm2 restart msk-atlas-backend && sleep 5 && tail -5 /home/3dgenome/msk_atlas/logs/backend-out.log
```

The log must show "App connected to database" and "APP is listening". `VARIANT_COLLECTION` is read at start-up, so
the restart is needed.

## e. Frontend

Build on workstation2 from a clean checkout of main (Node 20 at `/mnt/10T-backup-mingju/tmp_mingju/node20/current/bin`),
with no `frontend/public/igv` and no `frontend/public/downloads/atlas_v1.0` in the checkout (local test links would be
copied into `dist`):

```
cd frontend && npm ci && VITE_EXPRESS_URL=https://3dgenome-api.hsl.harvard.edu npm run build
rsync -a dist/ msk-frontend:~/react-app-<sha>/
ssh msk-frontend 'cp /var/www/react-app/index.html ~/react-app-index.html.before-<sha> && rsync -a ~/react-app-<sha>/ /var/www/react-app/'
```

Never `rsync --delete` into `/var/www/react-app` (it holds the 12 GB `igv/` folder).

The Downloads page is built **without links to data files** (user decision: the data stay unpublished until the
paper). It lists the files and their data dictionaries and says "Data files will be available on publication."
Nothing goes into `frontend/public/downloads/atlas_v1.0/` on the server; only the tracked `manifest.json` comes
with the code. Do **not** set `VITE_DOWNLOADS_AVAILABLE` in this build.

## f. Checks (production)

- `/phenotypes`, a gene page (RUNX2 Osteoblast: element table with the CisLink-Extended percentile column and
  "Predicted (CisLink)" filter), a variant page (rs143384 hMSC: credible set listed, GDF5 promoter row; rs8035410
  Osteocyte: IGF1R high-confidence distal), a locus page (Ap-LM_L0225 Osteocyte: plot, element/interaction/predicted
  tracks, credible-set markers; SVG and PNG downloads), Downloads and API pages.
- Downloads: the page shows "Data files will be available on publication.", the file list and dictionaries, and
  no link into `/public/downloads/` (nor on the API page).
- A variant whose fine-mapping ID changed in the normalisation: `/variants/1-167381988-C-CATAAAAT?celltype=hMSC`
  lists its Ap-LM credible set, and the link on `/loci/Ap-LM_L0040` opens it.
- A credible set of more than 1,000 variants: `/loci/eBMD_L0179` and `/loci/GripR_L0061` show the variants and
  PIPs and "Credible set too large (> 1,000 variants); candidate genes not ranked" instead of the gene table; the
  eBMD and GripR phenotype pages show the same text in those rows.
- An allele with two rsIDs (`rs1556073437`, `rs2086907380`, both Y-852951-A-T) is found by each.
- A variant with two candidate elements (`rs4647770`, Myoblast) shows `chr21:37,712,237-37,712,442` and no `NaN`.
- `pm2 logs msk-atlas-backend --lines 50` has no errors; browser console has no errors.
- The local suites can be pointed at production read-only (`tmp/pwtest/prod_*.mjs` pattern).

## Rollback

- Code: `git checkout 31ade08` in the backend checkout, restore `node_modules.bak-31ade08`, remove
  `VARIANT_COLLECTION` from `.env` (or set it to `variant`), `pm2 restart msk-atlas-backend`; restore
  `~/react-app-index.html.before-<sha>` on msk-frontend.
- Data: the old code works with the new tables, so a code rollback alone is enough. To restore the tables too,
  `mongorestore --gzip --drop` the dump of step a, collection by collection.

## g. Old variant collection (only on user approval)

After a week without problems and with the user's approval: `db.variant.drop()` (the January chr7 test load,
79.5M documents, about 18 GB on disk). Back it up first only if the user wants (it can be rebuilt from the January
files on workstation2). Also drop `variant_v2_import_log` once the import is accepted, if no longer wanted.

## At publication (not part of step 2)

### Copy the release set and turn the links on

Two changes, in this order: (1) copy the set, (2) rebuild the frontend with `VITE_DOWNLOADS_AVAILABLE=true` (the one
switch; `frontend/src/pages/downloads/downloadsConfig.js`) and publish it as in step e. Rebuild the set first if
any export changed since 2026-12-09 (`build_release.py --stages tables,cislink_cs,docs`, then commit the new
`manifest.json`). With the links on, the page links each "included" file at
`https://3dgenome-api.hsl.harvard.edu/public/downloads/atlas_v1.0/<path>`, i.e. the files are served by the **backend
host** from the checkout's `frontend/public/downloads/` (the `/public` static route), not by the frontend nginx.
`frontend/public/downloads/atlas_v*` is git-ignored; `manifest.json` next to it is tracked and comes with the code.

- Source: workstation2 `MSK_browser/data/release/atlas_v1.0/`, rebuilt 2026-12-09 from the exports of that day
  (`build_release.py --stages tables,cislink_cs,docs`). 57 included files plus README, LICENSE, CHANGELOG,
  sources.tsv, MD5SUMS, files.txt, manifest.json; **695 MB**. The 175 "listed" files (variant annotation, tracks)
  and 5 "pending" ones are not in it and are shown without links.
- Copy (from workstation2; `.entries.json` is the builder's working file and is not published):

```
rsync -a --exclude .entries.json MSK_browser/data/release/atlas_v1.0/ \
  msk-backend:/home/3dgenome/msk_atlas/Musculoskeletal_3D_epigenome_browser/frontend/public/downloads/atlas_v1.0/
```

- Check on msk-backend (every file present in the set must match MD5SUMS; expect 57 lines "OK" and no FAILED):

```
cd /home/3dgenome/msk_atlas/Musculoskeletal_3D_epigenome_browser/frontend/public/downloads/atlas_v1.0
awk '{print $2}' MD5SUMS | while read f; do [ -f "$f" ] && grep -F "  $f" MD5SUMS; done | md5sum -c | grep -c ': OK$'
du -sh .                                                     # 695M
grep -m2 -E '"(release|generated)"' manifest.json ../manifest.json   # same release and date in the set and in the site's copy
```

- Then open `/downloads` on the site and download two files (a TSV and `MD5SUMS`); their MD5 must match.
- Rollback: delete the `atlas_v1.0/` directory on the server (the page then shows dead links again).
